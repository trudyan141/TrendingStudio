/**
 * 0-Token Automated Parity Guard (`npm run check:parity`).
 * Verifies that EVERY built-in & registered video format/engine in TrendingStudio:
 *  1. Is registered in `core/llm/engine_contracts.ts` with a valid `manageEditor` spec.
 *  2. Has its storage root scanned in `studio/server.ts` (`listEpisodes()`).
 *  3. Has its non-destructive fork/clone route implemented in `studio/server.ts`.
 *  4. Points to an existing Tab 3 editor module that exports its mount function AND is wired in `studio/app.js`.
 *  5. Keeps Workspace Rule 9 intact in `AGENTS.md`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUILT_IN_FORMATS } from '../core/formats/registry.js';
import { listEngineContracts } from '../core/llm/engine_contracts.js';

const ROOT = resolve('.');
const serverSrc = readFileSync(resolve(ROOT, 'studio/server.ts'), 'utf8');
const appSrc = readFileSync(resolve(ROOT, 'studio/app.js'), 'utf8');
const agentsSrc = readFileSync(resolve(ROOT, 'AGENTS.md'), 'utf8');

const errors: string[] = [];
const checks: string[] = [];

const contracts = listEngineContracts();
const contractIds = new Set(contracts.map((c) => c.id));

// 1. Every BUILT_IN_FORMAT must have a matching EngineContractSpec
for (const fmt of BUILT_IN_FORMATS) {
  if (!contractIds.has(fmt.id)) {
    errors.push(`Built-in format "${fmt.id}" (core/formats/registry.ts) is missing from core/llm/engine_contracts.ts.`);
  } else {
    checks.push(`format-contract:${fmt.id}`);
  }
}

// 2. Validate every registered EngineContractSpec for Tab 3 Manage & Edit parity
for (const c of contracts) {
  const ed = c.manageEditor;
  if (!ed) {
    errors.push(`Engine "${c.id}" is missing required "manageEditor" contract in core/llm/engine_contracts.ts.`);
    continue;
  }

  // 2a. Module file + export function + wired in studio/app.js
  const [relPath, exportName] = String(ed.moduleRef || '').split('#');
  if (!relPath || !exportName) {
    errors.push(`Engine "${c.id}" manageEditor.moduleRef must be "studio/<file>.js#<exportFn>", got "${ed.moduleRef}".`);
  } else {
    const absMod = resolve(ROOT, relPath);
    if (!existsSync(absMod)) {
      errors.push(`Engine "${c.id}" moduleRef file not found: ${relPath}`);
    } else {
      const modSrc = readFileSync(absMod, 'utf8');
      const exportRe = new RegExp(`export\\s+(?:async\\s+)?function\\s+${exportName}\\b|export\\s+const\\s+${exportName}\\b`);
      if (!exportRe.test(modSrc)) {
        errors.push(`Engine "${c.id}" module ${relPath} does not export "${exportName}".`);
      }
      const importName = relPath.replace(/^studio\//, '/');
      if (!appSrc.includes(importName) || !appSrc.includes(exportName)) {
        errors.push(`Engine "${c.id}" editor "${exportName}" from "${importName}" is NOT imported/mounted in studio/app.js (Tab 3).`);
      } else {
        checks.push(`tab3-wired:${c.id}->${relPath}#${exportName}`);
      }
    }
  }

  // 2b. Storage root scanned in server.ts
  if (!ed.storageRoot) {
    errors.push(`Engine "${c.id}" manageEditor.storageRoot is empty.`);
  } else if (!serverSrc.includes(ed.storageRoot)) {
    errors.push(`Engine "${c.id}" storageRoot "${ed.storageRoot}" is not referenced/scanned in studio/server.ts.`);
  } else {
    checks.push(`storage-scanned:${c.id}->${ed.storageRoot}`);
  }

  // 2c. Non-destructive fork/clone endpoint exists in server.ts
  if (!ed.forkEndpoint) {
    errors.push(`Engine "${c.id}" manageEditor.forkEndpoint is empty (old videos must support non-destructive _v2 versions).`);
  } else {
    const epPattern = ed.forkEndpoint.replace(':id', '');
    const routeFound =
      serverSrc.includes(ed.forkEndpoint) ||
      (ed.forkEndpoint.includes(':id') && serverSrc.includes(ed.forkEndpoint.split(':id')[1]));
    if (!routeFound) {
      errors.push(`Engine "${c.id}" forkEndpoint "${ed.forkEndpoint}" (pattern "${epPattern}") not found in studio/server.ts.`);
    } else {
      checks.push(`fork-route:${c.id}->${ed.forkEndpoint}`);
    }
  }

  // 2d. script_studio engines must expose schema fields or raw JSON fallback
  if (ed.kind === 'script_studio') {
    const hasFields = (ed.configFields?.length ?? 0) > 0 && (ed.sceneFields?.length ?? 0) > 0;
    if (!hasFields && ed.allowRawJsonEdit === false) {
      errors.push(`Engine "${c.id}" (script_studio) has neither configFields/sceneFields nor allowRawJsonEdit.`);
    } else {
      checks.push(`schema-fields:${c.id}(${ed.configFields?.length ?? 0}cfg/${ed.sceneFields?.length ?? 0}scn)`);
    }
  }
}

// 3. Ensure studio/server.ts exposes engineContracts in /api/overview
if (!serverSrc.includes('engineContracts: listEngineContracts()')) {
  errors.push('studio/server.ts /api/overview does not expose "engineContracts: listEngineContracts()".');
} else {
  checks.push('overview-exposes-contracts');
}

// 4. Ensure AGENTS.md documents Rule 9 (Tab 3 Manage & Edit Parity)
if (!agentsSrc.includes('Tab 3 Manage & Edit Parity')) {
  errors.push('AGENTS.md is missing Rule 9 (Tab 3 Manage & Edit Parity Guarantee).');
} else {
  checks.push('agents-rule-9-present');
}

if (errors.length > 0) {
  console.error(`\n❌ ENGINE & TAB 3 PARITY CHECK FAILED (${errors.length} error(s)):\n`);
  for (const err of errors) console.error(`  - ${err}`);
  console.error('\nFix the contract / Tab 3 wiring before finishing your change.\n');
  process.exit(1);
}

console.log(`✅ ENGINE & TAB 3 PARITY CHECK PASSED (${contracts.length} engines, ${checks.length} assertions):`);
for (const c of contracts) {
  console.log(
    `   • ${c.icon || '🎞'} ${c.id} (v${c.version}) -> ${c.manageEditor.kind} [${c.manageEditor.moduleRef}] · storage=${c.manageEditor.storageRoot} · fork=${c.manageEditor.forkEndpoint}`,
  );
}
