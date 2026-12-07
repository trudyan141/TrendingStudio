/**
 * CLI for 0-Token WORLD-DSL Compilation (`core/threejs/compile_cli.ts`)
 * Usage: `./scripts/env_node.sh npm run 3d:compile -- --dsl workspace/output/<ep>/world.dsl [--out workspace/output/<ep>/script.json]`
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { compileWorldDsl } from './world_compiler.js';

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

async function main() {
  const dslArg = getFlag('--dsl');
  if (!dslArg) {
    console.error('Usage: npm run 3d:compile -- --dsl <path/to/world.dsl> [--out <path/to/script.json>]');
    process.exit(1);
  }
  const dslPath = resolve(dslArg);
  const epDir = dirname(dslPath);
  const outScriptPath = resolve(getFlag('--out') ?? join(epDir, 'script.json'));
  const outPlanPath = resolve(getFlag('--plan') ?? join(dirname(outScriptPath), 'world_plan.json'));
  const outBoardPath = resolve(dirname(outPlanPath), 'director_board.json');

  const dslText = readFileSync(dslPath, 'utf8');
  const res = await compileWorldDsl(dslText, { episodeDir: epDir });

  mkdirSync(dirname(outScriptPath), { recursive: true });
  writeFileSync(outScriptPath, JSON.stringify(res.script, null, 2));
  writeFileSync(outPlanPath, JSON.stringify(res.worldPlan, null, 2));
  writeFileSync(outBoardPath, JSON.stringify(res.directorBoard, null, 2));

  console.log(
    JSON.stringify(
      {
        ok: true,
        scriptPath: outScriptPath,
        worldPlanPath: outPlanPath,
        directorBoardPath: outBoardPath,
        stats: res.stats,
        solverReport: res.worldPlan.solverReport,
        warnings: res.warnings,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
