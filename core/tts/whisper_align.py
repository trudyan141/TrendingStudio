#!/usr/bin/env python3
"""
Word-level timestamp aligner for any pre-generated MP3/WAV (e.g. Gemini 3.8 TTS)
using local faster-whisper. Prints JSON { durationSec, wordBoundaries } to stdout.
"""
import argparse
import difflib
import json
import os
import re
import subprocess
import sys

os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")


def norm_word(w: str) -> str:
    return re.sub(r"[^\w\u00C0-\u1EF9]", "", w.lower())


def probe_duration_sec(ffprobe_path: str, audio_path: str) -> float:
    out = subprocess.check_output(
        [ffprobe_path, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", audio_path],
        text=True,
    ).strip()
    return max(0.05, float(out))


def align_words(text: str, whisper_words: list[dict], duration_sec: float) -> list[dict]:
    orig_words = [w for w in text.strip().split() if w]
    if not orig_words:
        return []
    if not whisper_words:
        weights = [max(1, len(norm_word(w))) for w in orig_words]
        total_w = sum(weights)
        usable_start = min(0.03, duration_sec * 0.05)
        usable_dur = max(0.05, duration_sec - usable_start - 0.03)
        cur = usable_start
        res = []
        for w, wt in zip(orig_words, weights):
            d = usable_dur * (wt / total_w)
            res.append({"text": w, "start": round(cur, 4), "end": round(cur + d, 4)})
            cur += d
        return res

    orig_norm = [norm_word(w) for w in orig_words]
    wh_norm = [norm_word(w["word"]) for w in whisper_words]
    matcher = difflib.SequenceMatcher(None, orig_norm, wh_norm, autojunk=False)
    mapped: list[tuple[float, float] | None] = [None] * len(orig_words)
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                w = whisper_words[j1 + k]
                mapped[i1 + k] = (float(w["start"]), float(w["end"]))
        elif tag == "replace" and (i2 - i1) > 0 and (j2 - j1) > 0:
            s_t = float(whisper_words[j1]["start"])
            e_t = float(whisper_words[j2 - 1]["end"])
            span = max(0.05, e_t - s_t)
            cnt = i2 - i1
            for k in range(cnt):
                mapped[i1 + k] = (s_t + span * (k / cnt), s_t + span * ((k + 1) / cnt))

    n = len(orig_words)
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
        span = max(0.04 * (j - i), next_start - prev_end)
        for k in range(j - i):
            s = prev_end + span * (k / (j - i))
            e = prev_end + span * ((k + 1) / (j - i))
            mapped[i + k] = (s, e)
        i = j

    out = []
    last_end = 0.0
    for w, times in zip(orig_words, mapped):
        s, e = times if times else (last_end, last_end + 0.1)
        s = max(last_end, min(s, duration_sec - 0.02))
        e = max(s + 0.04, min(e, duration_sec))
        out.append({"text": w, "start": round(s, 4), "end": round(e, 4)})
        last_end = e
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--audio", required=True)
    p.add_argument("--text", required=True)
    p.add_argument("--lang", default="vi")
    p.add_argument("--ffprobe", required=True)
    args = p.parse_args()

    dur = probe_duration_sec(args.ffprobe, args.audio)
    whisper_words = []
    try:
        from faster_whisper import WhisperModel

        model = WhisperModel("tiny", device="cpu", compute_type="int8")
        segs, _ = model.transcribe(args.audio, language=args.lang, word_timestamps=True)
        for seg in segs:
            for w in (seg.words or []):
                whisper_words.append({"word": w.word, "start": w.start, "end": w.end})
    except Exception:
        whisper_words = []

    boundaries = align_words(args.text, whisper_words, dur)
    print(json.dumps({"durationSec": round(dur, 4), "wordBoundaries": boundaries}, ensure_ascii=False))


if __name__ == "__main__":
    main()
