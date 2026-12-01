import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readCustomVoicesMeta } from './custom_voices.js';
import { getVoiceFxFilter } from './voice_catalog.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

export function resolveVoiceFormantAndPitch(
  voiceId?: string,
  explicitFormant?: number,
  explicitPitch?: number,
): { formantPct: number; pitchSt: number } {
  const custom = voiceId ? readCustomVoicesMeta().find((c) => c.id === voiceId) : undefined;
  const f = typeof explicitFormant === 'number' && Number.isFinite(explicitFormant) ? explicitFormant : custom?.formantPct ?? 0;
  const p = typeof explicitPitch === 'number' && Number.isFinite(explicitPitch) ? explicitPitch : custom?.pitchSt ?? 0;
  return {
    formantPct: Math.max(-20, Math.min(20, f)),
    pitchSt: Math.max(-4, Math.min(4, p)),
  };
}

export function postProcessVoiceAudio(opts: {
  inPath: string;
  outPath: string;
  voiceFxId?: string;
  formantPct?: number;
  pitchSt?: number;
}): void {
  const fxFilter = getVoiceFxFilter(opts.voiceFxId);
  const fPct = Number(opts.formantPct ?? 0);
  const pSt = Number(opts.pitchSt ?? 0);
  const needsFormant = Math.abs(fPct) >= 0.5 || Math.abs(pSt) >= 0.08;
  const venvPy = resolve('.venv-vieneu/bin/python');
  const dspScript = resolve('core/tts/formant_dsp.py');

  let stageIn = opts.inPath;
  const tempFormant = `${opts.outPath}.fmt_${Date.now()}.mp3`;
  let createdTemp = false;

  try {
    if (needsFormant && existsSync(venvPy) && existsSync(dspScript)) {
      const target = fxFilter ? tempFormant : opts.outPath;
      const proc = spawnSync(
        venvPy,
        [dspScript, '--input', stageIn, '--output', target, '--ffmpeg', ffmpegPath, '--formant', String(fPct), '--pitch', String(pSt)],
        { encoding: 'utf8', timeout: 90_000 },
      );
      if (proc.status === 0 && existsSync(target)) {
        if (!fxFilter) return;
        stageIn = target;
        createdTemp = true;
      }
    }

    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', stageIn];
    if (fxFilter) args.push('-af', fxFilter);
    args.push('-ar', '48000', '-ac', '1', '-b:a', '192k', '-f', 'mp3', opts.outPath);
    execFileSync(ffmpegPath, args);
  } finally {
    if (createdTemp && existsSync(tempFormant)) {
      try {
        unlinkSync(tempFormant);
      } catch {
        // ignore
      }
    }
  }
}
