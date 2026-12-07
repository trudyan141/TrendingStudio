import assert from 'node:assert/strict';
import type { AiShotSpec, AiVideoConfig } from '../ai-video/schema.js';
import type { MotionConfig, MotionTransitionId, MotionVisualSpec } from '../hyperframes-remotion/schema.js';
import { resolveShadiaoDimensions, type ShadiaoConfig, type ShadiaoShotSpec } from '../../core/shadiao/types.js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { createSilentMp3Buffer, synthesizeWithCache, VOICE_PRESETS, type WordBoundary } from '../../core/tts/edge-tts.js';
import { postProcessVoiceAudio, resolveVoiceFormantAndPitch } from '../../core/tts/formant_runner.js';
import { synthesizeWithGeminiTtsCache } from '../../core/tts/gemini-tts.js';
import {
  getAudioDurationSec,
  synthesizeWithVieNeuCache,
  VIENEU_VOICE_PRESETS,
} from '../../core/tts/vieneu-tts.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

interface ActorPlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  toX?: number;
  toY?: number;
  toZ?: number;
  emotion?: string;
  armPose?: string;
  facing?: number;
}

interface SceneCue {
  atRatio: number;
  emotion?: string;
  actors?: ActorPlacement[];
}

export interface SfxEvent {
  sfx: string;
  atSec: number;
  volume?: number;
}

interface SpeechSegment {
  speakerId: string;
  text: string;
  startSec?: number;
  endSec?: number;
}

interface ScriptScene {
  id: number;
  beat: string;
  location?: string;
  camera?: string;
  speaker: string;
  dialogueActor?: string;
  dialogueStartWordIndex?: number;
  speechSegments?: SpeechSegment[];
  emotion?: string;
  prop_sign?: string;
  transition?: MotionTransitionId | string;
  visual?: MotionVisualSpec;
  aiShot?: AiShotSpec;
  shadiaoShot?: ShadiaoShotSpec;
  sfx?: string;
  actors?: ActorPlacement[];
  cues?: SceneCue[];
  narration: string;
}

export type VideoEngine = 'threejs-2d3d' | 'hyperframes-remotion' | 'ai-video' | 'shadiao-bear';

interface ScriptFile {
  title: string;
  engine?: VideoEngine;
  world?: string;
  characterStyle?: string;
  storyStyle?: string;
  storyMode?: string;
  hostVaultId?: string;
  styleConfig?: Record<string, unknown>;
  captionStyle?: Record<string, unknown>;
  motion?: MotionConfig;
  ai?: AiVideoConfig;
  shadiao?: ShadiaoConfig;
  targetDurationSec?: number;
  maxDurationSec?: number;
  language: string;
  ttsEngine?: 'edge' | 'vieneu';
  bgm?: string;
  voice_defaults?: Record<string, string>;
  cast?: Record<string, Record<string, unknown>>;
  scenes: ScriptScene[];
}

export interface SubtitleChunk {
  sceneId: number;
  text: string;
  start: number;
  end: number;
}

export interface TimelineScene extends ScriptScene {
  startSec: number;
  endSec: number;
  durationSec: number;
  voiceId: string;
  words: WordBoundary[];
}

export interface Timeline {
  title: string;
  engine: VideoEngine;
  language?: string;
  world?: string;
  characterStyle?: string;
  storyStyle?: string;
  storyMode?: string;
  hostVaultId?: string;
  styleConfig?: Record<string, unknown>;
  captionStyle?: Record<string, unknown>;
  motion?: MotionConfig;
  ai?: AiVideoConfig;
  shadiao?: ShadiaoConfig;
  targetDurationSec?: number;
  maxDurationSec?: number;
  ttsEngine: 'edge' | 'vieneu';
  bgm?: string;
  fps: number;
  width: number;
  height: number;
  totalDurationSec: number;
  cast?: Record<string, Record<string, unknown>>;
  scenes: TimelineScene[];
  subtitleChunks: SubtitleChunk[];
  allWords: WordBoundary[];
  sfxEvents: SfxEvent[];
}

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

/**
 * Build per-scene subtitle chunks (max 3 words, strictly broken at scene/punctuation boundaries)
 * so the end of one sentence NEVER pulls in words from the next sentence/scene.
 */
function buildSceneSubtitleChunks(sceneId: number, words: WordBoundary[], sceneEndSec: number): SubtitleChunk[] {
  const chunks: SubtitleChunk[] = [];
  let buf: WordBoundary[] = [];

  const flush = (nextStart?: number) => {
    if (!buf.length) return;
    const text = buf.map((w) => w.text).join(' ');
    const start = buf[0].start;
    const rawEnd = buf[buf.length - 1].end;
    const maxAllowedEnd = nextStart !== undefined ? Math.min(sceneEndSec, nextStart - 0.01) : sceneEndSec;
    const end = Math.max(start + 0.05, Math.min(rawEnd + 0.08, maxAllowedEnd));
    chunks.push({ sceneId, text, start: Number(start.toFixed(4)), end: Number(end.toFixed(4)) });
    buf = [];
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    buf.push(w);
    const endsWithPunct = /[.,!?;:]$/.test(w.text);
    const gapToNext = i + 1 < words.length ? words[i + 1].start - w.end : 999;
    if (buf.length >= 3 || endsWithPunct || gapToNext > 0.25) {
      flush(i + 1 < words.length ? words[i + 1].start : undefined);
    }
  }
  flush();
  return chunks;
}

interface PlannedSegment {
  sceneIndex: number;
  speakerId: string;
  text: string;
  voiceId: string;
  pauseAfterMs: number;
  isDialoguePart: boolean;
}

export function buildSceneSegments(
  scene: ScriptScene,
  sceneIndex: number,
  voiceMap: Record<string, string>,
  defaultVoice: string,
  enableDialogueSplit: boolean,
  pauseMs: number
): PlannedSegment[] {
  // Multi-speaker segments inside the same scene (narrator vs direct cast dialogue)
  if (enableDialogueSplit && Array.isArray(scene.speechSegments) && scene.speechSegments.length > 0) {
    const validSegs = scene.speechSegments.filter((s) => typeof s.text === 'string' && s.text.trim().length > 0);
    if (validSegs.length > 0) {
      return validSegs.map((seg, idx) => {
        const spId = (seg.speakerId || scene.speaker || 'narrator').trim();
        const voiceId = voiceMap[spId] ?? defaultVoice;
        const isLastInScene = idx === validSegs.length - 1;
        return {
          sceneIndex,
          speakerId: spId,
          text: seg.text.trim(),
          voiceId,
          pauseAfterMs: isLastInScene ? pauseMs : 85,
          isDialoguePart: spId !== 'narrator',
        };
      });
    }
  }

  const sceneSpeaker = (scene.speaker || 'narrator').trim();
  const mainVoice = voiceMap[sceneSpeaker] ?? defaultVoice;
  const words = scene.narration.trim().split(/\s+/).filter(Boolean);
  const splitIdx = scene.dialogueStartWordIndex;
  const dlgActor = scene.dialogueActor;
  const dlgVoice = dlgActor ? voiceMap[dlgActor] : undefined;

  if (
    enableDialogueSplit &&
    dlgActor &&
    dlgVoice &&
    dlgVoice !== mainVoice &&
    splitIdx !== undefined &&
    splitIdx > 0 &&
    splitIdx < words.length
  ) {
    return [
      {
        sceneIndex,
        speakerId: sceneSpeaker,
        text: words.slice(0, splitIdx).join(' '),
        voiceId: mainVoice,
        pauseAfterMs: 72,
        isDialoguePart: false,
      },
      {
        sceneIndex,
        speakerId: dlgActor,
        text: words.slice(splitIdx).join(' '),
        voiceId: dlgVoice,
        pauseAfterMs: pauseMs,
        isDialoguePart: true,
      },
    ];
  }

  return [
    {
      sceneIndex,
      speakerId: sceneSpeaker,
      text: scene.narration.trim(),
      voiceId: mainVoice,
      pauseAfterMs: pauseMs,
      isDialoguePart: sceneSpeaker !== 'narrator',
    },
  ];
}

function extractAudioEnvelope30fps(mp3Path: string, fps = 30, targetDurationSec?: number): number[] {
  try {
    const sampleRate = 9000; // exact integer multiple of 30fps -> 300 samples/frame
    const samplesPerFrame = Math.floor(sampleRate / fps);
    const raw = execFileSync(
      ffmpegPath,
      ['-hide_banner', '-loglevel', 'error', '-i', mp3Path, '-ac', '1', '-ar', String(sampleRate), '-f', 'f32le', 'pipe:1'],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    const floatCount = Math.floor(raw.byteLength / 4);
    if (floatCount <= 0) return [];
    const floats = new Float32Array(raw.buffer, raw.byteOffset, floatCount);
    const frameCount = Math.ceil(floatCount / samplesPerFrame);
    const rmsArr: number[] = new Array(frameCount);
    let peakRms = 0.01;
    for (let f = 0; f < frameCount; f++) {
      const start = f * samplesPerFrame;
      const end = Math.min(floatCount, start + samplesPerFrame);
      let sumSq = 0;
      for (let i = start; i < end; i++) {
        sumSq += floats[i] * floats[i];
      }
      const rms = Math.sqrt(sumSq / Math.max(1, end - start));
      rmsArr[f] = rms;
      if (rms > peakRms) peakRms = rms;
    }
    // Use 92nd percentile peak so 1 loud shout doesn't crush normal speech mouth openings
    const sorted = rmsArr.filter((v) => v > 0.003).sort((a, b) => a - b);
    const refPeak = sorted.length > 10 ? sorted[Math.floor(sorted.length * 0.92)] : peakRms;
    const denom = Math.max(0.015, refPeak);
    const env = rmsArr.map((rms) => {
      const norm = Math.min(1, rms / denom);
      // Noise gate for pauses/breaths -> crisp closed mouth between words!
      if (norm < 0.09) return 0;
      return Number(Math.pow(norm, 0.82).toFixed(3));
    });
    if (typeof targetDurationSec === 'number' && targetDurationSec > 0) {
      const expectedFrames = Math.ceil(targetDurationSec * fps);
      while (env.length < expectedFrames) env.push(0);
    }
    return env;
  } catch {
    return [];
  }
}

const IMPACT_SYNCED_SFX = new Set([
  'explosion_heavy',
  'domain_boom',
  'sword_slash',
  'sword_clash_metal',
  'gun_burst',
  'lightning_strike',
  'impact_punch',
  'slap_face_vamat',
  'zombie_growl',
  'power_up_aura',
  'teleport_blink',
]);

function pickAutoSfxForScene(
  scene: ScriptScene,
  startSec: number,
  idx: number,
  dialogueAtSec?: number,
  sceneDurSec = 3.0,
): SfxEvent[] {
  const events: SfxEvent[] = [];
  if (scene.sfx) {
    const shotMeta = (scene as unknown as { shadiaoShot?: { hitStopAtRatio?: number; isCombat?: boolean } }).shadiaoShot;
    const isImpactSfx = IMPACT_SYNCED_SFX.has(scene.sfx) || Boolean(shotMeta?.isCombat);
    const ratio =
      typeof shotMeta?.hitStopAtRatio === 'number'
        ? shotMeta.hitStopAtRatio
        : isImpactSfx
          ? 0.36
          : 0;
    const offsetSec = isImpactSfx && ratio > 0 ? Math.max(0.12, Math.min(sceneDurSec - 0.15, sceneDurSec * ratio)) : 0.05;
    events.push({
      sfx: scene.sfx,
      atSec: Number((startSec + offsetSec).toFixed(3)),
      volume: isImpactSfx ? 0.42 : 0.28,
    });
    return events;
  }
  if (idx > 0) {
    events.push({ sfx: 'whoosh', atSec: Number(Math.max(0, startSec - 0.08).toFixed(3)), volume: 0.22 });
  }
  if (dialogueAtSec !== undefined) {
    events.push({
      sfx: scene.emotion === 'angry' || /slam|confront/i.test(scene.beat) ? 'slam' : 'pop',
      atSec: Number(Math.max(0, dialogueAtSec - 0.06).toFixed(3)),
      volume: scene.emotion === 'angry' ? 0.34 : 0.22,
    });
  } else if (/reveal|payoff|finale|callback/i.test(scene.beat)) {
    events.push({ sfx: 'ding', atSec: Number((startSec + 0.14).toFixed(3)), volume: 0.24 });
  } else if (/hook|mechanism|time/i.test(scene.beat) && idx === 0) {
    events.push({ sfx: 'pop', atSec: Number((startSec + 0.12).toFixed(3)), volume: 0.22 });
  }
  return events;
}

async function main() {
  const scriptPath = resolve(getFlag('--script') ?? 'workspace/output/demo_01/script.json');
  const outDir = resolve(getFlag('--out') ?? dirname(scriptPath));
  const cacheDir = resolve('workspace/.cache/tts');
  const script = JSON.parse(readFileSync(scriptPath, 'utf8')) as ScriptFile;

  const language = (script.language ?? 'vi').trim().toLowerCase();
  const isEnglish = language.startsWith('en');
  const requestedEngine = (getFlag('--engine') ?? script.ttsEngine ?? (isEnglish ? 'edge' : 'edge')).toLowerCase();
  const scriptExtra = script as unknown as {
    rate?: string;
    voice?: string;
    voiceStyle?: string;
    voiceStylePrompt?: string;
    voiceFx?: string;
    voiceFormant?: number;
    voicePitch?: number;
  };
  const voiceFxId = scriptExtra.voiceFx || 'none';
  const { formantPct, pitchSt } = resolveVoiceFormantAndPitch(scriptExtra.voice, scriptExtra.voiceFormant, scriptExtra.voicePitch);

  mkdirSync(outDir, { recursive: true });

  let ttsModelUsed = '';
  let ttsFallbackNote = '';

  // ===== FAST 1-REQUEST PATH: Gemini 3.8 Flash / Flash-Lite TTS (Multi-Genre Acting + Auto-Fallback) =====
  if (requestedEngine === 'gemini-tts') {
    const fullNarration = script.scenes.map((s) => s.narration.trim()).filter(Boolean).join('\n');
    const gem = await synthesizeWithGeminiTtsCache({
      fullText: fullNarration,
      voiceName: scriptExtra.voice,
      styleId: scriptExtra.voiceStyle,
      customStylePrompt: scriptExtra.voiceStylePrompt,
      language: isEnglish ? 'en' : 'vi',
    });

    if (gem.ok && gem.audioBuffer && gem.wordBoundaries && gem.durationSec) {
      ttsModelUsed = gem.modelUsed || 'gemini-3.8-flash-tts';
      if (gem.fallbackFrom && gem.fallbackFrom.length > 0) {
        ttsFallbackNote = `Auto-fallback (${gem.fallbackFrom.join(' → ')}) → ${ttsModelUsed}`;
      } else if (gem.fromCache) {
        ttsFallbackNote = `Cached SHA-256 (0 quota) · ${ttsModelUsed}`;
      }

      const mp3Path = resolve(outDir, 'voiceover.mp3');
      const timelinePath = resolve(outDir, 'timeline.json');
      const tmpRaw = join(cacheDir, `_gem_raw_${Date.now()}.mp3`);
      writeFileSync(tmpRaw, gem.audioBuffer);
      try {
        postProcessVoiceAudio({
          inPath: tmpRaw,
          outPath: mp3Path,
          voiceFxId,
          formantPct,
          pitchSt,
        });
      } finally {
        try {
          unlinkSync(tmpRaw);
        } catch {
          // ignore
        }
      }

      const finalDur = getAudioDurationSec(mp3Path);
      const scale = gem.durationSec > 0 ? finalDur / gem.durationSec : 1;
      const allWords: WordBoundary[] = gem.wordBoundaries.map((w) => ({
        text: w.text,
        start: Number((w.start * scale).toFixed(4)),
        end: Number((w.end * scale).toFixed(4)),
      }));

      // Partition aligned words cleanly back into scenes so subtitles, shots & SFX stay 100% in sync
      const timelineScenes: TimelineScene[] = [];
      const subtitleChunks: SubtitleChunk[] = [];
      const sfxEvents: SfxEvent[] = [];
      let wordCursor = 0;
      let prevSceneEnd = 0;

      for (let i = 0; i < script.scenes.length; i++) {
        const sc = script.scenes[i];
        const count = sc.narration.trim().split(/\s+/).filter(Boolean).length;
        const isLast = i === script.scenes.length - 1;
        const slice = isLast ? allWords.slice(wordCursor) : allWords.slice(wordCursor, wordCursor + count);
        wordCursor += slice.length;

        const startSec = i === 0 ? 0 : prevSceneEnd;
        const endSec = isLast
          ? finalDur
          : slice.length > 0
            ? Math.max(startSec + 0.35, slice[slice.length - 1].end)
            : Math.min(finalDur, startSec + Math.max(1.5, finalDur / script.scenes.length));
        prevSceneEnd = Number(endSec.toFixed(4));

        const chunked = buildSceneSubtitleChunks(sc.id, slice, prevSceneEnd);
        subtitleChunks.push(...chunked);
        sfxEvents.push(...pickAutoSfxForScene(sc, startSec, i));

        timelineScenes.push({
          ...sc,
          voiceId: scriptExtra.voice || 'Charon',
          startSec: Number(startSec.toFixed(4)),
          endSec: prevSceneEnd,
          durationSec: Number((prevSceneEnd - startSec).toFixed(4)),
          words: slice,
        });
      }

      const audioEnvelope = extractAudioEnvelope30fps(mp3Path, 30, finalDur);
      const timeline = {
        title: script.title,
        engine: script.engine ?? 'threejs-2d3d',
        world: script.world,
        language: script.language ?? 'vi',
        ttsEngine: 'gemini-tts',
        ttsModelUsed,
        ttsFallbackNote,
        voiceFx: voiceFxId,
        bgm: script.bgm,
        targetDurationSec: script.targetDurationSec,
        maxDurationSec: script.maxDurationSec,
        cast: script.cast,
        motion: script.motion,
        ai: script.ai,
        shadiao: (script as unknown as { shadiao?: unknown }).shadiao,
        totalDurationSec: Number(finalDur.toFixed(4)),
        audioEnvelopeFps: 30,
        audioEnvelope,
        scenes: timelineScenes,
        subtitleChunks,
        sfxEvents,
      };
      writeFileSync(timelinePath, JSON.stringify(timeline, null, 2));
      console.log(
        JSON.stringify({
          ok: true,
          ttsEngine: 'gemini-tts',
          ttsModelUsed,
          ttsFallbackNote,
          voiceFx: voiceFxId,
          scenes: timelineScenes.length,
          subtitleChunks: subtitleChunks.length,
          sfxCount: sfxEvents.length,
          totalWords: allWords.length,
          totalDurationSec: timeline.totalDurationSec,
          mp3Path,
          timelinePath,
        }),
      );
      return;
    }

    // Automatic fallback to VieNeu/Edge when Gemini TTS quota exhausted or unavailable
    ttsFallbackNote = gem.reason || 'Gemini TTS unavailable → fallback to local TTS';
    console.error(`[TTS Fallback] ${ttsFallbackNote}`);
  }

  const engine = (isEnglish ? 'edge' : requestedEngine === 'vieneu' || requestedEngine === 'gemini-tts' ? 'vieneu' : 'edge') as
    | 'edge'
    | 'vieneu';
  ttsModelUsed = engine === 'vieneu' ? 'VieNeu-TTS (Local 0đ)' : 'Edge Neural TTS (0đ)';
  const rawRate = scriptExtra.rate;
  const parsedRateSpeed = (() => {
    if (!rawRate || typeof rawRate !== 'string') return null;
    const m = rawRate.trim().match(/^([+-]?\d+(?:\.\d+)?)%$/);
    if (!m) return null;
    const factor = 1 + Number(m[1]) / 100;
    return Number.isFinite(factor) && factor >= 0.7 && factor <= 1.4 ? Number(factor.toFixed(2)) : null;
  })();
  const speed = Number(
    getFlag('--speed') ?? (parsedRateSpeed !== null ? String(parsedRateSpeed) : engine === 'vieneu' ? '1.0' : isEnglish ? '1.05' : '1.15')
  );
  const pauseMs = Number(getFlag('--pause-ms') ?? '220');

  const defaultMale =
    engine === 'vieneu'
      ? VIENEU_VOICE_PRESETS['vi-male']
      : isEnglish
        ? VOICE_PRESETS['en-male']
        : VOICE_PRESETS['vi-male'];
  const defaultFemale =
    engine === 'vieneu'
      ? VIENEU_VOICE_PRESETS['vi-female']
      : isEnglish
        ? VOICE_PRESETS['en-female']
        : VOICE_PRESETS['vi-female'];

  const rawVoiceDefaults = script.voice_defaults ?? {};
  const normalizedVoiceDefaults: Record<string, string> = {};
  const normalizeVoiceVal = (val: string): string =>
    engine === 'edge' && val in VOICE_PRESETS
      ? VOICE_PRESETS[val as keyof typeof VOICE_PRESETS]
      : val;

  // Read voices from BOTH `cast[id].voice` AND `voice_defaults` (`voice_defaults` overrides if explicitly edited)
  for (const [castId, spec] of Object.entries(script.cast ?? {})) {
    if (spec && typeof spec.voice === 'string' && spec.voice.trim()) {
      normalizedVoiceDefaults[castId] = normalizeVoiceVal(spec.voice.trim());
    }
  }
  for (const [role, val] of Object.entries(rawVoiceDefaults)) {
    if (typeof val === 'string' && val.trim() && role !== 'rate') {
      normalizedVoiceDefaults[role] = normalizeVoiceVal(val.trim());
    }
  }

  const voiceMap: Record<string, string> = {
    narrator: defaultMale,
    customer: defaultFemale,
    ...normalizedVoiceDefaults,
  };

  mkdirSync(outDir, { recursive: true });

  // Plan per-scene segments (supporting dual-voice narration + quoted character voice for both VieNeu & Edge)
  const planned: PlannedSegment[] = [];
  for (let i = 0; i < script.scenes.length; i++) {
    const isLast = i === script.scenes.length - 1;
    const segs = buildSceneSegments(script.scenes[i], i, voiceMap, defaultMale, true, isLast ? 0 : pauseMs);
    if (isLast && segs.length > 0) segs[segs.length - 1].pauseAfterMs = 0;
    planned.push(...segs);
  }

  // Synthesize segments: batch all missing segments in ONE VieNeu call when engine === 'vieneu'
  const synthResults: Array<{ audio: Buffer; wordBoundaries: WordBoundary[]; durationSec: number }> = [];
  if (engine === 'vieneu') {
    await synthesizeWithVieNeuCache(
      planned.map((p) => ({ text: p.text, voiceId: p.voiceId, speed })),
      cacheDir
    );
    // Retrieve individual segment results cleanly from cache so per-scene words/durations stay exact
    for (const seg of planned) {
      const one = await synthesizeWithVieNeuCache([{ text: seg.text, voiceId: seg.voiceId, speed }], cacheDir);
      synthResults.push({ audio: one.audio, wordBoundaries: one.wordBoundaries, durationSec: one.durationSec });
    }
  } else {
    for (const seg of planned) {
      const one = await synthesizeWithCache([{ text: seg.text, voiceId: seg.voiceId, speed }], cacheDir);
      const tmpPath = join(cacheDir, `_probe_${Date.now()}_${Math.random().toString(36).slice(2)}.mp3`);
      writeFileSync(tmpPath, one.audio);
      let durationSec = (one.audio.length * 8) / 48000;
      try {
        durationSec = getAudioDurationSec(tmpPath);
      } finally {
        try {
          unlinkSync(tmpPath);
        } catch {
          // ignore cleanup
        }
      }
      synthResults.push({ audio: one.audio, wordBoundaries: one.wordBoundaries, durationSec });
    }
  }

  const audioChunks: Buffer[] = [];
  const timelineScenes: TimelineScene[] = [];
  const subtitleChunks: SubtitleChunk[] = [];
  const allWords: WordBoundary[] = [];
  const sfxEvents: SfxEvent[] = [];
  let cursorSec = 0;

  let pIdx = 0;
  for (let i = 0; i < script.scenes.length; i++) {
    const scene = script.scenes[i];
    const startSec = Number(cursorSec.toFixed(4));
    const sceneWords: WordBoundary[] = [];
    const timedSegments: SpeechSegment[] = [];
    let dialogueAtSec: number | undefined;
    let lastSpeechEnd = startSec;

    while (pIdx < planned.length && planned[pIdx].sceneIndex === i) {
      const seg = planned[pIdx];
      const res = synthResults[pIdx];
      pIdx++;

      const segStartSec = Number(cursorSec.toFixed(4));
      if (seg.isDialoguePart && dialogueAtSec === undefined) {
        dialogueAtSec = segStartSec;
      }
      const mappedWords: WordBoundary[] = res.wordBoundaries.map((w) => ({
        text: w.text,
        start: Number((w.start + cursorSec).toFixed(4)),
        end: Number((w.end + cursorSec).toFixed(4)),
        speakerId: seg.speakerId,
      }));
      sceneWords.push(...mappedWords);
      allWords.push(...mappedWords);

      audioChunks.push(res.audio);
      cursorSec += res.durationSec;
      lastSpeechEnd = Number(cursorSec.toFixed(4));
      timedSegments.push({
        speakerId: seg.speakerId,
        text: seg.text,
        startSec: segStartSec,
        endSec: lastSpeechEnd,
      });

      if (seg.pauseAfterMs > 0) {
        const silenceBuf = createSilentMp3Buffer(seg.pauseAfterMs);
        if (silenceBuf.length > 0) {
          audioChunks.push(silenceBuf);
          cursorSec += (silenceBuf.length * 8) / 48000;
        }
      }
    }

    const endSec = Number(cursorSec.toFixed(4));
    const speechEndSec = Math.min(endSec, Math.max(startSec + 0.05, lastSpeechEnd));

    const sceneChunks = buildSceneSubtitleChunks(scene.id, sceneWords, speechEndSec);
    for (const chunk of sceneChunks) {
      assert.ok(chunk.start >= startSec && chunk.end <= speechEndSec + 0.002, `Subtitle bleed detected in scene ${scene.id}`);
    }
    subtitleChunks.push(...sceneChunks);

    if (dialogueAtSec === undefined && scene.dialogueStartWordIndex !== undefined) {
      dialogueAtSec = sceneWords[scene.dialogueStartWordIndex]?.start;
    }
    sfxEvents.push(...pickAutoSfxForScene(scene, startSec, i, dialogueAtSec, Math.max(0.2, endSec - startSec)));

    timelineScenes.push({
      ...scene,
      ...(timedSegments.length > 0 ? { speechSegments: timedSegments } : {}),
      startSec,
      endSec,
      durationSec: Number((endSec - startSec).toFixed(4)),
      voiceId: voiceMap[scene.speaker || 'narrator'] ?? defaultMale,
      words: sceneWords,
    });
  }

  const resolvedDims =
    script.engine === 'shadiao-bear'
      ? resolveShadiaoDimensions(script.shadiao?.aspectRatio ?? '9:16')
      : (script as { aspectRatio?: string }).aspectRatio === '16:9'
        ? { width: 1920, height: 1080 }
        : {
            width: Number((script as { width?: number }).width) || 1080,
            height: Number((script as { height?: number }).height) || 1920,
          };

  const timeline: Timeline = {
    title: script.title,
    engine: script.engine ?? 'threejs-2d3d',
    language: script.language ?? 'vi',
    world: script.world,
    ...(script.characterStyle ? { characterStyle: script.characterStyle } : {}),
    ...(script.storyStyle ? { storyStyle: script.storyStyle } : {}),
    ...(script.storyMode ? { storyMode: script.storyMode } : {}),
    ...(script.hostVaultId ? { hostVaultId: script.hostVaultId } : {}),
    ...(script.styleConfig ? { styleConfig: script.styleConfig } : {}),
    ...(script.captionStyle ? { captionStyle: script.captionStyle } : {}),
    motion: script.motion,
    ai: script.ai,
    shadiao: script.shadiao,
    targetDurationSec: script.targetDurationSec,
    maxDurationSec: script.maxDurationSec,
    ttsEngine: engine,
    bgm: script.bgm,
    fps: 30,
    width: resolvedDims.width,
    height: resolvedDims.height,
    totalDurationSec: Number(cursorSec.toFixed(4)),
    cast: script.cast,
    scenes: timelineScenes,
    subtitleChunks,
    allWords,
    sfxEvents,
  };

  const mp3Path = resolve(outDir, 'voiceover.mp3');
  const timelinePath = resolve(outDir, 'timeline.json');

  // Concatenate segment MP3s cleanly via ffmpeg concat demuxer (zero mid-stream ID3/header warnings)
  const chunkFiles: string[] = [];
  const concatListPath = join(cacheDir, `_concat_${Date.now()}.txt`);
  try {
    for (let ci = 0; ci < audioChunks.length; ci++) {
      const cf = join(cacheDir, `_seg_${Date.now()}_${ci}.mp3`);
      writeFileSync(cf, audioChunks[ci]);
      chunkFiles.push(cf);
    }
    writeFileSync(concatListPath, chunkFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');
    const tmpConcat = `${mp3Path}.concat_${Date.now()}.mp3`;
    execFileSync(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
      '-ar',
      '48000',
      '-ac',
      '1',
      '-b:a',
      '192k',
      '-f',
      'mp3',
      tmpConcat,
    ]);
    try {
      postProcessVoiceAudio({
        inPath: tmpConcat,
        outPath: mp3Path,
        voiceFxId,
        formantPct,
        pitchSt,
      });
    } finally {
      try {
        unlinkSync(tmpConcat);
      } catch {
        // ignore
      }
    }
  } finally {
    for (const cf of chunkFiles) {
      try {
        unlinkSync(cf);
      } catch {
        // ignore cleanup
      }
    }
    try {
      unlinkSync(concatListPath);
    } catch {
      // ignore cleanup
    }
  }
  const audioEnvelope = extractAudioEnvelope30fps(mp3Path, 30, timeline.totalDurationSec);
  const timelineWithMeta = {
    ...timeline,
    ttsEngine: engine,
    ttsModelUsed,
    ttsFallbackNote: ttsFallbackNote || undefined,
    voiceFx: voiceFxId,
    audioEnvelopeFps: 30,
    audioEnvelope,
  };
  writeFileSync(timelinePath, JSON.stringify(timelineWithMeta, null, 2));

  console.log(
    JSON.stringify({
      ok: true,
      ttsEngine: engine,
      ttsModelUsed,
      ttsFallbackNote: ttsFallbackNote || undefined,
      voiceFx: voiceFxId,
      scenes: timelineScenes.length,
      subtitleChunks: subtitleChunks.length,
      sfxCount: sfxEvents.length,
      subtitleBleedCount: 0,
      totalWords: allWords.length,
      totalDurationSec: timeline.totalDurationSec,
      mp3Path,
      timelinePath,
    })
  );
}

const isMainEntry = Boolean(process.argv[1] && /tts_pipeline\.(ts|js|mjs)$/.test(process.argv[1]));
if (isMainEntry) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
