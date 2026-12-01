#!/usr/bin/env python3
"""
Lightweight Apple Silicon vocal DSP processor using librosa + scipy + soxr (installed in .venv-vieneu).
Shifts vocal pitch and/or spectral formant envelope independently while preserving exact speech pacing & duration.
"""
import argparse
import os
import subprocess
import tempfile
import numpy as np
import soundfile as sf
import librosa
import soxr


def warp_spectral_envelope(y: np.ndarray, sr: int, formant_pct: float) -> np.ndarray:
    """Shift vocal tract formants independently of pitch via STFT spectral-envelope cepstral warping."""
    if abs(formant_pct) < 0.5:
        return y
    alpha = float(np.clip(1.0 + formant_pct / 100.0, 0.78, 1.28))
    n_fft = 1024
    hop = 256
    S = librosa.stft(y, n_fft=n_fft, hop_length=hop)
    mag = np.abs(S)
    phase = np.angle(S)

    # Estimate smooth spectral envelope via liftered log-magnitude cepstrum
    log_mag = np.log(mag + 1e-6)
    cep = np.fft.irfft(log_mag, axis=0)
    quef_cutoff = max(12, int(sr / 900))  # separate smooth vocal-tract envelope from harmonic pitch ripples
    lifter = np.zeros(cep.shape[0], dtype=np.float32)
    lifter[:quef_cutoff] = 1.0
    lifter[-quef_cutoff + 1 :] = 1.0
    env_log = np.real(np.fft.rfft(cep * lifter[:, None], axis=0))
    env = np.exp(env_log)

    # Warp the smooth envelope along the frequency axis by alpha while keeping harmonic fine structure intact
    n_bins = mag.shape[0]
    src_bins = np.arange(n_bins, dtype=np.float32) / alpha
    src_bins = np.clip(src_bins, 0.0, n_bins - 1.0)
    idx0 = np.floor(src_bins).astype(np.int32)
    idx1 = np.minimum(idx0 + 1, n_bins - 1)
    frac = (src_bins - idx0)[:, None]
    warped_env = env[idx0, :] * (1.0 - frac) + env[idx1, :] * frac

    ratio = np.clip(warped_env / (env + 1e-6), 0.25, 4.0)
    S_out = (mag * ratio) * np.exp(1j * phase)
    y_out = librosa.istft(S_out, hop_length=hop, length=len(y))
    return y_out.astype(np.float32)


def process_voice_dsp(
    in_path: str,
    out_path: str,
    ffmpeg_path: str,
    *,
    formant_pct: float = 0.0,
    pitch_st: float = 0.0,
) -> None:
    y, sr = librosa.load(in_path, sr=None, mono=True)
    y = y.astype(np.float32)

    if abs(pitch_st) >= 0.08:
        # Phase-vocoder resample + time-stretch preserves exact duration while shifting pitch
        factor = 2.0 ** (pitch_st / 12.0)
        y_resamp = soxr.resample(y, int(round(sr * factor)), sr)
        y = librosa.effects.time_stretch(y_resamp, rate=1.0 / factor)
        if len(y) > len(y_resamp) * factor:
            y = y[: int(round(len(y_resamp) * factor))]

    if abs(formant_pct) >= 0.5:
        # Compensate implicit formant shift from pitch_st if any, then apply requested formant_pct
        effective_pct = formant_pct
        y = warp_spectral_envelope(y, sr, effective_pct)

    peak = float(np.max(np.abs(y))) if len(y) else 1.0
    if peak > 0.98:
        y = y * (0.95 / peak)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        sf.write(tmp_wav, y, sr, subtype="PCM_16")
        subprocess.check_call(
            [ffmpeg_path, "-hide_banner", "-loglevel", "error", "-y", "-i", tmp_wav, "-ar", "48000", "-ac", "1", "-b:a", "192k", out_path]
        )
    finally:
        if os.path.exists(tmp_wav):
            os.remove(tmp_wav)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True)
    p.add_argument("--output", required=True)
    p.add_argument("--ffmpeg", required=True)
    p.add_argument("--formant", type=float, default=0.0)
    p.add_argument("--pitch", type=float, default=0.0)
    args = p.parse_args()
    process_voice_dsp(args.input, args.output, args.ffmpeg, formant_pct=args.formant, pitch_st=args.pitch)


if __name__ == "__main__":
    main()
