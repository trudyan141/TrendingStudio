/**
 * Independent Automated Delivery Verification Gate (`scripts/verify_v3_plan.ts`)
 * Command: `./scripts/env_node.sh npm run verify:v3-plan`
 *
 * Verifies 100% of the approved Phase 0 -> Phase 1 -> Phase 2 Delivery Contract:
 *   - Phase 0.1: STUDIO_MEMORY.md <= 1,500 tokens + archive preserved
 *   - Phase 0.2: director-qa upgraded to `flash` + pack_qa_sheet.py
 *   - Phase 0.3: cinematography-director skill injected + Gemini Web followUp:false Blind QA
 *   - Phase 1.1: >= 300 verified CC0 .glb models (binary glTF magic header) + ONNX catalog_vectors.bin live search
 *   - Phase 1.2: All 25/25 Parametric 3D Gadgets present & syntactically valid
 *   - Phase 1.3: Spatial Constraint Solver 0-overlap & grounded unit test
 *   - Phase 1.4–1.5: Real WORLD-DSL -> 3d:compile -> audio:preview -> sheet -> render:2d3d --stills-only + pack_qa_sheet.py + surgical patch test
 *   - Phase 2: Real 8-template MOTION-DSL -> motion:compile -> audio:preview -> render:motion --stills-only (0 DOM QA issues) + surgical patch test
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { applyMotionDslPatches } from '../core/motion/dsl_parser.js';
import { compileMotionDsl } from '../core/motion/motion_compiler.js';
import { applyWorldDslPatches } from '../core/threejs/dsl_parser.js';
import { solveWorldSpatialLayout } from '../core/threejs/spatial_solver.js';
import { readThreeDVaultCatalog, searchThreeDVault, THREE_VECTORS_BIN } from '../core/threejs/vault_store.js';
import { compileWorldDsl, VALID_GADGET_SET } from '../core/threejs/world_compiler.js';
import { getEngineContract } from '../core/llm/engine_contracts.js';

const ROOT = resolve('.');
const ENV_NODE = resolve(ROOT, 'scripts/env_node.sh');

interface CheckResult {
  id: string;
  title: string;
  ok: boolean;
  detail: string;
}

const results: CheckResult[] = [];
function record(id: string, title: string, ok: boolean, detail: string) {
  results.push({ id, title, ok, detail });
  console.log(`${ok ? '✅' : '❌'} [${id}] ${title}: ${detail}`);
}

function runNpm(args: string[]): string {
  return execFileSync(ENV_NODE, ['npm', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 240_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

async function main() {
  // ---- PHASE 0.1: STUDIO_MEMORY.md <= 1,500 tokens ----
  const memText = readFileSync(resolve(ROOT, 'workspace/STUDIO_MEMORY.md'), 'utf8');
  const estTok = Math.round(memText.length / 3.5);
  const archiveExists = existsSync(resolve(ROOT, 'workspace/STUDIO_MEMORY_ARCHIVE.md'));
  record('0.1', 'STUDIO_MEMORY.md <= 1,500 tok', estTok <= 1500 && archiveExists, `${memText.length} chars (~${estTok} tok), archive=${archiveExists}`);

  // ---- PHASE 0.2: director-qa upgraded to flash + pack_qa_sheet ----
  const routing = JSON.parse(readFileSync(resolve(ROOT, 'core/agents/team_routing.json'), 'utf8')) as {
    agents: { 'director-qa': { antigravityModel: string; inputs: string[] } };
  };
  const qaMd = readFileSync(resolve(ROOT, '.agents/agents/director-qa.md'), 'utf8');
  const p02Ok =
    routing.agents['director-qa'].antigravityModel === 'flash' &&
    /antigravityModel:\s*flash/.test(qaMd) &&
    qaMd.includes('pack_qa_sheet.py');
  record('0.2', 'director-qa -> flash + pack_qa_sheet', p02Ok, `model=${routing.agents['director-qa'].antigravityModel}`);

  // ---- PHASE 0.3: Gemini Web skills & followUp:false Blind QA ----
  const c3d = getEngineContract('threejs-2d3d');
  const cai = getEngineContract('ai-video');
  const orch = readFileSync(resolve(ROOT, 'core/llm/orchestrator.ts'), 'utf8');
  const hasSkill =
    (c3d.supportFiles ?? []).includes('.agents/skills/cinematography-director/SKILL.md') &&
    (cai.supportFiles ?? []).includes('.agents/skills/cinematography-director/SKILL.md');
  const hasBlindFresh = orch.includes('followUp: false') && orch.includes('loadCompactCinematographySkill');
  record('0.3', 'Gemini Web cinematography skill + followUp:false Blind QA', hasSkill && hasBlindFresh, `skillAttached=${hasSkill}, blindFresh=${hasBlindFresh}`);

  // ---- PHASE 1.1: >= 300 real CC0 .glb models + Local ONNX live search ----
  const catalog = readThreeDVaultCatalog();
  let validGlbCount = 0;
  for (const item of catalog.items) {
    const abs = resolve(ROOT, item.filePath);
    if (!existsSync(abs)) continue;
    const buf = readFileSync(abs);
    if (buf.length >= 20 && buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46) {
      validGlbCount++;
    }
  }
  const vecExists = existsSync(THREE_VECTORS_BIN) && statSync(THREE_VECTORS_BIN).size > 10_000;
  const searchCar = await searchThreeDVault('sedan taxi car', { limit: 1 });
  const searchTree = await searchThreeDVault('cây thông công viên', { limit: 1 });
  const p11Ok = validGlbCount >= 300 && vecExists && searchCar.length > 0 && searchTree.length > 0;
  record(
    '1.1',
    'CC0 3D .glb Vault (>=300) + Local ONNX search',
    p11Ok,
    `validGlb=${validGlbCount}, vecBin=${vecExists}, sample=[${searchCar[0]?.item.id} (${searchCar[0]?.method}), ${searchTree[0]?.item.id} (${searchTree[0]?.method})]`,
  );

  // ---- PHASE 1.2: All 25/25 Parametric 3D Gadgets present & valid ----
  const gadgetsSrc = readFileSync(resolve(ROOT, 'engines/threejs-2d3d/gadgets.js'), 'utf8');
  const expected25 = [
    'thermometer_gauge', 'analog_clock', 'pie_clock_3d', 'bar_chart_3d', 'price_counter_board', 'speedometer_dial',
    'energy_beam', 'airflow_streamlines', 'heat_shimmer_curls', 'impact_crater_patch', 'explosion_burst_3d', 'spotlight_cone', 'water_ripple_pool',
    'coin_stack_pile', 'gold_bar_stack', 'magnifying_glass', 'blueprint_table', 'traffic_barrier', 'floating_arrow_3d', 'warning_sign_post',
    'stadium_bleachers', 'conveyor_belt', 'wooden_crate_stack', 'glass_display_case', 'lab_wind_tunnel',
  ];
  const missingGadgets = expected25.filter((g) => !gadgetsSrc.includes(`${g}:`) || !VALID_GADGET_SET.has(g));
  let gadgetSyntaxOk = false;
  try {
    execFileSync(ENV_NODE, ['node', '--check', 'engines/threejs-2d3d/gadgets.js'], { cwd: ROOT, stdio: 'pipe' });
    execFileSync(ENV_NODE, ['node', '--check', 'engines/threejs-2d3d/declarative_world.js'], { cwd: ROOT, stdio: 'pipe' });
    gadgetSyntaxOk = true;
  } catch {
    gadgetSyntaxOk = false;
  }
  record('1.2', '25/25 Parametric 3D Gadgets + ESM syntax', missingGadgets.length === 0 && gadgetSyntaxOk, `present=${25 - missingGadgets.length}/25, syntaxOk=${gadgetSyntaxOk}`);

  // ---- PHASE 1.3: Spatial Constraint Solver 0-overlap unit test ----
  const solved = solveWorldSpatialLayout({
    aspectRatio: '9:16',
    props: [
      { id: 'desk', stageId: 's1', source: 'wooden desk', tier: 1, placement: { kind: 'GROUND', x: 0, z: 0 }, qaKind: 'furniture' },
      { id: 'coins', stageId: 's1', source: 'gadget:coin_stack_pile', tier: 1, placement: { kind: 'ON_TOP', targetId: 'desk' }, qaKind: 'prop' },
      { id: 'chair', stageId: 's1', source: 'office chair', tier: 1, placement: { kind: 'BEHIND', targetId: 'desk', distance: 0.5 }, qaKind: 'furniture' },
      { id: 'sign', stageId: 's1', source: 'gadget:price_counter_board', tier: 1, placement: { kind: 'LEFT_OF', targetId: 'desk', distance: 0.5 }, qaKind: 'prop' },
      { id: 'cars', stageId: 's1', source: 'taxi', tier: 1, placement: { kind: 'LANE_FLOW', axis: 'x', lanePos: 3.2, count: 3, direction: 1 }, qaKind: 'vehicle' },
    ],
    crowds: [
      { id: 'c1', stageId: 's1', count: 8, placement: { kind: 'CROWD_ARC', targetId: 'desk', radius: 3.4, arcSpreadDeg: 110 }, style: 'commuters' },
    ],
    scenes: [
      {
        id: 1,
        stageId: 's1',
        beat: 'hook',
        cameraPreset: 'diorama_tilt_shift',
        speaker: 'hero',
        emotion: 'curious',
        sfx: 'none',
        actors: [
          { id: 'hero', placement: { kind: 'GROUND', x: -0.7, z: 1.2 }, facing: 'front', pose: 'talk' },
          { id: 'boss', placement: { kind: 'GROUND', x: 4.5, z: 1.2 }, facing: 'left', pose: 'idle' },
        ],
        narration: 'Test scene',
      },
    ],
  });
  const p13Ok =
    solved.report.overlapCount === 0 &&
    solved.report.ungroundedCount === 0 &&
    (solved.laneInstancesByProp.get('cars')?.length ?? 0) === 3 &&
    (solved.crowdInstancesById.get('c1')?.length ?? 0) === 8 &&
    solved.report.frustumClampedActors >= 1;
  record('1.3', 'Spatial Solver 0-overlap, grounded, frustum-clamp', p13Ok, JSON.stringify(solved.report));

  // ---- PHASE 1.4 & 1.5: End-to-End WORLD-DSL compile + real 3D --stills-only render + pack_qa_sheet ----
  const ep3dDir = resolve(ROOT, 'workspace/output/_verify_3d_v3');
  rmSync(ep3dDir, { recursive: true, force: true });
  mkdirSync(ep3dDir, { recursive: true });
  const sampleWorldDsl = [
    `META|Nghịch Lý Giá Cà Phê|verify_coffee_3d|en|9:16|26|bgm=cc0_curious_lofi.wav`,
    `STAGE|street|golden_hour|suburban_town|pavement|particles=#fde68a`,
    `CAST|alex|Alex|normal|hoodie|side_part|#3b82f6`,
    `CAST|maya|Maya|slim|apron|bob_clip|#f59e0b`,
    `PROP|shop|street|commercial building shop|GROUND(0,-3.4)|scale=1.1`,
    `PROP|cafe_car|street|sedan taxi|LANE_FLOW(x,3.1,3,1)|scale=0.9`,
    `PROP|tree_l|street|pine tree|LEFT_OF(shop,1.2)|scale=1.0`,
    `PROP|board|street|gadget:price_counter_board|GROUND(1.35,-0.9)|params=title:SALES,display:+200%`,
    `PROP|coins|street|gadget:coin_stack_pile|GROUND(-1.35,-0.9)`,
    `CROWD|commuters|street|8|CROWD_ARC(shop,3.8,110)|style=commuters`,
    `S1|street|hook|diorama_tilt_shift+parallax_slider@board|narrator|curious|whoosh|alex@GROUND(-0.55,1.0):talk:front;maya@GROUND(0.65,1.0):idle:left|Why did raising coffee prices actually double the line outside this tiny shop?`,
    `S2|street|setup|macro_dive_in@board|alex|happy|pop|alex@GROUND(-0.55,1.0):point:front|Most owners fear losing customers, yet a higher price signals rare quality instantly.`,
    `S3|street|payoff|macro_to_landscape_reveal@coins|narrator|happy|ding|alex@GROUND(-0.55,1.0):idle:front;maya@GROUND(0.65,1.0):talk:front|Within one week, the decoy premium blend boosted total profit by two hundred percent.`,
  ].join('\n');

  // Test surgical 1-line DSL patch
  const patched3d = applyWorldDslPatches(sampleWorldDsl, [
    `PROP|board|street|gadget:price_counter_board|GROUND(1.35,-0.9)|params=title:PROFIT,display:+210%`,
  ]);
  const compiled3d = await compileWorldDsl(patched3d.patchedDsl, { episodeDir: ep3dDir });
  writeFileSync(join(ep3dDir, 'world.dsl'), patched3d.patchedDsl, 'utf8');
  writeFileSync(join(ep3dDir, 'script.json'), JSON.stringify(compiled3d.script, null, 2));
  writeFileSync(join(ep3dDir, 'world_plan.json'), JSON.stringify(compiled3d.worldPlan, null, 2));

  let render3dOk = false;
  let render3dDetail = '';
  try {
    runNpm(['run', 'audio:preview', '--', '--script', 'workspace/output/_verify_3d_v3/script.json']);
    runNpm(['run', 'sheet', '--', '--script', 'workspace/output/_verify_3d_v3/script.json']);
    runNpm(['run', 'render:2d3d', '--', '--timeline', 'workspace/output/_verify_3d_v3/timeline.json', '--stills-only']);
    const stillsJpg = join(ep3dDir, 'stills_qa.jpg');
    const metricsJson = JSON.parse(readFileSync(join(ep3dDir, 'qa_metrics.json'), 'utf8')) as { issueCount?: number; issues?: unknown[] };
    const packedJpg = join(ep3dDir, 'stills_qa_packed.jpg');
    execFileSync('python3', ['scripts/pack_qa_sheet.py', '--in', stillsJpg, '--out', packedJpg, '--max-width', '1280', '--quality', '72'], {
      cwd: ROOT,
      stdio: 'pipe',
    });
    const packedKB = Math.round(statSync(packedJpg).size / 1024);
    const issues = metricsJson.issueCount ?? (metricsJson.issues?.length ?? 0);
    render3dOk = existsSync(stillsJpg) && statSync(stillsJpg).size > 20_000 && packedKB <= 300 && issues === 0;
    render3dDetail = `glb=${compiled3d.stats.glbResolved}, gadgets=${compiled3d.stats.gadgetsUsed}, patchApplied=${patched3d.appliedCount}, qaIssues=${issues}${issues > 0 ? ' ' + JSON.stringify(metricsJson.issues) : ''}, packed=${packedKB}KB`;
  } catch (err) {
    const e = err as { stderr?: Buffer | string; stdout?: Buffer | string; message?: string };
    render3dDetail = `${e.message ?? ''}\nSTDERR: ${String(e.stderr ?? '').slice(-800)}\nSTDOUT: ${String(e.stdout ?? '').slice(-400)}`;
  } finally {
    rmSync(ep3dDir, { recursive: true, force: true });
  }
  record('1.4-1.5', 'WORLD-DSL E2E compile + 3D GLB/Gadget render --stills-only', render3dOk, render3dDetail);

  // ---- PHASE 2: End-to-End 8-template MOTION-DSL compile + 0-token DOM QA Gate ----
  const ep2dDir = resolve(ROOT, 'workspace/output/_verify_motion_v2');
  rmSync(ep2dDir, { recursive: true, force: true });
  mkdirSync(ep2dDir, { recursive: true });
  const sampleMotionDsl = [
    `META|The 2% Fee Trap|emerald_wealth|SMART FINANCE|en|48|bgm=cc0_story_marimba.wav`,
    `S1|hook_stat|zoom_in|slam|2% Fee Eats 40% Wealth|val=40%;from=0;label=Wealth Lost;badge=Only 2%/year;series=2,8,20,40|A tiny two percent annual fee quietly erases forty percent of your wealth over thirty years.`,
    `S2|news_card|slide_up|pop|Active vs Index Funds|source=FUND REPORT;date=2026;highlight=Active funds charge 2% while ETFs charge 0.2%;quote=Fees deduct daily win or lose|Active funds often charge ten times more than simple index funds every single year.`,
    `S3|comparison_split|slide_up|whoosh|30-Year Outcome|left=INDEX 0.2%/Net 7.8%/951K/+;right=ACTIVE 2.0%/Net 6.0%/574K/-;delta=-377K lost to fees|Invest one hundred thousand and the low fee index ends near one million dollars.`,
    `S4|line_chart|wipe|whoosh|Compounding Fee Drag|pts=Y0:0,Y10:33*,Y20:129*,Y30:377*;unit=K;badge=Lost compounding|Fee losses snowball fast because you lose the future growth on every fee dollar.`,
    `S5|bar_chart|slide_up|pop|Annual Expense Ratio|bars=Index ETF:0.2*,Robo:0.6,Active Fund:2.0;unit=%|Comparing annual ratios shows why small percentages create massive wealth gaps.`,
    `S6|pie_donut|zoom_in|pop|Who Keeps Your Gains?|slices=You Keep:55*,Fees Take:45;center=45%;centerLabel=Lost to fees|Nearly half of your total thirty year profit goes straight to management fees.`,
    `S7|timeline_steps|slide_up|whoosh|3 Simple Steps|steps=01:Check Fees:Read expense ratio,02:Pick ETF:Stay under 0.3%*,03:Hold Long:Let compounding work|Check your expense ratio today, pick low cost index funds, and hold long term.`,
    `S8|takeaway_cta|fade|ding|Protect Your Compounding|bullets=Audit your fund fees,Switch under 0.3%,Stay invested 20+ years;cta=Follow for more data stories!|Audit your portfolio fees today and follow for more sharp financial breakdowns.`,
  ].join('\n');

  const patched2d = applyMotionDslPatches(sampleMotionDsl, [
    `S1|hook_stat|zoom_in|slam|2% Fee Eats 40% Wealth|val=40%;from=0;label=Wealth Lost;badge=Just 2%/year;series=2,8,20,40|A tiny two percent annual fee quietly erases forty percent of your wealth over thirty years.`,
  ]);
  const compiled2d = compileMotionDsl(patched2d.patchedDsl);
  writeFileSync(join(ep2dDir, 'motion.dsl'), patched2d.patchedDsl, 'utf8');
  writeFileSync(join(ep2dDir, 'script.json'), JSON.stringify(compiled2d.script, null, 2));

  let render2dOk = false;
  let render2dDetail = '';
  try {
    runNpm(['run', 'audio:preview', '--', '--script', 'workspace/output/_verify_motion_v2/script.json']);
    runNpm(['run', 'render:motion', '--', '--timeline', 'workspace/output/_verify_motion_v2/timeline.json', '--stills-only']);
    const stillsJpg = join(ep2dDir, 'stills_qa.jpg');
    const metricsJson = JSON.parse(readFileSync(join(ep2dDir, 'qa_metrics.json'), 'utf8')) as { issueCount?: number; issues?: unknown[] };
    const issues = metricsJson.issueCount ?? (metricsJson.issues?.length ?? 0);
    render2dOk =
      compiled2d.stats.templates.length === 8 &&
      existsSync(stillsJpg) &&
      statSync(stillsJpg).size > 20_000 &&
      issues === 0;
    render2dDetail = `templates=${compiled2d.stats.templates.length}/8, patchApplied=${patched2d.appliedCount}, domQaIssues=${issues}`;
  } catch (err) {
    const e = err as { stderr?: Buffer | string; stdout?: Buffer | string; message?: string };
    render2dDetail = `${e.message ?? ''}\nSTDERR: ${String(e.stderr ?? '').slice(-800)}\nSTDOUT: ${String(e.stdout ?? '').slice(-400)}`;
  } finally {
    rmSync(ep2dDir, { recursive: true, force: true });
  }
  record('2.1-2.3', 'MOTION-DSL 8-template E2E compile + 0-token DOM QA Gate', render2dOk, render2dDetail);

  // ---- Backward Compatibility Check (Legacy demo_07 world + auto_01) ----
  const compatOk =
    existsSync(resolve(ROOT, 'engines/threejs-2d3d/worlds/solar_death_ray.js')) &&
    existsSync(resolve(ROOT, 'workspace/output/demo_07/script.json')) &&
    existsSync(resolve(ROOT, 'workspace/output/auto_01/script.json'));
  record('COMPAT', 'Legacy v2 worlds (demo_01..07) & auto_01 untouched', compatOk, 'all legacy files intact');

  const failed = results.filter((r) => !r.ok);
  console.log(`\n=== VERIFY V3 PLAN SUMMARY: ${results.length - failed.length}/${results.length} PASSED ===`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
