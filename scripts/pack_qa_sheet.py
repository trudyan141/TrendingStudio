#!/usr/bin/env python3
"""
0-Token Zero-Image-Bloat QA Sheet Packer (`scripts/pack_qa_sheet.py`)
Packs a directory of stills (or an existing contact sheet) into ONE compact JPEG
(`max_width=1280`, `quality=72`, ~80–160 KB) with timestamp/index labels so a single
`director-qa` subagent on `Model: "flash"` (or Gemini Web `followUp: false`) can audit
visuals at minimal token cost without bloating context!

Backends (auto-detected): OpenCV (`cv2`) -> Pillow (`PIL`) -> macOS `sips` / `ffmpeg`.
"""

import argparse
import glob
import json
import math
import os
import shutil
import subprocess
from pathlib import Path

try:
    import cv2  # type: ignore
    import numpy as np  # type: ignore
    HAS_CV2 = True
except Exception:
    HAS_CV2 = False

try:
    from PIL import Image, ImageDraw  # type: ignore
    HAS_PIL = True
except Exception:
    HAS_PIL = False


def pack_with_cv2(inputs: list[Path], out_path: Path, max_width: int, quality: int, cols: int) -> dict:
    imgs = []
    labels = []
    for p in inputs:
        im = cv2.imread(str(p), cv2.IMREAD_COLOR)
        if im is not None:
            imgs.append(im)
            labels.append(p.stem)
    if not imgs:
        raise RuntimeError("No readable images found for QA sheet packing.")

    if len(imgs) == 1:
        sheet = imgs[0]
        h, w = sheet.shape[:2]
        if w > max_width:
            scale = max_width / float(w)
            sheet = cv2.resize(sheet, (max_width, max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
    else:
        n = len(imgs)
        cols = max(1, min(cols, n))
        rows = math.ceil(n / cols)
        cell_w = max_width // cols
        h0, w0 = imgs[0].shape[:2]
        cell_h = max(60, int(cell_w * (h0 / float(max(1, w0)))))
        sheet = np.full((rows * cell_h, cols * cell_w, 3), 14, dtype=np.uint8)
        for idx, (im, label) in enumerate(zip(imgs, labels)):
            r, c = divmod(idx, cols)
            resized = cv2.resize(im, (cell_w, cell_h), interpolation=cv2.INTER_AREA)
            cv2.rectangle(resized, (4, 4), (min(cell_w - 4, 150), 28), (10, 14, 24), -1)
            cv2.putText(resized, f"#{idx + 1} {label[:14]}", (8, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (250, 204, 21), 1, cv2.LINE_AA)
            sheet[r * cell_h:(r + 1) * cell_h, c * cell_w:(c + 1) * cell_w] = resized

    out_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out_path), sheet, [int(cv2.IMWRITE_JPEG_QUALITY), int(quality)])
    return {
        "ok": True,
        "backend": "cv2",
        "outPath": str(out_path),
        "frames": len(imgs),
        "width": int(sheet.shape[1]),
        "height": int(sheet.shape[0]),
        "sizeKB": round(os.path.getsize(out_path) / 1024.0, 1),
    }


def pack_with_pil(inputs: list[Path], out_path: Path, max_width: int, quality: int, cols: int) -> dict:
    imgs = []
    labels = []
    for p in inputs:
        try:
            imgs.append(Image.open(str(p)).convert("RGB"))
            labels.append(p.stem)
        except Exception:
            pass
    if not imgs:
        raise RuntimeError("No readable images found for QA sheet packing.")

    if len(imgs) == 1:
        sheet = imgs[0]
        w, h = sheet.size
        if w > max_width:
            scale = max_width / float(w)
            sheet = sheet.resize((max_width, max(1, int(h * scale))), Image.Resampling.LANCZOS)
    else:
        n = len(imgs)
        cols = max(1, min(cols, n))
        rows = math.ceil(n / cols)
        cell_w = max_width // cols
        w0, h0 = imgs[0].size
        cell_h = max(60, int(cell_w * (h0 / float(max(1, w0)))))
        sheet = Image.new("RGB", (cols * cell_w, rows * cell_h), (14, 14, 14))
        draw = ImageDraw.Draw(sheet)
        for idx, (im, label) in enumerate(zip(imgs, labels)):
            r, c = divmod(idx, cols)
            resized = im.resize((cell_w, cell_h), Image.Resampling.LANCZOS)
            sheet.paste(resized, (c * cell_w, r * cell_h))
            draw.rectangle([c * cell_w + 4, r * cell_h + 4, c * cell_w + 150, r * cell_h + 26], fill=(10, 14, 24))
            draw.text((c * cell_w + 8, r * cell_h + 8), f"#{idx + 1} {label[:14]}", fill=(250, 204, 21))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(str(out_path), format="JPEG", quality=int(quality), optimize=True)
    return {
        "ok": True,
        "backend": "pil",
        "outPath": str(out_path),
        "frames": len(imgs),
        "width": int(sheet.size[0]),
        "height": int(sheet.size[1]),
        "sizeKB": round(os.path.getsize(out_path) / 1024.0, 1),
    }


def pack_with_sips_or_ffmpeg(inputs: list[Path], out_path: Path, max_width: int, quality: int) -> dict:
    if not inputs:
        raise RuntimeError("No readable images found for QA sheet packing.")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    src = inputs[0]
    if shutil.which("sips"):
        subprocess.run(
            ["sips", "-s", "format", "jpeg", "-s", "formatOptions", str(quality), "--resampleWidth", str(max_width), str(src), "--out", str(out_path)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return {
            "ok": True,
            "backend": "sips",
            "outPath": str(out_path),
            "frames": 1,
            "width": max_width,
            "height": 0,
            "sizeKB": round(os.path.getsize(out_path) / 1024.0, 1),
        }
    if shutil.which("ffmpeg"):
        qscale = max(2, min(31, int(round((100 - quality) / 3.0))))
        subprocess.run(
            ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(src), "-vf", f"scale='min({max_width},iw)':-2", "-q:v", str(qscale), str(out_path)],
            check=True,
        )
        return {
            "ok": True,
            "backend": "ffmpeg",
            "outPath": str(out_path),
            "frames": 1,
            "width": max_width,
            "height": 0,
            "sizeKB": round(os.path.getsize(out_path) / 1024.0, 1),
        }
    shutil.copy2(src, out_path)
    return {
        "ok": True,
        "backend": "copy",
        "outPath": str(out_path),
        "frames": 1,
        "width": 0,
        "height": 0,
        "sizeKB": round(os.path.getsize(out_path) / 1024.0, 1),
    }


def pack_sheet(inputs: list[Path], out_path: Path, max_width: int = 1280, quality: int = 72, cols: int = 4) -> dict:
    if HAS_CV2:
        return pack_with_cv2(inputs, out_path, max_width, quality, cols)
    if HAS_PIL:
        return pack_with_pil(inputs, out_path, max_width, quality, cols)
    return pack_with_sips_or_ffmpeg(inputs, out_path, max_width, quality)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--in", dest="inp", required=True, help="Single image path, directory of stills, or glob pattern")
    p.add_argument("--out", required=True, help="Output compact JPEG path")
    p.add_argument("--max-width", type=int, default=1280)
    p.add_argument("--quality", type=int, default=72)
    p.add_argument("--cols", type=int, default=4)
    args = p.parse_args()

    inp = Path(args.inp)
    if inp.is_dir():
        files = sorted(
            [f for f in inp.iterdir() if f.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp")]
        )
    elif inp.is_file():
        files = [inp]
    else:
        files = [Path(x) for x in sorted(glob.glob(args.inp))]

    res = pack_sheet(files, Path(args.out), max_width=args.max_width, quality=args.quality, cols=args.cols)
    print(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
