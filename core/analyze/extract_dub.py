"""Deep-extract a video for localization at 0 LLM tokens.

Upgraded Pipeline (v2):
  1. Optional Demucs-MLX vocal/BGM separation FIRST -> feeds clean vocals into Whisper & F0!
  2. faster-whisper (default: large-v3-turbo) with language-aware initial_prompt + word_timestamps + gentle VAD.
  3. Optional native macOS Apple Vision OCR on burned-in subtitles (0 tokens, Neural Engine):
     - Cross-verifies ASR homophones (e.g. CJK names/tech terms like "GLM升到5.4", "防欠费").
     - Rescues dialogue dropped during quiet/overlapping gaps.
     - Auto-detects exact burned-in subtitle band (yPct, hPct) for clean overlay/blur.
  4. Per-segment F0 pitch -> 1-D 2-means speaker/gender split.

Output: <out>/transcript_source.json (+ <out>/bgm_only.wav when Demucs is available)
"""

import argparse
import difflib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import certifi
import numpy as np

os.environ.setdefault("SSL_CERT_FILE", certifi.where())
os.environ.setdefault("REQUESTS_CA_BUNDLE", certifi.where())

from faster_whisper import WhisperModel

SR = 16000
ROOT = Path(__file__).resolve().parents[2]
SWIFT_SRC = Path(__file__).resolve().parent / "macos_ocr.swift"
OCR_BIN = ROOT / "workspace/.cache/macos_ocr"

WATERMARK_RE = re.compile(
    r"(bilibili|b站|tiktok|douyin|抖音|快手|小红书|updream|capcut|剪映|watermark|liblf|lafbal|@[\w\u4e00-\u9fff]+)",
    re.I,
)
CJK_RE = re.compile(r"[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]")
PUNCT_ONLY_RE = re.compile(r"^[\s\W_]+$", re.U)


def progress(pct: int, msg: str) -> None:
    print(f"PROGRESS:{pct}:{msg}", file=sys.stderr, flush=True)


def decode_audio(ffmpeg: str, media: Path) -> np.ndarray:
    raw = subprocess.check_output(
        [ffmpeg, "-v", "quiet", "-i", str(media), "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"]
    )
    return np.frombuffer(raw, dtype=np.float32)


def probe_video_dims(ffmpeg: str, video: Path) -> tuple[int, int]:
    try:
        import cv2  # type: ignore

        cap = cv2.VideoCapture(str(video))
        w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        cap.release()
        if w > 0 and h > 0:
            return w, h
    except Exception:
        pass
    return 1080, 1920


def median_f0(chunk: np.ndarray) -> float | None:
    """Median fundamental frequency (Hz) via autocorrelation on voiced frames."""
    frame, hop = int(0.04 * SR), int(0.02 * SR)
    lo, hi = int(SR / 420), int(SR / 70)
    vals: list[float] = []
    if len(chunk) < frame * 3:
        return None
    gate = max(0.008, float(np.percentile(np.abs(chunk), 60)))
    for i in range(0, len(chunk) - frame, hop):
        f = chunk[i : i + frame]
        if float(np.sqrt(np.mean(f * f))) < gate:
            continue
        f = f - f.mean()
        ac = np.correlate(f, f, mode="full")[frame - 1 :]
        if ac[0] <= 0:
            continue
        seg = ac[lo:hi]
        if len(seg) == 0:
            continue
        peak = int(np.argmax(seg))
        if seg[peak] / ac[0] < 0.3:  # weak periodicity -> unvoiced
            continue
        vals.append(SR / (lo + peak))
    if len(vals) < 5:
        return None
    return float(np.median(vals))


def split_speakers(f0s: list[float | None]) -> tuple[list[int], dict[int, float]]:
    """1-D 2-means. Returns per-segment cluster index and cluster mean F0."""
    valid = [(i, f) for i, f in enumerate(f0s) if f]
    if len(valid) < 4:
        return [0] * len(f0s), {0: float(np.mean([f for _, f in valid])) if valid else 0.0}
    xs = np.array([f for _, f in valid])
    c = np.array([xs.min(), xs.max()], dtype=float)
    for _ in range(25):
        lab = np.argmin(np.abs(xs[:, None] - c[None, :]), axis=1)
        for k in (0, 1):
            if np.any(lab == k):
                c[k] = xs[lab == k].mean()
    sizes = [int(np.sum(lab == 0)), int(np.sum(lab == 1))]
    if abs(c[0] - c[1]) < 38 or min(sizes) < max(2, int(0.12 * len(xs))):
        return [0] * len(f0s), {0: float(xs.mean())}
    order = [int(np.argmax(sizes)), int(np.argmin(sizes))]  # SPEAKER_00 = most talkative
    remap = {order[0]: 0, order[1]: 1}
    assign = [0] * len(f0s)
    for (i, _), l in zip(valid, lab):
        assign[i] = remap[int(l)]
    for i, f in enumerate(f0s):  # segments with no pitch -> nearest in time
        if not f:
            prev = next((assign[j] for j in range(i - 1, -1, -1) if f0s[j]), 0)
            assign[i] = prev
    return assign, {remap[k]: float(c[k]) for k in (0, 1)}


def try_demucs(ffmpeg: str, video: Path, out: Path) -> tuple[dict, Path | None]:
    """Vocal/BGM split (prefers Apple Silicon demucs-mlx). Returns (meta, vocals_path)."""
    wav = out / "_audio_full.wav"
    vocals_out = out / "_vocals_tmp.wav"
    subprocess.run([ffmpeg, "-y", "-v", "quiet", "-i", str(video), "-ar", "44100", "-ac", "2", str(wav)], check=True)
    try:
        try:
            import demucs_mlx  # type: ignore

            sep = demucs_mlx.Separator(model="htdemucs")
            _, stems = sep.separate_audio_file(str(wav))
            no_vocals = sum(v for k, v in stems.items() if k != "vocals")
            demucs_mlx.save_audio(no_vocals, str(out / "bgm_only.wav"), samplerate=sep.samplerate)
            if "vocals" in stems:
                demucs_mlx.save_audio(stems["vocals"], str(vocals_out), samplerate=sep.samplerate)
            return {"available": True, "bgmPath": "bgm_only.wav", "engine": "demucs-mlx"}, (
                vocals_out if vocals_out.exists() else None
            )
        except ImportError:
            pass
        except Exception as exc:
            return {"available": False, "reason": f"demucs-mlx lỗi: {str(exc)[-160:]}"}, None

        py = sys.executable
        probe = subprocess.run([py, "-c", "import demucs"], capture_output=True)
        if probe.returncode != 0:
            return {"available": False, "reason": "demucs chưa được cài (pip install demucs-mlx) — dùng BGM CC0 thay thế"}, None
        stems_dir = out / "_stems"
        r = subprocess.run(
            [py, "-m", "demucs", "--two-stems", "vocals", "-o", str(stems_dir), str(wav)], capture_output=True, text=True
        )
        found = list(stems_dir.rglob("no_vocals.wav"))
        found_v = list(stems_dir.rglob("vocals.wav"))
        if r.returncode != 0 or not found:
            return {"available": False, "reason": f"demucs lỗi: {r.stderr.strip()[-160:]}"}, None
        shutil.copy(found[0], out / "bgm_only.wav")
        if found_v:
            shutil.copy(found_v[0], vocals_out)
        shutil.rmtree(stems_dir, ignore_errors=True)
        return {"available": True, "bgmPath": "bgm_only.wav", "engine": "demucs"}, (
            vocals_out if vocals_out.exists() else None
        )
    finally:
        wav.unlink(missing_ok=True)


def build_initial_prompt(lang: str, title: str) -> str | None:
    clean_title = re.sub(r"\s+", " ", (title or "").strip())[:90]
    hint_zh = lang == "zh" or (lang == "auto" and bool(re.search(r"[\u4e00-\u9fff]", clean_title)))
    if hint_zh:
        base = "以下是简体中文普通话视频对白字幕，请准确识别人名、AI模型名、科技词汇和网络热词。"
        return f"{base}视频标题：{clean_title}" if clean_title else base
    if lang == "ja":
        return f"以下は日本語の動画字幕です。人名や専門用語を正確に書き起こしてください。{clean_title}".strip()
    if lang == "ko":
        return f"다음은 한국어 영상 대사 자막입니다. 고유명사와 신조어를 정확히 받아적어 주세요. {clean_title}".strip()
    if lang == "vi":
        return f"Phụ đề tiếng Việt chuẩn có dấu, giữ đúng tên riêng và thuật ngữ. {clean_title}".strip()
    return f"Accurate transcript with proper nouns and terms. Video title: {clean_title}" if clean_title else None


def analyze_music_beats(audio: np.ndarray, sr: int = SR) -> dict:
    """Zero-dependency pure-numpy beat/onset & RMS energy analyzer (<0.4s for 3-min song).

    Returns:
      {
        "bpm": float,
        "energyStepSec": 0.5,
        "energyCurve": list[float],   # 0..1 normalized loudness per 0.5s (chorus >= 0.68)
        "beats": list[float],         # detected beat/onset timestamps in seconds
      }
    """
    n = len(audio)
    if n < sr // 2:
        return {"bpm": 100.0, "energyStepSec": 0.5, "energyCurve": [], "beats": []}

    # 1. RMS energy curve every 0.5s (for verse vs chorus / glow intensity)
    step_sec = 0.5
    step_samples = max(1, int(step_sec * sr))
    n_steps = max(1, n // step_samples)
    rms_vals: list[float] = []
    for i in range(n_steps):
        seg = audio[i * step_samples : (i + 1) * step_samples]
        rms_vals.append(float(np.sqrt(np.mean(seg * seg) + 1e-12)))
    rms_arr = np.array(rms_vals, dtype=np.float32)
    p95 = float(np.percentile(rms_arr, 95)) or 1e-6
    p10 = float(np.percentile(rms_arr, 10))
    span = max(1e-6, p95 - p10)
    energy_curve = [round(float(np.clip((v - p10) / span, 0.0, 1.0)), 3) for v in rms_arr]

    # 2. Spectral flux onset envelope (weighted toward kick/bass/snare 40Hz..3500Hz)
    win_size = 1024
    hop = 512  # 32ms at 16kHz
    n_frames = max(0, (n - win_size) // hop)
    if n_frames < 12:
        return {"bpm": 100.0, "energyStepSec": step_sec, "energyCurve": energy_curve, "beats": []}

    hann = np.hanning(win_size).astype(np.float32)
    # Vectorized framing via stride_tricks
    shape = (n_frames, win_size)
    strides = (audio.strides[0] * hop, audio.strides[0])
    frames = np.lib.stride_tricks.as_strided(audio, shape=shape, strides=strides) * hann
    spec = np.abs(np.fft.rfft(frames, axis=1))
    freqs = np.fft.rfftfreq(win_size, d=1.0 / sr)
    # Emphasize bass/kick (40-250Hz: 2.2x) + snare/percussion (250-3200Hz: 1.0x)
    weights = np.where((freqs >= 40) & (freqs <= 250), 2.2, np.where((freqs > 250) & (freqs <= 3200), 1.0, 0.25)).astype(np.float32)
    log_spec = np.log1p(spec * 8.0) * weights
    diff = np.maximum(0.0, np.diff(log_spec, axis=0))
    flux = np.mean(diff, axis=1)

    # Adaptive local threshold (moving average over ~1.0s)
    k = max(5, int(round(1.0 / (hop / sr))))
    kernel = np.ones(k, dtype=np.float32) / k
    local_mean = np.convolve(flux, kernel, mode="same")
    local_std = np.sqrt(np.maximum(0.0, np.convolve((flux - local_mean) ** 2, kernel, mode="same")))
    thresh = local_mean + 0.85 * local_std + 0.015

    # Peak picking with minimum spacing 0.28s (~214 BPM max)
    min_gap = max(1, int(round(0.28 / (hop / sr))))
    beats: list[float] = []
    last_idx = -min_gap
    for i in range(1, len(flux) - 1):
        if i - last_idx < min_gap:
            continue
        if flux[i] > thresh[i] and flux[i] >= flux[i - 1] and flux[i] >= flux[i + 1]:
            beats.append(round((i + 1) * hop / sr, 3))
            last_idx = i

    # Estimate BPM from median inter-beat interval (folded into 70..165 BPM)
    bpm = 100.0
    if len(beats) >= 4:
        ibis = np.diff(np.array(beats))
        valid_ibis = ibis[(ibis >= 0.28) & (ibis <= 1.5)]
        if len(valid_ibis) >= 3:
            med_ibi = float(np.median(valid_ibis))
            est = 60.0 / max(0.25, med_ibi)
            while est < 70:
                est *= 2.0
            while est > 165:
                est /= 2.0
            bpm = round(est, 1)

    return {
        "bpm": bpm,
        "energyStepSec": step_sec,
        "energyCurve": energy_curve,
        "beats": beats[:2400],
    }


def split_whisper_segment(seg) -> list[tuple[float, float, str, list[dict]]]:
    """Refine timestamps using word_timestamps and split overly long segments cleanly."""
    txt = (seg.text or "").strip()
    if not txt or PUNCT_ONLY_RE.match(txt):
        return []
    words = getattr(seg, "words", None) or []
    if not words:
        return [(float(seg.start), float(seg.end), txt, [])]

    def pack_words(wlist: list) -> list[dict]:
        out: list[dict] = []
        for x in wlist:
            wt = (getattr(x, "word", "") or "").strip()
            if not wt:
                continue
            out.append({"start": round(float(x.start), 3), "end": round(float(x.end), 3), "word": wt})
        return out

    start = float(words[0].start)
    end = float(words[-1].end)
    if end <= start:
        start, end = float(seg.start), float(seg.end)

    is_cjk = len(CJK_RE.findall(txt)) >= max(2, len(txt) // 3)
    too_long = (end - start > 5.2) or (is_cjk and len(txt) > 26) or (not is_cjk and len(txt.split()) > 18)
    if not too_long or len(words) < 3:
        return [(start, end, txt, pack_words(words))]

    chunks: list[tuple[float, float, str, list[dict]]] = []
    cur_words: list = []
    for idx, w in enumerate(words):
        cur_words.append(w)
        nxt = words[idx + 1] if idx + 1 < len(words) else None
        cur_text = "".join(x.word for x in cur_words).strip()
        cur_dur = float(cur_words[-1].end) - float(cur_words[0].start)
        gap = (float(nxt.start) - float(w.end)) if nxt else 9.0
        ends_punct = bool(re.search(r"[。！？!?；;.,，]\s*$", w.word))
        char_len = len(cur_text)
        word_len = len(cur_text.split())
        should_cut = (
            nxt is None
            or (ends_punct and cur_dur >= 1.2)
            or (gap >= 0.42 and cur_dur >= 1.0)
            or (is_cjk and char_len >= 22)
            or (not is_cjk and word_len >= 15)
            or cur_dur >= 4.8
        )
        if should_cut and cur_text and not PUNCT_ONLY_RE.match(cur_text):
            chunks.append((float(cur_words[0].start), float(cur_words[-1].end), cur_text, pack_words(cur_words)))
            cur_words = []
    return chunks or [(start, end, txt, pack_words(words))]


def ensure_macos_ocr() -> Path | None:
    if platform.system() != "Darwin":
        return None
    if not SWIFT_SRC.exists():
        return None
    OCR_BIN.parent.mkdir(parents=True, exist_ok=True)
    need_build = not OCR_BIN.exists() or OCR_BIN.stat().st_mtime < SWIFT_SRC.stat().st_mtime
    if need_build:
        swiftc = shutil.which("swiftc")
        if not swiftc:
            return None
        r = subprocess.run([swiftc, "-O", str(SWIFT_SRC), "-o", str(OCR_BIN)], capture_output=True, text=True)
        if r.returncode != 0 or not OCR_BIN.exists():
            return None
    return OCR_BIN


def text_similarity(a: str, b: str) -> float:
    na = re.sub(r"[\s\W_]+", "", a.lower(), flags=re.U)
    nb = re.sub(r"[\s\W_]+", "", b.lower(), flags=re.U)
    if not na or not nb:
        return 0.0
    return float(difflib.SequenceMatcher(None, na, nb).ratio())


def ocr_langs_for(source_lang: str) -> str:
    m = {
        "zh": "zh-Hans,zh-Hant,en-US",
        "ja": "ja-JP,en-US,zh-Hans",
        "ko": "ko-KR,en-US",
        "vi": "vi-VN,en-US",
        "en": "en-US,zh-Hans",
    }
    return m.get((source_lang or "").lower()[:2], "zh-Hans,zh-Hant,en-US,ja-JP,ko-KR,vi-VN")


def run_burned_sub_ocr(
    video: Path,
    raw_segments: list[tuple[float, float, str]],
    duration: float,
    source_lang: str,
) -> dict:
    """Sample burned-in subtitles via native macOS Vision OCR (0 tokens)."""
    ocr_bin = ensure_macos_ocr()
    if not ocr_bin:
        return {"available": False, "reason": "macOS Vision OCR không khả dụng", "segOcr": {}, "rescued": [], "detectedBand": None}
    try:
        import cv2  # type: ignore
    except Exception:
        return {"available": False, "reason": "Thiếu opencv-python (cv2)", "segOcr": {}, "rescued": [], "detectedBand": None}

    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        return {"available": False, "reason": "Không mở được video để OCR", "segOcr": {}, "rescued": [], "detectedBand": None}

    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
    crop_top_frac = 0.52  # Scan bottom 48% (covers both 16:9 bottom subs and 9:16 lower-third subs)
    crop_y0 = int(h * crop_top_frac)

    # Build sample plan: segment midpoints + gap probes
    probes: list[dict] = []
    for idx, (s, e, _) in enumerate(raw_segments):
        dur = max(0.1, e - s)
        if dur > 3.2:
            probes.append({"id": f"s{idx}_a", "kind": "seg", "segIdx": idx, "t": s + dur * 0.35})
            probes.append({"id": f"s{idx}_b", "kind": "seg", "segIdx": idx, "t": s + dur * 0.72})
        else:
            probes.append({"id": f"s{idx}_m", "kind": "seg", "segIdx": idx, "t": s + dur * 0.50})

    # Add gap probes to rescue dialogue dropped by Whisper
    gap_windows: list[tuple[float, float]] = []
    prev_end = 0.0
    for s, e, _ in raw_segments:
        if s - prev_end >= 2.2:
            gap_windows.append((prev_end + 0.35, s - 0.25))
        prev_end = max(prev_end, e)
    if duration - prev_end >= 2.4:
        gap_windows.append((prev_end + 0.35, duration - 0.35))

    gap_idx = 0
    for gs, ge in gap_windows:
        t = gs
        while t < ge and len(probes) < 185:
            probes.append({"id": f"g{gap_idx}", "kind": "gap", "t": t, "gapStart": gs, "gapEnd": ge})
            gap_idx += 1
            t += 1.35

    # Cap total probes to keep OCR blazing fast
    if len(probes) > 185:
        step = len(probes) / 185.0
        probes = [probes[int(i * step)] for i in range(185)]

    seg_ocr: dict[int, list[tuple[str, float]]] = {}
    gap_hits: list[tuple[float, str, float]] = []
    band_boxes: list[tuple[float, float]] = []

    with tempfile.TemporaryDirectory(prefix="dub_ocr_") as td:
        manifest: list[dict] = []
        probe_by_id: dict[str, dict] = {}
        for p in probes:
            cap.set(cv2.CAP_PROP_POS_MSEC, max(0.0, p["t"]) * 1000.0)
            ok, frame = cap.read()
            if not ok or frame is None:
                continue
            crop = frame[crop_y0:h, 0:w]
            jpg = os.path.join(td, f"{p['id']}.jpg")
            cv2.imwrite(jpg, crop, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
            manifest.append({"id": p["id"], "path": jpg})
            probe_by_id[p["id"]] = p
        cap.release()

        if not manifest:
            return {"available": True, "matched": 0, "segOcr": {}, "rescued": [], "detectedBand": None}

        mpath = os.path.join(td, "manifest.json")
        Path(mpath).write_text(json.dumps(manifest), encoding="utf-8")
        proc = subprocess.run(
            [str(ocr_bin), mpath, ocr_langs_for(source_lang)],
            capture_output=True,
            text=True,
            timeout=90,
        )
        if proc.returncode != 0 or not proc.stdout.strip():
            return {"available": False, "reason": f"OCR lỗi: {proc.stderr[-120:]}", "segOcr": {}, "rescued": [], "detectedBand": None}

        ocr_rows = json.loads(proc.stdout)
        for row in ocr_rows:
            pid = row.get("id", "")
            p = probe_by_id.get(pid)
            if not p:
                continue
            # Filter centered subtitle boxes (reject right/left corner watermarks & tiny noise)
            accepted: list[dict] = []
            for b in row.get("boxes") or []:
                txt = (b.get("text") or "").strip()
                conf = float(b.get("confidence") or 0.0)
                x, y, bw, bh = float(b["x"]), float(b["y"]), float(b["w"]), float(b["h"])
                xc = x + bw / 2.0
                if not txt or PUNCT_ONLY_RE.match(txt) or WATERMARK_RE.search(txt):
                    continue
                if conf < 0.35 or bw < 0.04:
                    continue
                if abs(xc - 0.5) > 0.24:
                    continue
                y_full = crop_top_frac + y * (1.0 - crop_top_frac)
                h_full = bh * (1.0 - crop_top_frac)
                if h_full < 0.025 or h_full > 0.24:
                    continue
                accepted.append({"text": txt, "conf": conf, "y": y_full, "h": h_full, "x": x})

            if not accepted:
                continue
            # Prefer bottom-most subtitle band if multiple rows exist; keep up to 2 stacked subtitle lines
            accepted.sort(key=lambda b: (round(b["y"], 2), b["x"]))
            best_text = " ".join(b["text"] for b in accepted[:2]).strip()
            best_conf = float(np.mean([b["conf"] for b in accepted[:2]]))
            for b in accepted[:2]:
                band_boxes.append((b["y"], b["h"]))

            if p["kind"] == "seg":
                seg_ocr.setdefault(p["segIdx"], []).append((best_text, best_conf))
            else:
                gap_hits.append((p["t"], best_text, best_conf))

    # Pick best OCR per segment
    seg_ocr_best: dict[int, tuple[str, float]] = {}
    for idx, cands in seg_ocr.items():
        asr_txt = raw_segments[idx][2]
        # Score by similarity to ASR + confidence + non-trivial length
        best = max(cands, key=lambda c: (text_similarity(asr_txt, c[0]) * 0.7 + c[1] * 0.3, len(c[0])))
        seg_ocr_best[idx] = best

    # Group consecutive identical gap hits into rescued segments
    rescued: list[dict] = []
    gap_hits.sort(key=lambda x: x[0])
    i = 0
    while i < len(gap_hits):
        t0, txt0, c0 = gap_hits[i]
        t1 = t0
        confs = [c0]
        j = i + 1
        while j < len(gap_hits) and gap_hits[j][0] - t1 <= 1.8 and text_similarity(txt0, gap_hits[j][1]) >= 0.72:
            t1 = gap_hits[j][0]
            confs.append(gap_hits[j][2])
            if len(gap_hits[j][1]) > len(txt0) and gap_hits[j][2] >= c0:
                txt0 = gap_hits[j][1]
            j += 1
        avg_c = float(np.mean(confs))
        if len(txt0) >= 2 and avg_c >= 0.45:
            # Avoid duplicating an immediately adjacent Whisper segment's text
            dup = False
            for s, e, at in raw_segments:
                if abs(s - t0) < 2.2 or abs(e - t1) < 2.2:
                    if text_similarity(txt0, at) >= 0.65:
                        dup = True
                        break
            if not dup:
                rs = max(0.0, t0 - 0.55)
                re_ = min(duration, max(t1 + 0.65, rs + 1.4))
                rescued.append({"start": round(rs, 2), "end": round(re_, 2), "text": txt0, "ocrConfidence": round(avg_c, 2)})
        i = j

    detected_band = None
    if len(band_boxes) >= 3:
        y_med = float(np.median([b[0] for b in band_boxes]))
        h_med = float(np.median([b[1] for b in band_boxes]))
        y_pct = round(max(0.05, min(0.92, y_med - 0.025)), 3)
        h_pct = round(max(0.09, min(0.32, h_med + 0.045)), 3)
        if y_pct + h_pct > 0.99:
            y_pct = round(max(0.05, 0.99 - h_pct), 3)
        detected_band = {"yPct": y_pct, "hPct": h_pct}

    return {
        "available": True,
        "engine": "apple-vision-ocr",
        "matched": len(seg_ocr_best),
        "rescuedCount": len(rescued),
        "segOcr": seg_ocr_best,
        "rescued": rescued,
        "detectedBand": detected_band,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--ffmpeg", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--model", default="large-v3-turbo")
    ap.add_argument("--lang", default="auto")
    ap.add_argument("--title", default="")
    ap.add_argument("--separate", action="store_true")
    ap.add_argument("--no-ocr", action="store_true")
    ap.add_argument("--beats-only", action="store_true")
    a = ap.parse_args()

    video, out = Path(a.video), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    if a.beats_only:
        bgm_wav = out / "bgm_only.wav"
        beat_src = bgm_wav if bgm_wav.exists() else video
        beat_audio = decode_audio(a.ffmpeg, beat_src)
        music_analysis = analyze_music_beats(beat_audio, SR)
        (out / "music_beats.json").write_text(json.dumps(music_analysis, indent=2), encoding="utf-8")
        print(json.dumps({"ok": True, "bpm": music_analysis["bpm"], "beats": len(music_analysis["beats"])}))
        return

    w, h = probe_video_dims(a.ffmpeg, video)

    # Step 1: Demucs vocal/BGM split FIRST so Whisper & F0 run on clean vocals!
    separation: dict = {"available": False, "reason": "Bỏ qua (không bật tách BGM)"}
    vocals_path: Path | None = None
    if a.separate:
        progress(6, "Đang tách giọng & nhạc nền (Demucs MLX) để nhận diện lời thoại sạch hơn…")
        separation, vocals_path = try_demucs(a.ffmpeg, video, out)

    try:
        progress(22, "Đang giải mã âm thanh…")
        audio_src = vocals_path if vocals_path and vocals_path.exists() else video
        audio = decode_audio(a.ffmpeg, audio_src)
        duration = round(len(audio) / SR, 2)

        chosen_model = a.model
        progress(28, f"Đang tải mô hình nhận diện (faster-whisper {chosen_model})…")
        try:
            model = WhisperModel(chosen_model, device="cpu", compute_type="int8", cpu_threads=4)
        except Exception as exc:
            if chosen_model != "small":
                progress(30, f"Không tải được {chosen_model}, lùi về small… ({str(exc)[:60]})")
                chosen_model = "small"
                model = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=4)
            else:
                raise

        init_prompt = build_initial_prompt(a.lang, a.title)
        progress(34, f"Đang bóc tách lời thoại ({chosen_model})…")
        seg_iter, info = model.transcribe(
            audio,
            language=None if a.lang == "auto" else a.lang,
            beam_size=5,
            best_of=5,
            vad_filter=True,
            vad_parameters={
                "threshold": 0.32,
                "min_speech_duration_ms": 180,
                "min_silence_duration_ms": 350,
                "speech_pad_ms": 220,
            },
            word_timestamps=True,
            condition_on_previous_text=True,
            initial_prompt=init_prompt,
        )

        raw: list[tuple[float, float, str, list[dict]]] = []
        last_txt = ""
        repeat_count = 0
        for s in seg_iter:
            for st, en, txt, seg_words in split_whisper_segment(s):
                if txt == last_txt and len(txt) <= 8:
                    repeat_count += 1
                    if repeat_count >= 2:
                        continue
                else:
                    last_txt = txt
                    repeat_count = 0
                raw.append((st, en, txt, seg_words))
            progress(34 + min(36, int(36 * s.end / max(duration, 1))), "Đang nhận diện lời thoại…")

        # Step 2: Native macOS Vision OCR on burned-in subtitles (0 tokens!)
        ocr_info: dict = {"available": False, "reason": "Đã tắt OCR"}
        if not a.no_ocr:
            progress(74, "Đang đọc phụ đề gốc trên video (Apple Vision OCR — 0 token)…")
            ocr_info = run_burned_sub_ocr(video, [(s, e, t) for s, e, t, _ in raw], duration, info.language)

        # Merge ASR + OCR + Rescued Gap Segments
        merged: list[dict] = []
        seg_ocr_map = ocr_info.get("segOcr") or {}
        is_cjk_lang = (info.language or "").lower() in ("zh", "ja", "ko")

        for idx, (s, e, asr_txt, seg_words) in enumerate(raw):
            entry: dict = {
                "start": round(s, 2),
                "end": round(e, 2),
                "text": asr_txt,
                "asrText": asr_txt,
                "source": "asr",
            }
            if seg_words:
                entry["words"] = seg_words
            if idx in seg_ocr_map:
                ocr_txt_raw, ocr_conf = seg_ocr_map[idx]
                ocr_txt = re.sub(r"[、,，。）)\]]+$", "", ocr_txt_raw).strip() or ocr_txt_raw
                sim = text_similarity(asr_txt, ocr_txt)
                entry["ocrText"] = ocr_txt
                entry["ocrConfidence"] = round(ocr_conf, 2)
                entry["ocrMatch"] = round(sim, 2)
                # Prefer burned-in subtitle ONLY when it represents the SAME full sentence (no truncation, no unrelated line, no neighbor duplicate)
                len_ratio = len(ocr_txt) / max(1, len(asr_txt))
                has_alnum_term = bool(re.search(r"[A-Za-z]{2,}|\d", ocr_txt))
                min_sim = 0.24 if has_alnum_term else 0.55
                nxt_asr = raw[idx + 1][2] if idx + 1 < len(raw) else ""
                dups_next = bool(nxt_asr and len(nxt_asr) >= 2 and ocr_txt.endswith(nxt_asr) and not asr_txt.endswith(nxt_asr))
                if (
                    is_cjk_lang
                    and 0.80 <= len_ratio <= 1.35
                    and ocr_conf >= 0.48
                    and sim >= min_sim
                    and not dups_next
                ):
                    entry["text"] = ocr_txt
                    entry["source"] = "ocr_verified"
            merged.append(entry)

        # Insert gap-rescued OCR segments that don't overlap existing segments
        for rseg in ocr_info.get("rescued") or []:
            rs, re_ = rseg["start"], rseg["end"]
            overlaps = any(not (re_ <= m["start"] + 0.15 or rs >= m["end"] - 0.15) for m in merged)
            if not overlaps:
                merged.append(
                    {
                        "start": rs,
                        "end": re_,
                        "text": rseg["text"],
                        "asrText": "",
                        "ocrText": rseg["text"],
                        "ocrConfidence": rseg["ocrConfidence"],
                        "ocrMatch": 1.0,
                        "source": "ocr_rescued",
                    }
                )

        merged.sort(key=lambda x: x["start"])
        # Clamp tiny overlaps cleanly
        for i in range(len(merged) - 1):
            if merged[i]["end"] > merged[i + 1]["start"]:
                merged[i]["end"] = round(max(merged[i]["start"] + 0.25, merged[i + 1]["start"] - 0.02), 2)

        progress(88, "Đang phân tích giọng nói (cao độ F0 → tách vai)…")
        f0s = [median_f0(audio[int(m["start"] * SR) : int(m["end"] * SR)]) for m in merged]
        assign, means = split_speakers(f0s)

        speakers = []
        for k in sorted(means):
            count = sum(1 for x in assign if x == k)
            f0 = means[k]
            speakers.append(
                {
                    "id": f"SPEAKER_{k:02d}",
                    "gender": "male" if f0 and f0 < 165 else "female",
                    "medianF0": round(f0, 1),
                    "segmentCount": count,
                }
            )

        segments = []
        for i, m in enumerate(merged):
            seg_obj = {
                "id": i + 1,
                "start": m["start"],
                "end": m["end"],
                "speaker": f"SPEAKER_{assign[i]:02d}",
                "text": m["text"],
                "source": m["source"],
            }
            if m.get("asrText") and m["asrText"] != m["text"]:
                seg_obj["asrText"] = m["asrText"]
            if m.get("ocrText"):
                seg_obj["ocrText"] = m["ocrText"]
                seg_obj["ocrMatch"] = m.get("ocrMatch")
            if m.get("words"):
                seg_obj["words"] = m["words"]
            segments.append(seg_obj)

        # Step 3: Analyze music beats & RMS energy envelope (0 tokens, pure numpy)
        progress(94, "Đang phân tích nhịp nhạc (beat & cao trào)…")
        bgm_wav = out / "bgm_only.wav"
        beat_audio = decode_audio(a.ffmpeg, bgm_wav) if bgm_wav.exists() else (
            decode_audio(a.ffmpeg, video) if vocals_path and vocals_path.exists() else audio
        )
        music_analysis = analyze_music_beats(beat_audio, SR)
        (out / "music_beats.json").write_text(json.dumps(music_analysis, indent=2), encoding="utf-8")

        default_band = ocr_info.get("detectedBand") or ({"yPct": 0.70, "hPct": 0.12} if h > w else {"yPct": 0.84, "hPct": 0.13})

        payload = {
            "id": a.id,
            "sourceLang": info.language,
            "langProbability": round(float(info.language_probability), 3),
            "asrModel": chosen_model,
            "asrAudioSource": "demucs_vocals" if vocals_path and vocals_path.exists() else "original_mix",
            "durationSec": duration,
            "videoWidth": w,
            "videoHeight": h,
            "detectedBand": default_band,
            "video": str(video),
            "speakers": speakers,
            "speakerMethod": "f0_pitch_2means",
            "ocr": {
                "available": bool(ocr_info.get("available")),
                "engine": ocr_info.get("engine"),
                "matched": int(ocr_info.get("matched") or 0),
                "rescuedCount": int(ocr_info.get("rescuedCount") or 0),
                "detectedBand": ocr_info.get("detectedBand"),
                "reason": ocr_info.get("reason"),
            },
            "musicAnalysis": music_analysis,
            "segments": segments,
            "separation": separation,
        }
        (out / "transcript_source.json").write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        progress(100, "Hoàn tất bóc tách")
        print(
            json.dumps(
                {
                    "ok": True,
                    "segments": len(segments),
                    "sourceLang": info.language,
                    "asrModel": chosen_model,
                    "ocrMatched": int(ocr_info.get("matched") or 0),
                    "ocrRescued": int(ocr_info.get("rescuedCount") or 0),
                    "speakers": len(speakers),
                }
            )
        )
    finally:
        if vocals_path and vocals_path.exists():
            vocals_path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
