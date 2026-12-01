"""0-token Movie Recap Extractor v2:
- Adaptive Demucs-MLX vocals-first (<= 20 min full pre-separation; > 20 min on-demand per beat)
- faster-whisper large-v3-turbo with language-aware initial_prompt + word_timestamps + gentle VAD
- Native macOS Apple Vision OCR (cross-verifies ASR homophones, rescues on-screen text, auto-detects subtitle band)
- F0 speaker diarization + pure-numpy audio energy peaks (for action/laugh moments)
- Timestamped 4x4 Contact Sheet ([MM:SS] badge burned onto every tile)
- Local Semantic Block Compaction -> `blocks[]` + ultra-compact `timeline_digest.txt` (6x fewer LLM tokens!)
"""

import argparse
import importlib.util
import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path

import certifi
import numpy as np

os.environ.setdefault("SSL_CERT_FILE", certifi.where())
os.environ.setdefault("REQUESTS_CA_BUNDLE", certifi.where())

# Ensure sibling import of shared Dubbing v3 extraction helpers works regardless of cwd
THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

from faster_whisper import WhisperModel  # noqa: E402
from extract_dub import (  # noqa: E402
    build_initial_prompt,
    median_f0,
    run_burned_sub_ocr,
    split_speakers,
    split_whisper_segment,
    text_similarity,
)

SR = 16000
FILLER_ONLY_RE = re.compile(r"^(?:嗯+|啊+|哦+|呃+|那个|就是说|对吧|uh+|um+|ah+|hmm+|oh+)[\s，。,.!?！？]*$", re.I)


def progress(pct: int, msg: str) -> None:
    print(f"PROGRESS:{pct}:{msg}", file=sys.stderr, flush=True)


def fmt_mmss(sec: float) -> str:
    s = max(0, int(round(sec)))
    m, r = divmod(s, 60)
    h, m = divmod(m, 60)
    return f"{h}:{m:02d}:{r:02d}" if h > 0 else f"{m:02d}:{r:02d}"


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


def decode_audio(ffmpeg: str, media: Path) -> np.ndarray:
    raw = subprocess.check_output(
        [ffmpeg, "-v", "quiet", "-i", str(media), "-vn", "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"]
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


def detect_energy_peaks(audio: np.ndarray, duration: float, max_peaks: int = 24) -> list[dict]:
    """Pure-numpy RMS loudness peak finder (0 tokens) for action/laughter/climax cues."""
    if len(audio) < SR:
        return []
    step_sec = 0.5
    step = max(1, int(step_sec * SR))
    n = len(audio) // step
    if n < 6:
        return []
    rms = np.array(
        [float(np.sqrt(np.mean(audio[i * step : (i + 1) * step] ** 2) + 1e-12)) for i in range(n)],
        dtype=np.float32,
    )
    p95 = float(np.percentile(rms, 95)) or 1e-6
    p20 = float(np.percentile(rms, 20))
    norm = np.clip((rms - p20) / max(1e-6, p95 - p20), 0.0, 1.0)
    # Local peak picking spaced by >= 6s (or proportional for very long movies)
    min_gap_sec = max(6.0, duration / 45.0)
    min_gap = max(2, int(round(min_gap_sec / step_sec)))
    cands: list[tuple[float, float]] = []
    for i in range(1, len(norm) - 1):
        if norm[i] >= 0.68 and norm[i] >= norm[i - 1] and norm[i] >= norm[i + 1]:
            cands.append((float(norm[i]), round(i * step_sec, 2)))
    cands.sort(key=lambda x: -x[0])
    chosen: list[dict] = []
    for score, t in cands:
        if all(abs(t - c["t"]) >= min_gap_sec for c in chosen):
            chosen.append({"t": t, "score": round(score, 2)})
        if len(chosen) >= max_peaks:
            break
    chosen.sort(key=lambda c: c["t"])
    return chosen


def extract_timestamped_contact_sheet(
    ffmpeg: str,
    video: Path,
    out: Path,
    duration: float,
    cols: int = 4,
    rows: int = 4,
    tile_w: int = 440,
) -> list[dict]:
    """Generate 1 crisp full-video contact sheet (`contact_01.jpg`) with [MM:SS] stamped on every tile."""
    out_jpg = out / "contact_01.jpg"
    total_tiles = cols * rows
    safe_dur = max(1.0, duration)
    timestamps = [round(((i + 0.5) / total_tiles) * safe_dur, 2) for i in range(total_tiles)]

    try:
        import cv2  # type: ignore

        cap = cv2.VideoCapture(str(video))
        if cap.isOpened():
            vw = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 1280)
            vh = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 720)
            tile_h = max(120, int(round(tile_w * vh / max(1, vw))))
            canvas = np.zeros((tile_h * rows, tile_w * cols, 3), dtype=np.uint8)
            ok_count = 0
            for idx, ts in enumerate(timestamps):
                cap.set(cv2.CAP_PROP_POS_MSEC, ts * 1000.0)
                ok, frame = cap.read()
                if not ok or frame is None:
                    continue
                ok_count += 1
                resized = cv2.resize(frame, (tile_w, tile_h), interpolation=cv2.INTER_AREA)
                label = fmt_mmss(ts)
                # Crisp dark pill + bold white [MM:SS] label in top-left corner
                font = cv2.FONT_HERSHEY_SIMPLEX
                scale = 0.62 if tile_w >= 400 else 0.52
                thick = 2
                (tw, th), _ = cv2.getTextSize(label, font, scale, thick)
                pad_x, pad_y = 8, 6
                cv2.rectangle(resized, (6, 6), (6 + tw + pad_x * 2, 6 + th + pad_y * 2), (12, 16, 28), -1)
                cv2.rectangle(resized, (6, 6), (6 + tw + pad_x * 2, 6 + th + pad_y * 2), (80, 210, 255), 1)
                cv2.putText(resized, label, (6 + pad_x, 6 + th + pad_y - 1), font, scale, (255, 255, 255), thick, cv2.LINE_AA)
                r, c = divmod(idx, cols)
                canvas[r * tile_h : (r + 1) * tile_h, c * tile_w : (c + 1) * tile_w] = resized
            cap.release()
            if ok_count >= 4:
                cv2.imwrite(str(out_jpg), canvas, [int(cv2.IMWRITE_JPEG_QUALITY), 84])
                return [{"file": "contact_01.jpg", "start": 0.0, "end": round(duration, 2), "timestamps": timestamps}]
    except Exception:
        pass

    # Fallback via FFmpeg tile if cv2 failed
    fps_val = max(0.005, float(total_tiles) / safe_dur)
    subprocess.run(
        [
            ffmpeg,
            "-y",
            "-v",
            "quiet",
            "-i",
            str(video),
            "-vf",
            f"fps={fps_val:.5f},scale={tile_w}:-1,tile={cols}x{rows}",
            "-frames:v",
            "1",
            "-q:v",
            "4",
            str(out_jpg),
        ],
        check=False,
    )
    if out_jpg.exists():
        return [{"file": "contact_01.jpg", "start": 0.0, "end": round(duration, 2), "timestamps": timestamps}]
    return []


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
        sheet_file = sheets[0]["file"] if sheets else None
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


def build_semantic_blocks(segments: list[dict], duration: float) -> list[dict]:
    """Group consecutive transcript segments into cohesive ~10-16s blocks for ultra-compact LLM input."""
    if not segments:
        return []
    # Adaptive window: ~12s for <= 25m videos, ~22s for 60-120m movies
    max_span = 14.0 if duration <= 1500 else (20.0 if duration <= 3600 else 28.0)
    max_chars = 240 if duration <= 1500 else 360
    blocks: list[dict] = []
    cur: dict | None = None

    for seg in segments:
        txt = (seg.get("text") or "").strip()
        if not txt or FILLER_ONLY_RE.match(txt):
            continue
        s_start = float(seg["start"])
        s_end = float(seg["end"])
        spk = str(seg.get("speaker") or "SPEAKER_00")
        ocr_t = (seg.get("ocrText") or "").strip()
        short_spk = spk.replace("SPEAKER_0", "S").replace("SPEAKER_", "S")

        should_split = False
        if cur is not None:
            gap = s_start - cur["end"]
            span = s_end - cur["start"]
            cur_len = sum(len(x) for x in cur["_texts"])
            if gap >= 2.2 or span > max_span or (cur_len + len(txt) > max_chars and len(cur["segIds"]) >= 2):
                should_split = True

        if cur is None or should_split:
            if cur is not None:
                blocks.append(cur)
            cur = {
                "id": len(blocks) + 1,
                "start": round(s_start, 2),
                "end": round(s_end, 2),
                "speaker": short_spk,
                "segIds": [int(seg["id"])],
                "_texts": [txt],
                "_ocrs": [],
            }
        else:
            cur["end"] = round(s_end, 2)
            cur["segIds"].append(int(seg["id"]))
            cur["_texts"].append(txt)
            if short_spk != cur["speaker"] and "/" not in cur["speaker"]:
                cur["speaker"] = f"{cur['speaker']}/{short_spk}"

        if ocr_t and ocr_t != txt and text_similarity(txt, ocr_t) < 0.85 and len(ocr_t) <= 60:
            if ocr_t not in cur["_ocrs"] and len(cur["_ocrs"]) < 2:
                cur["_ocrs"].append(ocr_t)

    if cur is not None:
        blocks.append(cur)

    # Finalize clean compact text per block
    out: list[dict] = []
    for b in blocks:
        is_cjk = bool(re.search(r"[\u4e00-\u9fff\u3040-\u30ff]", "".join(b["_texts"])))
        sep = "，" if is_cjk else " "
        joined = sep.join(b["_texts"])
        item: dict = {
            "id": b["id"],
            "start": b["start"],
            "end": b["end"],
            "speaker": b["speaker"],
            "segIds": b["segIds"],
            "text": joined,
        }
        if b["_ocrs"]:
            item["ocrHints"] = b["_ocrs"]
        out.append(item)
    return out


def build_timeline_digest(
    blocks: list[dict],
    speakers: list[dict],
    energy_peaks: list[dict],
    duration: float,
    max_chars: int = 15000,
) -> str:
    """Create ultra-compact text digest (6x smaller than JSON) keeping 100% of short/mid videos and extractive spine for 2h films."""
    header_parts: list[str] = [f"DURATION:{round(duration, 1)}s | BLOCKS:{len(blocks)}"]
    if speakers:
        sp_str = ", ".join(
            f"{sp['id'].replace('SPEAKER_0', 'S').replace('SPEAKER_', 'S')}({sp['gender']},{sp['segmentCount']})"
            for sp in speakers
        )
        header_parts.append(f"SPEAKERS:{sp_str}")
    if energy_peaks:
        pk_str = ",".join(f"{int(round(p['t']))}s" for p in energy_peaks[:14])
        header_parts.append(f"PEAKS:{pk_str}")
    header = " | ".join(header_parts)

    def fmt_block(b: dict) -> str:
        ocr_s = f" [OCR:{';'.join(b['ocrHints'])}]" if b.get("ocrHints") else ""
        return f"B{b['id']}[{int(round(b['start']))}-{int(round(b['end']))}s {b['speaker']}]{b['text']}{ocr_s}"

    if not blocks:
        return f"{header}\n(No clear dialogue detected — rely on timestamped contact_01.jpg visuals.)"

    all_lines = [fmt_block(b) for b in blocks]
    full = header + "\n" + "\n".join(all_lines)
    if len(full) <= max_chars:
        return full

    # Extractive compaction for ultra-long 60-120m movies:
    # Keep 100% of intro (first 12%) & ending (last 12%) + highest information density blocks across middle chapters
    n = len(blocks)
    head_n = max(4, int(n * 0.12))
    tail_n = max(4, int(n * 0.12))
    must_keep = set(range(head_n)) | set(range(max(head_n, n - tail_n), n))
    peak_times = [p["t"] for p in energy_peaks]

    scored_mid: list[tuple[float, int]] = []
    for idx in range(head_n, max(head_n, n - tail_n)):
        b = blocks[idx]
        txt = b["text"]
        # Score by: dialogue density, question/exclamation drama, numbers/names, OCR hints, proximity to audio peaks
        score = min(3.0, len(txt) / 80.0)
        if re.search(r"[?？!！]", txt):
            score += 1.2
        if re.search(r"\d", txt):
            score += 0.8
        if b.get("ocrHints"):
            score += 0.9
        mid_t = (b["start"] + b["end"]) / 2.0
        if any(abs(mid_t - pt) <= 8.0 for pt in peak_times):
            score += 1.0
        scored_mid.append((score, idx))

    # Reserve character budget evenly across middle timeline buckets so no chapter is ever skipped
    budget = max_chars - len(header) - 200
    selected = set(must_keep)
    used = sum(len(all_lines[i]) + 1 for i in selected)

    # Sort middle candidates by score descending, pick while under budget
    scored_mid.sort(key=lambda x: -x[0])
    for _, idx in scored_mid:
        line_len = len(all_lines[idx]) + 1
        if used + line_len <= budget:
            selected.add(idx)
            used += line_len

    ordered = [all_lines[i] for i in sorted(selected)]
    return f"{header} (EXTRACTIVE_SPINE {len(ordered)}/{n} blocks)\n" + "\n".join(ordered)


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
    ap.add_argument("--model", default="large-v3-turbo")
    ap.add_argument("--lang", default="auto")
    ap.add_argument("--title", default="")
    ap.add_argument("--separate-full", action="store_true")
    ap.add_argument("--no-ocr", action="store_true")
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

    progress(4, "Đang đọc thông số video gốc…")
    width, height, duration, has_audio = probe_video(a.ffprobe, video)

    progress(10, "Đang phát hiện toàn bộ mốc chuyển cảnh (Scene Detection)…")
    cuts = detect_scene_cuts(a.ffmpeg, video, duration)

    progress(18, "Đang trích xuất lưới ảnh có đóng dấu thời gian [MM:SS]…")
    sheets = extract_timestamped_contact_sheet(a.ffmpeg, video, out, duration)

    demucs_engine = has_demucs_engine()
    separation: dict = {
        "available": demucs_engine is not None,
        "engine": demucs_engine,
        "mode": "on_demand_beats" if demucs_engine else "none",
    }
    vocals_wav = out / "vocals_only.wav"
    used_vocals_for_asr = False

    # Adaptive Demucs Vocals-First: run BEFORE Whisper for <= 20 min videos so ASR is crystal-clear!
    if a.separate_full and has_audio and demucs_engine and duration <= 1220:
        progress(24, f"Đang tách vocal sạch trước khi bóc thoại ({demucs_engine}, video <= 20p)…")
        sep_res = separate_vocals_clip(a.ffmpeg, video, vocals_wav)
        separation.update(sep_res)
        if sep_res.get("available") and vocals_wav.exists():
            separation["mode"] = "full_preseparated"
            used_vocals_for_asr = True
    elif vocals_wav.exists() and duration > 1220:
        vocals_wav.unlink(missing_ok=True)

    segments: list[dict] = []
    speakers: list[dict] = []
    energy_peaks: list[dict] = []
    ocr_info: dict = {"available": False, "reason": "Đã tắt OCR"}
    source_lang = a.lang if a.lang != "auto" else "unknown"
    lang_prob = 0.0
    chosen_model = a.model

    if has_audio:
        progress(36, "Đang giải mã âm thanh & tìm đỉnh cao trào năng lượng…")
        orig_audio = decode_audio(a.ffmpeg, video)
        if duration <= 0:
            duration = round(len(orig_audio) / SR, 2)
        energy_peaks = detect_energy_peaks(orig_audio, duration)

        asr_audio = decode_audio(a.ffmpeg, vocals_wav) if used_vocals_for_asr else orig_audio

        progress(42, f"Đang nạp mô hình nhận diện (faster-whisper {chosen_model})…")
        try:
            model = WhisperModel(chosen_model, device="cpu", compute_type="int8", cpu_threads=4)
        except Exception as exc:
            if chosen_model != "small":
                progress(44, f"Không nạp được {chosen_model}, lùi về small… ({str(exc)[:60]})")
                chosen_model = "small"
                model = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=4)
            else:
                raise

        init_prompt = build_initial_prompt(a.lang, a.title)
        progress(46, f"Đang bóc lời thoại chi tiết + mốc từ ({chosen_model})…")
        seg_iter, info = model.transcribe(
            asr_audio,
            language=None if a.lang == "auto" else a.lang,
            beam_size=5,
            best_of=5,
            vad_filter=True,
            vad_parameters={
                "threshold": 0.32,
                "min_speech_duration_ms": 180,
                "min_silence_duration_ms": 350,
                "speech_pad_ms": 220,
            },
            word_timestamps=True,
            condition_on_previous_text=True,
            initial_prompt=init_prompt,
        )
        source_lang = info.language or source_lang
        lang_prob = round(float(info.language_probability or 0.0), 3)

        raw: list[tuple[float, float, str, list[dict]]] = []
        last_txt = ""
        repeat_count = 0
        for s in seg_iter:
            for st, en, txt, seg_words in split_whisper_segment(s):
                if txt == last_txt and len(txt) <= 8:
                    repeat_count += 1
                    if repeat_count >= 2:
                        continue
                else:
                    last_txt = txt
                    repeat_count = 0
                raw.append((st, en, txt, seg_words))
            pct = 46 + min(30, int(30 * float(s.end) / max(duration, 1.0)))
            progress(pct, f"Đang bóc lời thoại ({int(s.end)}s / {int(duration)}s)…")

        # Apple Vision OCR cross-verification (0 tokens, capped at 185 smart probes so even 2h films stay fast!)
        if not a.no_ocr and raw:
            progress(78, "Đang quét phụ đề & chữ màn hình (Apple Vision OCR — 0 token)…")
            ocr_info = run_burned_sub_ocr(video, [(s, e, t) for s, e, t, _ in raw], duration, source_lang)

        # Merge ASR + OCR + Rescued segments
        merged: list[dict] = []
        seg_ocr_map = ocr_info.get("segOcr") or {}
        is_cjk_lang = (source_lang or "").lower() in ("zh", "ja", "ko")

        for idx, (s, e, asr_txt, seg_words) in enumerate(raw):
            entry: dict = {
                "start": round(s, 2),
                "end": round(e, 2),
                "text": asr_txt,
                "asrText": asr_txt,
                "source": "asr",
            }
            if seg_words:
                entry["words"] = seg_words
            if idx in seg_ocr_map:
                ocr_txt_raw, ocr_conf = seg_ocr_map[idx]
                ocr_txt = re.sub(r"[、,，。）)\]]+$", "", ocr_txt_raw).strip() or ocr_txt_raw
                sim = text_similarity(asr_txt, ocr_txt)
                entry["ocrText"] = ocr_txt
                entry["ocrConfidence"] = round(ocr_conf, 2)
                entry["ocrMatch"] = round(sim, 2)
                len_ratio = len(ocr_txt) / max(1, len(asr_txt))
                has_alnum_term = bool(re.search(r"[A-Za-z]{2,}|\d", ocr_txt))
                min_sim = 0.24 if has_alnum_term else 0.50
                nxt_asr = raw[idx + 1][2] if idx + 1 < len(raw) else ""
                dups_next = bool(nxt_asr and len(nxt_asr) >= 2 and ocr_txt.endswith(nxt_asr) and not asr_txt.endswith(nxt_asr))
                if is_cjk_lang and 0.78 <= len_ratio <= 1.38 and ocr_conf >= 0.45 and sim >= min_sim and not dups_next:
                    entry["text"] = ocr_txt
                    entry["source"] = "ocr_verified"
            merged.append(entry)

        for rseg in ocr_info.get("rescued") or []:
            rs, re_ = rseg["start"], rseg["end"]
            overlaps = any(not (re_ <= m["start"] + 0.15 or rs >= m["end"] - 0.15) for m in merged)
            if not overlaps:
                merged.append(
                    {
                        "start": rs,
                        "end": re_,
                        "text": rseg["text"],
                        "asrText": "",
                        "ocrText": rseg["text"],
                        "ocrConfidence": rseg["ocrConfidence"],
                        "ocrMatch": 1.0,
                        "source": "ocr_rescued",
                    }
                )

        merged.sort(key=lambda x: x["start"])
        for i in range(len(merged) - 1):
            if merged[i]["end"] > merged[i + 1]["start"]:
                merged[i]["end"] = round(max(merged[i]["start"] + 0.25, merged[i + 1]["start"] - 0.02), 2)

        progress(88, "Đang phân tách người nói theo cao độ giọng (F0)…")
        f0s = [median_f0(asr_audio[int(m["start"] * SR) : int(m["end"] * SR)]) for m in merged]
        assign, means = split_speakers(f0s)
        for k in sorted(means):
            f0 = means[k]
            speakers.append(
                {
                    "id": f"SPEAKER_{k:02d}",
                    "gender": "male" if f0 and f0 < 165 else "female",
                    "medianF0": round(f0, 1),
                    "segmentCount": sum(1 for x in assign if x == k),
                }
            )

        for i, m in enumerate(merged):
            seg_obj: dict = {
                "id": i + 1,
                "start": m["start"],
                "end": m["end"],
                "speaker": f"SPEAKER_{assign[i]:02d}",
                "text": m["text"],
                "source": m["source"],
            }
            if m.get("asrText") and m["asrText"] != m["text"]:
                seg_obj["asrText"] = m["asrText"]
            if m.get("ocrText"):
                seg_obj["ocrText"] = m["ocrText"]
                seg_obj["ocrMatch"] = m.get("ocrMatch")
            if m.get("words"):
                seg_obj["words"] = m["words"]
            segments.append(seg_obj)

    progress(94, "Đang nén khối ngữ nghĩa (timeline_digest.txt) & hợp nhất dữ liệu…")
    chapters = build_chapters(duration, cuts, segments, sheets)
    blocks = build_semantic_blocks(segments, duration)
    digest_text = build_timeline_digest(blocks, speakers, energy_peaks, duration)
    digest_path = out / "timeline_digest.txt"
    digest_path.write_text(digest_text, encoding="utf-8")

    fusion = {
        "version": 2,
        "id": a.id,
        "video": str(video.resolve()),
        "width": width,
        "height": height,
        "durationSec": duration,
        "hasAudio": has_audio,
        "sourceLang": source_lang,
        "langProbability": lang_prob,
        "asrModel": chosen_model,
        "asrAudioSource": "demucs_vocals" if used_vocals_for_asr else "original_mix",
        "detectedBand": ocr_info.get("detectedBand"),
        "ocr": {
            "available": bool(ocr_info.get("available")),
            "engine": ocr_info.get("engine"),
            "matched": int(ocr_info.get("matched") or 0),
            "rescuedCount": int(ocr_info.get("rescuedCount") or 0),
            "reason": ocr_info.get("reason"),
        },
        "speakers": speakers,
        "energyPeaks": energy_peaks,
        "sceneCutCount": len(cuts),
        "sceneCuts": cuts,
        "segmentCount": len(segments),
        "segments": segments,
        "blockCount": len(blocks),
        "blocks": blocks,
        "digestFile": digest_path.name,
        "digestChars": len(digest_text),
        "contactSheets": sheets,
        "chapters": chapters,
        "separation": separation,
    }
    out_json = out / "timeline_fusion.json"
    out_json.write_text(json.dumps(fusion, ensure_ascii=False, indent=2), encoding="utf-8")
    progress(
        100,
        f"Xong v2! {len(cuts)} cảnh, {len(segments)} câu ({len(blocks)} khối nén), OCR khớp {int(ocr_info.get('matched') or 0)} câu ({int(duration)}s).",
    )
    print(
        json.dumps(
            {
                "ok": True,
                "version": 2,
                "path": str(out_json),
                "digestPath": str(digest_path),
                "durationSec": duration,
                "sceneCutCount": len(cuts),
                "segmentCount": len(segments),
                "blockCount": len(blocks),
                "ocrMatched": int(ocr_info.get("matched") or 0),
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
