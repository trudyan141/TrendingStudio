#!/usr/bin/env python3
"""
0-Token Thumbnail Visual Classifier (OpenCV YuNet ONNX + 2D/Flatness Analyzer)
Distinguishes Human Talking-Head / On-Camera videos from Faceless 2D Animation & Graphics.

Input (stdin JSON):
  {"items": [{"id": "yt_abc", "thumbnail": "https://..."}, ...]}
Output (stdout JSON):
  {"ok": true, "results": {"yt_abc": {"visualClass": "...", "faceCount": 1, ...}}}
"""

from __future__ import annotations

import json
import os
import ssl
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import certifi
import cv2
import numpy as np

MODEL_PATH = Path(__file__).resolve().parent / "models" / "yunet.onnx"
SSL_CTX = ssl.create_default_context(cafile=certifi.where())


def _download_bytes(url: str, timeout: float = 5.0) -> bytes | None:
    if not url or not url.startswith(("http://", "https://")):
        return None
    try:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
                "Accept": "image/*,*/*;q=0.8",
            },
        )
        with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
            return resp.read(2_500_000)
    except Exception:
        return None


def _analyze_image(img: np.ndarray) -> dict[str, Any]:
    h, w = img.shape[:2]
    # Resize large thumbnails to max 480px width for fast, consistent detection
    if w > 480:
        scale = 480.0 / w
        img = cv2.resize(img, (480, max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
        h, w = img.shape[:2]

    # Create thread-local YuNet detector (very cheap, ~227KB ONNX)
    detector = cv2.FaceDetectorYN.create(str(MODEL_PATH), "", (w, h), 0.65, 0.3, 5000)
    _, faces = detector.detect(img)

    face_count = 0
    max_area = 0.0
    total_area = 0.0
    max_conf = 0.0

    if faces is not None and len(faces) > 0:
        img_area = float(w * h)
        for f in faces:
            fw = max(0.0, float(f[2]))
            fh = max(0.0, float(f[3]))
            conf = float(f[14])
            area = (fw * fh) / img_area
            if conf >= 0.65 and area >= 0.008:
                face_count += 1
                total_area += area
                if area > max_area:
                    max_area = area
                if conf > max_conf:
                    max_conf = conf

    # Flat-color / 2D graphic metrics (Sobel gradient flatness + quantized color dominance)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.sqrt(gx * gx + gy * gy)
    flat_ratio = float(np.mean(mag < 8.0))

    q = (img // 32).reshape(-1, 3)
    _, counts = np.unique(q, axis=0, return_counts=True)
    top3_color_ratio = float(np.sort(counts)[-3:].sum() / max(1, len(q)))

    max_area_pct = round(max_area * 100.0, 2)
    total_area_pct = round(total_area * 100.0, 2)
    flat_pct = round(flat_ratio * 100.0, 1)
    top3_pct = round(top3_color_ratio * 100.0, 1)
    conf_rounded = round(max_conf, 2)

    if face_count > 0 and max_conf >= 0.72 and (max_area_pct >= 4.0 or total_area_pct >= 6.0 or face_count >= 2):
        visual_class = "human_talking_head"
    elif face_count > 0 and max_conf >= 0.72 and max_area_pct >= 1.0:
        visual_class = "human_on_camera"
    elif face_count == 0 and (flat_pct >= 58.0 or top3_pct >= 72.0):
        visual_class = "faceless_2d_graphic"
    else:
        visual_class = "faceless_visual"

    return {
        "visualClass": visual_class,
        "faceCount": face_count,
        "maxFaceAreaPct": max_area_pct,
        "totalFaceAreaPct": total_area_pct,
        "maxFaceConf": conf_rounded,
        "flatRatioPct": flat_pct,
        "top3ColorPct": top3_pct,
    }


def _process_one(item: dict[str, Any]) -> tuple[str, dict[str, Any] | None]:
    item_id = str(item.get("id", ""))
    thumb = str(item.get("thumbnail", ""))
    if not item_id or not thumb:
        return item_id, None
    raw = _download_bytes(thumb)
    if not raw:
        return item_id, None
    arr = np.frombuffer(raw, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None or img.size == 0:
        return item_id, None
    return item_id, _analyze_image(img)


def main() -> None:
    if not MODEL_PATH.exists():
        print(json.dumps({"ok": False, "error": f"Missing YuNet model: {MODEL_PATH}", "results": {}}))
        return

    try:
        payload = json.loads(sys.stdin.read() or "{}")
    except Exception as exc:
        print(json.dumps({"ok": False, "error": f"Invalid stdin JSON: {exc}", "results": {}}))
        return

    items = payload.get("items") or []
    results: dict[str, Any] = {}
    if items:
        max_workers = min(8, max(1, len(items)))
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            futs = [pool.submit(_process_one, it) for it in items]
            for fut in as_completed(futs):
                try:
                    item_id, res = fut.result()
                    if item_id and res is not None:
                        results[item_id] = res
                except Exception:
                    continue

    print(json.dumps({"ok": True, "results": results}))


if __name__ == "__main__":
    os.environ.setdefault("OPENCV_LOG_LEVEL", "SILENT")
    main()
