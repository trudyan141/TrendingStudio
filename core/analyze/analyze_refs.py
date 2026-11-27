"""Transcribe reference videos with faster-whisper and extract FFmpeg contact sheets."""

import argparse
import json
import os
import subprocess
from pathlib import Path

import certifi
import numpy as np

os.environ.setdefault("SSL_CERT_FILE", certifi.where())
os.environ.setdefault("REQUESTS_CA_BUNDLE", certifi.where())

from faster_whisper import WhisperModel


def decode_audio_ffmpeg(ffmpeg: str, video_path: Path) -> np.ndarray:
    """Decode video audio to 16kHz mono float32 numpy array via ffmpeg-static (avoids PyAV incompatibility)."""
    raw = subprocess.check_output(
        [ffmpeg, "-v", "quiet", "-i", str(video_path), "-ar", "16000", "-ac", "1", "-f", "f32le", "-"],
    )
    return np.frombuffer(raw, dtype=np.float32)


def find_ffmpeg_bins() -> tuple[str, str]:
    """Locate ffmpeg-static and ffprobe-static binaries inside node_modules."""
    ffmpeg = subprocess.check_output(
        ["node", "-e", "import('ffmpeg-static').then(m => console.log(m.default))"],
        text=True,
    ).strip()
    ffprobe = subprocess.check_output(
        ["node", "-e", "import('ffprobe-static').then(m => console.log(m.path))"],
        text=True,
    ).strip()
    return ffmpeg, ffprobe


def probe_video(ffprobe: str, video_path: Path) -> dict:
    """Return width, height, duration, and fps for a video file."""
    raw = subprocess.check_output(
        [ffprobe, "-v", "quiet", "-print_format", "json", "-show_streams", "-show_format", str(video_path)],
        text=True,
    )
    info = json.loads(raw)
    v_stream = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), {})
    dur = float(info.get("format", {}).get("duration") or v_stream.get("duration") or 0.0)
    return {
        "width": int(v_stream.get("width") or 0),
        "height": int(v_stream.get("height") or 0),
        "duration_sec": round(dur, 2),
        "r_frame_rate": v_stream.get("r_frame_rate", ""),
    }


def extract_contact_sheet(ffmpeg: str, video_path: Path, out_jpg: Path, duration_sec: float) -> None:
    """Extract a 4x2 contact sheet (8 evenly spaced frames) from the video."""
    out_jpg.parent.mkdir(parents=True, exist_ok=True)
    fps_val = max(0.05, 8.0 / max(duration_sec, 1.0))
    cmd = [
        ffmpeg,
        "-y",
        "-i",
        str(video_path),
        "-vf",
        f"fps={fps_val:.4f},scale=360:-1,tile=4x2",
        "-frames:v",
        "1",
        "-q:v",
        "3",
        str(out_jpg),
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)


def analyze_channel(ref_dir: Path, model_size: str = "base") -> None:
    """Run transcription, probing, and frame grid extraction on all MP4s in ref_dir/videos."""
    ffmpeg, ffprobe = find_ffmpeg_bins()
    videos = sorted((ref_dir / "videos").glob("*.mp4"))
    if not videos:
        raise FileNotFoundError(f"No MP4 files found in {ref_dir / 'videos'}")

    transcripts_dir = ref_dir / "transcripts"
    frames_dir = ref_dir / "frames"
    transcripts_dir.mkdir(parents=True, exist_ok=True)
    frames_dir.mkdir(parents=True, exist_ok=True)

    print(f"Loading faster-whisper '{model_size}' model on CPU...", flush=True)
    model = WhisperModel(model_size, device="cpu", compute_type="int8")

    summary_rows: list[dict] = []
    md_lines = [f"# Transcript & Technical Summary ({ref_dir.name})\n"]

    for vid_path in videos:
        stem = vid_path.stem
        meta = probe_video(ffprobe, vid_path)
        grid_path = frames_dir / f"{stem}_grid.jpg"
        extract_contact_sheet(ffmpeg, vid_path, grid_path, meta["duration_sec"])

        audio_arr = decode_audio_ffmpeg(ffmpeg, vid_path)
        segments_iter, info = model.transcribe(audio_arr, word_timestamps=True)
        segments = []
        full_text_parts = []
        word_count = 0
        for seg in segments_iter:
            txt = seg.text.strip()
            full_text_parts.append(txt)
            words = [
                {"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)}
                for w in (seg.words or [])
            ]
            word_count += len(words)
            segments.append(
                {
                    "start": round(seg.start, 2),
                    "end": round(seg.end, 2),
                    "text": txt,
                    "words": words,
                }
            )

        full_text = " ".join(full_text_parts).strip()
        wps = round(word_count / max(meta["duration_sec"], 1.0), 2)
        payload = {
            "file": vid_path.name,
            "language": info.language,
            **meta,
            "word_count": word_count,
            "words_per_sec": wps,
            "full_text": full_text,
            "segments": segments,
        }
        (transcripts_dir / f"{stem}.json").write_text(json.dumps(payload, indent=2, ensure_ascii=False))
        summary_rows.append(
            {
                "file": vid_path.name,
                **meta,
                "word_count": word_count,
                "words_per_sec": wps,
                "grid": f"frames/{stem}_grid.jpg",
            }
        )
        md_lines.append(f"## {stem} ({meta['width']}x{meta['height']}, {meta['duration_sec']}s, {word_count} words, {wps} w/s)")
        md_lines.append(f"{full_text}\n")
        print(f"Analyzed {stem}: {meta['duration_sec']}s | {word_count} words ({wps} w/s)", flush=True)

    (ref_dir / "analysis_summary.json").write_text(json.dumps(summary_rows, indent=2, ensure_ascii=False))
    (ref_dir / "transcripts_summary.md").write_text("\n".join(md_lines))
    print(f"Completed analysis for {len(videos)} videos.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze reference videos.")
    parser.add_argument("--dir", required=True, help="Reference directory under workspace/references/")
    parser.add_argument("--model", default="base", help="faster-whisper model size (tiny/base/small)")
    args = parser.parse_args()
    analyze_channel(Path(args.dir), args.model)


if __name__ == "__main__":
    main()
