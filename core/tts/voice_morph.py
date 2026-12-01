#!/usr/bin/env python3
"""
VieNeu Custom Voice Studio (Apache-2.0):
  1. morph: Blend 192-d speaker_emb from two Apache-2.0 VieNeu preset voices (+ seeded perturbation)
            while keeping the acoustic reference codes of a chosen style voice (e.g. doc_truyen / tin_tuc).
  2. clone: Enroll a custom voice from a 3-10s reference audio clip (V3TurboVieNeuTTS.add_voice).
  3. preview: Generate a short test sentence using a saved custom/preset voice + optional Formant/Pitch DSP.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import numpy as np
import soundfile as sf
import vieneu
from vieneu import Vieneu

from formant_dsp import process_voice_dsp

CUSTOM_VOICES_JSON = Path("workspace/assets/voices/custom_voices.json")


def load_builtin_presets() -> dict:
    vp = Path(vieneu.__file__).parent / "assets" / "voices_v3_turbo.json"
    return json.loads(vp.read_text(encoding="utf-8")).get("presets", {})


def load_custom_store() -> dict:
    if CUSTOM_VOICES_JSON.exists():
        try:
            data = json.loads(CUSTOM_VOICES_JSON.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("presets"), dict):
                return data
        except Exception:
            pass
    return {"meta": {"note": "TrendingStudio custom & morphed voices"}, "presets": {}}


def save_custom_store(data: dict) -> None:
    CUSTOM_VOICES_JSON.parent.mkdir(parents=True, exist_ok=True)
    CUSTOM_VOICES_JSON.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def cmd_morph(args) -> dict:
    builtins = load_builtin_presets()
    if args.voice_a not in builtins:
        raise ValueError(f"Unknown built-in voice A: {args.voice_a}")
    if args.voice_b not in builtins:
        raise ValueError(f"Unknown built-in voice B: {args.voice_b}")
    style_voice = args.style_voice if args.style_voice in builtins else args.voice_a

    emb_a = np.asarray(builtins[args.voice_a]["speaker_emb"], dtype=np.float32)
    emb_b = np.asarray(builtins[args.voice_b]["speaker_emb"], dtype=np.float32)
    w = float(np.clip(args.mix, 0.0, 1.0))
    blended = (1.0 - w) * emb_a + w * emb_b

    if args.variation > 0:
        rng = np.random.default_rng(int(args.seed))
        noise = rng.normal(0.0, 1.0, size=blended.shape).astype(np.float32)
        noise = noise / (np.linalg.norm(noise) + 1e-8)
        blended = blended + float(args.variation) * noise

    norm = float(np.linalg.norm(blended))
    if norm > 1e-8:
        blended = blended / norm

    codes = builtins[style_voice].get("codes")
    style_tag = builtins[style_voice].get("style", "tu_nhien")
    gender = builtins[args.voice_a if w < 0.5 else args.voice_b].get("gender", "male")

    store = load_custom_store()
    store["presets"][args.name] = {
        "description": args.description or f"Morphed ({args.voice_a} + {args.voice_b}, style={style_voice})",
        "gender": gender,
        "style": style_tag,
        "speaker_emb": [round(float(x), 6) for x in blended.reshape(-1)],
        "codes": codes,
    }
    save_custom_store(store)
    return {"ok": True, "name": args.name, "kind": "morph", "style": style_tag, "gender": gender}


def cmd_clone(args) -> dict:
    tts = Vieneu(mode="v3turbo")
    try:
        tts.add_voice(
            name=args.name,
            ref_audio=args.ref_audio,
            denoise=True,
            use_ref_codes=True,
            description=args.description or f"Cloned custom voice ({args.name})",
            gender=args.gender or "male",
            save=False,
        )
        entry = tts._preset_voices[args.name]
        emb = entry.get("speaker_emb")
        codes = entry.get("codes")
        store = load_custom_store()
        store["presets"][args.name] = {
            "description": entry.get("description", ""),
            "gender": entry.get("gender", "male"),
            "style": entry.get("style", "tu_nhien"),
            "speaker_emb": [round(float(x), 6) for x in np.asarray(emb).reshape(-1)] if emb is not None else None,
            "codes": np.asarray(codes, dtype=int).tolist() if codes is not None else None,
        }
        save_custom_store(store)
        return {"ok": True, "name": args.name, "kind": "clone"}
    finally:
        tts.close()


def cmd_preview(args) -> dict:
    tts = Vieneu(mode="v3turbo")
    try:
        store = load_custom_store()
        for cname, cdata in store.get("presets", {}).items():
            tts._preset_voices[cname] = {
                "description": cdata.get("description", ""),
                "gender": cdata.get("gender", "male"),
                "style": cdata.get("style", "tu_nhien"),
                "speaker_emb": np.asarray(cdata["speaker_emb"], dtype=np.float32) if cdata.get("speaker_emb") else None,
                "codes": np.asarray(cdata["codes"], dtype=np.int64) if cdata.get("codes") else None,
            }

        wav = tts.infer(text=args.text, voice=args.name)
        sr = int(getattr(tts, "sample_rate", 48000))
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
            tmp_wav = tf.name
        try:
            sf.write(tmp_wav, np.asarray(wav, dtype=np.float32), sr)
            if abs(args.formant) >= 0.5 or abs(args.pitch) >= 0.08:
                process_voice_dsp(
                    tmp_wav,
                    args.out,
                    args.ffmpeg,
                    formant_pct=args.formant,
                    pitch_st=args.pitch,
                )
            else:
                subprocess.check_call(
                    [args.ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", tmp_wav, "-ar", "48000", "-ac", "1", "-b:a", "192k", args.out]
                )
        finally:
            if os.path.exists(tmp_wav):
                os.remove(tmp_wav)
        return {"ok": True, "out": args.out}
    finally:
        tts.close()


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)

    pm = sub.add_parser("morph")
    pm.add_argument("--name", required=True)
    pm.add_argument("--voice-a", required=True)
    pm.add_argument("--voice-b", required=True)
    pm.add_argument("--style-voice", default="")
    pm.add_argument("--mix", type=float, default=0.5)
    pm.add_argument("--variation", type=float, default=0.08)
    pm.add_argument("--seed", type=int, default=42)
    pm.add_argument("--description", default="")

    pc = sub.add_parser("clone")
    pc.add_argument("--name", required=True)
    pc.add_argument("--ref-audio", required=True)
    pc.add_argument("--gender", default="male")
    pc.add_argument("--description", default="")

    pp = sub.add_parser("preview")
    pp.add_argument("--name", required=True)
    pp.add_argument("--text", required=True)
    pp.add_argument("--out", required=True)
    pp.add_argument("--ffmpeg", required=True)
    pp.add_argument("--formant", type=float, default=0.0)
    pp.add_argument("--pitch", type=float, default=0.0)

    args = p.parse_args()
    if args.cmd == "morph":
        res = cmd_morph(args)
    elif args.cmd == "clone":
        res = cmd_clone(args)
    else:
        res = cmd_preview(args)
    print(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
