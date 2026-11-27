#!/usr/bin/env python3
"""
Generates 100% CC0 Public Domain royalty-free sound effects (SFX) and warm musical
background loops (BGM) for animation / storytelling Shorts so the studio works offline
right out of the box alongside custom YouTube Audio Library MP3 tracks.
"""

from pathlib import Path
import numpy as np
import soundfile as sf

SR = 48000


def midi_to_hz(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def normalize_peak(sig: np.ndarray, peak: float = 0.85) -> np.ndarray:
    m = float(np.max(np.abs(sig))) if sig.size else 1.0
    if m < 1e-8:
        return sig
    return (sig / m) * peak


def save_wav(path: Path, data: np.ndarray):
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(path), data.astype(np.float32), SR, subtype="PCM_16")


def make_sfx_whoosh() -> np.ndarray:
    dur = 0.34
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    rng = np.random.default_rng(42)
    noise = rng.normal(0, 1, t.shape[0])
    # Smooth band-swept wind whoosh via moving-window spectral shaping
    win = np.sin(np.pi * (t / dur)) ** 1.4
    freqs = np.fft.rfftfreq(len(t), 1 / SR)
    spec = np.fft.rfft(noise)
    # Warm midrange emphasis around 350-1600 Hz
    band = np.exp(-0.5 * ((freqs - 750.0) / 480.0) ** 2) * (freqs > 90)
    shaped = np.fft.irfft(spec * band, n=len(t))
    tone = 0.16 * np.sin(2 * np.pi * (240 + 360 * (t / dur)) * t)
    mono = normalize_peak((shaped * 2.2 + tone) * win, 0.78)
    return np.column_stack([mono, mono])


def make_sfx_pop() -> np.ndarray:
    dur = 0.18
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    f = 340 + 420 * np.exp(-t / 0.03)
    phase = 2 * np.pi * np.cumsum(f) / SR
    env = np.exp(-t / 0.038) * (1 - np.exp(-t / 0.002))
    mono = normalize_peak(np.sin(phase) * env + 0.25 * np.sin(2 * phase) * np.exp(-t / 0.02), 0.8)
    return np.column_stack([mono, mono])


def make_sfx_ding() -> np.ndarray:
    dur = 0.72
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    f0 = midi_to_hz(84)  # C6 crystal bell
    f1 = midi_to_hz(91)  # G6 shimmer
    s = (
        0.65 * np.sin(2 * np.pi * f0 * t) * np.exp(-t / 0.22)
        + 0.35 * np.sin(2 * np.pi * f0 * 2.0 * t) * np.exp(-t / 0.11)
        + 0.45 * np.sin(2 * np.pi * f1 * t) * np.exp(-np.maximum(0, t - 0.05) / 0.26) * (t >= 0.05)
    )
    attack = np.minimum(1.0, t / 0.004)
    left = normalize_peak(s * attack, 0.78)
    right = normalize_peak(s * attack * 0.96, 0.78)
    return np.column_stack([left, right])


def make_sfx_slam() -> np.ndarray:
    dur = 0.28
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    rng = np.random.default_rng(7)
    freq = 155 * np.exp(-t / 0.032) + 46
    thud = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t / 0.065)
    snap = rng.normal(0, 1, len(t)) * np.exp(-t / 0.014) * 0.45
    mono = normalize_peak((thud + snap) * np.minimum(1.0, t / 0.002), 0.85)
    return np.column_stack([mono, mono])


def make_sfx_tick() -> np.ndarray:
    dur = 0.10
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    mono = normalize_peak(np.sin(2 * np.pi * 1450 * t) * np.exp(-t / 0.012), 0.72)
    return np.column_stack([mono, mono])


def synth_marimba_note(length_samples: int, freq: float, decay: float = 0.22) -> np.ndarray:
    t = np.arange(length_samples) / SR
    attack = np.minimum(1.0, t / 0.004)
    body = (
        0.72 * np.sin(2 * np.pi * freq * t) * np.exp(-t / decay)
        + 0.22 * np.sin(2 * np.pi * (freq * 4.0) * t) * np.exp(-t / (decay * 0.25))
        + 0.08 * np.sin(2 * np.pi * (freq * 2.0) * t) * np.exp(-t / (decay * 0.45))
    )
    return body * attack


def synth_warm_pad_chord(length_samples: int, freqs: list[float]) -> np.ndarray:
    t = np.arange(length_samples) / SR
    fade_in = np.minimum(1.0, t / 0.08)
    fade_out = np.minimum(1.0, (length_samples / SR - t) / 0.14)
    sig = np.zeros_like(t)
    for f in freqs:
        sig += np.sin(2 * np.pi * f * t) + 0.18 * np.sin(2 * np.pi * (f * 2.0) * t)
    return (sig / max(1, len(freqs))) * fade_in * fade_out


def build_bgm_loop(bpm: float, chords_midi: list[list[int]], melody_pattern: list[int], bass_notes: list[int], bright: bool = True) -> np.ndarray:
    beat_sec = 60.0 / bpm
    bar_beats = 4
    n_bars = len(chords_midi)
    total_sec = n_bars * bar_beats * beat_sec
    n_samples = int(round(total_sec * SR))
    left = np.zeros(n_samples, dtype=np.float64)
    right = np.zeros(n_samples, dtype=np.float64)

    rng = np.random.default_rng(123)
    step_sec = beat_sec / 2.0  # 8th notes
    total_steps = n_bars * 8

    # Soft harmonic pads per bar
    bar_samples = int(round(bar_beats * beat_sec * SR))
    for bi, chord in enumerate(chords_midi):
        start = int(round(bi * bar_beats * beat_sec * SR))
        end = min(n_samples, start + bar_samples)
        pad = synth_warm_pad_chord(end - start, [midi_to_hz(m) for m in chord]) * 0.18
        left[start:end] += pad
        right[start:end] += pad * 0.96

    # Plucky marimba / rhodes melody + bass + subtle shaker
    for si in range(total_steps):
        bar_idx = si // 8
        step_in_bar = si % 8
        start = int(round(si * step_sec * SR))

        # Plucked melody
        note_m = melody_pattern[si % len(melody_pattern)]
        if note_m > 0:
            dur_s = min(n_samples - start, int(0.42 * SR))
            note = synth_marimba_note(dur_s, midi_to_hz(note_m), decay=0.22 if bright else 0.34) * 0.34
            pan = 0.42 if (si % 2 == 0) else 0.58
            left[start : start + dur_s] += note * (1.0 - pan * 0.35)
            right[start : start + dur_s] += note * (0.65 + pan * 0.35)

        # Warm bass on beats 0 and 4 (and subtle 6)
        if step_in_bar in (0, 4, 6):
            bm = bass_notes[bar_idx % len(bass_notes)]
            dur_s = min(n_samples - start, int(0.45 * SR))
            t_b = np.arange(dur_s) / SR
            bass = np.sin(2 * np.pi * midi_to_hz(bm) * t_b) * np.exp(-t_b / 0.24) * np.minimum(1.0, t_b / 0.01) * 0.28
            left[start : start + dur_s] += bass
            right[start : start + dur_s] += bass

        # Gentle shaker pulse on off-beats
        if step_in_bar % 2 == 1:
            dur_s = min(n_samples - start, int(0.055 * SR))
            t_s = np.arange(dur_s) / SR
            sh = rng.normal(0, 1, dur_s) * np.exp(-t_s / 0.014) * 0.025
            left[start : start + dur_s] += sh
            right[start : start + dur_s] += sh

    stereo = np.column_stack([left, right])
    # Crossfade wrap 30ms for click-free infinite loop
    xf = int(0.03 * SR)
    ramp = np.linspace(0, 1, xf)[:, None]
    stereo[:xf] = stereo[:xf] * ramp + stereo[-xf:] * (1 - ramp)
    return normalize_peak(stereo[:-xf], 0.72)


def build_cinematic_ambient_loop() -> np.ndarray:
    """Warm 80 BPM felt-piano + deep cello/pad cinematic documentary loop (Dm9 - Bbmaj7 - Fmaj7 - Csus4)."""
    bpm = 80.0
    beat_sec = 60.0 / bpm
    bar_beats = 4
    chords_midi = [
        [50, 57, 60, 64, 69],  # Dm9
        [46, 53, 57, 60, 65],  # Bbmaj7
        [53, 57, 60, 64, 69],  # Fmaj7
        [48, 55, 60, 62, 67],  # Csus4/Cadd9
    ]
    arp_pattern = [
        62, 69, 72, 76, 72, 69, 64, 69,
        58, 65, 69, 72, 69, 65, 60, 65,
        65, 69, 72, 76, 72, 69, 64, 69,
        60, 67, 72, 74, 72, 67, 62, 67,
    ]
    bass_notes = [38, 34, 41, 36]  # D2, Bb1, F2, C2

    n_bars = len(chords_midi)
    total_sec = n_bars * bar_beats * beat_sec
    n_samples = int(round(total_sec * SR))
    left = np.zeros(n_samples, dtype=np.float64)
    right = np.zeros(n_samples, dtype=np.float64)

    bar_samples = int(round(bar_beats * beat_sec * SR))
    for bi, chord in enumerate(chords_midi):
        start = int(round(bi * bar_beats * beat_sec * SR))
        end = min(n_samples, start + bar_samples)
        pad = synth_warm_pad_chord(end - start, [midi_to_hz(m) for m in chord]) * 0.22
        left[start:end] += pad
        right[start:end] += pad * 0.97

        # Sustained warm cello sub-bass per bar
        t_b = np.arange(end - start) / SR
        bf = midi_to_hz(bass_notes[bi])
        cello_env = np.minimum(1.0, t_b / 0.18) * np.minimum(1.0, (len(t_b) / SR - t_b) / 0.20)
        cello = (0.72 * np.sin(2 * np.pi * bf * t_b) + 0.22 * np.sin(2 * np.pi * (bf * 2.0) * t_b)) * cello_env * 0.24
        left[start:end] += cello
        right[start:end] += cello

    step_sec = beat_sec / 2.0  # 8th notes
    for si, note_m in enumerate(arp_pattern):
        start = int(round(si * step_sec * SR))
        dur_s = min(n_samples - start, int(1.15 * SR))
        t_n = np.arange(dur_s) / SR
        freq = midi_to_hz(note_m)
        # Soft felt piano timbre (gentle 16ms hammer attack, warm low-harmonic bloom)
        attack = np.minimum(1.0, t_n / 0.016)
        felt = (
            0.78 * np.sin(2 * np.pi * freq * t_n) * np.exp(-t_n / 0.58)
            + 0.18 * np.sin(2 * np.pi * (freq * 2.0) * t_n) * np.exp(-t_n / 0.30)
            + 0.04 * np.sin(2 * np.pi * (freq * 3.0) * t_n) * np.exp(-t_n / 0.14)
        ) * attack * 0.26
        pan = 0.38 if (si % 2 == 0) else 0.62
        left[start : start + dur_s] += felt * (1.0 - pan * 0.30)
        right[start : start + dur_s] += felt * (0.70 + pan * 0.30)

    stereo = np.column_stack([left, right])
    xf = int(0.04 * SR)
    ramp = np.linspace(0, 1, xf)[:, None]
    stereo[:xf] = stereo[:xf] * ramp + stereo[-xf:] * (1 - ramp)
    return normalize_peak(stereo[:-xf], 0.72)


def main():
    import sys

    base = Path(__file__).resolve().parent
    sfx_dir = base / "sfx"
    bgm_dir = base / "bgm"

    if "--only-cinematic" in sys.argv:
        save_wav(bgm_dir / "cc0_cinematic_ambient.wav", build_cinematic_ambient_loop())
        print("Generated cc0_cinematic_ambient.wav cleanly.")
        return

    save_wav(sfx_dir / "whoosh.wav", make_sfx_whoosh())
    save_wav(sfx_dir / "pop.wav", make_sfx_pop())
    save_wav(sfx_dir / "ding.wav", make_sfx_ding())
    save_wav(sfx_dir / "slam.wav", make_sfx_slam())
    save_wav(sfx_dir / "tick.wav", make_sfx_tick())

    # 1. Playful storytelling marimba (C major / G / Am / F @ 112 BPM)
    save_wav(
        bgm_dir / "cc0_story_marimba.wav",
        build_bgm_loop(
            112,
            [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]],
            [72, 76, 79, 0, 76, 79, 76, 72, 71, 74, 79, 0, 74, 76, 74, 71, 72, 76, 81, 0, 79, 76, 74, 72, 69, 72, 77, 0, 76, 74, 72, 67],
            [48, 43, 45, 41],
            bright=True,
        ),
    )

    # 2. Curious tech / psychology lofi Rhodes (Dm7 / G7 / Cmaj7 / Am7 @ 94 BPM)
    save_wav(
        bgm_dir / "cc0_curious_lofi.wav",
        build_bgm_loop(
            94,
            [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]],
            [74, 0, 77, 76, 72, 0, 69, 72, 74, 0, 79, 77, 74, 0, 71, 72, 76, 0, 79, 76, 74, 0, 72, 69, 72, 0, 76, 74, 72, 0, 67, 69],
            [50, 43, 48, 45],
            bright=False,
        ),
    )

    # 3. Upbeat bouncy hook / comedy (G / D / Em / C @ 120 BPM)
    save_wav(
        bgm_dir / "cc0_upbeat_bounce.wav",
        build_bgm_loop(
            120,
            [[55, 59, 62], [50, 54, 57], [52, 55, 59], [48, 52, 55]],
            [67, 71, 74, 79, 74, 71, 67, 0, 66, 69, 74, 78, 74, 69, 66, 0, 67, 71, 76, 79, 76, 71, 67, 0, 67, 72, 76, 79, 76, 72, 71, 67],
            [43, 38, 40, 36],
            bright=True,
        ),
    )

    # 4. Cinematic felt-piano + cello ambient documentary (Dm9 / Bbmaj7 / Fmaj7 / Csus4 @ 80 BPM)
    save_wav(bgm_dir / "cc0_cinematic_ambient.wav", build_cinematic_ambient_loop())
    print("Generated 5 SFX + 4 CC0 BGM assets cleanly.")


if __name__ == "__main__":
    main()
