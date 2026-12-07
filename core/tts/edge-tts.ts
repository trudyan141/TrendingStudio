import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import WebSocket, { type RawData } from 'ws';

// Edge Read Aloud public client token (adapted from eng-vocabulary/src/lib/edge-tts.server.ts).
const CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const VERSION = '143.0.3650.75';
const ENDPOINT = 'wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1';
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const VOICE_RE = /^[a-z]{2,3}-[A-Z]{2}-[A-Za-z]+Neural$/;

export const VOICE_PRESETS = {
  'vi-female': 'vi-VN-HoaiMyNeural',
  'vi-male': 'vi-VN-NamMinhNeural',
  'en-female': 'en-US-EmmaNeural',
  'en-male': 'en-US-AndrewNeural',
  'en-guy': 'en-US-GuyNeural',
  'en-aria': 'en-US-AriaNeural',
  'en-brian': 'en-US-BrianNeural',
  'en-ava': 'en-US-AvaNeural',
  'en-uk-ryan': 'en-GB-RyanNeural',
  'en-uk-sonia': 'en-GB-SoniaNeural',
} as const;

export const ENGLISH_VOICE_LIST = [
  'en-US-AndrewNeural',
  'en-US-EmmaNeural',
  'en-US-GuyNeural',
  'en-US-AriaNeural',
  'en-US-BrianNeural',
  'en-US-AvaNeural',
  'en-GB-RyanNeural',
  'en-GB-SoniaNeural',
] as const;

export const DEFAULT_VOICE = VOICE_PRESETS['vi-female'];

export interface WordBoundary {
  text: string;
  start: number;
  end: number;
  /** Speaker ID ('narrator' or castId) owning this word for strict per-speaker lip-sync */
  speakerId?: string;
}

export interface EdgeSpeechResult {
  audio: Buffer;
  timings: { connectMs: number; firstAudioMs: number; totalMs: number };
  wordBoundaries: WordBoundary[];
  cached?: boolean;
  cacheKey?: string;
}

export interface EdgeSpeechConfig {
  voiceId?: string;
  speed?: number;
  pitch?: number;
}

export interface EdgeSpeechSegment {
  text: string;
  voiceId?: string;
  speed?: number;
  pitch?: number;
  pauseAfterMs?: number;
}

export interface EdgeSpeechOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export class EdgeSpeechError extends Error {
  constructor(
    public readonly code: 'invalid_input' | 'unavailable' | 'timeout' | 'invalid_audio' | 'empty_audio',
    detail?: string
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'EdgeSpeechError';
  }
}

/**
 * Generates silent MPEG-2 Layer III frames matching Edge TTS output (24kHz, 48kbps, mono).
 * Each frame is 144 bytes = 24ms exact silence, allowing clean pauses between segments.
 */
export function createSilentMp3Buffer(durationMs: number): Buffer {
  const clamped = Math.max(0, Math.min(5000, Math.round(durationMs)));
  const frameCount = Math.round(clamped / 24);
  if (frameCount <= 0) return Buffer.alloc(0);

  const frameSize = 144;
  const out = Buffer.alloc(frameCount * frameSize);
  for (let i = 0; i < frameCount; i++) {
    const offset = i * frameSize;
    out[offset] = 0xff;
    out[offset + 1] = 0xf3;
    out[offset + 2] = 0x64;
    out[offset + 3] = 0xc0;
  }
  return out;
}

const abortError = () => new DOMException('Speech cancelled.', 'AbortError');
const signed = (value: number, unit: string) => `${value >= 0 ? '+' : ''}${value}${unit}`;
const xml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);
const unxml = (value: string) =>
  value.replace(/&(?:amp|lt|gt|quot|apos|#39|#x27|#(\d+)|#x([\da-f]+));/giu, (entity, decimal?: string, hex?: string) => {
    if (entity === '&amp;') return '&';
    if (entity === '&lt;') return '<';
    if (entity === '&gt;') return '>';
    if (entity === '&quot;') return '"';
    if (entity === '&apos;' || entity === '&#39;' || entity === '&#x27;') return "'";
    const code = decimal ? Number(decimal) : hex ? Number.parseInt(hex, 16) : -1;
    return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
const toBuffer = (data: RawData) =>
  Buffer.isBuffer(data) ? data : Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data);

function buildSsml(text: string, voiceId: string, speed: number, pitch: number): string {
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 12000 ||
    !VOICE_RE.test(voiceId) ||
    !Number.isFinite(speed) ||
    speed < 0.5 ||
    speed > 2 ||
    !Number.isFinite(pitch) ||
    pitch < 0.5 ||
    pitch > 2
  ) {
    throw new EdgeSpeechError('invalid_input');
  }
  const rate = signed(Math.round((speed - 1) * 100), '%');
  const tone = signed(Math.round((pitch - 1) * 50), 'Hz');
  const lang = voiceId.split('-').slice(0, 2).join('-');
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${voiceId}"><prosody rate="${rate}" pitch="${tone}" volume="+0%">${xml(text)}</prosody></voice></speak>`;
  if (Buffer.byteLength(ssml, 'utf8') > 60000) {
    throw new EdgeSpeechError('invalid_input', 'SSML exceeds 60KB');
  }
  return ssml;
}

async function synthesizeSsml(ssml: string, options: EdgeSpeechOptions = {}): Promise<EdgeSpeechResult> {
  if (options.signal?.aborted) throw abortError();

  const started = performance.now();
  const requestId = randomBytes(16).toString('hex');
  const seconds = Math.floor(Date.now() / 1000) + 11644473600;
  const ticks = BigInt(seconds - (seconds % 300)) * BigInt(10000000);
  const gec = createHash('sha256').update(`${ticks}${CLIENT_TOKEN}`).digest('hex').toUpperCase();
  const params = new URLSearchParams({
    'Ocp-Apim-Subscription-Key': CLIENT_TOKEN,
    'Sec-MS-GEC': gec,
    'Sec-MS-GEC-Version': `1-${VERSION}`,
    ConnectionId: requestId,
  });
  const timeoutMs = options.timeoutMs ?? 15000;

  return new Promise((resolve, reject) => {
    let socket: WebSocket | undefined;
    let settled = false;
    let bytes = 0;
    let connectMs = 0;
    let firstAudioMs: number | undefined;
    const chunks: Buffer[] = [];
    const wordBoundaries: WordBoundary[] = [];
    const elapsed = () => Math.round(performance.now() - started);

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
      if (error) {
        socket?.terminate();
        reject(error);
      } else {
        socket?.close();
        resolve({
          audio: Buffer.concat(chunks, bytes),
          timings: { connectMs, firstAudioMs: firstAudioMs ?? elapsed(), totalMs: elapsed() },
          wordBoundaries,
        });
      }
    };

    const abort = () => finish(abortError());
    const timer = setTimeout(() => finish(new EdgeSpeechError('timeout')), timeoutMs);

    try {
      socket = new WebSocket(`${ENDPOINT}?${params}`, {
        handshakeTimeout: timeoutMs,
        maxPayload: 1024 * 1024,
        perMessageDeflate: false,
        headers: {
          'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${VERSION.split('.')[0]}.0.0.0 Safari/537.36 Edg/${VERSION.split('.')[0]}.0.0.0`,
          Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
          'Accept-Language': 'en-US,en;q=0.9',
          Cookie: `muid=${randomBytes(16).toString('hex').toUpperCase()};`,
        },
      });

      socket.on('error', (err) => finish(new EdgeSpeechError('unavailable', err.message)));
      socket.on('close', () => finish(new EdgeSpeechError('unavailable', 'socket closed before turn.end')));
      socket.on('open', () => {
        if (settled) return;
        connectMs = elapsed();
        const audio = {
          metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'true' },
          outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
        };
        try {
          socket!.send(
            `Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n${JSON.stringify({ context: { synthesis: { audio } } })}`
          );
          socket!.send(`X-RequestId:${requestId}\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n${ssml}`);
        } catch {
          finish(new EdgeSpeechError('unavailable', 'failed to send SSML'));
        }
      });

      socket.on('message', (data, isBinary) => {
        if (settled) return;
        const frame = toBuffer(data);
        if (!isBinary) {
          const message = frame.toString('utf8');
          const path = /^Path:([^\r\n]+)/m.exec(message)?.[1];
          if (path === 'audio.metadata') {
            const payload = message.slice(message.indexOf('\r\n\r\n') + 4);
            try {
              const metadata = JSON.parse(payload) as {
                Metadata?: Array<{ Type?: unknown; Data?: { Offset?: unknown; Duration?: unknown; text?: { Text?: unknown } } }>;
              };
              for (const item of metadata.Metadata || []) {
                const itemData = item.Data;
                const offset = Number(itemData?.Offset);
                const duration = Number(itemData?.Duration);
                const text = itemData?.text?.Text;
                if (
                  item.Type === 'WordBoundary' &&
                  typeof text === 'string' &&
                  text.trim() &&
                  Number.isFinite(offset) &&
                  offset >= 0 &&
                  Number.isFinite(duration) &&
                  duration > 0
                ) {
                  wordBoundaries.push({
                    text: unxml(text),
                    start: offset / 10_000_000,
                    end: (offset + duration) / 10_000_000,
                  });
                }
              }
            } catch {
              // Ignore malformed optional metadata frame.
            }
          }
          if (path === 'turn.end') {
            finish(bytes ? undefined : new EdgeSpeechError('empty_audio'));
          }
          return;
        }

        if (frame.length < 2) {
          finish(new EdgeSpeechError('invalid_audio', 'frame too short'));
          return;
        }
        const headerLength = frame.readUInt16BE(0);
        if (
          headerLength > frame.length - 2 ||
          !/^Path:audio\r?$/m.test(frame.subarray(2, headerLength + 2).toString('utf8'))
        ) {
          finish(new EdgeSpeechError('invalid_audio', 'missing audio header'));
          return;
        }
        const chunk = frame.subarray(headerLength + 2);
        if (!chunk.length) return;
        firstAudioMs ??= elapsed();
        bytes += chunk.length;
        if (bytes > MAX_AUDIO_BYTES) {
          finish(new EdgeSpeechError('invalid_audio', 'exceeds 8MB limit'));
          return;
        }
        chunks.push(chunk);
      });

      options.signal?.addEventListener('abort', abort, { once: true });
      if (options.signal?.aborted) abort();
    } catch (err) {
      finish(new EdgeSpeechError('unavailable', err instanceof Error ? err.message : undefined));
    }
  });
}

/** Synthesizes a single text clip directly via Microsoft Edge WebSocket. */
export async function synthesizeEdge(
  text: string,
  config: EdgeSpeechConfig = {},
  options: EdgeSpeechOptions = {}
): Promise<EdgeSpeechResult> {
  const { voiceId = DEFAULT_VOICE, speed = 1, pitch = 1 } = config;
  const ssml = buildSsml(text, voiceId, speed, pitch);
  return synthesizeSsml(ssml, options);
}

async function synthesizeSegmentWithRetry(
  segment: EdgeSpeechSegment,
  options: EdgeSpeechOptions,
  maxRetries = 2
): Promise<EdgeSpeechResult> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) throw abortError();
    try {
      return await synthesizeEdge(
        segment.text,
        { voiceId: segment.voiceId ?? DEFAULT_VOICE, speed: segment.speed ?? 1, pitch: segment.pitch ?? 1 },
        options
      );
    } catch (err) {
      lastError = err;
      if (
        err instanceof EdgeSpeechError &&
        (err.code === 'unavailable' || err.code === 'timeout') &&
        attempt < maxRetries
      ) {
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

/** Synthesizes ordered multi-speaker or multi-beat segments with concurrency=2 and natural silence gaps. */
export async function synthesizeEdgeSegments(
  segments: EdgeSpeechSegment[],
  options: EdgeSpeechOptions = {}
): Promise<EdgeSpeechResult> {
  if (options.signal?.aborted) throw abortError();
  if (!Array.isArray(segments) || segments.length === 0) {
    throw new EdgeSpeechError('invalid_input', 'segments must be non-empty');
  }
  if (segments.length === 1) {
    return synthesizeSegmentWithRetry(segments[0], options);
  }

  const results: EdgeSpeechResult[] = new Array(segments.length);
  const concurrency = 2;
  for (let i = 0; i < segments.length; i += concurrency) {
    const batch = segments.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map((seg) => synthesizeSegmentWithRetry(seg, options)));
    for (let j = 0; j < batchResults.length; j++) {
      results[i + j] = batchResults[j];
    }
  }

  const audioChunks: Buffer[] = [];
  const wordBoundaries: WordBoundary[] = [];
  let currentOffsetSec = 0;
  let totalConnectMs = 0;
  let firstAudioMs: number | undefined;
  let totalElapsedMs = 0;

  for (let idx = 0; idx < results.length; idx++) {
    const result = results[idx];
    const pauseMs = segments[idx].pauseAfterMs ?? 0;
    audioChunks.push(result.audio);
    for (const boundary of result.wordBoundaries) {
      wordBoundaries.push({
        text: boundary.text,
        start: Number((boundary.start + currentOffsetSec).toFixed(4)),
        end: Number((boundary.end + currentOffsetSec).toFixed(4)),
      });
    }
    // Edge Read Aloud MP3 output is constant 48 kbit/s MP3.
    currentOffsetSec += (result.audio.length * 8) / 48000;
    if (pauseMs > 0) {
      const silence = createSilentMp3Buffer(pauseMs);
      if (silence.length > 0) {
        audioChunks.push(silence);
        currentOffsetSec += (silence.length * 8) / 48000;
      }
    }
    totalConnectMs += result.timings.connectMs;
    firstAudioMs ??= result.timings.firstAudioMs;
    totalElapsedMs += result.timings.totalMs;
  }

  return {
    audio: Buffer.concat(audioChunks),
    wordBoundaries,
    timings: {
      connectMs: totalConnectMs,
      firstAudioMs: firstAudioMs ?? 0,
      totalMs: totalElapsedMs,
    },
  };
}

/** Synthesizes segments with SHA-256 disk caching so unchanged scripts return immediately without network calls. */
export async function synthesizeWithCache(
  segments: EdgeSpeechSegment[],
  cacheDir: string,
  options: EdgeSpeechOptions = {}
): Promise<EdgeSpeechResult> {
  const normalized = segments.map((s) => ({
    text: s.text,
    voiceId: s.voiceId ?? DEFAULT_VOICE,
    speed: s.speed ?? 1,
    pitch: s.pitch ?? 1,
    pauseAfterMs: s.pauseAfterMs ?? 0,
  }));
  const cacheKey = createHash('sha256').update(JSON.stringify(normalized)).digest('hex').slice(0, 16);
  const mp3Path = join(cacheDir, `${cacheKey}.mp3`);
  const wordsPath = join(cacheDir, `${cacheKey}.words.json`);

  if (existsSync(mp3Path) && existsSync(wordsPath)) {
    const audio = readFileSync(mp3Path);
    const wordBoundaries = JSON.parse(readFileSync(wordsPath, 'utf8')) as WordBoundary[];
    return {
      audio,
      wordBoundaries,
      timings: { connectMs: 0, firstAudioMs: 0, totalMs: 0 },
      cached: true,
      cacheKey,
    };
  }

  const result = await synthesizeEdgeSegments(normalized, options);
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(mp3Path, result.audio);
  writeFileSync(wordsPath, JSON.stringify(result.wordBoundaries, null, 2));
  return { ...result, cached: false, cacheKey };
}
