"""Inspect a single viral video URL at 0 LLM tokens: yt-dlp + ffmpeg shot-cut + 4x4 grid + faster-whisper."""

import argparse
import json
import os
import re
import ssl
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import certifi
import numpy as np

os.environ.setdefault("SSL_CERT_FILE", certifi.where())
os.environ.setdefault("REQUESTS_CA_BUNDLE", certifi.where())

from faster_whisper import WhisperModel

MAX_ANALYZE_SEC = 120.0


def _emit_progress(pct: int, msg: str) -> None:
    """Emit structured stage progress on stderr while keeping stdout pure JSON."""
    sys.stderr.write(f"PROGRESS:{pct}:{msg}\n")
    sys.stderr.flush()


def _find_node_bins() -> tuple[str, str]:
    ffmpeg = subprocess.check_output(
        ["node", "-e", "import('ffmpeg-static').then(m => console.log(m.default))"],
        text=True,
    ).strip()
    ffprobe = subprocess.check_output(
        ["node", "-e", "import('ffprobe-static').then(m => console.log(m.path))"],
        text=True,
    ).strip()
    return ffmpeg, ffprobe


def _find_yt_dlp() -> str:
    local_bin = Path(".venv/bin/yt-dlp")
    return str(local_bin) if local_bin.exists() else "yt-dlp"


def _detect_cuts(ffmpeg: str, video_path: Path, max_sec: float = MAX_ANALYZE_SEC, threshold: float = 0.26) -> list[float]:
    proc = subprocess.run(
        [
            ffmpeg,
            "-t",
            f"{max_sec:.2f}",
            "-i",
            str(video_path),
            "-vf",
            f"fps=4,scale=240:-1,select='gt(scene,{threshold})',showinfo",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    )
    cuts: list[float] = []
    for line in proc.stderr.splitlines():
        if "pts_time:" in line:
            part = line.split("pts_time:")[1].split()[0]
            try:
                cuts.append(round(float(part), 2))
            except ValueError:
                pass
    return cuts


def _extract_grid_4x4(ffmpeg: str, video_path: Path, out_jpg: Path, analyze_sec: float) -> None:
    out_jpg.parent.mkdir(parents=True, exist_ok=True)
    fps_val = max(0.05, 16.0 / max(analyze_sec, 1.0))
    subprocess.run(
        [
            ffmpeg,
            "-y",
            "-t",
            f"{max(analyze_sec, 1.0):.2f}",
            "-i",
            str(video_path),
            "-vf",
            f"fps={fps_val:.4f},scale=320:-1,tile=4x4",
            "-frames:v",
            "1",
            "-q:v",
            "3",
            str(out_jpg),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=True,
    )


def _decode_audio(ffmpeg: str, video_path: Path, max_sec: float = MAX_ANALYZE_SEC) -> np.ndarray:
    raw = subprocess.check_output(
        [ffmpeg, "-v", "quiet", "-t", f"{max_sec:.2f}", "-i", str(video_path), "-vn", "-ar", "16000", "-ac", "1", "-f", "f32le", "-"],
    )
    return np.frombuffer(raw, dtype=np.float32)


def _is_tiktok_url(url: str) -> bool:
    return bool(re.search(r"https?://([^/]*\.)?(tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/", url, re.I))


def _needs_impersonate(url: str) -> bool:
    return bool(re.search(r"https?://([^/]*\.)?(bilibili\.com|b23\.tv|tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com|douyin\.com)/", url, re.I))


def _run_yt_dlp(yt_dlp: str, extra_args: list[str], url: str, env: dict[str, str], attempts: int = 3) -> subprocess.CompletedProcess:
    """Run yt-dlp with IPv4, retries, and Chrome TLS impersonation (prevents Bilibili Errno 54 resets)."""
    import time

    base_net = ["--retries", "4", "--fragment-retries", "4", "--retry-sleep", "2", "--force-ipv4", "--socket-timeout", "25"]
    use_imp = _needs_impersonate(url)
    last_proc = None
    for i in range(attempts):
        imp_args = ["--impersonate", "chrome"] if (use_imp or i > 0) else []
        cmd = [yt_dlp, "--no-warnings", "--no-playlist", *base_net, *imp_args, *extra_args, url]
        proc = subprocess.run(cmd, capture_output=True, text=True, env=env)
        last_proc = proc
        if proc.returncode == 0:
            return proc
        err = (proc.stderr or "").lower()
        # If impersonate target isn't supported in an alternate environment, retry without it
        if "impersonate" in err and imp_args:
            use_imp = False
            continue
        transient = any(k in err for k in ("connection reset", "errno 54", "transporterror", "timed out", "remotedisconnected", "eof occurred", "ssl"))
        if transient and i + 1 < attempts:
            time.sleep(1.5 * (i + 1))
            continue
        break
    return last_proc  # type: ignore[return-value]


def _fetch_tikwm(url: str, video_path: Path | None = None) -> dict:
    """Fallback via TikWM public API when yt-dlp hits TikTok 10231 / geo / anti-bot blocks."""
    ctx = ssl.create_default_context(cafile=certifi.where())
    api_url = f"https://www.tikwm.com/api/?url={urllib.parse.quote(url, safe='')}&hd=1"
    req = urllib.request.Request(
        api_url,
        headers={
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, context=ctx, timeout=20) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    if payload.get("code") != 0 or not payload.get("data"):
        raise RuntimeError(f"TikWM rejected ({payload.get('code')}): {payload.get('msg')}")
    data = payload["data"]

    if video_path is not None and not video_path.exists():
        raw_media = data.get("hdplay") or data.get("play") or data.get("wmplay")
        if not raw_media:
            raise RuntimeError("TikWM returned no video URL")
        media_url = f"https://www.tikwm.com{raw_media}" if str(raw_media).startswith("/") else str(raw_media)
        v_req = urllib.request.Request(
            media_url,
            headers={
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
                "Referer": "https://www.tiktok.com/",
            },
        )
        tmp_path = video_path.with_suffix(".mp4.part")
        with urllib.request.urlopen(v_req, context=ctx, timeout=120) as v_resp:
            raw_bytes = v_resp.read()
        if len(raw_bytes) < 1024:
            raise RuntimeError("TikWM downloaded file is empty or too small")
        tmp_path.write_bytes(raw_bytes)
        tmp_path.rename(video_path)

    author = data.get("author") or {}
    return {
        "title": data.get("title") or "",
        "description": data.get("title") or "",
        "uploader": author.get("unique_id") or author.get("nickname") or "",
        "duration": data.get("duration") or 0,
        "view_count": data.get("play_count") or 0,
        "like_count": data.get("digg_count") or 0,
        "comment_count": data.get("comment_count") or 0,
        "extractor_key": "TikTok",
    }


def inspect_video(url: str, out_dir: Path, model_size: str = "base") -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    _emit_progress(10, "Đang khởi tạo công cụ (yt-dlp & ffmpeg)…")
    ffmpeg, ffprobe = _find_node_bins()
    yt_dlp = _find_yt_dlp()
    env = os.environ.copy()
    env.setdefault("SSL_CERT_FILE", certifi.where())
    env.setdefault("REQUESTS_CA_BUNDLE", certifi.where())

    video_path = out_dir / "source.mp4"
    tikwm_used = False

    # 1. Fetch clean metadata JSON first
    _emit_progress(22, "Bước 1/5: Đang lấy thông tin video (yt-dlp)…")
    meta_proc = _run_yt_dlp(yt_dlp, ["--dump-single-json"], url, env)
    if meta_proc.returncode != 0:
        if _is_tiktok_url(url):
            _emit_progress(28, "yt-dlp bị TikTok chặn — đang tải qua TikWM fallback…")
            meta = _fetch_tikwm(url, video_path=video_path)
            tikwm_used = True
        else:
            raise RuntimeError(f"yt-dlp metadata failed: {meta_proc.stderr.strip()[:400]}")
    else:
        meta = json.loads(meta_proc.stdout)

    # 2. Download video (<=720p for fast local inspection)
    if not video_path.exists():
        _emit_progress(42, "Bước 2/5: Đang tải video 720p (yt-dlp)…")
        dl_proc = _run_yt_dlp(
            yt_dlp,
            [
                "-f",
                "bestvideo[height<=480][vcodec^=avc]+bestaudio[ext=m4a]/bestvideo[height<=720][vcodec^=avc]+bestaudio/best[height<=720][ext=mp4]/best[ext=mp4]/best",
                "--merge-output-format",
                "mp4",
                "--ffmpeg-location",
                str(Path(ffmpeg).parent),
                "-o",
                str(video_path),
            ],
            url,
            env,
        )
        if dl_proc.returncode != 0 or not video_path.exists():
            if _is_tiktok_url(url):
                _emit_progress(46, "yt-dlp bị TikTok chặn — đang tải qua TikWM fallback…")
                meta = _fetch_tikwm(url, video_path=video_path)
                tikwm_used = True
            else:
                raise RuntimeError(f"yt-dlp download failed: {dl_proc.stderr.strip()[:400]}")
    else:
        _emit_progress(42, "Bước 2/5: Video đã có sẵn trong cache…" if not tikwm_used else "Bước 2/5: Đã tải xong video TikTok qua TikWM…")

    # 3. Probe duration & dimensions
    probe_raw = subprocess.check_output(
        [ffprobe, "-v", "quiet", "-print_format", "json", "-show_streams", "-show_format", str(video_path)],
        text=True,
    )
    probe = json.loads(probe_raw)
    v_stream = next((s for s in probe.get("streams", []) if s.get("codec_type") == "video"), {})
    duration_sec = round(float(probe.get("format", {}).get("duration") or v_stream.get("duration") or meta.get("duration") or 0), 2)
    analyze_sec = min(duration_sec if duration_sec > 0 else MAX_ANALYZE_SEC, MAX_ANALYZE_SEC)
    width = int(v_stream.get("width") or 0)
    height = int(v_stream.get("height") or 0)

    # 4. Shot cuts & single 4x4 contact sheet (ultra-low vision token footprint)
    _emit_progress(62, "Bước 3/5: Đang đếm cú cắt cảnh & xuất lưới 4x4 (ffmpeg)…")
    cuts = _detect_cuts(ffmpeg, video_path, max_sec=analyze_sec)
    total_shots = len(cuts) + 1
    avg_shot_sec = round(analyze_sec / max(total_shots, 1), 2)
    grid_path = out_dir / "frames_4x4.jpg"
    _extract_grid_4x4(ffmpeg, video_path, grid_path, analyze_sec)

    # 5. Transcribe locally with faster-whisper
    _emit_progress(80, "Bước 4/5: Đang bóc tách lời thoại (faster-whisper)…")
    audio_arr = _decode_audio(ffmpeg, video_path, max_sec=analyze_sec)
    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    segments_iter, info = model.transcribe(audio_arr, word_timestamps=False)
    segments = []
    full_parts = []
    word_count = 0
    for seg in segments_iter:
        txt = seg.text.strip()
        if not txt:
            continue
        full_parts.append(txt)
        word_count += len(txt.split())
        segments.append({"start": round(seg.start, 2), "end": round(seg.end, 2), "text": txt})

    full_text = " ".join(full_parts).strip()
    wps = round(word_count / max(analyze_sec, 1.0), 2)

    payload = {
        "url": url,
        "platform": meta.get("extractor_key") or meta.get("extractor") or "video",
        "videoId": meta.get("id") or "",
        "title": meta.get("title") or "",
        "description": (meta.get("description") or "")[:400],
        "author": meta.get("channel") or meta.get("uploader") or "",
        "authorUrl": meta.get("channel_url") or meta.get("uploader_url") or "",
        "thumbnail": meta.get("thumbnail") or "",
        "viewCount": int(meta.get("view_count") or 0),
        "likeCount": int(meta.get("like_count") or 0),
        "commentCount": int(meta.get("comment_count") or 0),
        "uploadDate": meta.get("upload_date") or "",
        "width": width,
        "height": height,
        "durationSec": duration_sec,
        "analyzedDurationSec": round(analyze_sec, 2),
        "totalShots": total_shots,
        "avgShotSec": avg_shot_sec,
        "cutTimestamps": cuts,
        "language": info.language,
        "wordCount": word_count,
        "wordsPerSec": wps,
        "fullText": full_text,
        "segments": segments,
        "gridImage": "frames_4x4.jpg",
    }

    _emit_progress(96, "Bước 5/5: Đang lưu inspection.json & summary.md…")
    (out_dir / "inspection.json").write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    summary_md = (
        f"# Video Inspection: {payload['title']}\n"
        f"- URL: {url}\n"
        f"- Author: {payload['author']} | Views: {payload['viewCount']:,} | Likes: {payload['likeCount']:,}\n"
        f"- Video: {width}x{height} | Duration: {duration_sec}s | Shots: {total_shots} (avg {avg_shot_sec}s/shot)\n"
        f"- Speech ({info.language}): {word_count} words ({wps} w/s)\n"
        f"- Grid Image: {grid_path}\n\n"
        f"## Transcript\n{full_text}\n"
    )
    (out_dir / "summary.md").write_text(summary_md, encoding="utf-8")
    print(json.dumps({"ok": True, "outDir": str(out_dir), "durationSec": duration_sec, "totalShots": total_shots, "wordCount": word_count}))
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Inspect a single viral video locally (0 LLM tokens).")
    parser.add_argument("--url", required=True, help="Video URL")
    parser.add_argument("--out", required=True, help="Output directory")
    parser.add_argument("--model", default="base", help="faster-whisper model (tiny/base/small)")
    args = parser.parse_args()
    inspect_video(args.url, Path(args.out), args.model)


if __name__ == "__main__":
    main()
