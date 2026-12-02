/**
 * Unified 1-Click Asset & Runtime Downloader (`scripts/setup_assets.ts`)
 * Command: `./scripts/env_node.sh npm run setup`
 *
 * Downloads all external CC0 / MIT assets excluded from Git so the repository stays lean:
 *   1. 3D Vault (`3d:setup-assets`): ~1,170 CC0 low-poly `.glb` models + Local ONNX index
 *   2. Shadiao Vault (`shadiao:setup-assets`): EffekseerForWebGL runtime, CC0 VFX packs,
 *      Kenney Particle Pack, Sakuga flipbooks, AnimeFace cascade + Local ONNX index
 *
 * Flags:
 *   --skip-3d        Skip 3D GLB vault download
 *   --skip-shadiao   Skip Shadiao VFX/Effekseer vault download
 */
import { spawnSync } from 'node:child_process';

const args = new Set(process.argv.slice(2));
const skip3d = args.has('--skip-3d');
const skipShadiao = args.has('--skip-shadiao');

function runStep(label: string, script: string): void {
  console.log(`\n🚀 [${label}] Running npm run ${script}...`);
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const res = spawnSync(npmCmd, ['run', script], { stdio: 'inherit' });
  if (res.status !== 0) {
    throw new Error(`Step "${label}" (${script}) exited with code ${res.status ?? 1}`);
  }
}

function main(): void {
  console.log('=== TrendingStudio — Full Asset & Runtime Setup ===');
  if (!skip3d) {
    runStep('1/2 3D GLB Vault', '3d:setup-assets');
  } else {
    console.log('⏭️  Skipping 3D GLB Vault (--skip-3d)');
  }

  if (!skipShadiao) {
    runStep('2/2 Shadiao VFX & Effekseer Vault', 'shadiao:setup-assets');
  } else {
    console.log('⏭️  Skipping Shadiao Vault (--skip-shadiao)');
  }

  console.log('\n✅ All external vaults and runtimes are ready!');
  console.log('ℹ️  Optional: generate custom Shadiao characters/backgrounds on demand via:');
  console.log('   ./scripts/env_node.sh npm run shadiao:paint -- --provider gemini_web');
}

try {
  main();
} catch (err) {
  console.error('❌ Setup failed:', (err as Error).message);
  process.exit(1);
}
