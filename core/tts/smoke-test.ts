import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { synthesizeWithCache, VOICE_PRESETS } from './edge-tts.js';

const require = createRequire(import.meta.url);
const ffprobeStatic = require('ffprobe-static') as { path: string };

async function run() {
  const testDir = resolve('workspace/.tmp-tts-test');
  const cacheDir = resolve(testDir, 'cache');
  rmSync(testDir, { recursive: true, force: true });
  mkdirSync(testDir, { recursive: true });

  // 1. Vietnamese single clip
  const viSegments = [
    {
      text: 'Xin chào, đây là bài kiểm tra giọng đọc tiếng Việt tốc độ cao.',
      voiceId: VOICE_PRESETS['vi-female'],
      speed: 1.15,
    },
  ];
  const r1 = await synthesizeWithCache(viSegments, cacheDir);
  assert.equal(r1.cached, false, 'First synthesis should hit network');
  assert.ok(r1.audio.length > 5000, `Expected MP3 bytes > 5000, got ${r1.audio.length}`);
  assert.ok(r1.wordBoundaries.length >= 10, `Expected >=10 word boundaries, got ${r1.wordBoundaries.length}`);
  for (let i = 0; i < r1.wordBoundaries.length; i++) {
    const wb = r1.wordBoundaries[i];
    assert.ok(wb.start >= 0 && wb.end > wb.start, `Invalid word boundary at ${i}`);
    if (i > 0) {
      assert.ok(wb.start >= r1.wordBoundaries[i - 1].start, `Non-monotonic word boundary at ${i}`);
    }
  }

  // 2. Cache hit test (0ms network)
  const t0 = performance.now();
  const r1Cached = await synthesizeWithCache(viSegments, cacheDir);
  const cacheMs = Math.round(performance.now() - t0);
  assert.equal(r1Cached.cached, true, 'Second synthesis must hit SHA-256 disk cache');
  assert.equal(r1Cached.audio.length, r1.audio.length, 'Cached MP3 size mismatch');

  // 3. Multi-speaker Vietnamese dialogue with pauseAfterMs
  const dialogue = [
    { text: 'Này, hôm nay cậu làm video gì thế?', voiceId: VOICE_PRESETS['vi-male'], pauseAfterMs: 300 },
    { text: 'Mình đang thử nhân bản phong cách người que hai D trong cảnh ba D.', voiceId: VOICE_PRESETS['vi-female'], pauseAfterMs: 0 },
  ];
  const r2 = await synthesizeWithCache(dialogue, cacheDir);
  assert.ok(r2.audio.length > 10000, 'Dialogue MP3 should be > 10KB');
  assert.ok(r2.wordBoundaries.length >= 15, 'Dialogue should preserve word boundaries across segments');

  // 4. Verify MP3 stream metadata using ffprobe-static
  const mp3File = resolve(cacheDir, `${r1.cacheKey}.mp3`);
  const probeRaw = execFileSync(ffprobeStatic.path, [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_streams',
    mp3File,
  ]).toString('utf8');
  const probe = JSON.parse(probeRaw) as { streams: Array<{ codec_name: string; sample_rate: string; channels: number; bit_rate: string }> };
  assert.equal(probe.streams[0]?.codec_name, 'mp3');
  assert.equal(probe.streams[0]?.sample_rate, '24000');
  assert.equal(probe.streams[0]?.channels, 1);

  console.log(
    JSON.stringify({
      ok: true,
      viSingleTimingsMs: r1.timings,
      viSingleWords: r1.wordBoundaries.length,
      cacheHitMs: cacheMs,
      dialogueTimingsMs: r2.timings,
      dialogueWords: r2.wordBoundaries.length,
      ffprobeStream: probe.streams[0],
    }, null, 2)
  );

  rmSync(testDir, { recursive: true, force: true });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
