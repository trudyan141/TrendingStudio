#!/usr/bin/env python3
"""
0-Token Hybrid Visual Style Classifier (CLIP ViT-B/32 Quantized ONNX + YuNet ONNX)
+ 4x4 Contact Sheet Grid Builder for optional Flash Vision batch audit.

Modes:
  1) Default (stdin JSON: {"items": [{"id": "...", "thumbnail": "https://..."}]}):
     Classifies thumbnails into:
       - human_talking_head (real human camera / vlog / podcast)
       - ai_3d_pixar        (3D Pixar / CGI character / AI 3D film)
       - anime_donghua      (2D anime / 3D Chinese donghua / game PV)
       - faceless_2d_graphic (2D stick figure / cartoon / motion-data charts)
       - faceless_visual    (cinematic / nature / 3D scene without talking head)
  2) --make-grid <out_jpg_path> (stdin JSON: {"items": [{"id": "...", "title": "...", "thumbnail": "..."}]}):
     Stitches up to 16 thumbnails into a single 1024x1024 4x4 numbered grid for ~1.8K-token Flash Vision audit.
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

ROOT_DIR = Path(__file__).resolve().parents[2]
YUNET_PATH = Path(__file__).resolve().parent / "models" / "yunet.onnx"
CLIP_EMBEDS_PATH = Path(__file__).resolve().parent / "models" / "clip_text_embeds.npz"
CLIP_VISION_PATH = ROOT_DIR / "workspace" / "trends" / "models" / "clip_vision_q8.onnx"
CLIP_VISION_URL = "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/onnx/vision_model_quantized.onnx"

SSL_CTX = ssl.create_default_context(cafile=certifi.where())
CLIP_MEAN = np.array([0.48145466, 0.4578275, 0.40821073], dtype=np.float32)
CLIP_STD = np.array([0.26862954, 0.26130258, 0.27577711], dtype=np.float32)


def _download_bytes(url: str, timeout: float = 6.0) -> bytes | None:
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


def _ensure_clip_vision() -> bool:
    if CLIP_VISION_PATH.exists() and CLIP_VISION_PATH.stat().st_size > 10_000_000:
        return True
    if not CLIP_EMBEDS_PATH.exists():
        return False
    try:
        CLIP_VISION_PATH.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(CLIP_VISION_URL, headers={"User-Agent": "TrendingStudio/0.2"})
        with urllib.request.urlopen(req, timeout=45, context=SSL_CTX) as resp:
            CLIP_VISION_PATH.write_bytes(resp.read())
        return CLIP_VISION_PATH.exists()
    except Exception:
        return False


def _load_clip_engine():
    if not CLIP_EMBEDS_PATH.exists() or not _ensure_clip_vision():
        return None, None, None
    try:
        import onnxruntime as ort

        data = np.load(str(CLIP_EMBEDS_PATH))
        labels = [str(x) for x in data["labels"].tolist()]
        embeds = data["embeds"].astype(np.float32)
        opts = ort.SessionOptions()
        opts.log_severity_level = 3
        sess = ort.InferenceSession(str(CLIP_VISION_PATH), sess_options=opts, providers=["CPUExecutionProvider"])
        return sess, labels, embeds
    except Exception:
        return None, None, None


def _detect_faces_yunet(img: np.ndarray) -> tuple[int, float, float, float]:
    if not YUNET_PATH.exists():
        return 0, 0.0, 0.0, 0.0
    h, w = img.shape[:2]
    if w > 480:
        scale = 480.0 / w
        img = cv2.resize(img, (480, max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
        h, w = img.shape[:2]
    detector = cv2.FaceDetectorYN.create(str(YUNET_PATH), "", (w, h), 0.65, 0.3, 5000)
    _, faces = detector.detect(img)
    face_count = 0
    max_area = 0.0
    total_area = 0.0
    max_conf = 0.0
    if faces is not None and len(faces) > 0:
        img_area = float(w * h)
        for f in faces:
            fw, fh, conf = max(0.0, float(f[2])), max(0.0, float(f[3])), float(f[14])
            area = (fw * fh) / img_area
            if conf >= 0.65 and area >= 0.008:
                face_count += 1
                total_area += area
                max_area = max(max_area, area)
                max_conf = max(max_conf, conf)
    return face_count, round(max_area * 100.0, 2), round(total_area * 100.0, 2), round(max_conf, 2)


def _compute_flat_metrics(img: np.ndarray) -> tuple[float, float]:
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.sqrt(gx * gx + gy * gy)
    flat_pct = round(float(np.mean(mag < 8.0)) * 100.0, 1)
    q = (img // 32).reshape(-1, 3)
    _, counts = np.unique(q, axis=0, return_counts=True)
    top3_pct = round(float(np.sort(counts)[-3:].sum() / max(1, len(q))) * 100.0, 1)
    return flat_pct, top3_pct


def _classify_clip(img: np.ndarray, sess, labels: list[str], embeds: np.ndarray) -> tuple[str, float]:
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    resized = cv2.resize(rgb, (224, 224), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    tensor = ((resized - CLIP_MEAN) / CLIP_STD).transpose(2, 0, 1)[None, ...]
    out = sess.run(None, {"pixel_values": tensor})
    vemb = next(o for o in out if o.ndim == 2 and o.shape[1] == 512)[0]
    vemb = vemb / max(1e-8, float(np.linalg.norm(vemb)))
    sims = (embeds @ vemb) * 20.0
    probs = np.exp(sims - sims.max())
    probs = probs / probs.sum()
    best_idx = int(np.argmax(probs))
    return labels[best_idx], round(float(probs[best_idx]) * 100.0, 1)


def _map_to_visual_class(
    clip_label: str | None,
    face_count: int,
    max_area_pct: float,
    total_area_pct: float,
    max_conf: float,
    flat_pct: float,
    top3_pct: float,
) -> str:
    if clip_label == "ai_3d_pixar":
        return "ai_3d_pixar"
    if clip_label == "anime_donghua":
        return "anime_donghua"
    if clip_label in ("faceless_2d_cartoon", "motion_data_ui"):
        return "faceless_2d_graphic"
    if clip_label == "real_human_camera":
        return "human_talking_head" if (face_count > 0 or max_area_pct >= 2.0) else "human_on_camera"
    if clip_label == "faceless_cinematic":
        if face_count > 0 and max_conf >= 0.85 and max_area_pct >= 12.0:
            return "human_talking_head"
        return "faceless_visual"

    # Fallback if CLIP unavailable (YuNet + flatness)
    if face_count > 0 and max_conf >= 0.72 and (max_area_pct >= 4.0 or total_area_pct >= 6.0 or face_count >= 2):
        return "human_talking_head"
    if face_count > 0 and max_conf >= 0.72 and max_area_pct >= 1.0:
        return "human_on_camera"
    if face_count == 0 and (flat_pct >= 58.0 or top3_pct >= 72.0):
        return "faceless_2d_graphic"
    return "faceless_visual"


def _make_grid(items: list[dict[str, Any]], out_path: Path) -> dict[str, Any]:
    picked = items[:16]
    cell = 256
    canvas = np.full((cell * 4, cell * 4, 3), 18, dtype=np.uint8)
    manifest: list[dict[str, Any]] = []

    def fetch(idx_item):
        idx, it = idx_item
        raw = _download_bytes(str(it.get("thumbnail", "")))
        img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR) if raw else None
        return idx, it, img

    with ThreadPoolExecutor(max_workers=min(8, max(1, len(picked)))) as pool:
        rows = sorted(pool.map(fetch, enumerate(picked)), key=lambda x: x[0])

    for idx, it, img in rows:
        r, c = divmod(idx, 4)
        y0, x0 = r * cell, c * cell
        if img is not None and img.size > 0:
            h, w = img.shape[:2]
            scale = max(cell / w, cell / h)
            nw, nh = int(w * scale), int(h * scale)
            res = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_AREA)
            sy, sx = max(0, (nh - cell) // 2), max(0, (nw - cell) // 2)
            tile = res[sy : sy + cell, sx : sx + cell]
            canvas[y0 : y0 + cell, x0 : x0 + cell] = tile
        # High-contrast index badge (#1..#16)
        cv2.rectangle(canvas, (x0 + 4, y0 + 4), (x0 + 48, y0 + 32), (15, 23, 42), -1)
        cv2.putText(canvas, f"#{idx + 1}", (x0 + 9, y0 + 25), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (250, 204, 21), 2, cv2.LINE_AA)
        manifest.append({"slot": idx + 1, "id": it.get("id"), "title": str(it.get("title", ""))[:80]})

    out_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out_path), canvas, [int(cv2.IMWRITE_JPEG_QUALITY), 86])
    return {"ok": True, "gridPath": str(out_path), "count": len(manifest), "manifest": manifest}


def main() -> None:
    try:
        payload = json.loads(sys.stdin.read() or "{}")
    except Exception as exc:
        print(json.dumps({"ok": False, "error": f"Invalid stdin JSON: {exc}", "results": {}}))
        return

    items = payload.get("items") or []

    if len(sys.argv) >= 3 and sys.argv[1] == "--make-grid":
        out = _make_grid(items, Path(sys.argv[2]))
        print(json.dumps(out))
        return

    sess, labels, embeds = _load_clip_engine()
    has_clip = sess is not None

    def process_one(it: dict[str, Any]) -> tuple[str, dict[str, Any] | None]:
        item_id = str(it.get("id", ""))
        thumb = str(it.get("thumbnail", ""))
        if not item_id or not thumb:
            return item_id, None
        raw = _download_bytes(thumb)
        if not raw:
            return item_id, None
        img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
        if img is None or img.size == 0:
            return item_id, None

        face_count, max_area_pct, total_area_pct, max_conf = _detect_faces_yunet(img)
        flat_pct, top3_pct = _compute_flat_metrics(img)
        clip_label, clip_conf = _classify_clip(img, sess, labels, embeds) if has_clip else (None, 0.0)
        visual_class = _map_to_visual_class(
            clip_label, face_count, max_area_pct, total_area_pct, max_conf, flat_pct, top3_pct
        )
        return item_id, {
            "visualClass": visual_class,
            "clipLabel": clip_label,
            "clipConfidence": clip_conf,
            "source": "clip_onnx" if has_clip else "yunet",
            "faceCount": face_count,
            "maxFaceAreaPct": max_area_pct,
            "totalFaceAreaPct": total_area_pct,
            "maxFaceConf": max_conf,
            "flatRatioPct": flat_pct,
            "top3ColorPct": top3_pct,
        }

    results: dict[str, Any] = {}
    if items:
        with ThreadPoolExecutor(max_workers=min(6, max(1, len(items)))) as pool:
            futs = [pool.submit(process_one, it) for it in items]
            for fut in as_completed(futs):
                try:
                    iid, res = fut.result()
                    if iid and res is not None:
                        results[iid] = res
                except Exception:
                    continue

    print(json.dumps({"ok": True, "engine": "clip_onnx" if has_clip else "yunet", "results": results}))


if __name__ == "__main__":
    os.environ.setdefault("OPENCV_LOG_LEVEL", "SILENT")
    main()
