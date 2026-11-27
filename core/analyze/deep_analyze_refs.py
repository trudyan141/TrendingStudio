"""Deep visual & shot-cut analyzer on downloaded @RicksClips3000 reference videos."""

import json
import subprocess
from pathlib import Path


def find_ffmpeg() -> str:
    return subprocess.check_output(
        ["node", "-e", "import('ffmpeg-static').then(m => console.log(m.default))"],
        text=True,
    ).strip()


def detect_shot_cuts(ffmpeg: str, video_path: Path, threshold: float = 0.25) -> list[float]:
    """Use ffmpeg scene filter to measure exact shot cut timestamps in a reference video."""
    proc = subprocess.run(
        [
            ffmpeg,
            "-i",
            str(video_path),
            "-vf",
            f"select='gt(scene,{threshold})',showinfo",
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


def main() -> None:
    ref_dir = Path("workspace/references/RicksClips3000")
    videos = sorted((ref_dir / "videos").glob("*.mp4"))
    ffmpeg = find_ffmpeg()

    shot_report: list[dict] = []
    for vid in videos:
        cuts = detect_shot_cuts(ffmpeg, vid, threshold=0.25)
        transcript = json.loads((ref_dir / "transcripts" / f"{vid.stem}.json").read_text(encoding="utf-8"))
        dur = transcript["duration_sec"]
        shot_count = len(cuts) + 1
        avg_shot = round(dur / max(shot_count, 1), 2)
        shot_report.append(
            {
                "file": vid.name,
                "duration_sec": dur,
                "shot_cuts_count": len(cuts),
                "total_shots": shot_count,
                "avg_shot_sec": avg_shot,
                "cut_timestamps": cuts,
                "sentence_count": len(transcript["segments"]),
            }
        )
        print(f"{vid.name}: {shot_count} shots (avg {avg_shot}s/shot), {len(transcript['segments'])} speech segments", flush=True)

    # Extract 16-frame (4x4) high-res grid for top 3 reference videos to study prop staging & character scale
    deep_frames_dir = ref_dir / "deep_frames"
    deep_frames_dir.mkdir(exist_ok=True)
    for vid in videos[:3]:
        out_jpg = deep_frames_dir / f"{vid.stem}_4x4.jpg"
        transcript = json.loads((ref_dir / "transcripts" / f"{vid.stem}.json").read_text(encoding="utf-8"))
        dur = transcript["duration_sec"]
        fps_val = 16.0 / max(dur, 1.0)
        subprocess.run(
            [
                ffmpeg,
                "-y",
                "-i",
                str(vid),
                "-vf",
                f"fps={fps_val:.4f},scale=360:-1,tile=4x4",
                "-frames:v",
                "1",
                "-q:v",
                "2",
                str(out_jpg),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )

    out_path = ref_dir / "shot_analysis.json"
    out_path.write_text(json.dumps(shot_report, indent=2, ensure_ascii=False))
    print(f"Saved shot analysis to {out_path}")


if __name__ == "__main__":
    main()
