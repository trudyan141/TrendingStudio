#!/usr/bin/env python3
"""
Cross-platform 0-Token Thumbnail Frame Miner, Subject Cutout & Watermark Cleaner.
Works on macOS (Apple Vision native cutout <0.35s), Windows & Linux (rembg ONNX -> OpenCV GrabCut fallback).

Subcommands:
  mine    --video <mp4> --out-dir <dir> [--count 10] [--ffmpeg <bin>] [--ffprobe <bin>]
  grab    --video <mp4> --time <sec> --out <jpg> [--ffmpeg <bin>]
  cutout  --input <img_path> --out <png_path> [--focal-x 0.5] [--focal-y 0.45]
  inpaint --input <img_path> --out <jpg_path> [--region top_right|top_left|bottom_sub|custom] [--box x,y,w,h]
"""

from __future__ import annotations

import argparse
import json
import math
import os
import platform
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
VISION_CACHE_DIR = ROOT / "workspace" / ".cache"

SWIFT_CUTOUT_SOURCE = r'''
import Foundation
import Vision
import CoreImage
import AppKit

guard CommandLine.arguments.count >= 3 else {
    fputs("Usage: vision_cutout <input> <output.png>\n", stderr)
    exit(2)
}

let inPath = CommandLine.arguments[1]
let outPath = CommandLine.arguments[2]
let inURL = URL(fileURLWithPath: inPath)

guard let ciImage = CIImage(contentsOf: inURL) else {
    fputs("Failed to load input image\n", stderr)
    exit(3)
}

if #available(macOS 14.0, *) {
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(ciImage: ciImage, options: [:])
    do {
        try handler.perform([request])
        guard let result = request.results?.first else {
            fputs("No foreground subject detected\n", stderr)
            exit(4)
        }
        let maskedPixelBuffer = try result.generateMaskedImage(
            ofInstances: result.allInstances,
            from: handler,
            croppedToInstancesExtent: false
        )
        let maskedCI = CIImage(cvPixelBuffer: maskedPixelBuffer)
        let ctx = CIContext(options: nil)
        guard let cgImg = ctx.createCGImage(maskedCI, from: maskedCI.extent) else {
            fputs("Failed to render CGImage\n", stderr)
            exit(5)
        }
        let rep = NSBitmapImageRep(cgImage: cgImg)
        guard let pngData = rep.representation(using: .png, properties: [:]) else {
            fputs("Failed to encode PNG\n", stderr)
            exit(6)
        }
        try pngData.write(to: URL(fileURLWithPath: outPath))
        print("OK")
    } catch {
        fputs("Vision cutout error: \(error)\n", stderr)
        exit(7)
    }
} else {
    fputs("macOS 14+ required for VNGenerateForegroundInstanceMaskRequest\n", stderr)
    exit(8)
}
'''


def detect_cutout_engine() -> str:
    if platform.system() == "Darwin" and shutil.which("swiftc"):
        return "apple_vision"
    try:
        import rembg  # type: ignore  # noqa: F401
        return "rembg"
    except Exception:
        return "grabcut"


def probe_video(video_path: str, ffprobe_bin: str) -> Tuple[int, int, float]:
    cmd = [
        ffprobe_bin,
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height:format=duration",
        "-of",
        "json",
        video_path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if res.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {res.stderr.strip()[:240]}")
    data = json.loads(res.stdout or "{}")
    stream = (data.get("streams") or [{}])[0]
    w = int(stream.get("width") or 1280)
    h = int(stream.get("height") or 720)
    dur = float((data.get("format") or {}).get("duration") or 10.0)
    return w, h, max(0.5, dur)


def load_face_cascade() -> Optional[cv2.CascadeClassifier]:
    try:
        cascade_path = os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_default.xml")
        if os.path.exists(cascade_path):
            clf = cv2.CascadeClassifier(cascade_path)
            if not clf.empty():
                return clf
    except Exception:
        pass
    return None


def analyze_frame(img: np.ndarray, face_clf: Optional[cv2.CascadeClassifier]) -> Dict[str, Any]:
    h, w = img.shape[:2]
    scale = min(1.0, 640.0 / max(w, h))
    small = cv2.resize(img, (max(32, int(w * scale)), max(32, int(h * scale)))) if scale < 1.0 else img
    sh, sw = small.shape[:2]

    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    # 1. Sharpness (Laplacian variance)
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    sharp_norm = min(100.0, sharpness / 4.5)

    # 2. Color contrast & brightness (CIELAB)
    lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    brightness = float(np.mean(l_ch))
    l_std = float(np.std(l_ch))
    ab_std = float(0.5 * (np.std(a_ch) + np.std(b_ch)))
    contrast_norm = min(100.0, (l_std * 1.1 + ab_std * 1.6) * 1.35)

    # Penalize near-black or blown-out frames
    exposure_penalty = 0.0
    if brightness < 35:
        exposure_penalty = (35 - brightness) * 1.2
    elif brightness > 225:
        exposure_penalty = (brightness - 225) * 1.2

    # 3. Face detection (cross-platform OpenCV Haar)
    has_face = False
    face_area_ratio = 0.0
    focal_x = 0.5
    focal_y = 0.42
    if face_clf is not None:
        faces = face_clf.detectMultiScale(gray, scaleFactor=1.12, minNeighbors=4, minSize=(int(min(sw, sh) * 0.07), int(min(sw, sh) * 0.07)))
        if len(faces) > 0:
            # Pick largest prominent face
            fx, fy, fw, fh = max(faces, key=lambda r: int(r[2]) * int(r[3]))
            has_face = True
            face_area_ratio = float((fw * fh) / max(1, sw * sh))
            focal_x = float((fx + fw * 0.5) / sw)
            focal_y = float((fy + fh * 0.48) / sh)

    # Fallback focal point: gradient energy center (fast saliency proxy)
    if not has_face:
        gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
        mag = cv2.magnitude(gx, gy)
        # Weight center slightly higher to avoid corner watermarks
        yy, xx = np.mgrid[0:sh, 0:sw]
        cx_mask = np.exp(-(((xx / sw - 0.5) ** 2) / 0.18 + ((yy / sh - 0.46) ** 2) / 0.18))
        weighted = mag * cx_mask
        total = float(np.sum(weighted))
        if total > 1e-3:
            focal_x = float(np.clip(np.sum(weighted * (xx / sw)) / total, 0.18, 0.82))
            focal_y = float(np.clip(np.sum(weighted * (yy / sh)) / total, 0.18, 0.76))

    # 4. Subtitle band detector (bottom 17% center high-frequency horizontal edges)
    sub_y1, sub_y2 = int(sh * 0.80), int(sh * 0.96)
    sub_x1, sub_x2 = int(sw * 0.15), int(sw * 0.85)
    sub_roi = gray[sub_y1:sub_y2, sub_x1:sub_x2]
    edges_sub = cv2.Canny(sub_roi, 80, 180)
    bottom_busy = float(np.clip(np.mean(edges_sub > 0) * 6.5, 0.0, 1.0))

    # 5. Top-right watermark detector (Bilibili / Douyin / channel logo)
    wm_y1, wm_y2 = int(sh * 0.015), int(sh * 0.13)
    wm_x1, wm_x2 = int(sw * 0.72), int(sw * 0.985)
    wm_roi = gray[wm_y1:wm_y2, wm_x1:wm_x2]
    edges_wm = cv2.Canny(wm_roi, 70, 160)
    top_right_busy = float(np.clip(np.mean(edges_wm > 0) * 7.5, 0.0, 1.0))

    # 6. Composite thumbnail attractiveness score (0..100)
    face_bonus = 24.0 + min(18.0, face_area_ratio * 220.0) if has_face else 0.0
    sub_penalty = 8.0 * max(0.0, bottom_busy - 0.55)
    score = (
        sharp_norm * 0.34
        + contrast_norm * 0.34
        + face_bonus
        - exposure_penalty
        - sub_penalty
    )
    score = float(np.clip(score, 0.0, 100.0))

    # 7. Ultra-short CV tag for low-token prompt (~3-4 words)
    pos_h = "left" if focal_x < 0.38 else "right" if focal_x > 0.62 else "center"
    tone = "dark" if brightness < 85 else "bright" if brightness > 160 else "vivid"
    if has_face and face_area_ratio >= 0.055:
        tag = f"closeup_face_{pos_h}_{tone}"
    elif has_face:
        tag = f"person_{pos_h}_{tone}"
    else:
        tag = f"scene_{pos_h}_{tone}"

    return {
        "score": round(score, 1),
        "sharpness": round(sharp_norm, 1),
        "contrast": round(contrast_norm, 1),
        "brightness": round(brightness, 1),
        "hasFace": has_face,
        "faceAreaRatio": round(face_area_ratio, 4),
        "focalX": round(focal_x, 3),
        "focalY": round(focal_y, 3),
        "bottomBusyScore": round(bottom_busy, 3),
        "topRightBusyScore": round(top_right_busy, 3),
        "tag": tag,
    }


def extract_frame_at(video_path: str, time_sec: float, out_path: str, ffmpeg_bin: str) -> bool:
    cmd = [
        ffmpeg_bin,
        "-y",
        "-ss",
        f"{max(0.0, time_sec):.3f}",
        "-i",
        video_path,
        "-frames:v",
        "1",
        "-q:v",
        "2",
        out_path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    return res.returncode == 0 and os.path.exists(out_path) and os.path.getsize(out_path) > 500


def cmd_mine(args: argparse.Namespace) -> None:
    video_path = args.video
    out_dir = Path(args.out_dir)
    cand_dir = out_dir / "candidates"
    cand_dir.mkdir(parents=True, exist_ok=True)

    w, h, dur = probe_video(video_path, args.ffprobe)
    count = max(3, min(16, int(args.count)))
    sample_n = max(count * 2, min(26, int(max(12, dur / 4.0))))

    # Avoid very first/last 2% (often black fade) unless video is super short
    t_start = min(dur * 0.03, 1.5) if dur > 5 else 0.2
    t_end = max(t_start + 0.5, dur * 0.96)
    times = [t_start + (t_end - t_start) * (i / max(1, sample_n - 1)) for i in range(sample_n)]

    face_clf = load_face_cascade()
    raw_items: List[Dict[str, Any]] = []

    with tempfile.TemporaryDirectory(prefix="thumb_mine_") as tmp:
        for i, t in enumerate(times):
            tmp_jpg = os.path.join(tmp, f"s_{i:02d}.jpg")
            if not extract_frame_at(video_path, t, tmp_jpg, args.ffmpeg):
                continue
            img = cv2.imread(tmp_jpg)
            if img is None:
                continue
            metrics = analyze_frame(img, face_clf)
            # Compute tiny color histogram for diversity filtering
            hsv = cv2.cvtColor(cv2.resize(img, (96, 54)), cv2.COLOR_BGR2HSV)
            hist = cv2.calcHist([hsv], [0, 1], None, [12, 6], [0, 180, 0, 256])
            cv2.normalize(hist, hist)
            raw_items.append(
                {
                    "tmp_path": tmp_jpg,
                    "timeSec": round(t, 2),
                    "hist": hist.flatten(),
                    **metrics,
                }
            )

        if not raw_items:
            raise RuntimeError("Không thể trích khung hình từ video.")

        # Select top diverse candidates (avoid near-duplicate consecutive shots)
        sorted_raw = sorted(raw_items, key=lambda x: x["score"], reverse=True)
        chosen: List[Dict[str, Any]] = []
        min_gap = max(0.8, dur / (count * 2.4))

        for item in sorted_raw:
            if len(chosen) >= count:
                break
            too_similar = False
            for c in chosen:
                if abs(item["timeSec"] - c["timeSec"]) < min_gap:
                    sim = float(np.dot(item["hist"], c["hist"]))
                    if sim > 0.92:
                        too_similar = True
                        break
            if not too_similar:
                chosen.append(item)

        # Fill remaining slots if diversity filter was strict
        if len(chosen) < min(count, len(sorted_raw)):
            picked_times = {c["timeSec"] for c in chosen}
            for item in sorted_raw:
                if len(chosen) >= count:
                    break
                if item["timeSec"] not in picked_times:
                    chosen.append(item)
                    picked_times.add(item["timeSec"])

        # Keep ranked order (best first), save clean JPGs
        candidates_out: List[Dict[str, Any]] = []
        for idx, item in enumerate(chosen, start=1):
            fname = f"cand_{idx:02d}.jpg"
            dest = cand_dir / fname
            shutil.copy2(item["tmp_path"], dest)
            candidates_out.append(
                {
                    "index": idx,
                    "timeSec": item["timeSec"],
                    "file": f"candidates/{fname}",
                    "score": item["score"],
                    "sharpness": item["sharpness"],
                    "contrast": item["contrast"],
                    "brightness": item["brightness"],
                    "hasFace": item["hasFace"],
                    "faceAreaRatio": item["faceAreaRatio"],
                    "focalX": item["focalX"],
                    "focalY": item["focalY"],
                    "bottomBusyScore": item["bottomBusyScore"],
                    "topRightBusyScore": item["topRightBusyScore"],
                    "tag": item["tag"],
                }
            )

    avg_sub = float(np.mean([c["bottomBusyScore"] for c in candidates_out]))
    avg_wm = float(np.mean([c["topRightBusyScore"] for c in candidates_out]))
    suggested_platform = "youtube_16x9" if w >= h else "tiktok_9x16"

    payload = {
        "ok": True,
        "videoWidth": w,
        "videoHeight": h,
        "durationSec": round(dur, 2),
        "suggestedPlatform": suggested_platform,
        "hasBottomSubtitleLikely": avg_sub > 0.56,
        "hasTopRightWatermarkLikely": avg_wm > 0.60,
        "cutoutEngine": detect_cutout_engine(),
        "candidates": candidates_out,
    }
    print(json.dumps(payload, ensure_ascii=False))


def cmd_grab(args: argparse.Namespace) -> None:
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    ok = extract_frame_at(args.video, float(args.time), str(out_path), args.ffmpeg)
    if not ok:
        raise RuntimeError(f"Không chụp được khung tại {args.time}s")
    img = cv2.imread(str(out_path))
    if img is None:
        raise RuntimeError("Ảnh vừa chụp bị lỗi đọc")
    metrics = analyze_frame(img, load_face_cascade())
    print(json.dumps({"ok": True, "timeSec": round(float(args.time), 2), **metrics}, ensure_ascii=False))


def ensure_macos_vision_bin() -> Optional[Path]:
    if platform.system() != "Darwin" or not shutil.which("swiftc"):
        return None
    VISION_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    bin_path = VISION_CACHE_DIR / "vision_cutout_v1"
    if bin_path.exists() and os.access(bin_path, os.X_OK):
        return bin_path
    src_path = VISION_CACHE_DIR / "vision_cutout_v1.swift"
    src_path.write_text(SWIFT_CUTOUT_SOURCE, encoding="utf-8")
    res = subprocess.run(
        ["swiftc", "-O", str(src_path), "-o", str(bin_path)],
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        return None
    return bin_path


def cutout_grabcut_fallback(in_path: str, out_path: str, focal_x: float, focal_y: float) -> None:
    img = cv2.imread(in_path)
    if img is None:
        raise RuntimeError("Không đọc được ảnh đầu vào.")
    h, w = img.shape[:2]
    # Run GrabCut on working resolution for speed, then upscale matte smoothly
    scale = min(1.0, 720.0 / max(w, h))
    small = cv2.resize(img, (max(64, int(w * scale)), max(64, int(h * scale)))) if scale < 1.0 else img
    sh, sw = small.shape[:2]

    rx = int(np.clip((focal_x - 0.30) * sw, 2, sw - 20))
    ry = int(np.clip((focal_y - 0.36) * sh, 2, sh - 20))
    rw = int(np.clip(sw * 0.60, 16, sw - rx - 2))
    rh = int(np.clip(sh * 0.88, 16, sh - ry - 2))

    mask = np.zeros((sh, sw), np.uint8)
    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(small, mask, (rx, ry, rw, rh), bgd, fgd, 4, cv2.GC_INIT_WITH_RECT)
    fg_mask = np.where((mask == 2) | (mask == 0), 0, 255).astype(np.uint8)
    fg_mask = cv2.GaussianBlur(fg_mask, (7, 7), 0)
    if scale < 1.0:
        fg_mask = cv2.resize(fg_mask, (w, h), interpolation=cv2.INTER_LINEAR)

    bgra = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
    bgra[:, :, 3] = fg_mask
    cv2.imwrite(out_path, bgra)


def cmd_cutout(args: argparse.Namespace) -> None:
    in_path = args.input
    out_path = args.out
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)

    # 1. macOS Native Apple Vision (Fastest < 0.35s, 0 model download)
    if platform.system() == "Darwin":
        vbin = ensure_macos_vision_bin()
        if vbin is not None:
            res = subprocess.run([str(vbin), in_path, out_path], capture_output=True, text=True, check=False)
            if res.returncode == 0 and os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
                print(json.dumps({"ok": True, "engine": "apple_vision", "out": out_path}, ensure_ascii=False))
                return

    # 2. Cross-platform Windows / Linux (or macOS <14): rembg ONNX
    try:
        from rembg import remove  # type: ignore

        with open(in_path, "rb") as f:
            raw_bytes = f.read()
        out_bytes = remove(raw_bytes)
        with open(out_path, "wb") as f:
            f.write(out_bytes)
        print(json.dumps({"ok": True, "engine": "rembg", "out": out_path}, ensure_ascii=False))
        return
    except ImportError:
        pass
    except Exception:
        pass

    # 3. Universal Zero-Dep Fallback: OpenCV GrabCut
    cutout_grabcut_fallback(in_path, out_path, float(args.focal_x), float(args.focal_y))
    hint = (
        "Đang dùng OpenCV GrabCut dự phòng. Trên Windows/Linux cài `pip install rembg onnxruntime` để tách tóc/viền siêu sắc."
        if platform.system() != "Darwin"
        else "Apple Vision không tách được chủ thể rõ nét trên ảnh này, đã dùng GrabCut dự phòng."
    )
    print(json.dumps({"ok": True, "engine": "grabcut_fallback", "out": out_path, "hint": hint}, ensure_ascii=False))


def cmd_inpaint(args: argparse.Namespace) -> None:
    img = cv2.imread(args.input)
    if img is None:
        raise RuntimeError("Không đọc được ảnh đầu vào.")
    h, w = img.shape[:2]
    mask = np.zeros((h, w), dtype=np.uint8)

    region = (args.region or "top_right").strip().lower()
    if region == "custom" and args.box:
        parts = [float(p.strip()) for p in args.box.split(",")]
        if len(parts) == 4:
            x1 = int(np.clip(parts[0] * w, 0, w - 1))
            y1 = int(np.clip(parts[1] * h, 0, h - 1))
            x2 = int(np.clip((parts[0] + parts[2]) * w, x1 + 4, w))
            y2 = int(np.clip((parts[1] + parts[3]) * h, y1 + 4, h))
            mask[y1:y2, x1:x2] = 255
    elif region == "top_left":
        mask[int(h * 0.01) : int(h * 0.135), int(w * 0.01) : int(w * 0.26)] = 255
    elif region == "bottom_sub":
        mask[int(h * 0.80) : int(h * 0.975), int(w * 0.08) : int(w * 0.92)] = 255
    else:
        # Default top_right (e.g. Bilibili / Douyin / channel logo)
        mask[int(h * 0.01) : int(h * 0.135), int(w * 0.72) : int(w * 0.99)] = 255

    # Refine mask slightly for watermark corners: preserve smooth background, target high-contrast strokes/logo
    if region in ("top_right", "top_left"):
        roi_y, roi_x = np.where(mask > 0)
        y1, y2 = int(roi_y.min()), int(roi_y.max()) + 1
        x1, x2 = int(roi_x.min()), int(roi_x.max()) + 1
        roi_gray = cv2.cvtColor(img[y1:y2, x1:x2], cv2.COLOR_BGR2GRAY)
        # Detect bright/edge pixels (typical translucent white watermark) + dilate generously
        edges = cv2.Canny(roi_gray, 40, 120)
        med = float(np.median(roi_gray))
        bright = ((roi_gray.astype(np.float32) - med) > 22).astype(np.uint8) * 255
        comb = cv2.bitwise_or(edges, bright)
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))
        refined = cv2.dilate(comb, kernel, iterations=2)
        if np.count_nonzero(refined) > 80:
            mask[y1:y2, x1:x2] = refined

    out_img = cv2.inpaint(img, mask, 7, cv2.INPAINT_TELEA)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(args.out, out_img, [cv2.IMWRITE_JPEG_QUALITY, 94])
    print(json.dumps({"ok": True, "region": region, "out": args.out}, ensure_ascii=False))


def cmd_grid(args: argparse.Namespace) -> None:
    video_path = args.video
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    w, h, dur = probe_video(video_path, args.ffprobe)
    cols = 4
    rows = 4 if dur >= 14.0 else 3
    total = cols * rows
    fps_val = max(0.05, total / max(1.0, dur))
    tile_w = 320 if w >= h else 240
    cmd = [
        args.ffmpeg,
        "-y",
        "-i",
        video_path,
        "-vf",
        f"fps={fps_val:.5f},scale={tile_w}:-1,tile={cols}x{rows}:padding=4:color=0x0b101d",
        "-frames:v",
        "1",
        "-q:v",
        "3",
        str(out_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if res.returncode != 0 or not out_path.exists() or out_path.stat().st_size < 1000:
        raise RuntimeError(f"Tạo lưới ảnh clip thất bại: {res.stderr.strip()[:220]}")
    print(json.dumps({"ok": True, "out": str(out_path), "cols": cols, "rows": rows, "durationSec": round(dur, 2)}, ensure_ascii=False))


def main() -> None:
    p = argparse.ArgumentParser(description="0-Token Thumbnail Frame Miner, Cutout & Inpaint")
    sub = p.add_subparsers(dest="cmd", required=True)

    p_mine = sub.add_parser("mine")
    p_mine.add_argument("--video", required=True)
    p_mine.add_argument("--out-dir", required=True)
    p_mine.add_argument("--count", type=int, default=10)
    p_mine.add_argument("--ffmpeg", default="ffmpeg")
    p_mine.add_argument("--ffprobe", default="ffprobe")

    p_grab = sub.add_parser("grab")
    p_grab.add_argument("--video", required=True)
    p_grab.add_argument("--time", type=float, required=True)
    p_grab.add_argument("--out", required=True)
    p_grab.add_argument("--ffmpeg", default="ffmpeg")

    p_cut = sub.add_parser("cutout")
    p_cut.add_argument("--input", required=True)
    p_cut.add_argument("--out", required=True)
    p_cut.add_argument("--focal-x", type=float, default=0.5)
    p_cut.add_argument("--focal-y", type=float, default=0.45)

    p_inp = sub.add_parser("inpaint")
    p_inp.add_argument("--input", required=True)
    p_inp.add_argument("--out", required=True)
    p_inp.add_argument("--region", default="top_right")
    p_inp.add_argument("--box", default="")

    p_grid = sub.add_parser("grid")
    p_grid.add_argument("--video", required=True)
    p_grid.add_argument("--out", required=True)
    p_grid.add_argument("--ffmpeg", default="ffmpeg")
    p_grid.add_argument("--ffprobe", default="ffprobe")

    args = p.parse_args()
    try:
        if args.cmd == "mine":
            cmd_mine(args)
        elif args.cmd == "grab":
            cmd_grab(args)
        elif args.cmd == "cutout":
            cmd_cutout(args)
        elif args.cmd == "inpaint":
            cmd_inpaint(args)
        elif args.cmd == "grid":
            cmd_grid(args)
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
