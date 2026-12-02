/**
 * Ingests processed high-art 3-pose character sheets, 16:9 painted backgrounds, foreground parallax overlays,
 * and mid-layer stage props into Global Asset Vault (`workspace/assets/shadiao_vault/`) + syncs ONNX vectors.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { applyCastingDeckToScript, resolveEpisodeAssetsAsync } from '../core/shadiao/asset_resolver.js';
import type { CompiledShadiaoScript } from '../core/shadiao/local_director.js';
import { syncCatalogEmbeddings } from '../core/shadiao/local_embeddings.js';
import type { ShadiaoFaceBox, ShadiaoGenre } from '../core/shadiao/types.js';
import { readVaultCatalog, saveAssetToVault } from '../core/shadiao/vault_store.js';

const ROOT = resolve('.');
const PY = existsSync(resolve(ROOT, '.venv/bin/python3')) ? resolve(ROOT, '.venv/bin/python3') : 'python3';
const PROC = resolve(ROOT, 'core/shadiao/sprite_processor.py');
const ART_DIR = '/Users/trunglk/.gemini/antigravity/brain/0491997b-4eea-4b40-816c-757ef327117f';
const WORK_DIR = resolve(ROOT, 'workspace/output/shadiao_01_v2/shadiao_assets');
mkdirSync(WORK_DIR, { recursive: true });

function runProc(args: string[]) {
  const res = spawnSync(PY, [PROC, ...args], { encoding: 'utf8', timeout: 90_000 });
  if (res.status !== 0) {
    throw new Error(`sprite_processor failed (${res.status}): ${res.stderr || res.stdout}`);
  }
  const lines = res.stdout.trim().split('\n');
  return JSON.parse(lines[lines.length - 1]);
}

async function main() {
  const chars: Array<{
    id: string;
    name: string;
    gender: 'male' | 'female';
    age: 'child' | 'young';
    genre: ShadiaoGenre;
    heightScale: number;
    file: string;
    description: string;
    tags: string[];
  }> = [
    {
      id: 'char_xianxia_lam_than_hd',
      name: 'Lâm Thần (Tu Tiên Bạch Phát Đạo Bào Trăng Bạc)',
      gender: 'male',
      age: 'young',
      genre: 'xianxia',
      heightScale: 1.0,
      file: join(ART_DIR, 'lam_than_chibi_turnaround_v2_1796211485096.jpg'),
      description: 'Thanh niên tu tiên tóc trắng dài thướt tha, mặc đạo bào xanh lam đậm họa tiết trăng bạc viền trắng, khí chất lười biếng nhưng ẩn tàng Đại Đế',
      tags: ['xianxia', 'lam_than', 'mc', 'white_hair', 'toc_trang', 'dao_bao_xanh', 'blue_robe', 'cultivator', 'dai_de'],
    },
    {
      id: 'char_xianxia_trieu_su_huynh_hd',
      name: 'Triệu Sư Huynh (Chiến Bào Đen Đỏ Giáp Vai)',
      gender: 'male',
      age: 'young',
      genre: 'xianxia',
      heightScale: 1.08,
      file: join(ART_DIR, 'trieu_su_huynh_turnaround_1796211464349.jpg'),
      description: 'Đệ tử nội môn cao to cơ bắp, tóc đen cột cao buộc dây đỏ, mặc chiến bào đen giáp vai đỏ vàng hung dữ kiêu ngạo',
      tags: ['xianxia', 'trieu_su_huynh', 'rival', 'villain', 'black_hair', 'red_armor', 'su_huynh', 'chien_bao'],
    },
    {
      id: 'char_xianxia_he_thong_hd',
      name: 'Tiểu Tinh Linh Hệ Thống (Tóc Trắng Cánh Dơi Váy Đỏ Đen)',
      gender: 'female',
      age: 'child',
      genre: 'xianxia',
      heightScale: 0.72,
      file: join(ART_DIR, 'system_fairy_turnaround_1796211621019.jpg'),
      description: 'Tiểu tinh linh Hệ Thống tóc trắng dài mắt đỏ long lanh, mặc váy ren đỏ đen gothic có đôi sừng nhỏ và đôi cánh dơi nhỏ bay lơ lửng',
      tags: ['xianxia', 'he_thong', 'system', 'fairy', 'tinh_linh', 'wings', 'white_hair', 'red_dress'],
    },
  ];

  for (const c of chars) {
    console.log(`✂️  Processing 3-Pose Sheet: ${c.name}...`);
    const out = runProc(['split-sheet', '--in', c.file, '--out-dir', WORK_DIR, '--prefix', c.id]) as {
      poses: { front: string; action: string; back: string };
      bangsMaskPath?: string;
      rigMeta: { faceBox: ShadiaoFaceBox; skinColor: string; headAnchorY: number; hasBangsMask: boolean };
    };
    const item = saveAssetToVault({
      id: c.id,
      name: c.name,
      category: 'character',
      genres: [c.genre],
      gender: c.gender,
      age: c.age,
      tags: c.tags,
      description: c.description,
      source: 'ai_generated',
      sourceFilePath: relative(ROOT, out.poses.front),
      rigMeta: {
        hasTransparentBg: true,
        hasBackView: true,
        headAnchorY: out.rigMeta.headAnchorY,
        faceBox: out.rigMeta.faceBox,
        skinColor: out.rigMeta.skinColor,
        heightScale: c.heightScale,
        actionFilePath: relative(ROOT, out.poses.action),
        backFilePath: relative(ROOT, out.poses.back),
        bangsMaskPath: out.bangsMaskPath ? relative(ROOT, out.bangsMaskPath) : undefined,
      },
    });
    console.log(`   ✅ Saved to Vault: ${item.id} | faceBox=${JSON.stringify(out.rigMeta.faceBox)} | skin=${out.rigMeta.skinColor} | bangs=${out.rigMeta.hasBangsMask}`);
  }

  // Process Foreground Overlay (Wooden Pavilion Pillars + Draped Silk Curtains)
  console.log('🪵 Processing Transparent Foreground Framing Overlay...');
  const fgOut = join(WORK_DIR, 'fg_pavilion_curtains.png');
  runProc([
    'overlay',
    '--in',
    join(ART_DIR, 'xianxia_pavilion_foreground_overlay_1796211469117.jpg'),
    '--out',
    fgOut,
    '--mode',
    'foreground',
  ]);

  // Process Mid-Layer Prop (Ancient Stone Tea Table + Celadon Teapot)
  console.log('🍵 Processing Transparent Mid-Layer Tea Table Prop...');
  const propOut = join(WORK_DIR, 'prop_stone_tea_table.png');
  runProc([
    'overlay',
    '--in',
    join(ART_DIR, 'xianxia_stone_tea_table_prop_1796211474302.jpg'),
    '--out',
    propOut,
    '--mode',
    'prop',
  ]);

  const savedProp = saveAssetToVault({
    id: 'prop_xianxia_stone_tea_table_hd',
    name: 'Bàn Trà Đá Cổ Trang & Ấm Trà Ngọc',
    category: 'prop',
    genres: ['xianxia'],
    tags: ['xianxia', 'tea_table', 'ban_tra', 'am_tra', 'pavilion'],
    description: 'Bàn trà đá tròn chạm khắc cổ trang cùng ấm trà men ngọc và hai tách trà',
    source: 'ai_generated',
    sourceFilePath: relative(ROOT, propOut),
  });

  // Save 16:9 Painted Backgrounds bundled with Foreground & Mid-Prop!
  const pavBg = saveAssetToVault({
    id: 'bg_xianxia_bamboo_pavilion_hd',
    name: 'Đình Viện Gỗ Hồ Sen Rừng Trúc (Minh Họa 2.5D)',
    category: 'background',
    genres: ['xianxia'],
    tags: ['xianxia', 'pavilion', 'dinh_vien', 'ho_sen', 'rung_truc', 'bamboo', 'lotus', 'wooden_hall'],
    description: 'Đình viện gỗ cổ trang bên hồ sen và rừng trúc xanh thanh tịnh, núi mây thủy mặc phía xa, sàn gỗ rộng ở tiền cảnh',
    source: 'ai_generated',
    sourceFilePath: join(ART_DIR, 'xianxia_lotus_pavilion_bg_1796211467911.jpg'),
    rigMeta: {
      foregroundFilePath: relative(ROOT, fgOut),
      midPropFilePath: savedProp.filePath,
    },
  });
  console.log(`   ✅ Saved BG to Vault: ${pavBg.id} (fg=${pavBg.rigMeta?.foregroundFilePath}, prop=${pavBg.rigMeta?.midPropFilePath})`);

  const arenaBg = saveAssetToVault({
    id: 'bg_xianxia_sect_arena_hd',
    name: 'Lôi Đài Đá Cổ Tông Môn Biển Mây (Minh Họa 2.5D)',
    category: 'background',
    genres: ['xianxia'],
    tags: ['xianxia', 'arena', 'loi_dai', 'tong_mon', 'stone_stage', 'martial', 'mountain_clouds'],
    description: 'Lôi đài đá cổ tông môn rộng lớn với bậc thang đá chạm khắc, mái đình cổ và biển mây núi tiên phía xa',
    source: 'ai_generated',
    sourceFilePath: join(ART_DIR, 'xianxia_sect_arena_bg_1796211469334.jpg'),
  });
  console.log(`   ✅ Saved BG to Vault: ${arenaBg.id}`);

  // Re-sync local ONNX multilingual embeddings (`catalog_vectors.bin`)!
  const embRes = await syncCatalogEmbeddings(readVaultCatalog().items);
  console.log(`🧠 Local ONNX catalog_vectors.bin updated:`, embRes);

  // Re-resolve shadiao_01_v2 Casting Deck & apply 100% REAL artwork onto script.json!
  const scriptPath = resolve(ROOT, 'workspace/output/shadiao_01_v2/script.json');
  const deckPath = resolve(ROOT, 'workspace/output/shadiao_01_v2/casting_deck.json');
  const script = JSON.parse(readFileSync(scriptPath, 'utf8')) as CompiledShadiaoScript;
  const deck = await resolveEpisodeAssetsAsync(script, { episodeId: 'shadiao_01_v2' });
  applyCastingDeckToScript(script, deck);
  writeFileSync(scriptPath, JSON.stringify(script, null, 2), 'utf8');
  writeFileSync(deckPath, JSON.stringify(deck, null, 2), 'utf8');

  const procCount = deck.slots.filter((s) => s.selectedFilePath?.startsWith('procedural://')).length;
  console.log(`🎉 Re-resolved shadiao_01_v2: summary=${JSON.stringify(deck.summary)}, proceduralRemaining=${procCount}`);
  for (const s of deck.slots.filter((x) => x.slotType !== 'vfx')) {
    console.log(`   • ${s.slotKey}: [${s.tier} ${(s.confidence * 100).toFixed(0)}%] -> ${s.selectedFilePath}`);
  }
}

main().catch((err) => {
  console.error('❌ Ingest failed:', err);
  process.exit(1);
});
