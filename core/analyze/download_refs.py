"""Download vertical reference Shorts from a YouTube/TikTok channel via yt-dlp."""

import argparse
import json
import os
import subprocess
from pathlib import Path

import certifi


def _build_env() -> dict[str, str]:
    """Ensure macOS Python framework SSL certificates resolve via certifi."""
    env = os.environ.copy()
    ca_path = certifi.where()
    env.setdefault("SSL_CERT_FILE", ca_path)
    env.setdefault("REQUESTS_CA_BUNDLE", ca_path)
    return env


def _find_ffmpeg_dir() -> str | None:
    """Locate ffmpeg-static directory so yt-dlp can mux MP4 streams."""
    try:
        ffmpeg_bin = subprocess.check_output(
            ["node", "-e", "import('ffmpeg-static').then(m => console.log(m.default))"],
            text=True,
        ).strip()
        return str(Path(ffmpeg_bin).parent)
    except Exception:
        return None


def download_channel_shorts(channel_url: str, out_dir: Path, limit: int = 10) -> list[dict]:
    """Download up to `limit` Shorts as MP4 and save metadata.json."""
    videos_dir = out_dir / "videos"
    videos_dir.mkdir(parents=True, exist_ok=True)

    yt_dlp_bin = Path(".venv/bin/yt-dlp")
    cmd_bin = str(yt_dlp_bin) if yt_dlp_bin.exists() else "yt-dlp"
    env = _build_env()
    ffmpeg_dir = _find_ffmpeg_dir()

    # First fetch playlist metadata without downloading to get clean IDs & view counts
    probe_cmd = [
        cmd_bin,
        "--flat-playlist",
        "--dump-single-json",
        "--playlist-end",
        str(limit),
        channel_url,
    ]
    probe = subprocess.run(probe_cmd, capture_output=True, text=True, check=True, env=env)
    playlist = json.loads(probe.stdout)
    entries = playlist.get("entries", [])[:limit]

    records: list[dict] = []
    for idx, entry in enumerate(entries, start=1):
        vid = entry.get("id")
        if not vid:
            continue
        url = entry.get("url") or f"https://www.youtube.com/shorts/{vid}"
        target_tpl = str(videos_dir / f"{idx:02d}_{vid}.%(ext)s")
        dl_cmd = [
            cmd_bin,
            "--no-warnings",
            "-f",
            "bestvideo[height<=1920][ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
            "--merge-output-format",
            "mp4",
            "-o",
            target_tpl,
        ]
        if ffmpeg_dir:
            dl_cmd.extend(["--ffmpeg-location", ffmpeg_dir])
        dl_cmd.append(url)
        print(f"[{idx}/{len(entries)}] Downloading {vid}: {entry.get('title', '')[:60]}", flush=True)
        subprocess.run(dl_cmd, check=True, env=env)
        records.append(
            {
                "index": idx,
                "id": vid,
                "title": entry.get("title", ""),
                "url": url,
                "view_count": entry.get("view_count"),
                "duration": entry.get("duration"),
                "file": f"videos/{idx:02d}_{vid}.mp4",
            }
        )

    meta_path = out_dir / "metadata.json"
    meta_path.write_text(json.dumps({"channel_url": channel_url, "videos": records}, indent=2, ensure_ascii=False))
    print(f"Saved {len(records)} videos and metadata to {meta_path}")
    return records


def main() -> None:
    parser = argparse.ArgumentParser(description="Download channel reference Shorts.")
    parser.add_argument("--url", required=True, help="Channel Shorts URL")
    parser.add_argument("--out", required=True, help="Output directory under workspace/references/")
    parser.add_argument("--limit", type=int, default=10, help="Max videos to download")
    args = parser.parse_args()

    download_channel_shorts(args.url, Path(args.out), args.limit)


if __name__ == "__main__":
    main()
