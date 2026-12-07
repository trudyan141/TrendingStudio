#!/usr/bin/env python3
"""
Shadiao Studio v2 — Local Vision Sprite Processor (0 tokens, <1s/image)
- Splits 1x3 Multi-Pose Character Sheets (Front Idle | Action/Combat | Back View) OR processes single character PNGs.
- Cuts out clean transparent RGBA sprites using macOS Apple Vision (via core/thumbnail/frame_miner.py)
  + OpenCV border flood-fill chroma/white de-spill (eliminates white/green halos!).
- Normalizes every pose onto a crisp 1024x1280 RGBA canvas with feet strictly anchored at bottom y=0.
- Detects faceBox (normalized x, y, w, h) via nagadomi/lbpcascade_animeface.xml (+ tilt & chibi-head fallback),
  samples true cheek skinColor (#rrggbb), AND extracts bangsMask PNG (upper-forehead hair overlapping the face box)
  so Bear Meme Faces render seamlessly UNDER the character's original anime bangs!
- Also processes Foreground Framing Overlays (pillars/curtains) and Mid-Layer Props (tea table, blackboard) with clean alpha.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
FRAME_MINER = ROOT / "core" / "thumbnail" / "frame_miner.py"
CASCADE_PATH = ROOT / "core" / "shadiao" / "models" / "lbpcascade_animeface.xml"


def run_apple_vision_cutout(in_path: Path, out_path: Path) -> bool:
    if not FRAME_MINER.exists():
        return False
    proc = subprocess.run(
        [sys.executable, str(FRAME_MINER), "cutout", "--in", str(in_path), "--out", str(out_path)],
        capture_output=True,
        text=True,
        timeout=45,
    )
    return proc.returncode == 0 and out_path.exists()


def chroma_or_white_cutout(bgr: np.ndarray, bg_mode: str = "auto") -> np.ndarray:
    """Precision chroma-green (#00FF00) or fixed-range white cutout with zero interior leak + clean de-spill."""
    h, w = bgr.shape[:2]
    corners = np.array([
        bgr[4, 4], bgr[4, w - 5], bgr[h - 5, 4], bgr[h - 5, w - 5],
        bgr[h // 2, 4], bgr[h // 2, w - 5], bgr[4, w // 2]
    ], dtype=np.float32)
    bg_bgr = np.median(corners, axis=0)
    is_green = (bg_bgr[1] > 165 and bg_bgr[1] - max(bg_bgr[0], bg_bgr[2]) > 55) or bg_mode == "green"

    if is_green:
        # Strict neon chroma-green detector (preserves muted jade teapots, emerald sashes, and dark bamboo leaves!)
        b = bgr[:, :, 0].astype(np.float32)
        g = bgr[:, :, 1].astype(np.float32)
        r = bgr[:, :, 2].astype(np.float32)
        rb_max = np.maximum(r, b)
        green_excess = g - rb_max
        hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
        hue = hsv[:, :, 0]
        sat = hsv[:, :, 1]
        val = hsv[:, :, 2]

        # Pure neon chroma green pixels: H in [43..79], high saturation & brightness, strong green dominance
        bg_mask = (
            (hue >= 43) & (hue <= 79) &
            (sat >= 120) & (val >= 115) &
            (green_excess >= 54)
        ).astype(np.uint8) * 255

        # Soft feather transition for anti-aliased edge pixels touching bg_mask
        dilated_bg = cv2.dilate(bg_mask, np.ones((5, 5), np.uint8), iterations=1)
        edge_band = (dilated_bg > 0) & (bg_mask == 0)
        soft_green = edge_band & (green_excess > 16) & (hue >= 36) & (hue <= 88)

        alpha = np.where(bg_mask > 0, 0, 255).astype(np.float32)
        # Smoothly attenuate anti-aliased green fringe
        edge_alpha = np.clip(255.0 - (green_excess - 12.0) * 7.2, 0.0, 255.0)
        alpha = np.where(soft_green, np.minimum(alpha, edge_alpha), alpha)
        alpha_u8 = np.clip(alpha, 0, 255).astype(np.uint8)

        # Clean green de-spill ONLY on border edge pixels touching background (2px band eliminates sash green fringe)
        out_bgr = bgr.copy()
        spill = np.clip(g - rb_max, 0, 255)
        despill_zone = (cv2.dilate(bg_mask, np.ones((7, 7), np.uint8), iterations=1) > 0) & (alpha_u8 > 0) & (green_excess > 14)
        out_bgr[:, :, 1] = np.where(despill_zone, np.clip(g - spill * 0.96, 0, 255), g).astype(np.uint8)

        rgba = cv2.cvtColor(out_bgr, cv2.COLOR_BGR2BGRA)
        rgba[:, :, 3] = alpha_u8
        return rgba

    # Non-green (solid white/neutral): ALWAYS use FLOODFILL_FIXED_RANGE so it NEVER leaks into subject!
    mask = np.zeros((h + 2, w + 2), np.uint8)
    work = bgr.copy()
    tol = (24, 24, 24)
    flags = 4 | (255 << 8) | cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE
    for sx, sy in [
        (0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1),
        (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2),
    ]:
        px = bgr[sy, sx].astype(np.float32)
        if np.linalg.norm(px - bg_bgr) < 45:
            cv2.floodFill(work, mask, (sx, sy), (0, 0, 0), tol, tol, flags=flags)

    alpha_u8 = 255 - mask[1:-1, 1:-1]
    alpha_u8 = cv2.GaussianBlur(alpha_u8, (3, 3), 0.6)
    rgba = cv2.cvtColor(bgr, cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = alpha_u8
    return rgba


def clean_cutout_rgba(img_path: Path, prefer_vision: bool = True) -> np.ndarray:
    bgr = cv2.imread(str(img_path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise RuntimeError(f"Cannot read image: {img_path}")

    # Check if background is bright chroma green; if so, chroma flood-fill handles white robes/hair even cleaner!
    h, w = bgr.shape[:2]
    corners = np.median([bgr[4, 4], bgr[4, w - 5], bgr[h - 5, 4], bgr[h - 5, w - 5]], axis=0)
    is_green_bg = corners[1] > 165 and (corners[1] - max(corners[0], corners[2]) > 50)

    if is_green_bg:
        rgba = chroma_or_white_cutout(bgr, "green")
    elif prefer_vision:
        with tempfile.TemporaryDirectory() as td:
            cut_out = Path(td) / "cut.png"
            ok = run_apple_vision_cutout(img_path, cut_out)
            if ok:
                vis = cv2.imread(str(cut_out), cv2.IMREAD_UNCHANGED)
                if vis is not None and vis.shape[2] == 4:
                    # Also strip any residual pure-white border fringe with gentle erosion
                    alpha = vis[:, :, 3]
                    # Verify Apple Vision didn't accidentally wipe almost everything
                    if np.count_nonzero(alpha > 40) > (h * w * 0.03):
                        rgba = vis
                    else:
                        rgba = chroma_or_white_cutout(bgr, "auto")
                else:
                    rgba = chroma_or_white_cutout(bgr, "auto")
            else:
                rgba = chroma_or_white_cutout(bgr, "auto")
    else:
        rgba = chroma_or_white_cutout(bgr, "auto")

    # Keep significant connected components + thin attached accessories (hairpins, tassels, sword hilts) near the main body!
    alpha = rgba[:, :, 3]
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 32).astype(np.uint8), connectivity=8)
    if num_labels > 1:
        areas = stats[1:, cv2.CC_STAT_AREA]
        max_idx = 1 + int(np.argmax(areas))
        max_area = int(areas.max()) if len(areas) else 0
        mx0 = stats[max_idx, cv2.CC_STAT_LEFT]
        my0 = stats[max_idx, cv2.CC_STAT_TOP]
        mx1 = mx0 + stats[max_idx, cv2.CC_STAT_WIDTH]
        my1 = my0 + stats[max_idx, cv2.CC_STAT_HEIGHT]
        pad = int(max(w, h) * 0.06)
        keep_mask = np.zeros_like(alpha)
        for lbl in range(1, num_labels):
            area = int(stats[lbl, cv2.CC_STAT_AREA])
            lx0 = stats[lbl, cv2.CC_STAT_LEFT]
            ly0 = stats[lbl, cv2.CC_STAT_TOP]
            lx1 = lx0 + stats[lbl, cv2.CC_STAT_WIDTH]
            ly1 = ly0 + stats[lbl, cv2.CC_STAT_HEIGHT]
            near_main = not (lx1 < mx0 - pad or lx0 > mx1 + pad or ly1 < my0 - pad or ly0 > my1 + pad)
            min_thresh = max(45, int(max_area * 0.0025)) if near_main else max(180, int(max_area * 0.015))
            if area >= min_thresh:
                keep_mask[labels == lbl] = 255
        rgba[:, :, 3] = np.where(keep_mask > 0, alpha, 0)

    return rgba


def normalize_sprite_canvas(rgba: np.ndarray, out_w: int = 1024, out_h: int = 1280, pad_bottom: int = 4) -> np.ndarray:
    """Crops tightly around opaque pixels and grounds the character strictly at y = out_h - pad_bottom."""
    alpha = rgba[:, :, 3]
    ys, xs = np.where(alpha > 24)
    if len(xs) == 0 or len(ys) == 0:
        return np.zeros((out_h, out_w, 4), dtype=np.uint8)

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    crop = rgba[y0:y1, x0:x1]
    ch, cw = crop.shape[:2]

    max_w = int(out_w * 0.88)
    max_h = int(out_h * 0.90)
    scale = min(max_w / max(cw, 1), max_h / max(ch, 1))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_CUBIC
    resized = cv2.resize(crop, (nw, nh), interpolation=interp)

    canvas = np.zeros((out_h, out_w, 4), dtype=np.uint8)
    dx = (out_w - nw) // 2
    dy = max(8, out_h - pad_bottom - nh)
    canvas[dy:dy + nh, dx:dx + nw] = resized
    return canvas


def detect_face_and_bangs(canvas_rgba: np.ndarray, bangs_out_path: Path | None = None) -> dict:
    """
    Detects faceBox (normalized 0..1), cheek skinColor (#rrggbb), and extracts bangsMask PNG
    overlapping the upper forehead/face so Bear Meme Face renders UNDER the character's original hair bangs.
    """
    h, w = canvas_rgba.shape[:2]
    alpha = canvas_rgba[:, :, 3]
    ys, xs = np.where(alpha > 40)
    if len(xs) == 0:
        return {
            "faceBox": {"x": 0.34, "y": 0.16, "w": 0.32, "h": 0.24},
            "skinColor": "#fff1e6",
            "hasBangsMask": False,
        }

    top_y, bot_y = int(ys.min()), int(ys.max())
    char_h = max(1, bot_y - top_y)
    # Composite onto soft neutral grey for accurate anime face detection
    bgr = canvas_rgba[:, :, :3].copy()
    bg_fill = np.full_like(bgr, 220)
    a3 = (alpha.astype(np.float32) / 255.0)[:, :, None]
    comp = (bgr.astype(np.float32) * a3 + bg_fill.astype(np.float32) * (1.0 - a3)).astype(np.uint8)
    gray = cv2.cvtColor(comp, cv2.COLOR_BGR2GRAY)
    gray = cv2.equalizeHist(gray)

    best_box = None
    max_face_top_y = min(int(h * 0.32), top_y + int(char_h * 0.28))
    if hasattr(cv2, "CascadeClassifier") and CASCADE_PATH.exists():
        cascade = cv2.CascadeClassifier(str(CASCADE_PATH))
        # Restrict search to upper 52% of character (Chibi head is top 45-52%, never chest!)
        roi_y1 = min(h, top_y + int(char_h * 0.52))
        roi_gray = gray[top_y:roi_y1, :]
        for min_n in (4, 3, 2):
            faces = cascade.detectMultiScale(
                roi_gray,
                scaleFactor=1.08,
                minNeighbors=min_n,
                minSize=(int(w * 0.14), int(w * 0.14)),
                maxSize=(int(w * 0.58), int(h * 0.44)),
            )
            if len(faces) > 0:
                scored = []
                for (fx, fy, fw, fh) in faces:
                    abs_fy = fy + top_y
                    # Reject false detections dropped down onto chest/torso!
                    if abs_fy > max_face_top_y or (abs_fy / h) > 0.32:
                        continue
                    cx = fx + fw * 0.5
                    center_pen = abs(cx - w * 0.5) / w
                    scored.append((fw * fh * (1.0 - center_pen * 0.8), (fx, abs_fy, fw, fh)))
                if scored:
                    scored.sort(key=lambda t: t[0], reverse=True)
                    best_box = scored[0][1]
                    break

    if best_box is None:
        # Precision Chibi Face Detector via YCrCb warm-skin contour inside upper 44% of character
        roi_y0 = top_y + int(char_h * 0.10)
        roi_y1 = min(h, top_y + int(char_h * 0.44))
        roi_bgr = comp[roi_y0:roi_y1, :]
        roi_a = alpha[roi_y0:roi_y1, :]
        ycrcb = cv2.cvtColor(roi_bgr, cv2.COLOR_BGR2YCrCb)
        # Anime peach/ivory skin tone range (excludes white hair where Cr ~ 128, Cb ~ 128!)
        skin_mask = cv2.inRange(ycrcb, np.array([150, 132, 95]), np.array([255, 168, 127]))
        skin_mask = cv2.bitwise_and(skin_mask, (roi_a > 128).astype(np.uint8) * 255)
        # Keep the largest connected skin blob (the face, ignoring stray hands/ears)
        n_lbl, lbls, st, _ = cv2.connectedComponentsWithStats(skin_mask, connectivity=8)
        if n_lbl > 1:
            best_lbl = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
            if st[best_lbl, cv2.CC_STAT_AREA] > 600:
                bx = int(st[best_lbl, cv2.CC_STAT_LEFT])
                by = int(st[best_lbl, cv2.CC_STAT_TOP]) + roi_y0
                bw = int(st[best_lbl, cv2.CC_STAT_WIDTH])
                bh = int(st[best_lbl, cv2.CC_STAT_HEIGHT])
                # Expand slightly upward to encompass brow line under bangs
                pad_top = int(bh * 0.22)
                best_box = (bx, max(top_y, by - pad_top), bw, bh + pad_top)
        if best_box is None:
            # Canonical 2.3-head chibi fallback
            fw = int(w * 0.30)
            fh = int(char_h * 0.22)
            fx = (w - fw) // 2
            fy = top_y + int(char_h * 0.16)
            best_box = (fx, fy, fw, fh)

    fx, fy, fw, fh = [int(v) for v in best_box]
    # Hard anatomical clamp: faceBox.y can NEVER slide down onto chest/neck (> 0.32)
    if fy / max(1, h) > 0.32:
        fy = max(top_y + int(char_h * 0.12), min(int(h * 0.28), top_y + int(char_h * 0.22)))
    # Sample true cheek/chin skin color (lower-middle of faceBox so lip-sync patch blends seamlessly!)
    cx0 = max(0, fx + int(fw * 0.22))
    cx1 = min(w, fx + int(fw * 0.78))
    cy0 = max(0, fy + int(fh * 0.50))
    cy1 = min(h, fy + int(fh * 0.90))
    patch_bgr = canvas_rgba[cy0:cy1, cx0:cx1, :3]
    patch_a = alpha[cy0:cy1, cx0:cx1]
    skin_hex = "#fff0e3"
    if patch_bgr.size > 0:
        ycrcb = cv2.cvtColor(patch_bgr, cv2.COLOR_BGR2YCrCb)
        # Prefer bright skin-like pixels (exclude dark outlines / eye ink!)
        lum = ycrcb[:, :, 0]
        skin_sel = (patch_a > 200) & (lum > 185) & (ycrcb[:, :, 1] >= 126) & (ycrcb[:, :, 1] <= 165)
        pts = patch_bgr[skin_sel]
        if len(pts) < 40:
            pts = patch_bgr[(patch_a > 200) & (lum > 140)]
        if len(pts) < 40:
            pts = patch_bgr[(patch_a > 200) & (lum > 75)]
        if len(pts) >= 20:
            med = np.median(pts, axis=0).astype(int)  # B, G, R
            skin_hex = f"#{med[2]:02x}{med[1]:02x}{med[0]:02x}"

    # beardGuard: detect white/silver beard covering chin/mouth zone so we NEVER paint a red O-mouth over an elder's beard!
    # Strictly avoid false positives from dark jacket collars or dark long hair under young chins.
    has_beard = False
    try:
        sb_c = int(skin_hex[5:7], 16)
        sg_c = int(skin_hex[3:5], 16)
        sr_c = int(skin_hex[1:3], 16)
        skin_vec_c = np.array([sb_c, sg_c, sr_c], dtype=np.float32)
        my0 = max(0, fy + int(fh * 0.72))
        my1 = min(h, fy + int(fh * 1.05))
        mx0 = max(0, fx + int(fw * 0.28))
        mx1 = min(w, fx + int(fw * 0.72))
        chin_rgba = canvas_rgba[my0:my1, mx0:mx1]
        if chin_rgba.size > 0:
            chin_a = chin_rgba[:, :, 3]
            chin_bgr = chin_rgba[:, :, :3].astype(np.float32)
            chin_hsv = cv2.cvtColor(chin_rgba[:, :, :3], cv2.COLOR_BGR2HSV)
            sat_c = chin_hsv[:, :, 1]
            val_c = chin_hsv[:, :, 2]
            dist_skin = np.linalg.norm(chin_bgr - skin_vec_c[None, None, :], axis=2)
            opaque = chin_a > 120
            white_beard = opaque & (sat_c < 26) & (val_c > 195) & (dist_skin > 22.0)
            total_op = max(1, int(np.count_nonzero(opaque)))
            beard_ratio = float(np.count_nonzero(white_beard)) / total_op
            if beard_ratio > 0.34:
                has_beard = True
    except Exception:
        has_beard = False

    # Extract Bangs Mask: hair pixels in top 46% of faceBox + top crown right above faceBox
    # (pixels inside that region that are NOT skin-colored become the bangs overlay!)
    has_bangs = False
    if bangs_out_path is not None:
        bangs_canvas = np.zeros_like(canvas_rgba)
        bx0 = max(0, fx - int(fw * 0.25))
        bx1 = min(w, fx + int(fw * 1.25))
        by0 = max(0, fy - int(fh * 0.38))
        by1 = min(h, fy + int(fh * 0.44))
        sub_rgba = canvas_rgba[by0:by1, bx0:bx1]
        sub_bgr = sub_rgba[:, :, :3].astype(np.float32)
        sub_a = sub_rgba[:, :, 3]

        # Compare pixel distance from sampled skin color
        sb = int(skin_hex[5:7], 16)
        sg = int(skin_hex[3:5], 16)
        sr = int(skin_hex[1:3], 16)
        skin_vec = np.array([sb, sg, sr], dtype=np.float32)
        dist = np.linalg.norm(sub_bgr - skin_vec[None, None, :], axis=2)

        # Keep pixels that are clearly NOT skin (hair bangs + dark outlines) AND above eye line
        # Also keep top 22% above face unconditionally (crown bangs)
        sh = by1 - by0
        yy = np.arange(sh)[:, None]
        crown_zone = yy < int(sh * 0.42)
        # In the forehead overlap zone (42%..100%), keep pixels significantly different from skin color
        hair_sel = (sub_a > 80) & (crown_zone | (dist > 30.0))
        # Feather bottom edge slightly
        b_mask = (hair_sel.astype(np.uint8) * 255)
        b_mask = cv2.morphologyEx(b_mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        b_alpha = np.minimum(sub_a, b_mask)
        if np.count_nonzero(b_alpha > 40) > 250:
            bangs_out = sub_rgba.copy()
            bangs_out[:, :, 3] = b_alpha
            bangs_canvas[by0:by1, bx0:bx1] = bangs_out
            bangs_out_path.parent.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(bangs_out_path), bangs_canvas)
            has_bangs = True

    # Detect exact mouthAnchor (normalized x, y) using eye-line -> chin anatomical lock inside inner face skin!
    mouth_x = fx + fw * 0.5
    mouth_y = fy + fh * 0.72
    mouth_skin_hex = skin_hex
    has_prebaked_open_mouth = False
    try:
        roi_my0 = max(0, fy)
        roi_my1 = min(h, fy + int(fh * 1.15))
        roi_mx0 = max(0, fx)
        roi_mx1 = min(w, fx + fw)
        m_bgr = canvas_rgba[roi_my0:roi_my1, roi_mx0:roi_mx1, :3]
        m_a = alpha[roi_my0:roi_my1, roi_mx0:roi_mx1]
        if m_bgr.size > 0:
            sb_m = int(skin_hex[5:7], 16)
            sg_m = int(skin_hex[3:5], 16)
            sr_m = int(skin_hex[1:3], 16)
            skin_vec_m = np.array([sb_m, sg_m, sr_m], dtype=np.float32)
            m_dist = np.linalg.norm(m_bgr.astype(np.float32) - skin_vec_m[None, None, :], axis=2)
            skin_region = ((m_a > 160) & (m_dist < 56.0)).astype(np.uint8) * 255
            skin_filled = cv2.morphologyEx(skin_region, cv2.MORPH_CLOSE, np.ones((17, 17), np.uint8))
            # Keep only the main face skin connected component
            n_c, _, st_c, _ = cv2.connectedComponentsWithStats(skin_filled, connectivity=8)
            if n_c > 1:
                best_c = 1 + int(np.argmax(st_c[1:, cv2.CC_STAT_AREA]))
                c_x0, c_y0, c_w, c_h = (
                    int(st_c[best_c, cv2.CC_STAT_LEFT]),
                    int(st_c[best_c, cv2.CC_STAT_TOP]),
                    int(st_c[best_c, cv2.CC_STAT_WIDTH]),
                    int(st_c[best_c, cv2.CC_STAT_HEIGHT]),
                )
            else:
                c_x0, c_y0, c_w, c_h = 0, 0, m_bgr.shape[1], m_bgr.shape[0]

            s_cx = c_x0 + c_w * 0.5
            s_top = c_y0
            s_bot = c_y0 + c_h
            m_gray = cv2.cvtColor(m_bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
            skin_lum = float(0.114 * sb_m + 0.587 * sg_m + 0.299 * sr_m)

            # Locate eye-row inside 28%..62% of face-skin height so 3/4 view & tall foreheads align identically
            eye_y0 = s_top + int(c_h * 0.26)
            eye_y1 = min(s_bot, s_top + int(c_h * 0.62))
            eye_row_y = s_top + c_h * 0.44
            eye_mid_x = s_cx
            if eye_y1 > eye_y0 + 4:
                ex0 = max(0, c_x0 + int(c_w * 0.14))
                ex1 = min(m_gray.shape[1], c_x0 + int(c_w * 0.86))
                eye_band = np.maximum(0.0, skin_lum - m_gray[eye_y0:eye_y1, ex0:ex1])
                row_energy = eye_band.mean(axis=1)
                eye_row_y = float(eye_y0 + int(np.argmax(row_energy)))
                # Horizontal centroid between the two eye pupils
                r_band_mid = max(0, int(eye_row_y) - eye_y0 - 4)
                r_band_hi = min(eye_band.shape[0], int(eye_row_y) - eye_y0 + 6)
                col_energy = eye_band[r_band_mid:r_band_hi, :].mean(axis=0)
                if col_energy.max() > 15.0:
                    w_cols = np.maximum(0.0, col_energy - col_energy.max() * 0.35)
                    if w_cols.sum() > 0:
                        eye_mid_x = float(ex0) + float((np.arange(len(w_cols)) * w_cols).sum() / w_cols.sum())

            # Mouth sits ~56% down from eye_row_y to chin (s_bot) and close to eye_mid_x!
            eye_to_chin = max(20.0, float(s_bot) - eye_row_y)
            target_my = eye_row_y + eye_to_chin * 0.57
            band_y0 = max(int(eye_row_y + eye_to_chin * 0.36), 0)
            band_y1 = min(int(s_bot - max(6, eye_to_chin * 0.14)), m_gray.shape[0])
            inner_k = max(5, int(min(c_w, c_h) * 0.055))
            inner_skin = cv2.erode(skin_filled, np.ones((inner_k * 2 + 1, inner_k * 2 + 1), np.uint8))

            best_score = -1.0
            best_my_rel = target_my
            best_mx_rel = eye_mid_x
            if band_y1 > band_y0 + 3:
                # 1) Priority: detect bright white-teeth grin cluster via HSV (low sat, high val) so wide smirks center 100%
                band_bgr = m_bgr[band_y0:band_y1, :]
                band_hsv = cv2.cvtColor(band_bgr, cv2.COLOR_BGR2HSV)
                x_coords = np.arange(inner_skin.shape[1])[None, :]
                search_mask = (inner_skin[band_y0:band_y1, :] > 0) & (np.abs(x_coords - eye_mid_x) <= c_w * 0.28)
                teeth_bin = ((band_hsv[:, :, 1] < 45) & (band_hsv[:, :, 2] > 205) & search_mask).astype(np.uint8) * 255
                teeth_bin = cv2.morphologyEx(teeth_bin, cv2.MORPH_CLOSE, np.ones((3, 7), np.uint8))
                n_t, _, st_t, _ = cv2.connectedComponentsWithStats(teeth_bin, connectivity=8)
                if n_t > 1:
                    for tlbl in range(1, n_t):
                        ta = int(st_t[tlbl, cv2.CC_STAT_AREA])
                        if ta < 40:
                            continue
                        tx_c = float(st_t[tlbl, cv2.CC_STAT_LEFT]) + float(st_t[tlbl, cv2.CC_STAT_WIDTH]) * 0.5
                        ty_c = float(band_y0) + float(st_t[tlbl, cv2.CC_STAT_TOP]) + float(st_t[tlbl, cv2.CC_STAT_HEIGHT]) * 0.5
                        t_score = 200.0 + min(200.0, float(ta)) - abs(ty_c - target_my) * 1.2 - abs(tx_c - eye_mid_x) * 0.5
                        if t_score > best_score:
                            best_score = t_score
                            best_my_rel = ty_c
                            best_mx_rel = tx_c

                # 2) Fallback: dark mouth line + bright edge energy
                band_gray = m_gray[band_y0:band_y1, :]
                dark_e = np.maximum(0.0, skin_lum - band_gray)
                white_e = np.maximum(0.0, band_gray - skin_lum - 10.0) * 1.25
                mouth_energy = dark_e + white_e
                mouth_bin = ((mouth_energy >= 20.0) & search_mask).astype(np.uint8) * 255
                mouth_bin = cv2.morphologyEx(mouth_bin, cv2.MORPH_CLOSE, np.ones((5, 9), np.uint8))
                n_m, _, st_m, _ = cv2.connectedComponentsWithStats(mouth_bin, connectivity=8)
                if n_m > 1 and best_score < 0:
                    for mlbl in range(1, n_m):
                        ma = int(st_m[mlbl, cv2.CC_STAT_AREA])
                        if ma < 6:
                            continue
                        mx_c = float(st_m[mlbl, cv2.CC_STAT_LEFT]) + float(st_m[mlbl, cv2.CC_STAT_WIDTH]) * 0.5
                        my_c = float(band_y0) + float(st_m[mlbl, cv2.CC_STAT_TOP]) + float(st_m[mlbl, cv2.CC_STAT_HEIGHT]) * 0.5
                        dist_pen = abs(my_c - target_my) * 0.9 + abs(mx_c - eye_mid_x) * 0.55
                        comp_score = min(120.0, float(ma)) * 0.65 - dist_pen
                        if comp_score > best_score:
                            best_score = comp_score
                            best_my_rel = my_c
                            best_mx_rel = mx_c
                if best_score < 0:
                    for ry in range(band_y0, band_y1):
                        xs_ok = np.where(
                            (inner_skin[ry, :] > 0) & (np.abs(np.arange(inner_skin.shape[1]) - eye_mid_x) <= c_w * 0.22)
                        )[0]
                        if len(xs_ok) < 4:
                            continue
                        energy_row = mouth_energy[ry - band_y0, xs_ok]
                        peak_d = float(energy_row.max())
                        if peak_d < 22.0:
                            continue
                        strong = energy_row >= (peak_d * 0.55)
                        px_rel = float(xs_ok[strong].mean()) if np.any(strong) else float(xs_ok[int(np.argmax(energy_row))])
                        dist_pen = abs(ry - target_my) * 0.55 + abs(px_rel - eye_mid_x) * 0.85
                        score = peak_d - dist_pen
                        if score > best_score:
                            best_score = score
                            best_my_rel = float(ry)
                            best_mx_rel = px_rel

            mouth_x = float(roi_mx0) + best_mx_rel
            mouth_y = float(roi_my0) + best_my_rel
            # Hard anatomical clamp: mouth MUST stay inside lower faceBox (never drop onto collar/chest!)
            mouth_x = max(float(fx + fw * 0.28), min(float(fx + fw * 0.72), mouth_x))
            mouth_y = max(float(fy + fh * 0.56), min(float(min(int(h * 0.42), fy + int(fh * 0.94))), mouth_y))

            # Sample chin/mouth skin from annular ring (8..28px) around mouthAnchor without rejecting warm/shaded chins!
            lx0 = max(0, int(mouth_x) - 28)
            lx1 = min(w, int(mouth_x) + 28)
            ly0 = max(0, int(mouth_y) - 22)
            ly1 = min(h, int(mouth_y) + 24)
            loc_rgba = canvas_rgba[ly0:ly1, lx0:lx1]
            if loc_rgba.size > 0:
                loc_bgr = loc_rgba[:, :, :3]
                loc_a = loc_rgba[:, :, 3]
                loc_hsv = cv2.cvtColor(loc_bgr, cv2.COLOR_BGR2HSV)
                loc_ycrcb = cv2.cvtColor(loc_bgr, cv2.COLOR_BGR2YCrCb)
                yy_l, xx_l = np.mgrid[ly0:ly1, lx0:lx1]
                r2 = (xx_l.astype(np.float32) - mouth_x) ** 2 + (yy_l.astype(np.float32) - mouth_y) ** 2
                ring_mask = (r2 >= 64.0) & (r2 <= 784.0)
                not_white_teeth = ~((loc_hsv[:, :, 1] < 26) & (loc_hsv[:, :, 2] > 232))
                not_dark_ink = loc_ycrcb[:, :, 0] > 92
                skin_chrom = (loc_ycrcb[:, :, 1] >= 124) & (loc_ycrcb[:, :, 1] <= 174) & (loc_ycrcb[:, :, 2] >= 80) & (loc_ycrcb[:, :, 2] <= 136)
                loc_dist = np.linalg.norm(loc_bgr.astype(np.float32) - skin_vec_m[None, None, :], axis=2)
                ring_pts = loc_bgr[(loc_a > 200) & ring_mask & not_white_teeth & not_dark_ink & skin_chrom & (loc_dist < 120.0)]
                if len(ring_pts) < 16:
                    ring_pts = loc_bgr[(loc_a > 200) & ring_mask & not_white_teeth & not_dark_ink & (loc_dist < 130.0)]
                if len(ring_pts) >= 12:
                    lmed = np.median(ring_pts, axis=0).astype(int)
                    mouth_skin_hex = f"#{lmed[2]:02x}{lmed[1]:02x}{lmed[0]:02x}"

            # Detect pre-baked open mouth (white teeth or dark open cavity at mouth center)
            ix0 = max(0, int(mouth_x) - 14)
            ix1 = min(w, int(mouth_x) + 14)
            iy0 = max(0, int(mouth_y) - 10)
            iy1 = min(h, int(mouth_y) + 10)
            inner_rgba = canvas_rgba[iy0:iy1, ix0:ix1]
            if inner_rgba.size > 0:
                in_bgr = inner_rgba[:, :, :3]
                in_a = inner_rgba[:, :, 3] > 180
                in_hsv = cv2.cvtColor(in_bgr, cv2.COLOR_BGR2HSV)
                in_lum = cv2.cvtColor(in_bgr, cv2.COLOR_BGR2YCrCb)[:, :, 0].astype(np.float32)
                chin_lum = float(cv2.cvtColor(np.uint8([[[int(mouth_skin_hex[5:7], 16), int(mouth_skin_hex[3:5], 16), int(mouth_skin_hex[1:3], 16)]]]), cv2.COLOR_BGR2YCrCb)[0, 0, 0])
                teeth_px = in_a & (in_hsv[:, :, 1] < 36) & (in_hsv[:, :, 2] > 224) & (in_lum > chin_lum + 24.0)
                cavity_px = in_a & (in_lum < 72.0)
                in_tot = max(1, int(np.count_nonzero(in_a)))
                if (np.count_nonzero(teeth_px) + np.count_nonzero(cavity_px)) / in_tot > 0.07:
                    has_prebaked_open_mouth = True
    except Exception:
        pass

    return {
        "faceBox": {
            "x": round(fx / w, 4),
            "y": round(fy / h, 4),
            "w": round(fw / w, 4),
            "h": round(fh / h, 4),
        },
        "mouthAnchor": {
            "x": round(max(0.05, min(0.95, mouth_x / w)), 4),
            "y": round(max(0.05, min(0.42, mouth_y / h)), 4),
        },
        "skinColor": skin_hex,
        "mouthSkinColor": mouth_skin_hex,
        "hasPrebakedOpenMouth": has_prebaked_open_mouth,
        "headAnchorY": round((fy + fh * 0.48) / h, 4),
        "hasBangsMask": has_bangs,
        "hasBeard": has_beard,
    }


def split_head_and_body(rgba: np.ndarray, face_box: dict, head_out_path: Path, body_out_path: Path) -> float:
    """
    Splits a normalized front character RGBA sprite into two overlapping articulated layers:
      - head.png: everything above neck_y (hair + head + face) with soft feathered bottom collar
      - body.png: everything below neck_y (torso + robe + legs) with subtle upward neck-stub overlap
    so rotating headGroup ±8-14° around neckPivot NEVER shows a gap between head and shoulders!
    Returns normalized neckPivotY (0..1 from top).
    """
    h, w = rgba.shape[:2]
    fx = int(face_box["x"] * w)
    fy = int(face_box["y"] * h)
    fw = int(face_box["w"] * w)
    fh = int(face_box["h"] * h)

    # Neck joint sits right beneath the chin (approx 1.02 * face height below face top)
    neck_y = max(int(h * 0.24), min(int(h * 0.56), int(fy + fh * 1.02)))
    feather = max(14, int(fh * 0.08))
    overlap = max(16, int(fh * 0.10))

    # Build smooth vertical alpha masks
    yy = np.arange(h, dtype=np.float32)[:, None]

    # Head keeps everything from top down to neck_y + feather/2, softly fading below neck_y
    # Also narrow the cut horizontally near long back-hair so lower hair stays with body gracefully
    head_cut = neck_y + feather * 0.35
    head_mask_y = np.clip((head_cut - yy) / max(1.0, float(feather)), 0.0, 1.0)
    # Outside the face/head column band, fade slightly higher so flowing lower hair stays anchored to shoulders
    xx = np.arange(w, dtype=np.float32)[None, :]
    cx = fx + fw * 0.5
    head_half_w = max(fw * 1.18, w * 0.24)
    horiz_dist = np.abs(xx - cx)
    # For pixels far from center below mid-head, bias toward body so long robes/flowing hair tips don't swing wildly
    outer_weight = np.clip((horiz_dist - head_half_w * 0.85) / max(1.0, head_half_w * 0.45), 0.0, 1.0)
    outer_head_cut = fy + fh * 0.72
    outer_head_mask = np.clip((outer_head_cut - yy) / max(1.0, float(feather * 1.4)), 0.0, 1.0)
    head_mask = head_mask_y * (1.0 - outer_weight) + outer_head_mask * outer_weight

    # Body keeps everything from neck_y - overlap downwards (overlap sits behind headGroup!)
    body_cut = neck_y - overlap
    body_mask_y = np.clip((yy - body_cut) / max(1.0, float(feather)), 0.0, 1.0)
    body_mask = np.maximum(body_mask_y, (1.0 - head_mask) * np.clip((yy - (fy + fh * 0.45)) / max(1.0, float(feather)), 0.0, 1.0))

    head_rgba = rgba.copy()
    head_rgba[:, :, 3] = np.clip(rgba[:, :, 3].astype(np.float32) * head_mask, 0, 255).astype(np.uint8)

    body_rgba = rgba.copy()
    body_rgba[:, :, 3] = np.clip(rgba[:, :, 3].astype(np.float32) * body_mask, 0, 255).astype(np.uint8)

    head_out_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(head_out_path), head_rgba)
    cv2.imwrite(str(body_out_path), body_rgba)
    return round(neck_y / h, 4)


def rig_existing_character(front_path: Path, action_path: Path | None, out_dir: Path, prefix: str) -> dict:
    """
    0-token local upgrade for an already-cutout character sprite in the Vault:
    generates articulated head.png + body.png + neckPivotY AND detects actionFaceBox + actionBangsMask on action.png!
    """
    front_rgba = cv2.imread(str(front_path), cv2.IMREAD_UNCHANGED)
    if front_rgba is None or front_rgba.shape[2] < 4:
        raise RuntimeError(f"Cannot read RGBA front sprite: {front_path}")
    out_dir.mkdir(parents=True, exist_ok=True)

    bangs_path = out_dir / f"{prefix}_bangs.png"
    meta = detect_face_and_bangs(front_rgba, bangs_out_path=bangs_path)
    head_path = out_dir / f"{prefix}_head.png"
    body_path = out_dir / f"{prefix}_body.png"
    neck_pivot_y = split_head_and_body(front_rgba, meta["faceBox"], head_path, body_path)
    meta["neckPivotY"] = neck_pivot_y

    res: dict = {
        "poses": {"front": str(front_path)},
        "headImagePath": str(head_path),
        "bodyImagePath": str(body_path),
        "rigMeta": meta,
    }
    if meta.get("hasBangsMask") and bangs_path.exists():
        res["bangsMaskPath"] = str(bangs_path)

    if action_path and action_path.exists():
        act_rgba = cv2.imread(str(action_path), cv2.IMREAD_UNCHANGED)
        if act_rgba is not None and act_rgba.shape[2] >= 4:
            act_bangs_path = out_dir / f"{prefix}_action_bangs.png"
            act_meta = detect_face_and_bangs(act_rgba, bangs_out_path=act_bangs_path)
            meta["actionFaceBox"] = act_meta["faceBox"]
            if act_meta.get("mouthAnchor"):
                meta["actionMouthAnchor"] = act_meta["mouthAnchor"]
            if act_meta.get("skinColor"):
                meta["actionSkinColor"] = act_meta["skinColor"]
            if act_meta.get("mouthSkinColor"):
                meta["actionMouthSkinColor"] = act_meta["mouthSkinColor"]
            if act_meta.get("hasBangsMask") and act_bangs_path.exists():
                res["actionBangsMaskPath"] = str(act_bangs_path)
            res["poses"]["action"] = str(action_path)
    return res


def split_three_pose_sheet(sheet_path: Path, out_dir: Path, prefix: str) -> dict:
    """
    Splits a 1x3 horizontal character turnaround sheet (Front | Action | Back) into 3 clean normalized RGBA PNGs,
    auto-detecting column split valleys so slightly uneven AI margins never slice off hands or hair!
    """
    bgr = cv2.imread(str(sheet_path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise RuntimeError(f"Cannot read sheet: {sheet_path}")
    h, w = bgr.shape[:2]

    # Detect background color from top/bottom borders to locate vertical empty valleys between the 3 poses
    border = np.concatenate([bgr[0:8, :, :].reshape(-1, 3), bgr[h - 8:h, :, :].reshape(-1, 3)], axis=0)
    bg_med = np.median(border, axis=0).astype(np.float32)
    diff = np.linalg.norm(bgr.astype(np.float32) - bg_med[None, None, :], axis=2)
    fg_col_energy = (diff > 28).mean(axis=0)  # 0..1 foreground density per column

    # Find best cut X near 1/3 (24%..42%) and near 2/3 (58%..76%)
    def find_valley(lo_frac: float, hi_frac: float) -> int:
        lo = int(w * lo_frac)
        hi = int(w * hi_frac)
        seg = fg_col_energy[lo:hi]
        # Smooth slightly to find widest clean gap
        smooth = np.convolve(seg, np.ones(11) / 11.0, mode="same")
        return lo + int(np.argmin(smooth))

    cut1 = find_valley(0.24, 0.42)
    cut2 = find_valley(0.58, 0.76)

    out_dir.mkdir(parents=True, exist_ok=True)
    slices = [
        ("front", bgr[:, 0:cut1]),
        ("action", bgr[:, cut1:cut2]),
        ("back", bgr[:, cut2:w]),
    ]

    result = {"poses": {}, "cutX": [cut1, cut2]}
    with tempfile.TemporaryDirectory() as td:
        for pose_name, sub_bgr in slices:
            raw_p = Path(td) / f"{pose_name}_raw.png"
            cv2.imwrite(str(raw_p), sub_bgr)
            rgba = clean_cutout_rgba(raw_p, prefer_vision=True)
            norm = normalize_sprite_canvas(rgba, out_w=1024, out_h=1280, pad_bottom=28)
            out_png = out_dir / f"{prefix}_{pose_name}.png"
            cv2.imwrite(str(out_png), norm)
            result["poses"][pose_name] = str(out_png)
            if pose_name == "front":
                bangs_path = out_dir / f"{prefix}_bangs.png"
                meta = detect_face_and_bangs(norm, bangs_out_path=bangs_path)
                head_path = out_dir / f"{prefix}_head.png"
                body_path = out_dir / f"{prefix}_body.png"
                meta["neckPivotY"] = split_head_and_body(norm, meta["faceBox"], head_path, body_path)
                result["rigMeta"] = meta
                result["headImagePath"] = str(head_path)
                result["bodyImagePath"] = str(body_path)
                if meta.get("hasBangsMask"):
                    result["bangsMaskPath"] = str(bangs_path)
            elif pose_name == "action":
                act_bangs_path = out_dir / f"{prefix}_action_bangs.png"
                act_meta = detect_face_and_bangs(norm, bangs_out_path=act_bangs_path)
                result.setdefault("rigMeta", {})["actionFaceBox"] = act_meta["faceBox"]
                if act_meta.get("mouthAnchor"):
                    result["rigMeta"]["actionMouthAnchor"] = act_meta["mouthAnchor"]
                if act_meta.get("skinColor"):
                    result["rigMeta"]["actionSkinColor"] = act_meta["skinColor"]
                if act_meta.get("mouthSkinColor"):
                    result["rigMeta"]["actionMouthSkinColor"] = act_meta["mouthSkinColor"]
                if act_meta.get("hasBangsMask"):
                    result["actionBangsMaskPath"] = str(act_bangs_path)

    return result


def process_single_character(in_path: Path, out_dir: Path, prefix: str, pose: str = "front") -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    rgba = clean_cutout_rgba(in_path, prefer_vision=True)
    norm = normalize_sprite_canvas(rgba, out_w=1024, out_h=1280, pad_bottom=28)
    out_png = out_dir / f"{prefix}_{pose}.png"
    cv2.imwrite(str(out_png), norm)
    if pose == "back":
        return {"poses": {"back": str(out_png)}, "rigMeta": {}}
    if pose == "action":
        act_bangs_path = out_dir / f"{prefix}_action_bangs.png"
        act_meta = detect_face_and_bangs(norm, bangs_out_path=act_bangs_path)
        res = {
            "poses": {"action": str(out_png)},
            "rigMeta": {
                "actionFaceBox": act_meta["faceBox"],
                "actionMouthAnchor": act_meta.get("mouthAnchor"),
                "actionSkinColor": act_meta.get("skinColor"),
                "actionMouthSkinColor": act_meta.get("mouthSkinColor"),
                "hasBeard": act_meta.get("hasBeard", False),
            },
        }
        if act_meta.get("hasBangsMask"):
            res["actionBangsMaskPath"] = str(act_bangs_path)
        return res
    bangs_path = out_dir / f"{prefix}_bangs.png"
    meta = detect_face_and_bangs(norm, bangs_out_path=bangs_path)
    head_path = out_dir / f"{prefix}_head.png"
    body_path = out_dir / f"{prefix}_body.png"
    meta["neckPivotY"] = split_head_and_body(norm, meta["faceBox"], head_path, body_path)
    res = {
        "poses": {"front": str(out_png)},
        "headImagePath": str(head_path),
        "bodyImagePath": str(body_path),
        "rigMeta": meta,
    }
    if meta.get("hasBangsMask"):
        res["bangsMaskPath"] = str(bangs_path)
    return res


def process_overlay_or_prop(in_path: Path, out_path: Path, mode: str) -> dict:
    """
    Processes transparent Foreground Framing Overlays (pillars/curtains) or Mid-Layer Props (tea table).
    For foreground frames, uses chroma/white center cutout so the central open window becomes 100% transparent!
    """
    bgr = cv2.imread(str(in_path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise RuntimeError(f"Cannot read overlay/prop: {in_path}")
    h, w = bgr.shape[:2]

    if mode == "foreground":
        # Reuse precision neon chroma-green cutout so muted bamboo leaves stay 100% green & intact!
        center_px = bgr[h // 2, w // 2].astype(np.float32)
        is_green = center_px[1] > 155 and (center_px[1] - max(center_px[0], center_px[2]) > 45)
        if is_green:
            rgba = chroma_or_white_cutout(bgr, "green")
        else:
            mask = np.zeros((h + 2, w + 2), np.uint8)
            work = bgr.copy()
            flags = 4 | (255 << 8) | cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE
            for sx, sy in [(w // 2, h // 2), (w // 2, h // 3), (w // 2, 2 * h // 3)]:
                cv2.floodFill(work, mask, (sx, sy), (0, 0, 0), (24, 24, 24), (24, 24, 24), flags=flags)
            alpha = 255 - mask[1:-1, 1:-1]
            alpha = cv2.GaussianBlur(alpha, (3, 3), 0.7)
            rgba = cv2.cvtColor(bgr, cv2.COLOR_BGR2BGRA)
            rgba[:, :, 3] = alpha
    else:
        rgba = clean_cutout_rgba(in_path, prefer_vision=True)
        # Tight crop for mid-layer prop
        a = rgba[:, :, 3]
        ys, xs = np.where(a > 24)
        if len(xs) > 0:
            rgba = rgba[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1]

    out_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out_path), rgba)
    return {"outPath": str(out_path), "width": int(rgba.shape[1]), "height": int(rgba.shape[0])}


def check_alpha_quality(rgba: np.ndarray) -> dict:
    """Verify 4 corners are transparent and opaque ratio is within valid cutout bounds."""
    h, w = rgba.shape[:2]
    alpha = rgba[:, :, 3]
    corners = [
        int(alpha[0, 0]),
        int(alpha[0, max(0, w - 1)]),
        int(alpha[max(0, h - 1), 0]),
        int(alpha[max(0, h - 1), max(0, w - 1)]),
    ]
    corner_max = max(corners)
    corners_transparent = corner_max < 15
    opaque_ratio = float(np.count_nonzero(alpha > 32)) / float(max(1, h * w))
    alpha_ok = corners_transparent and (0.06 <= opaque_ratio <= 0.85)
    return {
        "cornersTransparent": corners_transparent,
        "cornerMaxAlpha": corner_max,
        "opaqueRatio": round(opaque_ratio, 4),
        "alphaOk": alpha_ok,
    }


def process_papercut_standee(
    in_path: Path,
    out_path: Path,
    outline_px: int = 4,
    max_height: int = 768,
    extract_rig_meta: bool = False,
    rig_out_path: Path | None = None,
) -> dict:
    """
    Mini-Diorama Paper-Cut 2.5D Processor (`paper-cut` mode):
    Removes chroma-green (#00FF00) or white background via `clean_cutout_rgba`, tight-crops,
    resizes cleanly, adds crisp off-white paper-sticker outline (2-5px), verifies 4-corner
    alpha quality, and optionally extracts `rigMeta` (`mouthAnchor`, `skinColor`, `hasBeard`).
    """
    rgba = clean_cutout_rgba(in_path, prefer_vision=True)
    # Fallback: if Apple Vision failed to clear corners, retry with strict border flood-fill
    q0 = check_alpha_quality(rgba)
    if not q0["cornersTransparent"]:
        bgr = cv2.imread(str(in_path), cv2.IMREAD_COLOR)
        if bgr is not None:
            rgba = chroma_or_white_cutout(bgr, "auto")

    alpha = rgba[:, :, 3]
    ys, xs = np.where(alpha > 28)
    if len(xs) > 0:
        pad = max(8, outline_px * 3)
        y0 = max(0, int(ys.min()) - pad)
        y1 = min(rgba.shape[0], int(ys.max()) + 1 + pad)
        x0 = max(0, int(xs.min()) - pad)
        x1 = min(rgba.shape[1], int(xs.max()) + 1 + pad)
        rgba = rgba[y0:y1, x0:x1]

    # Resize down if huge so Three.js WebGL textures stay crisp & fast
    h, w = rgba.shape[:2]
    if h > max_height and max_height > 64:
        scale = max_height / float(h)
        rgba = cv2.resize(rgba, (max(1, int(w * scale)), max_height), interpolation=cv2.INTER_AREA)

    if outline_px > 0:
        h, w = rgba.shape[:2]
        pad = outline_px + 4
        padded = np.zeros((h + pad * 2, w + pad * 2, 4), dtype=np.uint8)
        padded[pad:pad + h, pad:pad + w] = rgba
        mask = (padded[:, :, 3] > 60).astype(np.uint8) * 255
        k = outline_px * 2 + 1
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
        dilated = cv2.dilate(mask, kernel, iterations=1)
        dilated = cv2.GaussianBlur(dilated, (3, 3), 0.6)

        # Composite original sprite over crisp off-white paper-cut border (#FAF8F5)
        out = np.zeros_like(padded)
        out[:, :, 0] = 245  # B
        out[:, :, 1] = 248  # G
        out[:, :, 2] = 250  # R
        out[:, :, 3] = dilated

        fg_a = (padded[:, :, 3].astype(np.float32) / 255.0)[:, :, None]
        bg_a = (out[:, :, 3].astype(np.float32) / 255.0)[:, :, None]
        comp_rgb = padded[:, :, :3].astype(np.float32) * fg_a + out[:, :, :3].astype(np.float32) * (1.0 - fg_a)
        comp_a = np.clip(fg_a + bg_a * (1.0 - fg_a), 0.0, 1.0)
        out[:, :, :3] = np.clip(comp_rgb, 0, 255).astype(np.uint8)
        out[:, :, 3] = np.clip(comp_a[:, :, 0] * 255.0, 0, 255).astype(np.uint8)
        rgba = out

    alpha_stats = check_alpha_quality(rgba)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out_path), rgba)

    result = {
        "outPath": str(out_path),
        "width": int(rgba.shape[1]),
        "height": int(rgba.shape[0]),
        "outlinePx": int(outline_px),
        **alpha_stats,
    }

    if extract_rig_meta:
        try:
            meta = detect_face_and_bangs(rgba, bangs_out_path=None)
            rig_meta = {
                "faceBox": meta.get("faceBox"),
                "mouthAnchor": meta.get("mouthAnchor"),
                "skinColor": meta.get("skinColor"),
                "mouthSkinColor": meta.get("mouthSkinColor"),
                "hasBeard": bool(meta.get("hasBeard", False)),
                "hasPrebakedOpenMouth": bool(meta.get("hasPrebakedOpenMouth", False)),
                "width": int(rgba.shape[1]),
                "height": int(rgba.shape[0]),
            }
            result["rigMeta"] = rig_meta
            target_rig = rig_out_path or out_path.with_suffix(".rig.json")
            target_rig.write_text(json.dumps(rig_meta, ensure_ascii=False, indent=2), encoding="utf-8")
            result["rigMetaPath"] = str(target_rig)
        except Exception as e:
            result["rigMetaError"] = str(e)

    return result


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)

    p_sheet = sub.add_parser("split-sheet")
    p_sheet.add_argument("--in", dest="inp", required=True)
    p_sheet.add_argument("--out-dir", required=True)
    p_sheet.add_argument("--prefix", required=True)

    p_single = sub.add_parser("character")
    p_single.add_argument("--in", dest="inp", required=True)
    p_single.add_argument("--out-dir", required=True)
    p_single.add_argument("--prefix", required=True)
    p_single.add_argument("--pose", choices=["front", "action", "back"], default="front")

    p_ov = sub.add_parser("overlay")
    p_ov.add_argument("--in", dest="inp", required=True)
    p_ov.add_argument("--out", required=True)
    p_ov.add_argument("--mode", choices=["foreground", "prop"], default="prop")

    p_rig = sub.add_parser("rig-existing")
    p_rig.add_argument("--front", required=True)
    p_rig.add_argument("--action", default="")
    p_rig.add_argument("--out-dir", required=True)
    p_rig.add_argument("--prefix", required=True)

    p_pc = sub.add_parser("paper-cut")
    p_pc.add_argument("--in", dest="inp", required=True)
    p_pc.add_argument("--out", required=True)
    p_pc.add_argument("--outline-px", type=int, default=4)
    p_pc.add_argument("--max-height", type=int, default=768)
    p_pc.add_argument("--rig-meta", action="store_true", help="Extract mouthAnchor, skinColor, hasBeard into .rig.json")
    p_pc.add_argument("--rig-out", default="")

    p_ca = sub.add_parser("check-alpha")
    p_ca.add_argument("--in", dest="inp", required=True)

    args = p.parse_args()
    if args.cmd == "split-sheet":
        out = split_three_pose_sheet(Path(args.inp), Path(args.out_dir), args.prefix)
    elif args.cmd == "character":
        out = process_single_character(Path(args.inp), Path(args.out_dir), args.prefix, pose=args.pose)
    elif args.cmd == "rig-existing":
        out = rig_existing_character(Path(args.front), Path(args.action) if args.action else None, Path(args.out_dir), args.prefix)
    elif args.cmd == "paper-cut":
        out = process_papercut_standee(
            Path(args.inp),
            Path(args.out),
            outline_px=args.outline_px,
            max_height=args.max_height,
            extract_rig_meta=bool(args.rig_meta),
            rig_out_path=Path(args.rig_out) if args.rig_out else None,
        )
    elif args.cmd == "check-alpha":
        img = cv2.imread(str(args.inp), cv2.IMREAD_UNCHANGED)
        if img is None:
            out = {"alphaOk": False, "error": f"Cannot read image: {args.inp}"}
        elif img.ndim < 3 or img.shape[2] < 4:
            out = {"alphaOk": False, "cornersTransparent": False, "opaqueRatio": 1.0, "width": int(img.shape[1]), "height": int(img.shape[0])}
        else:
            out = {"width": int(img.shape[1]), "height": int(img.shape[0]), **check_alpha_quality(img)}
    else:
        out = process_overlay_or_prop(Path(args.inp), Path(args.out), args.mode)

    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
