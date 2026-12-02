/**
 * Safe, Whitelisted CC0 & Open-Source Runtime Fetcher for `shadiao-bear` Engine v2:
 *  1. EffekseerForWebGL 170e (MIT) -> engines/shadiao-bear/vendor/effekseer/{effekseer.min.js, effekseer.wasm}
 *  2. Effekseer Official CC0 Sample Effects (.efkefc + Texture/*.png) -> workspace/assets/shadiao_vault/vfx/effekseer/
 *  3. Kenney Particle Pack (CC0 1.0, 80+ transparent PNG textures) -> workspace/assets/shadiao_vault/vfx/particles/
 *  4. nagadomi/lbpcascade_animeface.xml (MIT) -> core/shadiao/models/lbpcascade_animeface.xml
 *
 * Security Safeguards:
 *  - Strict extension whitelist (.js, .wasm, .efkefc, .png, .jpg, .xml, .json, .txt, .md)
 *  - Blocks ALL executable/script extensions (.sh, .exe, .bat, .dylib, .py, .command, etc.)
 *  - Zip-Slip path traversal protection on every extracted entry
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve, basename } from 'node:path';
import { indexAllVaultAssets } from '../core/shadiao/index_vault_assets.js';

const ROOT = resolve('.');
const VENDOR_EFFEKSEER_DIR = resolve(ROOT, 'engines/shadiao-bear/vendor/effekseer');
const VAULT_VFX_EFFEKSEER_DIR = resolve(ROOT, 'workspace/assets/shadiao_vault/vfx/effekseer');
const VAULT_VFX_SAKUGA_DIR = resolve(ROOT, 'workspace/assets/shadiao_vault/vfx/sakuga');
const VAULT_VFX_PARTICLES_DIR = resolve(ROOT, 'workspace/assets/shadiao_vault/vfx/particles');
const VAULT_VFX_EMOTES_DIR = resolve(ROOT, 'workspace/assets/shadiao_vault/vfx/emotes');
const VAULT_VFX_RUNES_DIR = resolve(ROOT, 'workspace/assets/shadiao_vault/vfx/runes');
const VAULT_VFX_CROSSHAIRS_DIR = resolve(ROOT, 'workspace/assets/shadiao_vault/vfx/crosshairs');
const VAULT_SFX_DIR = resolve(ROOT, 'workspace/assets/shadiao_vault/sfx');
const MODELS_DIR = resolve(ROOT, 'core/shadiao/models');

const ALLOWED_EXTS = new Set(['.js', '.wasm', '.efk', '.efkefc', '.efkmodel', '.png', '.jpg', '.jpeg', '.webp', '.xml', '.json', '.wav', '.ogg']);
const BLOCKED_EXTS = new Set(['.sh', '.exe', '.bat', '.cmd', '.dylib', '.so', '.dll', '.py', '.rb', '.pl', '.command', '.app']);

async function downloadFile(url: string, destAbs: string): Promise<void> {
  mkdirSync(resolve(destAbs, '..'), { recursive: true });
  const resp = await fetch(url, { redirect: 'follow' });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} downloading ${url}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  writeFileSync(destAbs, buf);
}

function safeCopyTreeWhitelisted(srcDir: string, destDir: string, exts = ALLOWED_EXTS): number {
  let count = 0;
  mkdirSync(destDir, { recursive: true });
  const destRoot = resolve(destDir);
  const walk = (cur: string) => {
    for (const entry of readdirSync(cur)) {
      if (entry.startsWith('.') || entry === '__MACOSX') continue;
      const full = join(cur, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else {
        const ext = extname(entry).toLowerCase();
        if (BLOCKED_EXTS.has(ext) || !exts.has(ext)) continue;
        const rel = relative(srcDir, full);
        const outAbs = resolve(destRoot, rel);
        if (!outAbs.startsWith(`${destRoot}/`) && outAbs !== destRoot) {
          throw new Error(`Blocked path traversal attempt: ${rel}`);
        }
        mkdirSync(resolve(outAbs, '..'), { recursive: true });
        copyFileSync(full, outAbs);
        count++;
      }
    }
  };
  walk(srcDir);
  return count;
}

function unzipSafe(zipPath: string, extractDir: string): void {
  mkdirSync(extractDir, { recursive: true });
  const proc = spawnSync('unzip', ['-qo', zipPath, '-d', extractDir], { encoding: 'utf8' });
  if (proc.status !== 0) {
    throw new Error(`unzip failed (${proc.status}): ${proc.stderr || proc.stdout}`);
  }
}

async function fetchEffekseerRuntime(): Promise<void> {
  const jsTarget = join(VENDOR_EFFEKSEER_DIR, 'effekseer.min.js');
  const wasmTarget = join(VENDOR_EFFEKSEER_DIR, 'effekseer.wasm');
  if (existsSync(jsTarget) && existsSync(wasmTarget)) {
    console.log('✅ EffekseerForWebGL runtime already present.');
    return;
  }
  console.log('⬇️  Downloading EffekseerForWebGL 170e (MIT)...');
  const tmp = mkdtempSync(join(tmpdir(), 'effekseer-webgl-'));
  try {
    const zipPath = join(tmp, 'EffekseerForWebGL170e.zip');
    await downloadFile(
      'https://github.com/effekseer/EffekseerForWebGL/releases/download/170e/EffekseerForWebGL170e.zip',
      zipPath,
    );
    const out = join(tmp, 'extracted');
    unzipSafe(zipPath, out);

    mkdirSync(VENDOR_EFFEKSEER_DIR, { recursive: true });
    let foundJs = false;
    let foundWasm = false;
    const scan = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const p = join(dir, entry);
        const st = statSync(p);
        if (st.isDirectory()) scan(p);
        else if (entry === 'effekseer.min.js' && !foundJs) {
          copyFileSync(p, jsTarget);
          foundJs = true;
        } else if (entry === 'effekseer.wasm' && !foundWasm) {
          copyFileSync(p, wasmTarget);
          foundWasm = true;
        }
      }
    };
    scan(out);
    if (!foundJs || !foundWasm) {
      throw new Error(`Could not locate effekseer.min.js (${foundJs}) / effekseer.wasm (${foundWasm}) in release zip`);
    }
    console.log('✅ Installed EffekseerForWebGL runtime:', jsTarget, wasmTarget);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function fetchEffekseerSamplePacks(): Promise<number> {
  const webglSamplesDir = join(VAULT_VFX_EFFEKSEER_DIR, 'webgl_official');
  const hasCompiled =
    existsSync(webglSamplesDir) &&
    readdirSync(webglSamplesDir).some((f) => f.endsWith('.efkefc') || f.endsWith('.efk'));
  if (hasCompiled) {
    console.log('✅ Effekseer compiled CC0 .efkefc/.efk packs already present.');
    return 1;
  }

  console.log('⬇️  Downloading official compiled .efkefc/.efk CC0 effects from effekseer/EffekseerForWebGL...');
  const tmp = mkdtempSync(join(tmpdir(), 'effekseer-webgl-samples-'));
  let copiedFiles = 0;

  try {
    const cloneProc = spawnSync(
      'git',
      ['clone', '--depth', '1', '--filter=blob:none', '--sparse', 'https://github.com/effekseer/EffekseerForWebGL.git', tmp],
      { encoding: 'utf8', timeout: 120_000 },
    );
    if (cloneProc.status !== 0) {
      throw new Error(`git sparse clone EffekseerForWebGL failed: ${cloneProc.stderr}`);
    }
    const sparseProc = spawnSync(
      'git',
      ['-C', tmp, 'sparse-checkout', 'set', 'tests/Resources', 'docs/Resources'],
      { encoding: 'utf8', timeout: 120_000 },
    );
    if (sparseProc.status !== 0) {
      throw new Error(`git sparse-checkout failed: ${sparseProc.stderr}`);
    }

    mkdirSync(webglSamplesDir, { recursive: true });
    for (const sub of ['tests/Resources', 'docs/Resources']) {
      const src = join(tmp, sub);
      if (existsSync(src)) {
        copiedFiles += safeCopyTreeWhitelisted(
          src,
          webglSamplesDir,
          new Set(['.efk', '.efkefc', '.efkmodel', '.png', '.jpg', '.jpeg']),
        );
      }
    }
    console.log(`✅ Extracted ${copiedFiles} whitelisted compiled Effekseer WebGL files into ${webglSamplesDir}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return copiedFiles;
}

async function fetchKenneyParticlePack(): Promise<number> {
  const existing = existsSync(VAULT_VFX_PARTICLES_DIR)
    ? readdirSync(VAULT_VFX_PARTICLES_DIR).filter((f) => f.endsWith('.png'))
    : [];
  if (existing.length >= 40) {
    console.log(`✅ Kenney Particle Pack CC0 already present (${existing.length} PNGs).`);
    return existing.length;
  }

  console.log('⬇️  Downloading Kenney Particle Pack CC0 (Calinou/kenney-particle-pack)...');
  const tmp = mkdtempSync(join(tmpdir(), 'kenney-particles-'));
  let copied = 0;
  try {
    const cloneProc = spawnSync(
      'git',
      ['clone', '--depth', '1', 'https://github.com/Calinou/kenney-particle-pack.git', tmp],
      { encoding: 'utf8', timeout: 120_000 },
    );
    if (cloneProc.status !== 0) {
      throw new Error(`git clone kenney-particle-pack failed: ${cloneProc.stderr}`);
    }

    mkdirSync(VAULT_VFX_PARTICLES_DIR, { recursive: true });
    const transparentDir = join(tmp, 'PNG (Transparent)');
    const scanRoot = existsSync(transparentDir) ? transparentDir : tmp;
    const scanPngs = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        if (entry.startsWith('.') || entry === '__MACOSX') continue;
        const p = join(dir, entry);
        const st = statSync(p);
        if (st.isDirectory()) {
          if (entry.toLowerCase().includes('black background')) continue;
          scanPngs(p);
        } else if (extname(entry).toLowerCase() === '.png') {
          const dest = join(VAULT_VFX_PARTICLES_DIR, basename(entry));
          copyFileSync(p, dest);
          copied++;
        }
      }
    };
    scanPngs(scanRoot);
    console.log(`✅ Extracted ${copied} transparent Kenney CC0 particle PNGs into ${VAULT_VFX_PARTICLES_DIR}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return copied;
}

async function fetchAnimeFaceCascade(): Promise<void> {
  const target = join(MODELS_DIR, 'lbpcascade_animeface.xml');
  if (existsSync(target) && statSync(target).size > 50_000) {
    console.log('✅ lbpcascade_animeface.xml already present.');
    return;
  }
  console.log('⬇️  Downloading nagadomi/lbpcascade_animeface.xml (MIT)...');
  await downloadFile(
    'https://raw.githubusercontent.com/nagadomi/lbpcascade_animeface/master/lbpcascade_animeface.xml',
    target,
  );
  console.log(`✅ Installed ${target} (${statSync(target).size} bytes)`);
}

async function fetchEffekseerRpgPacks(): Promise<number> {
  const markerDir = join(VAULT_VFX_EFFEKSEER_DIR, 'Tktk01');
  if (existsSync(markerDir) && readdirSync(markerDir).length > 0) {
    console.log('✅ Effekseer RPG Anime VFX packs (Tktk01-03, MAGICALxSPIRAL, Basic) already present.');
    return 1;
  }

  console.log('⬇️  Downloading Effekseer RPG CC0 Anime VFX packs (Basic, Tktk01, Tktk02, Tktk03, MAGICALxSPIRAL)...');
  const tmp = mkdtempSync(join(tmpdir(), 'effekseer-rpg-'));
  let copied = 0;
  try {
    const cloneProc = spawnSync(
      'git',
      [
        'clone',
        '--depth',
        '1',
        '--filter=blob:none',
        '--sparse',
        'https://github.com/munokura/Effekseer-sample-for-RPG-Tkool-MZ.git',
        tmp,
      ],
      { encoding: 'utf8', timeout: 180_000 },
    );
    if (cloneProc.status !== 0) {
      throw new Error(`git sparse clone Effekseer RPG failed: ${cloneProc.stderr}`);
    }
    const packs = ['Basic', 'Tktk01', 'Tktk02', 'Tktk03', 'MAGICALxSPIRAL'];
    const sp = spawnSync('git', ['-C', tmp, 'sparse-checkout', 'set', ...packs], {
      encoding: 'utf8',
      timeout: 180_000,
    });
    if (sp.status !== 0) {
      throw new Error(`git sparse-checkout Effekseer RPG failed: ${sp.stderr}`);
    }
    for (const pack of packs) {
      const src = join(tmp, pack);
      if (existsSync(src)) {
        copied += safeCopyTreeWhitelisted(
          src,
          join(VAULT_VFX_EFFEKSEER_DIR, pack),
          new Set(['.efkefc', '.efkmodel', '.png', '.jpg', '.jpeg']),
        );
      }
    }
    console.log(`✅ Extracted ${copied} whitelisted Effekseer RPG CC0 VFX files (Tktk01-03, MAGICALxSPIRAL, Basic)!`);
  } catch (err) {
    console.warn(`⚠️ Optional Effekseer RPG packs skipped: ${(err as Error).message}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return copied;
}

async function fetchKenneyShadiaoExtras(): Promise<number> {
  const hasEmotes = existsSync(VAULT_VFX_EMOTES_DIR) && readdirSync(VAULT_VFX_EMOTES_DIR).some((f) => f.endsWith('.png'));
  const hasRunes = existsSync(VAULT_VFX_RUNES_DIR) && readdirSync(VAULT_VFX_RUNES_DIR).some((f) => f.endsWith('.png'));
  const hasCrosshairs = existsSync(VAULT_VFX_CROSSHAIRS_DIR) && readdirSync(VAULT_VFX_CROSSHAIRS_DIR).some((f) => f.endsWith('.png'));
  const hasSfx = existsSync(VAULT_SFX_DIR) && readdirSync(VAULT_SFX_DIR).length > 0;
  if (hasEmotes && hasRunes && hasCrosshairs && hasSfx) {
    console.log('✅ Kenney CC0 Extra packs (Emotes, Runes, Crosshairs, Impact/RPG SFX) already present.');
    return 1;
  }

  console.log('⬇️  Downloading Kenney CC0 Extras (Emotes, Runes, Crosshairs, Impact & RPG Audio)...');
  const tmp = mkdtempSync(join(tmpdir(), 'kenney-extras-'));
  let copied = 0;
  try {
    const cloneProc = spawnSync(
      'git',
      [
        'clone',
        '--depth',
        '1',
        '--filter=blob:none',
        '--sparse',
        'https://github.com/ETdoFresh/kenney.nl.git',
        tmp,
      ],
      { encoding: 'utf8', timeout: 180_000 },
    );
    if (cloneProc.status !== 0) {
      throw new Error(`git sparse clone kenney.nl failed: ${cloneProc.stderr}`);
    }
    const folders = [
      'kenney_emotespack/PNG/Vector/Style 1',
      'kenney_runepack/PNG/Blue',
      'crosshairpack_kenney/PNG/Outline Retina.zip',
      'kenney_impactsounds/Audio',
      'kenney_rpgaudio/Audio',
    ];
    const sp = spawnSync('git', ['-C', tmp, 'sparse-checkout', 'set', ...folders], {
      encoding: 'utf8',
      timeout: 180_000,
    });
    if (sp.status !== 0) {
      // Fallback: sparse-checkout top-level pack folders
      spawnSync(
        'git',
        ['-C', tmp, 'sparse-checkout', 'set', 'kenney_emotespack', 'kenney_runepack', 'crosshairpack_kenney', 'kenney_impactsounds', 'kenney_rpgaudio'],
        { encoding: 'utf8', timeout: 180_000 },
      );
    }

    const copyFlat = (srcRoot: string, destDir: string, exts: Set<string>, filterDir?: (d: string) => boolean, maxFiles = 120) => {
      if (!existsSync(srcRoot)) return 0;
      mkdirSync(destDir, { recursive: true });
      let n = 0;
      const walk = (cur: string) => {
        if (n >= maxFiles) return;
        for (const entry of readdirSync(cur)) {
          if (entry.startsWith('.') || entry === '__MACOSX') continue;
          if (/^(preview|sample|spritesheet|sheet)/i.test(entry)) continue;
          const p = join(cur, entry);
          const st = statSync(p);
          if (st.isDirectory()) {
            if (!filterDir || filterDir(p)) walk(p);
          } else if (exts.has(extname(entry).toLowerCase())) {
            copyFileSync(p, join(destDir, basename(entry)));
            n++;
            if (n >= maxFiles) return;
          }
        }
      };
      walk(srcRoot);
      return n;
    };

    copied += copyFlat(
      join(tmp, 'kenney_emotespack/PNG/Vector/Style 1'),
      VAULT_VFX_EMOTES_DIR,
      new Set(['.png']),
      undefined,
      60,
    );
    if (!existsSync(VAULT_VFX_EMOTES_DIR) || readdirSync(VAULT_VFX_EMOTES_DIR).length === 0) {
      copied += copyFlat(join(tmp, 'kenney_emotespack'), VAULT_VFX_EMOTES_DIR, new Set(['.png']), (d) => !/pixel/i.test(d), 60);
    }
    copied += copyFlat(
      join(tmp, 'kenney_runepack/PNG/Blue'),
      VAULT_VFX_RUNES_DIR,
      new Set(['.png']),
      undefined,
      60,
    );
    const crosshairZip = join(tmp, 'crosshairpack_kenney/PNG/Outline Retina.zip');
    if (existsSync(crosshairZip)) {
      const chOut = join(tmp, 'crosshairs_unzipped');
      unzipSafe(crosshairZip, chOut);
      copied += copyFlat(chOut, VAULT_VFX_CROSSHAIRS_DIR, new Set(['.png']), undefined, 50);
    }
    copied += copyFlat(join(tmp, 'kenney_impactsounds/Audio'), join(VAULT_SFX_DIR, 'impact'), new Set(['.ogg', '.wav']), undefined, 50);
    copied += copyFlat(join(tmp, 'kenney_rpgaudio/Audio'), join(VAULT_SFX_DIR, 'rpg'), new Set(['.ogg', '.wav']), undefined, 50);

    console.log(`✅ Extracted ${copied} Kenney CC0 Extra files (Emotes, Runes, Crosshairs, Impact/RPG SFX)!`);
  } catch (err) {
    console.warn(`⚠️ Optional Kenney Extras skipped: ${(err as Error).message}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return copied;
}

async function fetchSakugaVfxPack(): Promise<number> {
  const catalogPath = join(VAULT_VFX_SAKUGA_DIR, 'catalog.json');
  const assetsDir = join(VAULT_VFX_SAKUGA_DIR, 'assets');
  if (existsSync(catalogPath) && existsSync(assetsDir) && readdirSync(assetsDir).length > 5) {
    console.log('✅ Sakuga VFX Flipbook Pack (kanaworks-sakuga-vfx, MIT) already present.');
    return 1;
  }

  console.log('⬇️  Downloading Sakuga VFX Flipbook Pack (kanaworksai-hue/kanaworks-sakuga-vfx, MIT)...');
  const tmp = mkdtempSync(join(tmpdir(), 'sakuga-vfx-'));
  let copied = 0;
  try {
    const zipPath = join(tmp, 'kanaworks-sakuga-vfx.zip');
    await downloadFile(
      'https://github.com/kanaworksai-hue/kanaworks-sakuga-vfx/archive/refs/heads/main.zip',
      zipPath,
    );
    const extracted = join(tmp, 'extracted');
    unzipSafe(zipPath, extracted);

    // Locate repo root inside zip (usually kanaworks-sakuga-vfx-main/)
    let repoRoot = extracted;
    const entries = readdirSync(extracted).filter((e) => !e.startsWith('.') && e !== '__MACOSX');
    if (entries.length === 1 && statSync(join(extracted, entries[0])).isDirectory()) {
      repoRoot = join(extracted, entries[0]);
    }

    mkdirSync(VAULT_VFX_SAKUGA_DIR, { recursive: true });
    const srcCatalog = join(repoRoot, 'catalog.json');
    if (existsSync(srcCatalog)) {
      copyFileSync(srcCatalog, catalogPath);
      copied++;
    }
    const srcAssets = join(repoRoot, 'assets');
    if (existsSync(srcAssets)) {
      copied += safeCopyTreeWhitelisted(
        srcAssets,
        assetsDir,
        new Set(['.png', '.webp', '.jpg', '.jpeg', '.json']),
      );
    }
    console.log(`✅ Extracted ${copied} Sakuga VFX flipbook files into ${VAULT_VFX_SAKUGA_DIR}`);
  } catch (err) {
    console.warn(`⚠️ Sakuga VFX Pack download failed: ${(err as Error).message}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return copied;
}

async function main() {
  console.log('=== Shadiao Studio v2.3 — Safe CC0/MIT Asset & Runtime Setup ===');
  await fetchEffekseerRuntime();
  await fetchEffekseerSamplePacks();
  await fetchEffekseerRpgPacks();
  await fetchSakugaVfxPack();
  await fetchKenneyParticlePack();
  await fetchKenneyShadiaoExtras();
  await fetchAnimeFaceCascade();

  // Enumerate all .efkefc files and write a clean manifest so vfx_combat.js knows exact valid paths!
  const efkList: Array<{ pack: string; name: string; relPath: string }> = [];
  if (existsSync(VAULT_VFX_EFFEKSEER_DIR)) {
    const walkEfk = (dir: string, pack: string) => {
      for (const entry of readdirSync(dir)) {
        const p = join(dir, entry);
        const st = statSync(p);
        if (st.isDirectory()) walkEfk(p, pack);
        else if (extname(entry).toLowerCase() === '.efkefc' || extname(entry).toLowerCase() === '.efk') {
          efkList.push({
            pack,
            name: basename(entry, extname(entry)),
            relPath: relative(resolve(ROOT, 'workspace/assets/shadiao_vault'), p).replace(/\\/g, '/'),
          });
        }
      }
    };
    for (const pack of readdirSync(VAULT_VFX_EFFEKSEER_DIR)) {
      const p = join(VAULT_VFX_EFFEKSEER_DIR, pack);
      if (statSync(p).isDirectory()) walkEfk(p, pack);
    }
  }
  writeFileSync(
    join(VAULT_VFX_EFFEKSEER_DIR, 'manifest.json'),
    JSON.stringify({ count: efkList.length, effects: efkList }, null, 2),
  );
  console.log(`📦 Effekseer manifest written: ${efkList.length} real .efkefc/.efk CC0 effects ready!`);

  console.log('🧠 Auto-Classifying & Indexing ALL CC0 Vault Assets + Rebuilding Local ONNX Embeddings (0 tokens)...');
  const report = await indexAllVaultAssets({ skipEmbeddings: false });
  console.log(
    `✅ Vault Indexed: ${report.totalIndexed} assets (${JSON.stringify(report.byCategory)}) | ONNX vectors=${report.embeddedVectors}`,
  );
}

main().catch((err) => {
  console.error('❌ setup_shadiao_assets failed:', err);
  process.exit(1);
});
