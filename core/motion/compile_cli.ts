/**
 * CLI for 0-Token MOTION-DSL Compilation (`core/motion/compile_cli.ts`)
 * Usage: `./scripts/env_node.sh npm run motion:compile -- --dsl workspace/output/<ep>/motion.dsl [--out workspace/output/<ep>/script.json]`
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { compileMotionDsl } from './motion_compiler.js';

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function main() {
  const dslArg = getFlag('--dsl');
  if (!dslArg) {
    console.error('Usage: npm run motion:compile -- --dsl <path/to/motion.dsl> [--out <path/to/script.json>]');
    process.exit(1);
  }
  const dslPath = resolve(dslArg);
  const outPath = resolve(getFlag('--out') ?? join(dirname(dslPath), 'script.json'));
  const dslText = readFileSync(dslPath, 'utf8');
  const res = compileMotionDsl(dslText);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(res.script, null, 2));
  console.log(JSON.stringify({ ok: true, scriptPath: outPath, stats: res.stats }, null, 2));
}

main();
