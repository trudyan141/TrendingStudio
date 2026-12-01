import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, relative, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const ffprobePath = require('ffprobe-static').path as string;

interface TimelineSceneLite {
  id: number;
  beat: string;
  startSec: number;
  durationSec: number;
}

interface TimelineLite {
  engine?: 'threejs-2d3d' | 'hyperframes-remotion' | 'ai-video';
  totalDurationSec: number;
  scenes: TimelineSceneLite[];
}

interface DriftedScene {
  sceneId: number;
  beat: string;
  oldStartSec: number;
  newStartSec: number;
  startDeltaSec: number;
  durDeltaSec: number;
}

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function getDurationSec(mediaPath: string): number {
  const raw = execFileSync(
    ffprobePath,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', mediaPath],
    { encoding: 'utf8' }
  ).trim();
  return Number(Number(raw).toFixed(3));
}

function runTsx(scriptRelPath: string, args: string[]): string {
  const tsxBin = resolve('node_modules/.bin/tsx');
  const nodeDir = dirname(process.execPath);
  const env = { ...process.env, PATH: `${nodeDir}:${process.env.PATH ?? ''}` };
  return execFileSync(tsxBin, [resolve(scriptRelPath), ...args], {
    encoding: 'utf8',
    env,
    maxBuffer: 16 * 1024 * 1024,
  }).trim();
}

function parseLastJson(output: string): Record<string, unknown> {
  const lines = output.split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].startsWith('{')) {
      return JSON.parse(lines[i]) as Record<string, unknown>;
    }
  }
  throw new Error(`Expected JSON output, got:\n${output.slice(-500)}`);
}

function main() {
  const dir = resolve(getFlag('--dir') ?? 'workspace/output/demo_05');
  const checkOnly = hasFlag('--check-only');
  const bgm = getFlag('--bgm');
  const bgmLufs = getFlag('--bgm-lufs');
  const sfx = getFlag('--sfx');
  const newVersion = hasFlag('--new-version');
  const outFile = getFlag('--out-file');

  const rawVideo = resolve(dir, 'video_raw.mp4');
  const voiceMp3 = resolve(dir, 'voiceover.mp3');
  const timelinePath = resolve(dir, 'timeline.json');
  const renderedTimelinePath = resolve(dir, 'timeline.rendered.json');

  if (!existsSync(rawVideo)) {
    throw new Error(`video_raw.mp4 missing in ${dir}. Run render:2d3d / render:motion / render:ai first before remux.`);
  }
  if (!existsSync(voiceMp3) || !existsSync(timelinePath)) {
    throw new Error(`voiceover.mp3 or timeline.json missing in ${dir}. Run build:tts first.`);
  }

  const videoDurationSec = getDurationSec(rawVideo);
  const audioDurationSec = getDurationSec(voiceMp3);
  const totalDeltaSec = Number((audioDurationSec - videoDurationSec).toFixed(3));

  const currentTimeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as TimelineLite;
  let maxSceneDriftSec = Math.abs(totalDeltaSec);
  const driftedScenes: DriftedScene[] = [];

  if (existsSync(renderedTimelinePath)) {
    const renderedTimeline = JSON.parse(readFileSync(renderedTimelinePath, 'utf8')) as TimelineLite;
    const prevById = new Map(renderedTimeline.scenes.map((s) => [s.id, s]));
    maxSceneDriftSec = 0;
    for (const cur of currentTimeline.scenes) {
      const prev = prevById.get(cur.id);
      if (!prev) continue;
      const startDeltaSec = Number((cur.startSec - prev.startSec).toFixed(3));
      const durDeltaSec = Number((cur.durationSec - prev.durationSec).toFixed(3));
      maxSceneDriftSec = Math.max(maxSceneDriftSec, Math.abs(startDeltaSec), Math.abs(durDeltaSec));
      if (Math.abs(startDeltaSec) > 0.2 || Math.abs(durDeltaSec) > 0.25) {
        driftedScenes.push({
          sceneId: cur.id,
          beat: cur.beat,
          oldStartSec: prev.startSec,
          newStartSec: cur.startSec,
          startDeltaSec,
          durDeltaSec,
        });
      }
    }
    maxSceneDriftSec = Number(maxSceneDriftSec.toFixed(3));
  }

  const recommendation =
    Math.abs(totalDeltaSec) <= 0.5 && maxSceneDriftSec <= 0.5
      ? 'SAFE_REMUX'
      : 'REVIEW_DRIFT_OPTIONAL_RERENDER';

  const relDir = relative(process.cwd(), dir) || '.';
  const relTimeline = relative(process.cwd(), timelinePath);
  const engine = currentTimeline.engine ?? 'threejs-2d3d';
  const renderStep =
    engine === 'hyperframes-remotion'
      ? `./scripts/env_node.sh npm run render:motion -- --timeline ${relTimeline}`
      : engine === 'ai-video'
        ? `./scripts/env_node.sh npm run render:ai -- --timeline ${relTimeline}`
        : `./scripts/env_node.sh npm run render:2d3d -- --timeline ${relTimeline} --workers 3`;
  const rerenderCommand = `${renderStep} && ./scripts/env_node.sh npm run master -- --dir ${relDir}`;

  let masterResult: Record<string, unknown> | null = null;
  if (!checkOnly) {
    const masterArgs = ['--dir', dir];
    if (bgm) masterArgs.push('--bgm', bgm);
    if (bgmLufs) masterArgs.push('--bgm-lufs', bgmLufs);
    if (sfx) masterArgs.push('--sfx', sfx);
    if (newVersion) masterArgs.push('--new-version');
    if (outFile) masterArgs.push('--out-file', outFile);
    masterResult = parseLastJson(runTsx('engines/postprocess/master.ts', masterArgs));
  }

  console.log(
    JSON.stringify({
      ok: true,
      mode: checkOnly ? 'check-only' : 'remux',
      dir: relDir,
      engine,
      hasRenderedSnapshot: existsSync(renderedTimelinePath),
      videoDurationSec,
      audioDurationSec,
      totalDeltaSec,
      maxSceneDriftSec,
      driftedScenes,
      recommendation,
      rerenderCommand,
      master: masterResult,
    })
  );
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
