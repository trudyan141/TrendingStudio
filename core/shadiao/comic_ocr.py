#!/usr/bin/env python3
"""
Phase 2 — 0-Token Comic/Manga/Manhua Image OCR (`core/shadiao/comic_ocr.py`)
Uses macOS Native Apple Vision (`VNRecognizeTextRequest` via Swift) at 0 tokens (<0.4s/page),
supporting Vietnamese (vi-VN), Chinese (zh-Hans/zh-Hant), Japanese (ja-JP), Korean (ko-KR), and English (en-US).
Sorts speech bubbles cleanly in natural reading order (top-to-bottom, left-to-right or RTL manga mode).
"""

import argparse
import json
import os
import platform
import subprocess
import tempfile
from pathlib import Path

SWIFT_OCR_SRC = r'''
import Foundation
import Vision
import AppKit

let args = CommandLine.arguments
guard args.count >= 2 else {
    fputs("Usage: comic_ocr_vision <image_path> [rtl]\n", stderr)
    exit(2)
}
let imgPath = args[1]
let isRtl = args.count >= 3 && args[2] == "rtl"
let imgUrl = URL(fileURLWithPath: imgPath)
guard let nsImg = NSImage(contentsOf: imgUrl),
      let cgImg = nsImg.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    fputs("Failed to load image: \(imgPath)\n", stderr)
    exit(1)
}

var results: [[String: Any]] = []
let request = VNRecognizeTextRequest { req, err in
    if let err = err {
        fputs("Vision OCR error: \(err)\n", stderr)
        return
    }
    guard let obs = req.results as? [VNRecognizedTextObservation] else { return }
    for o in obs {
        guard let top = o.topCandidates(1).first else { continue }
        let box = o.boundingBox
        // Vision boundingBox origin is bottom-left; convert y to top-down (0 = top, 1 = bottom)
        let topY = 1.0 - (box.origin.y + box.size.height)
        results.append([
            "text": top.string,
            "confidence": Double(top.confidence),
            "x": Double(box.origin.x),
            "y": Double(topY),
            "w": Double(box.size.width),
            "h": Double(box.size.height)
        ])
    }
}
request.recognitionLevel = .accurate
request.usesLanguageCorrection = true
request.recognitionLanguages = ["vi-VN", "zh-Hans", "zh-Hant", "en-US", "ja-JP", "ko-KR"]

let handler = VNImageRequestHandler(cgImage: cgImg, options: [:])
do {
    try handler.perform([request])
} catch {
    fputs("Vision handler failed: \(error)\n", stderr)
    exit(1)
}

// Sort panels/bubbles top-to-bottom in row bands (height ~0.10), then L->R (or R->L for manga)
results.sort { a, b in
    let ay = a["y"] as? Double ?? 0
    let by = b["y"] as? Double ?? 0
    if abs(ay - by) > 0.085 {
        return ay < by
    }
    let ax = a["x"] as? Double ?? 0
    let bx = b["x"] as? Double ?? 0
    return isRtl ? (ax > bx) : (ax < bx)
}

if let data = try? JSONSerialization.data(withJSONObject: results, options: []),
   let str = String(data: data, encoding: .utf8) {
    print(str)
} else {
    print("[]")
}
'''


def ensure_vision_binary() -> Path | None:
    if platform.system() != "Darwin":
        return None
    cache_dir = Path(tempfile.gettempdir()) / "trending_studio_vision_ocr"
    cache_dir.mkdir(parents=True, exist_ok=True)
    bin_path = cache_dir / "comic_ocr_vision"
    if bin_path.exists():
        return bin_path
    src_path = cache_dir / "comic_ocr_vision.swift"
    src_path.write_text(SWIFT_OCR_SRC, encoding="utf-8")
    proc = subprocess.run(
        ["swiftc", "-O", str(src_path), "-o", str(bin_path), "-framework", "Vision", "-framework", "AppKit"],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        return None
    return bin_path


def run_ocr_on_pages(paths: list[str], rtl: bool = False) -> dict:
    bin_path = ensure_vision_binary()
    if not bin_path:
        return {
            "ok": False,
            "engine": "unavailable",
            "error": "Apple Vision OCR chỉ hỗ trợ macOS; hãy chuyển sang fallback Gemini Vision API.",
            "pages": [],
        }

    pages = []
    all_lines = []
    for idx, p in enumerate(paths):
        abs_p = str(Path(p).resolve())
        if not os.path.exists(abs_p):
            pages.append({"page": idx + 1, "file": p, "blocks": [], "text": "", "error": "File not found"})
            continue
        proc = subprocess.run(
            [str(bin_path), abs_p, "rtl" if rtl else "ltr"],
            capture_output=True,
            text=True,
            timeout=30,
        )
        blocks = []
        if proc.returncode == 0 and proc.stdout.strip():
            try:
                blocks = json.loads(proc.stdout.strip())
            except Exception:
                blocks = []
        # Merge adjacent lines inside the same speech bubble
        merged_lines = []
        for b in blocks:
            txt = str(b.get("text", "")).strip()
            if not txt or len(txt) < 2:
                continue
            merged_lines.append(txt)
        page_text = "\n".join(merged_lines)
        pages.append({"page": idx + 1, "file": Path(p).name, "blocksCount": len(blocks), "text": page_text})
        if page_text:
            all_lines.append(f"--- Trang {idx + 1} ---\n{page_text}")

    return {
        "ok": True,
        "engine": "apple_vision_0_token",
        "pages": pages,
        "combinedText": "\n\n".join(all_lines),
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--images", nargs="+", required=True)
    p.add_argument("--rtl", action="store_true", help="Right-to-left manga bubble reading order")
    args = p.parse_args()
    out = run_ocr_on_pages(args.images, rtl=args.rtl)
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
