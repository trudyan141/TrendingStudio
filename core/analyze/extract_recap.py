"""0-token movie recap extractor: full-length FFmpeg scene cuts + faster-whisper ASR + chapter contact sheets.

Unlike inspect_single_video.py (capped at 120s for fast trend hooks), this extractor
handles both short clips and long videos (20–120+ min) and fuses scene boundaries with
speech intervals into `timeline_fusion.json`.
"""

import argparse
import importlib.util
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import certifi
import numpy as np

os.environ.setdefault("SSL_CERT_FILE", certifi.where())
os.environ.setdefault("REQUESTS_CA_BUNDLE", certifi.where())

from faster_whisper import WhisperModel

SR = 16000


def progress(pct: int, msg: str) -> None:
    print(f"PROGRESS:{pct}:{msg}", file=sys.stderr, flush=True)


def probe_video(ffprobe: str, video: Path) -> tuple[int, int, float, bool]:
    raw = subprocess.check_output(
        [ffprobe, "-v", "error", "-print_format", "json", "-show_streams", "-show_format", str(video)],
        text=True,
    )
    info = json.loads(raw)
    v = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), {})
    has_audio = any(s.get("codec_type") == "audio" for s in info.get("streams", []))
    w = int(v.get("width") or 1280)
    h = int(v.get("height") or 720)
    dur = float(info.get("format", {}).get("duration") or v.get("duration") or 0.0)
    return w, h, round(dur, 2), has_audio


def decode_audio(ffmpeg: str, video: Path) -> np.ndarray:
    raw = subprocess.check_output(
        [ffmpeg, "-v", "quiet", "-i", str(video), "-vn", "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"]
    )
    return np.frombuffer(raw, dtype=np.float32)


def detect_scene_cuts(ffmpeg: str, video: Path, duration: float, threshold: float = 0.28) -> list[float]:
    sample_fps = 1 if duration > 1800 else (2 if duration > 420 else 4)
    proc = subprocess.run(
        [
            ffmpeg,
            "-hide_banner",
            "-i",
            str(video),
            "-vf",
            f"fps={sample_fps},scale=240:-1,select='gt(scene,{threshold})',showinfo",
            "-an",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    )
    cuts: list[float] = [0.0]
    for line in proc.stderr.splitlines():
        if "pts_time:" in line:
            part = line.split("pts_time:")[1].split()[0]
            try:
                t = round(float(part), 2)
                if t > 0.4 and (not cuts or t - cuts[-1] >= 0.5):
                    cuts.append(t)
            except ValueError:
                pass
    if duration > 0 and (not cuts or duration - cuts[-1] >= 0.5):
        cuts.append(round(duration, 2))
    return cuts


def extract_contact_sheets(ffmpeg: str, video: Path, out: Path, duration: float) -> list[dict]:
    """Generate 1 to 3 compact 4x4 JPG contact sheets spanning the full video."""
    sheet_count = 1 if duration <= 600 else (2 if duration <= 2400 else 3)
    span = max(duration, 1.0) / sheet_count
    sheets: list[dict] = []
    for idx in range(sheet_count):
        start = round(idx * span, 2)
        end = round(min(duration, (idx + 1) * span), 2)
        seg_dur = max(1.0, end - start)
        fps_val = max(0.01, 16.0 / seg_dur)
        fname = f"contact_{idx + 1:02d}.jpg"
        out_jpg = out / fname
        subprocess.run(
            [
                ffmpeg,
                "-y",
                "-v",
                "quiet",
                "-ss",
                f"{start:.2f}",
                "-t",
                f"{seg_dur:.2f}",
                "-i",
                str(video),
                "-vf",
                f"fps={fps_val:.5f},scale=320:-1,tile=4x4",
                "-frames:v",
                "1",
                "-q:v",
                "4",
                str(out_jpg),
            ],
            check=False,
        )
        if out_jpg.exists():
            sheets.append({"file": fname, "start": start, "end": end})
    return sheets


def build_chapters(
    duration: float,
    cuts: list[float],
    segments: list[dict],
    sheets: list[dict],
) -> list[dict]:
    if duration <= 0:
        return []
    target_chapters = 1 if duration <= 90 else min(12, max(3, int(math.ceil(duration / 180.0))))
    step = duration / target_chapters
    chapters: list[dict] = []
    for i in range(target_chapters):
        c_start = round(i * step, 2)
        c_end = round(min(duration, (i + 1) * step), 2)
        c_cuts = [t for t in cuts if c_start <= t < c_end]
        c_segs = [s for s in segments if s["end"] > c_start and s["start"] < c_end]
        speech_sec = sum(max(0.0, min(s["end"], c_end) - max(s["start"], c_start)) for s in c_segs)
        preview = " ".join(s["text"] for s in c_segs)[:520]
        sheet_file = next(
            (sh["file"] for sh in sheets if sh["start"] <= (c_start + c_end) / 2 <= sh["end"] + 0.1),
            sheets[0]["file"] if sheets else None,
        )
        chapters.append(
            {
                "chapterId": i + 1,
                "start": c_start,
                "end": c_end,
                "sceneCount": len(c_cuts),
                "speechRatio": round(min(1.0, speech_sec / max(c_end - c_start, 0.1)), 2),
                "transcriptPreview": preview,
                "contactSheet": sheet_file,
            }
        )
    return chapters


def has_demucs_engine() -> str | None:
    if importlib.util.find_spec("demucs_mlx") is not None:
        return "demucs-mlx"
    if importlib.util.find_spec("demucs") is not None:
        return "demucs"
    return None


def separate_vocals_clip(ffmpeg: str, video: Path, out_wav: Path, start: float | None = None, end: float | None = None) -> dict:
    """Extract clean vocals-only WAV (removing copyrighted movie BGM) via demucs-mlx."""
    tmp_wav = out_wav.with_suffix(".tmp.wav")
    cmd = [ffmpeg, "-y", "-v", "quiet"]
    if start is not None and start > 0:
        cmd += ["-ss", f"{start:.3f}"]
    if end is not None and start is not None and end > start:
        cmd += ["-t", f"{end - start:.3f}"]
    cmd += ["-i", str(video), "-vn", "-ar", "44100", "-ac", "2", str(tmp_wav)]
    subprocess.run(cmd, check=True)
    try:
        try:
            import demucs_mlx  # type: ignore

            sep = demucs_mlx.Separator(model="htdemucs")
            _, stems = sep.separate_audio_file(str(tmp_wav))
            vocals = stems.get("vocals")
            if vocals is None:
                return {"available": False, "reason": "demucs-mlx không trả về stem vocals"}
            demucs_mlx.save_audio(vocals, str(out_wav), samplerate=sep.samplerate)
            return {"available": True, "engine": "demucs-mlx", "vocalsPath": out_wav.name}
        except ImportError:
            return {"available": False, "reason": "demucs-mlx chưa được cài"}
        except Exception as exc:
            return {"available": False, "reason": f"demucs-mlx lỗi: {str(exc)[-160:]}"}
    finally:
        tmp_wav.unlink(missing_ok=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--ffmpeg", required=True)
    ap.add_argument("--ffprobe", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--model", default="small")
    ap.add_argument("--lang", default="auto")
    ap.add_argument("--separate-full", action="store_true")
    ap.add_argument("--separate-clip", help="Optional start,end seconds to separate vocals for a single beat")
    ap.add_argument("--clip-out", help="Output WAV path when using --separate-clip")
    a = ap.parse_args()

    video, out = Path(a.video), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    # On-demand single-beat vocal isolation mode (fast for long movies!)
    if a.separate_clip and a.clip_out:
        s_str, e_str = a.separate_clip.split(",", 1)
        res = separate_vocals_clip(a.ffmpeg, video, Path(a.clip_out), float(s_str), float(e_str))
        print(json.dumps(res, ensure_ascii=False))
        return

    progress(6, "Đang đọc thông số video gốc…")
    width, height, duration, has_audio = probe_video(a.ffprobe, video)

    progress(14, "Đang phát hiện mốc chuyển cảnh (Scene Detection)…")
    cuts = detect_scene_cuts(a.ffmpeg, video, duration)

    progress(28, "Đang trích xuất ảnh đại diện theo chương (Contact Sheets)…")
    sheets = extract_contact_sheets(a.ffmpeg, video, out, duration)

    segments: list[dict] = []
    source_lang = a.lang if a.lang != "auto" else "unknown"
    lang_prob = 0.0

    if has_audio:
        progress(36, "Đang giải mã âm thanh…")
        audio = decode_audio(a.ffmpeg, video)
        if duration <= 0:
            duration = round(len(audio) / SR, 2)

        whisper_model_name = "base" if duration > 1500 and a.model == "small" else a.model
        progress(42, f"Đang bóc lời thoại toàn bộ video (faster-whisper {whisper_model_name})…")
        model = WhisperModel(whisper_model_name, device="cpu", compute_type="int8")
        seg_iter, info = model.transcribe(
            audio,
            language=None if a.lang == "auto" else a.lang,
            vad_filter=True,
            word_timestamps=False,
        )
        source_lang = info.language or source_lang
        lang_prob = round(float(info.language_probability or 0.0), 3)
        for idx, s in enumerate(seg_iter, start=1):
            txt = s.text.strip()
            if not txt:
                continue
            segments.append(
                {
                    "id": idx,
                    "start": round(float(s.start), 2),
                    "end": round(float(s.end), 2),
                    "text": txt,
                }
            )
            pct = 42 + min(42, int(42 * float(s.end) / max(duration, 1.0)))
            progress(pct, f"Đang bóc lời thoại ({int(s.end)}s / {int(duration)}s)…")

    demucs_engine = has_demucs_engine()
    separation: dict = {
        "available": demucs_engine is not None,
        "engine": demucs_engine,
        "mode": "on_demand_beats" if demucs_engine else "none",
    }
    if a.separate_full and has_audio and demucs_engine and duration <= 300:
        progress(88, f"Đang tách sẵn vocal gốc sạch bằng {demucs_engine}…")
        sep_res = separate_vocals_clip(a.ffmpeg, video, out / "vocals_only.wav")
        separation.update(sep_res)
        if sep_res.get("available"):
            separation["mode"] = "full_preseparated"

    progress(95, "Đang hợp nhất timeline_fusion.json…")
    chapters = build_chapters(duration, cuts, segments, sheets)

    fusion = {
        "id": a.id,
        "video": str(video.resolve()),
        "width": width,
        "height": height,
        "durationSec": duration,
        "hasAudio": has_audio,
        "sourceLang": source_lang,
        "langProbability": lang_prob,
        "sceneCutCount": len(cuts),
        "sceneCuts": cuts,
        "segmentCount": len(segments),
        "segments": segments,
        "contactSheets": sheets,
        "chapters": chapters,
        "separation": separation,
    }
    out_json = out / "timeline_fusion.json"
    out_json.write_text(json.dumps(fusion, ensure_ascii=False, indent=2), encoding="utf-8")
    progress(100, f"Xong! {len(cuts)} mốc cảnh, {len(segments)} câu thoại ({int(duration)}s).")
    print(json.dumps({"ok": True, "path": str(out_json), "durationSec": duration, "sceneCutCount": len(cuts), "segmentCount": len(segments)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
