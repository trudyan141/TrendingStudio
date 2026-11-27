import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface QaIssue {
  shot: number;
  severity: 'CRITICAL' | 'MAJOR' | 'MINOR';
  category: string;
  problem: string;
  fix_hint?: string;
}

interface QaRoundRecord {
  round: number;
  timestamp: string;
  verdict: 'PASS' | 'FAIL';
  criticalCount: number;
  majorCount: number;
  issues: QaIssue[];
  codeGateIssues: number;
}

interface QaState {
  dir: string;
  totalShots: number;
  maxRounds: number;
  currentRound: number;
  haltedReason: string | null;
  history: QaRoundRecord[];
}

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

const action = getFlag('--action') ?? 'status';
const dir = resolve(getFlag('--dir') ?? 'workspace/output/demo_03');
const statePath = resolve(dir, 'qa_state.json');
const metricsPath = resolve(dir, 'qa_metrics.json');
const timelinePath = resolve(dir, 'timeline.json');

function readTotalShots(): number {
  if (existsSync(metricsPath)) {
    const m = JSON.parse(readFileSync(metricsPath, 'utf8')) as { totalShots?: number };
    if (m.totalShots) return m.totalShots;
  }
  if (existsSync(timelinePath)) {
    const tl = JSON.parse(readFileSync(timelinePath, 'utf8')) as { scenes?: unknown[] };
    if (tl.scenes) return tl.scenes.length;
  }
  return 6;
}

function initState(reset = false): QaState {
  if (!reset && existsSync(statePath)) {
    return JSON.parse(readFileSync(statePath, 'utf8')) as QaState;
  }
  const totalShots = readTotalShots();
  const state: QaState = {
    dir,
    totalShots,
    maxRounds: totalShots >= 9 ? 3 : 2,
    currentRound: 0,
    haltedReason: null,
    history: [],
  };
  writeFileSync(statePath, JSON.stringify(state, null, 2));
  return state;
}

if (action === 'init') {
  const st = initState(true);
  console.log(JSON.stringify({ ok: true, action: 'init', state: st }));
  process.exit(0);
}

const state = initState(false);

if (action === 'status') {
  console.log(JSON.stringify({ ok: true, action: 'status', state }));
  process.exit(0);
}

if (action === 'record') {
  const verdict = (getFlag('--verdict') ?? 'FAIL').toUpperCase() as 'PASS' | 'FAIL';
  const rawIssues = getFlag('--issues') ?? '[]';
  const issues = JSON.parse(rawIssues) as QaIssue[];
  const criticalCount = Number(getFlag('--critical') ?? issues.filter((i) => i.severity === 'CRITICAL').length);
  const majorCount = Number(getFlag('--major') ?? issues.filter((i) => i.severity === 'MAJOR').length);
  const codeGateIssues = existsSync(metricsPath)
    ? ((JSON.parse(readFileSync(metricsPath, 'utf8')) as { issueCount?: number }).issueCount ?? 0)
    : 0;

  const nextRound = state.currentRound + 1;
  state.currentRound = nextRound;
  state.history.push({
    round: nextRound,
    timestamp: new Date().toISOString(),
    verdict,
    criticalCount,
    majorCount,
    issues,
    codeGateIssues,
  });

  // Check Same-Issue Circuit Breaker across consecutive rounds
  let sameCriticalRepeat = false;
  if (state.history.length >= 2) {
    const prevSigs = new Set(
      state.history[state.history.length - 2].issues
        .filter((i) => i.severity === 'CRITICAL')
        .map((i) => `${i.shot}|${i.category}`)
    );
    sameCriticalRepeat = issues.some((i) => i.severity === 'CRITICAL' && prevSigs.has(`${i.shot}|${i.category}`));
  }

  let nextAction = 'PROCEED_RENDER_FINAL';
  if (criticalCount === 0 && majorCount === 0 && codeGateIssues === 0) {
    nextAction = 'PROCEED_RENDER_FINAL';
  } else if (nextRound >= state.maxRounds) {
    if (criticalCount === 0 && codeGateIssues === 0) {
      // Per policy: on final round (e.g. round 3), waive remaining aesthetic MAJOR issues to prevent token loops
      nextAction = 'PROCEED_RENDER_FINAL_WAIVE_AESTHETIC';
    } else {
      state.haltedReason = 'HALT_MAX_ROUNDS_WITH_CRITICAL';
      nextAction = 'HALT_ESCALATE_TO_USER';
    }
  } else if (sameCriticalRepeat) {
    state.haltedReason = 'HALT_SAME_CRITICAL_ISSUE_REPEATED';
    nextAction = 'HALT_ESCALATE_TO_USER';
  } else {
    nextAction = 'FIX_AND_RETRY';
  }

  writeFileSync(statePath, JSON.stringify(state, null, 2));
  console.log(
    JSON.stringify({
      ok: true,
      round: nextRound,
      maxRounds: state.maxRounds,
      nextAction,
      haltedReason: state.haltedReason,
      waivedMajorIssues: nextAction === 'PROCEED_RENDER_FINAL_WAIVE_AESTHETIC' ? majorCount : 0,
    })
  );
  if (nextAction === 'HALT_ESCALATE_TO_USER') process.exit(2);
}
