#!/usr/bin/env python3
"""
Local Apple Silicon VieNeu-TTS batch synthesizer + faster-whisper word-level timestamp aligner.
Reads JSON on stdin or --input file, writes MP3 + wordBoundaries JSON per segment.
Apache-2.0 safe local synthesis using VieNeu-TTS v3-Turbo preset voices.
"""

import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

VOICE_ALIASES = {
    "vi-male": "Minh Đức",
    "vi-female": "Trúc Ly",
    "vi-narrator": "Minh Đức",
    "vi-story": "Thiền Tâm Đức",
    "vi-boss": "Adam bựa",
    "vi-news-female": "Mai Anh",
    "vi-natural-male": "Hải Đăng",
    "vi-natural-female": "Ngọc Huyền",
    "vi-south-male": "Thái Sơn",
    "vi-south-female": "Thùy Dung",
    "vi-central-male": "Quang Sơn",
    "vi-central-female": "Ngọc Trân",
    "vi-VN-NamMinhNeural": "Minh Đức",
    "vi-VN-HoaiMyNeural": "Trúc Ly",
    "Quốc Bảo": "Thái Sơn",
    "Thu Hà": "Trúc Ly",
    "Tuấn Kiệt": "Adam bựa",
}


def resolve_voice_name(voice_id: str, valid_names: set[str]) -> str:
    if voice_id in valid_names:
        return voice_id
    mapped = VOICE_ALIASES.get(voice_id)
    if mapped and mapped in valid_names:
        return mapped
    return "Minh Đức" if "Minh Đức" in valid_names else next(iter(valid_names))


def probe_duration_sec(ffprobe_path: str, audio_path: str) -> float:
    out = subprocess.check_output(
        [
            ffprobe_path,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=nw=1:nk=1",
            audio_path,
        ],
        text=True,
    ).strip()
    return max(0.05, float(out))


def norm_word(w: str) -> str:
    return re.sub(r"[^\w\u00C0-\u1EF9]", "", w.lower())


def align_words_to_whisper(text: str, whisper_words: list[dict], duration_sec: float) -> list[dict]:
    """
    Map exact original Vietnamese words (with diacritics/punctuation) onto Whisper's
    spoken timestamps so subtitles never suffer from ASR typos while staying lip-synced.
    """
    orig_tokens = [t for t in text.strip().split() if t]
    if not orig_tokens:
        return []

    if not whisper_words:
        # Clean proportional fallback with natural pause weighting on punctuation
        weights = [
            len(re.sub(r"[^\w\u00C0-\u1EF9]", "", tok)) + (2.5 if re.search(r"[.,!?;:]$", tok) else 1.0)
            for tok in orig_tokens
        ]
        total_w = max(1.0, sum(weights))
        usable_start = min(0.03, duration_sec * 0.05)
        usable_dur = max(0.05, duration_sec - usable_start - 0.03)
        cur = usable_start
        boundaries = []
        for tok, w in zip(orig_tokens, weights):
            seg_d = usable_dur * (w / total_w)
            boundaries.append({"text": tok, "start": round(cur, 4), "end": round(cur + seg_d, 4)})
            cur += seg_d
        return boundaries

    orig_norm = [norm_word(t) for t in orig_tokens]
    wh_norm = [norm_word(w["word"]) for w in whisper_words]

    sm = difflib.SequenceMatcher(None, orig_norm, wh_norm, autojunk=False)
    mapped: list[tuple[float, float] | None] = [None] * len(orig_tokens)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                w = whisper_words[j1 + k]
                mapped[i1 + k] = (float(w["start"]), max(float(w["start"]) + 0.04, float(w["end"])))
        elif tag == "replace" and (i2 - i1) > 0 and (j2 - j1) > 0:
            span_start = float(whisper_words[j1]["start"])
            span_end = max(span_start + 0.06, float(whisper_words[j2 - 1]["end"]))
            count = i2 - i1
            step = (span_end - span_start) / count
            for k in range(count):
                s = span_start + k * step
                mapped[i1 + k] = (s, max(s + 0.04, s + step))

    # Fill any remaining unmapped gaps (insertions/deletions) smoothly from neighbors
    n = len(orig_tokens)
    i = 0
    while i < n:
        if mapped[i] is not None:
            i += 1
            continue
        j = i
        while j < n and mapped[j] is None:
            j += 1
        prev_end = mapped[i - 1][1] if i > 0 and mapped[i - 1] is not None else 0.02
        next_start = mapped[j][0] if j < n and mapped[j] is not None else max(prev_end + 0.08, duration_sec - 0.02)
        if next_start <= prev_end:
            next_start = prev_end + 0.05 * (j - i)
        step = (next_start - prev_end) / (j - i)
        for k in range(i, j):
            s = prev_end + (k - i) * step
            mapped[k] = (s, max(s + 0.04, s + step))
        i = j

    out = []
    last_end = 0.0
    for idx, tok in enumerate(orig_tokens):
        s, e = mapped[idx] or (last_end, last_end + 0.15)
        s = max(last_end, min(s, duration_sec - 0.02))
        e = max(s + 0.04, min(e, duration_sec))
        out.append({"text": tok, "start": round(s, 4), "end": round(e, 4)})
        last_end = e
    return out


def build_atempo_chain(speed: float) -> str:
    factors = []
    rem = max(0.5, min(2.0, speed))
    while rem > 2.0:
        factors.append("atempo=2.0")
        rem /= 2.0
    while rem < 0.5:
        factors.append("atempo=0.5")
        rem /= 0.5
    factors.append(f"atempo={rem:.4f}")
    return ",".join(factors)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="JSON request file path")
    parser.add_argument("--ffmpeg", required=True, help="Path to ffmpeg binary")
    parser.add_argument("--ffprobe", required=True, help="Path to ffprobe binary")
    parser.add_argument("--whisper-model", default="base", help="faster-whisper model size (tiny/base/small)")
    args = parser.parse_args()

    req = json.loads(Path(args.input).read_text(encoding="utf-8"))
    tasks = req.get("tasks", [])
    if not tasks:
        print(json.dumps({"ok": True, "results": []}))
        return

    from vieneu import Vieneu
    from faster_whisper import WhisperModel
    import numpy as np

    tts = Vieneu()
    custom_voices_file = Path("workspace/assets/voices/custom_voices.json")
    if custom_voices_file.exists():
        try:
            cdata = json.loads(custom_voices_file.read_text(encoding="utf-8"))
            for cname, centry in (cdata.get("presets") or {}).items():
                tts._preset_voices[cname] = {
                    "description": centry.get("description", ""),
                    "gender": centry.get("gender", "male"),
                    "style": centry.get("style", "tu_nhien"),
                    "speaker_emb": np.asarray(centry["speaker_emb"], dtype=np.float32) if centry.get("speaker_emb") else None,
                    "codes": np.asarray(centry["codes"], dtype=np.int64) if centry.get("codes") else None,
                }
        except Exception:
            pass
    preset_list = tts.list_preset_voices()
    valid_names = {vid for _, vid in preset_list} | set(getattr(tts, "_preset_voices", {}).keys())
    whisper = WhisperModel(args.whisper_model, device="cpu", compute_type="int8")

    results = []
    for item in tasks:
        t0 = time.time()
        text = item["text"].strip()
        voice_id = resolve_voice_name(item.get("voiceId", "Minh Đức"), valid_names)
        speed = float(item.get("speed", 1.0))
        out_mp3 = item["outMp3"]
        tmp_wav = out_mp3 + ".raw.wav"

        Path(out_mp3).parent.mkdir(parents=True, exist_ok=True)
        voice_ref = tts.get_preset_voice(voice_id)
        audio = tts.infer(text=text, voice=voice_ref)
        tts.save(audio, tmp_wav)

        # Normalize to uniform 24kHz 48kbps mono CBR MP3 (clean concat compatibility + crisp voice clarity)
        # Apply gentle edge silence trim + optional speed tempo adjustment
        filters = [
            "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB",
            "areverse",
            "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB",
            "areverse",
            "apad=pad_dur=0.04",
        ]
        if abs(speed - 1.0) > 0.02:
            filters.append(build_atempo_chain(speed))

        subprocess.run(
            [
                args.ffmpeg,
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                tmp_wav,
                "-af",
                ",".join(filters),
                "-ar",
                "24000",
                "-ac",
                "1",
                "-b:a",
                "48k",
                "-f",
                "mp3",
                out_mp3,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            Path(tmp_wav).unlink(missing_ok=True)
        except OSError:
            pass

        duration_sec = probe_duration_sec(args.ffprobe, out_mp3)

        segments, _ = whisper.transcribe(out_mp3, language="vi", word_timestamps=True, beam_size=1)
        whisper_words = []
        for seg in segments:
            if seg.words:
                for w in seg.words:
                    whisper_words.append({"word": w.word.strip(), "start": w.start, "end": w.end})

        boundaries = align_words_to_whisper(text, whisper_words, duration_sec)
        results.append(
            {
                "cacheKey": item["cacheKey"],
                "voiceUsed": voice_id,
                "outMp3": out_mp3,
                "durationSec": round(duration_sec, 4),
                "wordBoundaries": boundaries,
                "elapsedMs": round((time.time() - t0) * 1000),
            }
        )

    print(json.dumps({"ok": True, "results": results}, ensure_ascii=False))


if __name__ == "__main__":
    main()
