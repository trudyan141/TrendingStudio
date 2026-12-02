/**
 * Shadiao Studio v2.2 — 0-Token Auto-Vault Classifier, Indexer & Local ONNX Embedding Builder
 *
 * Scans ALL physical CC0 & user assets on disk:
 *  - 36 YPP-safe Vector Bear Meme Faces (`BEAR_FACE_CATALOG`) -> category: 'face'
 *  - Effekseer CC0 Japanese Anime VFX PNG textures & `.efkefc` binaries -> category: 'vfx'
 *  - Kenney Particle Pack CC0 PNGs -> category: 'vfx'
 *  - Kenney Emotes Pack CC0 PNGs (comic reaction bubbles) -> category: 'prop'
 *  - Kenney Runes Pack CC0 PNGs (Xianxia/Xuanhuan magic symbols) -> category: 'vfx'
 *  - Kenney Crosshair Pack CC0 PNGs (Zombie/Modern sniper HUD) -> category: 'vfx'
 *  - Studio + Kenney Combat/Comedy/RPG SFX (`.wav`, `.ogg`) -> category: 'sfx'
 *
 * Preserves all existing HD characters, backgrounds, props, and custom user uploads in `catalog.json`,
 * classifies every asset with rich bilingual Vietnamese + English tags, and rebuilds
 * `catalog_vectors.bin` offline using Local ONNX (`Xenova/paraphrase-multilingual-MiniLM-L12-v2`, 0 tokens).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BEAR_FACE_CATALOG } from './bear_face_catalog.js';
import { syncCatalogEmbeddings } from './local_embeddings.js';
import type { ShadiaoGenre, VaultAssetItem } from './types.js';
import { ensureCombatSfxPack, readVaultCatalog, VAULT_DIR, writeVaultCatalog } from './vault_store.js';

const ROOT = resolve('.');
const ALL_GENRES: ShadiaoGenre[] = ['xianxia', 'xuanhuan', 'zombie', 'modern'];

interface VfxClassifyRule {
  re: RegExp;
  role: string;
  viName: string;
  tags: string[];
  genres: ShadiaoGenre[];
}

const VFX_CLASSIFY_RULES: VfxClassifyRule[] = [
  {
    re: /sword|blade|slash|claw|cut|zan|saber|katana/i,
    role: 'sword_slash',
    viName: 'Kiếm Khí / Vết Chém Anime',
    tags: ['sword_qi', 'kiem khi', 'slash', 'vet chem', 'blade', 'dao quang', 'trảm', 'combat'],
    genres: ['xianxia', 'xuanhuan', 'zombie'],
  },
  {
    re: /magic|circle|mahou|array|pentagram|hex|rune|glyph|seal|crest|emblem/i,
    role: 'magic_circle',
    viName: 'Trận Pháp / Phù Văn Ma Pháp',
    tags: ['magic_array', 'tran phap', 'phu van', 'bat quai', 'vong ma phap', 'rune', 'triệu hồi', 'circle'],
    genres: ['xianxia', 'xuanhuan'],
  },
  {
    re: /thunder|lightning|volt|elec|bolt|spark_0[567]|plasma/i,
    role: 'lightning',
    viName: 'Lôi Kiếp / Sấm Sét Thiên Lôi',
    tags: ['lightning_tribulation', 'loi kiep', 'sam set', 'thien loi', 'dien quang', 'thunder', 'lightning'],
    genres: ['xianxia', 'xuanhuan'],
  },
  {
    re: /fire|flame|burn|blaze|inferno|lava|magma|ember|heat|phoenix|flare/i,
    role: 'fire',
    viName: 'Hỏa Diễm / Lửa Thiêu Đốt',
    tags: ['fire', 'hoa diem', 'lua', 'flame', 'explosion', 'thiêu đốt', 'rực cháy', 'dị hỏa'],
    genres: ['xianxia', 'xuanhuan', 'zombie'],
  },
  {
    re: /ice|frost|snow|freeze|crystal|cold|blizzard|glacier/i,
    role: 'ice',
    viName: 'Băng Phong / Hàn Khí Kết Tinh',
    tags: ['ice', 'bang phong', 'han khi', 'tuyet', 'dong bang', 'frost', 'crystal', 'băng kiếm'],
    genres: ['xianxia', 'xuanhuan'],
  },
  {
    re: /water|aqua|wave|bubble|splash|rain|ocean|drop|liquid/i,
    role: 'water',
    viName: 'Thủy Linh / Sóng Nước',
    tags: ['water', 'thuy', 'song nuoc', 'mua', 'bong bong', 'aqua', 'wave'],
    genres: ['xianxia', 'xuanhuan'],
  },
  {
    re: /wind|tornado|cyclone|gust|air|feather|leaf|petal|sakura/i,
    role: 'wind',
    viName: 'Phong Bạo / Cuồng Phong Linh Khí',
    tags: ['wind', 'cuong phong', 'gio', 'dot pha', 'aura', 'linh khi', 'canh hoa', 'gust'],
    genres: ['xianxia', 'xuanhuan'],
  },
  {
    re: /dark|void|curse|poison|acid|venom|skull|shadow|black|death|blood|demon|evil/i,
    role: 'dark_void',
    viName: 'Ám Hắc / Độc Khí / Ma Giới',
    tags: ['domain_dark', 'co gioi', 'ma khi', 'doc khi', 'hac hoa', 'dark', 'void', 'blood', 'acid_cloud'],
    genres: ['xianxia', 'xuanhuan', 'zombie'],
  },
  {
    re: /heal|cure|holy|angel|halo|light|bless|shine|ray|sun|star|glint|twinkle|aurora/i,
    role: 'holy_aura',
    viName: 'Thánh Quang / Hào Quang Đột Phá',
    tags: ['aura_gold', 'hao quang', 'thanh quang', 'hoi phuc', 'dot pha', 'heal', 'holy', 'halo', 'star'],
    genres: ['xianxia', 'xuanhuan', 'modern'],
  },
  {
    re: /shock|ring|sonic|pulse|ripple|impact|hit|blow|burst|boom|explode|blast|scorch|crack/i,
    role: 'shockwave_impact',
    viName: 'Sóng Xung Kích / Nổ Va Chạm',
    tags: ['explosion', 'shockwave', 'sung kich', 'va cham', 'vu no', 'burst', 'impact', 'comic_burst'],
    genres: ALL_GENRES,
  },
  {
    re: /smoke|cloud|fog|mist|dust|dirt|steam|puff/i,
    role: 'smoke_dust',
    viName: 'Khói Bụi / Sương Mù Chiến Trường',
    tags: ['smoke', 'khoi', 'bui', 'suong mu', 'dust', 'cloud', 'chay nhanh'],
    genres: ALL_GENRES,
  },
  {
    re: /beam|laser|line|ray|trail|streak|trace|muzzle|gun|bullet|shot|arrow|spear/i,
    role: 'beam_projectile',
    viName: 'Tia Năng Lượng / Đạn Quang / Tốc Độ',
    tags: ['energy_clash', 'gun_burst', 'beam', 'tia sang', 'dan', 'speedlines', 'toc do', 'ban chuong'],
    genres: ALL_GENRES,
  },
  {
    re: /intensive|speed|radial|focus|concentrat/i,
    role: 'speedline',
    viName: 'Đường Tốc Độ Anime (Speedlines)',
    tags: ['speedlines', 'duong toc do', 'cao trao', 'kinh ngac', 'lao nhanh', 'anime'],
    genres: ALL_GENRES,
  },
  {
    re: /spark|particle|glow|orb|dot|twirl|spiral|swirl|vortex/i,
    role: 'spark_energy',
    viName: 'Hạt Linh Lực / Tia Lửa Năng Lượng',
    tags: ['spark', 'tia lua', 'linh luc', 'hat sang', 'energy', 'particle', 'vortex'],
    genres: ALL_GENRES,
  },
];

const SFX_CLASSIFY_RULES: Array<{ re: RegExp; viName: string; tags: string[]; genres: ShadiaoGenre[] }> = [
  { re: /sword|blade|slash|knife|draw/i, viName: 'Âm Thanh Vung Kiếm / Chém', tags: ['sfx', 'sword', 'kiem', 'chem', 'slash'], genres: ['xianxia', 'xuanhuan'] },
  { re: /clash|metal|armor|bell|clang|ding|chime/i, viName: 'Âm Thanh Kim Loại / Hệ Thống Ding', tags: ['sfx', 'metal', 'ding', 'he thong', 'kiem va cham', 'chuong'], genres: ALL_GENRES },
  { re: /boom|explos|domain|heavy|thunder|lightning|impact|punch|slap|hit|plate|glass|wood/i, viName: 'Âm Thanh Va Chạm / Nổ / Vả Mặt', tags: ['sfx', 'impact', 'va cham', 'no', 'va mat', 'set', 'danh'], genres: ALL_GENRES },
  { re: /gun|shot|laser|shoot/i, viName: 'Âm Thanh Súng Đạn / Xạ Kích', tags: ['sfx', 'gun', 'sung', 'ban', 'zombie'], genres: ['zombie', 'modern'] },
  { re: /crow|boing|scratch|gasp|comic|laugh|pop|whoosh/i, viName: 'Âm Thanh Tấu Hài Shadiao', tags: ['sfx', 'comic', 'hai', 'qua keu', 'boing', 'dung hinh', 'soc'], genres: ALL_GENRES },
  { re: /power|aura|magic|cast|heal|teleport|blink|spell/i, viName: 'Âm Thanh Phép Thuật / Đột Phá / Thuấn Di', tags: ['sfx', 'magic', 'dot pha', 'tu tien', 'thuan di', 'aura'], genres: ['xianxia', 'xuanhuan'] },
  { re: /zombie|growl|monster|footstep|cloth|door|book|coin|handle|creak/i, viName: 'Âm Thanh Môi Trường / RPG / Quái Vật', tags: ['sfx', 'rpg', 'zombie', 'buoc chan', 'cua', 'tien', 'moi truong'], genres: ALL_GENRES },
];

const EMOTE_CLASSIFY_RULES: Array<{ re: RegExp; viName: string; tags: string[] }> = [
  { re: /anger|angry|mad/i, viName: 'Bong Bóng Tức Giận (Comic Emote)', tags: ['emote', 'angry', 'tuc gian', 'noi gan', 'comic'] },
  { re: /alert|exclam/i, viName: 'Bong Bóng Chấm Than Sốc (!)', tags: ['emote', 'shock', 'cham than', 'giat minh', 'canh bao', 'comic'] },
  { re: /question/i, viName: 'Bong Bóng Chấm Hỏi (?)', tags: ['emote', 'question', 'cham hoi', 'ngac nhien', 'kho hieu', 'comic'] },
  { re: /heart|love/i, viName: 'Bong Bóng Trái Tim Si Tình', tags: ['emote', 'heart', 'trai tim', 'yeu', 'me man', 'comic'] },
  { re: /drop|sweat|tear/i, viName: 'Bong Bóng Giọt Mồ Hôi Cạn Lời', tags: ['emote', 'sweat', 'mo hoi', 'can loi', 'que do', 'comic'] },
  { re: /sleep|zzz/i, viName: 'Bong Bóng Ngủ Gật Zzz', tags: ['emote', 'sleep', 'ngu gat', 'buon ngu', 'luoi', 'comic'] },
  { re: /cash|coin|money/i, viName: 'Bong Bóng Tiền Vàng Tham Lam', tags: ['emote', 'money', 'tien', 'linh thach', 'giau', 'comic'] },
  { re: /star|idea|light/i, viName: 'Bong Bóng Ngôi Sao / Ý Tưởng Lóe Sáng', tags: ['emote', 'star', 'y tuong', 'sang kien', 'thong minh', 'comic'] },
  { re: /music|note/i, viName: 'Bong Bóng Nốt Nhạc Vui Vẻ', tags: ['emote', 'music', 'am nhac', 'vui ve', 'yeu doi', 'comic'] },
  { re: /skull|dead|cross/i, viName: 'Bong Bóng Đầu Lâu Nguy Hiểm / Toang', tags: ['emote', 'skull', 'toang', 'nguy hiem', 'chet chac', 'comic'] },
  { re: /dot|ellipsis|cloud|swirl/i, viName: 'Bong Bóng Ba Chấm Cạn Lời (...)', tags: ['emote', 'dots', 'ba cham', 'im lang', 'can loi', 'comic'] },
];

function walkFiles(dir: string, exts: Set<string>): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const entry of readdirSync(cur)) {
      if (entry.startsWith('.') || entry === '__MACOSX') continue;
      if (/^(preview|sample|spritesheet|sheet)/i.test(entry)) continue;
      const full = join(cur, entry);
      const st = statSync(full);
      if (st.isDirectory()) stack.push(full);
      else if (exts.has(extname(entry).toLowerCase())) out.push(full);
    }
  }
  return out.sort();
}

function slugifyId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

function classifyVfxFilename(relPath: string, packName: string): {
  role: string;
  viName: string;
  tags: string[];
  genres: ShadiaoGenre[];
} {
  const base = basename(relPath, extname(relPath));
  // Classify strictly by asset filename (NOT parent pack folder like MAGICALxSPIRAL)
  for (const r of VFX_CLASSIFY_RULES) {
    if (r.re.test(base)) {
      const tokens = base
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2);
      return {
        role: r.role,
        viName: `${r.viName} (${base})`,
        tags: [...new Set([...r.tags, packName.toLowerCase(), ...tokens])],
        genres: r.genres,
      };
    }
  }
  const tokens = base
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  return {
    role: 'anime_fx',
    viName: `Hiệu Ứng Anime CC0 (${base})`,
    tags: [...new Set(['vfx', 'anime', 'hieu ung', 'chien dau', packName.toLowerCase(), ...tokens])],
    genres: ALL_GENRES,
  };
}

interface PngInspectFlags {
  width: number;
  height: number;
  opaqueBg: boolean;
  spritesheet: boolean;
  utilityTex: boolean;
  overlaySafe: boolean;
}

function inspectPngBatch(absPaths: string[]): Map<string, PngInspectFlags> {
  const out = new Map<string, PngInspectFlags>();
  if (!absPaths.length) return out;
  const pyCode = `
import sys, json, os
try:
    from PIL import Image
except Exception:
    print("{}")
    sys.exit(0)
res = {}
for p in sys.stdin.read().splitlines():
    if not p or not os.path.exists(p): continue
    try:
        im = Image.open(p)
        w, h = im.size
        rgba = im.convert("RGBA")
        px = rgba.load()
        corners = [px[0,0], px[w-1,0], px[0,h-1], px[w-1,h-1]]
        bg_alp = sum(c[3] for c in corners) / 4.0
        bg_lum = sum(c[0]+c[1]+c[2] for c in corners) / 4.0
        opaque_bg = any(c[3] > 28 for c in corners)
        def gutter_col(x):
            step = max(1, h // 32)
            hits = tot = 0
            for y in range(0, h, step):
                r,g,b,a = px[x, y]
                tot += 1
                if (a < 18) if bg_alp < 20 else (abs((r+g+b) - bg_lum) < 28):
                    hits += 1
            return hits / max(1, tot) > 0.85
        def gutter_row(y):
            step = max(1, w // 32)
            hits = tot = 0
            for x in range(0, w, step):
                r,g,b,a = px[x, y]
                tot += 1
                if (a < 18) if bg_alp < 20 else (abs((r+g+b) - bg_lum) < 28):
                    hits += 1
            return hits / max(1, tot) > 0.85
        spritesheet = w >= 128 and h >= 128 and gutter_col(w//2) and gutter_row(h//2) and (gutter_col(w//4) or gutter_col((3*w)//4))
        bn = os.path.basename(p).lower()
        util = any(k in bn for k in ("_normal", "noise", "uvcheck", "ramp", "lut", "mask", "gradient", "white", "black"))
        overlay_safe = (not opaque_bg) and (not spritesheet) and (not util) and w >= 96 and h >= 96
        res[p] = {"width": w, "height": h, "opaqueBg": opaque_bg, "spritesheet": spritesheet, "utilityTex": util, "overlaySafe": overlay_safe}
    except Exception:
        pass
print(json.dumps(res))
`;
  const candidates = ['python3', resolve(ROOT, '.venv/bin/python3')];
  for (const pyBin of candidates) {
    if (pyBin !== 'python3' && !existsSync(pyBin)) continue;
    const proc = spawnSync(pyBin, ['-c', pyCode], {
      input: absPaths.join('\n'),
      encoding: 'utf8',
      timeout: 30_000,
    });
    if (proc.status === 0 && proc.stdout.trim()) {
      try {
        const parsed = JSON.parse(proc.stdout.trim()) as Record<string, PngInspectFlags>;
        if (Object.keys(parsed).length > 0) {
          for (const [k, v] of Object.entries(parsed)) out.set(k, v);
          break;
        }
      } catch {
        // try next interpreter
      }
    }
  }
  return out;
}

export interface VaultIndexReport {
  totalIndexed: number;
  byCategory: Record<string, number>;
  added: {
    faces: number;
    effekseerPng: number;
    effekseerEfk: number;
    kenneyParticles: number;
    kenneyEmotes: number;
    kenneyRunes: number;
    kenneyCrosshairs: number;
    sfx: number;
  };
  embeddedVectors: number;
}

export async function indexAllVaultAssets(opts: { skipEmbeddings?: boolean } = {}): Promise<VaultIndexReport> {
  ensureCombatSfxPack();
  const catalog = readVaultCatalog();
  const now = new Date().toISOString();

  // Keep all manually created / HD / starter character, background, prop (non-auto), and 9 top-level combo vfx items!
  const preserved = catalog.items.filter((item) => {
    if (item.tags.includes('auto_indexed_cc0')) return false;
    return true;
  });
  const byId = new Map<string, VaultAssetItem>(preserved.map((it) => [it.id, it]));
  const added = {
    faces: 0,
    effekseerPng: 0,
    effekseerEfk: 0,
    kenneyParticles: 0,
    kenneyEmotes: 0,
    kenneyRunes: 0,
    kenneyCrosshairs: 0,
    sfx: 0,
  };

  // 1) Index ALL 36 Bear Meme Faces from BEAR_FACE_CATALOG
  for (const face of BEAR_FACE_CATALOG) {
    const id = `face_${face.id}`;
    byId.set(id, {
      id,
      name: face.name,
      category: 'face',
      genres: face.genres,
      tags: [...new Set([...face.tags, face.emotion, face.id, 'auto_indexed_cc0'])],
      description: face.description,
      source: 'cc0_builtin',
      license: 'CC0-1.0 (Original Vector YPP-Safe)',
      filePath: `face://${face.id}`,
      createdAt: now,
    });
    added.faces++;
  }

  // 2) Index ALL Effekseer CC0 Anime VFX PNG Textures (dedup by basename+filesize to avoid redundant copies across packs)
  const efkDir = join(VAULT_DIR, 'vfx/effekseer');
  const seenSig = new Set<string>();
  const efkPngs = walkFiles(efkDir, new Set(['.png']));
  const particlesDir = join(VAULT_DIR, 'vfx/particles');
  const particlePngs = walkFiles(particlesDir, new Set(['.png']));
  const emotesDir = join(VAULT_DIR, 'vfx/emotes');
  const emotePngs = walkFiles(emotesDir, new Set(['.png']));
  const runesDir = join(VAULT_DIR, 'vfx/runes');
  const runePngs = walkFiles(runesDir, new Set(['.png']));
  const crosshairsDir = join(VAULT_DIR, 'vfx/crosshairs');
  const crosshairPngs = walkFiles(crosshairsDir, new Set(['.png']));
  const pngFlags = inspectPngBatch([
    ...efkPngs,
    ...particlePngs,
    ...emotePngs,
    ...runePngs,
    ...crosshairPngs,
  ]);
  const buildQualityTags = (absPath: string): string[] => {
    const fl = pngFlags.get(absPath);
    if (!fl) return [];
    const t: string[] = [];
    if (fl.spritesheet) t.push('spritesheet');
    if (fl.opaqueBg) t.push('opaque_bg');
    if (fl.utilityTex) t.push('utility_tex');
    if (fl.width < 64 || fl.height < 64) t.push('tiny_icon');
    if (fl.overlaySafe) t.push('overlay_safe');
    return t;
  };
  for (const absPath of efkPngs) {
    const st = statSync(absPath);
    const base = basename(absPath);
    const sig = `${base.toLowerCase()}:${st.size}`;
    if (seenSig.has(sig)) continue;
    seenSig.add(sig);

    const relFromVault = relative(VAULT_DIR, absPath).replace(/\\/g, '/');
    const relFromRoot = relative(ROOT, absPath).replace(/\\/g, '/');
    const packName = relFromVault.split('/')[2] || 'effekseer';
    const cls = classifyVfxFilename(relFromRoot, packName);
    const id = `vfx_tex_efk_${slugifyId(`${packName}_${basename(base, '.png')}`)}`;

    byId.set(id, {
      id,
      name: cls.viName,
      category: 'vfx',
      genres: cls.genres,
      tags: [...new Set([...cls.tags, ...buildQualityTags(absPath), 'effekseer', 'texture_png', cls.role, 'auto_indexed_cc0'])],
      description: `Texture Anime VFX CC0 Nhật Bản (${packName}/${base}) — vai trò: ${cls.role}, ghép trực tiếp Additive HDR lên cảnh chiến đấu.`,
      source: 'cc0_builtin',
      license: 'CC0-1.0 (Effekseer Official Sample)',
      filePath: relFromRoot,
      previewPath: relFromRoot,
      createdAt: now,
    });
    added.effekseerPng++;
  }

  // 3) Index ALL Effekseer v1.7 Native `.efkefc` Compiled 3D Effect Binaries
  const efkBins = walkFiles(efkDir, new Set(['.efkefc']));
  for (const absPath of efkBins) {
    const relFromVault = relative(VAULT_DIR, absPath).replace(/\\/g, '/');
    const relFromRoot = relative(ROOT, absPath).replace(/\\/g, '/');
    const packName = relFromVault.split('/')[2] || 'effekseer';
    const baseNoExt = basename(absPath, '.efkefc');
    const cls = classifyVfxFilename(relFromRoot, packName);
    const id = `vfx_efkefc_${slugifyId(`${packName}_${baseNoExt}`)}`;

    byId.set(id, {
      id,
      name: `3D Effekseer: ${cls.viName}`,
      category: 'vfx',
      genres: cls.genres,
      tags: [...new Set([...cls.tags, 'effekseer', 'efkefc', '3d_vfx', cls.role, 'auto_indexed_cc0'])],
      description: `Hiệu ứng 3D Effekseer WASM v1.7 (${packName}/${baseNoExt}.efkefc) — chạy thật trên WebGL stage.`,
      source: 'cc0_builtin',
      license: 'CC0-1.0 (Effekseer Official Sample)',
      filePath: relFromRoot,
      createdAt: now,
    });
    added.effekseerEfk++;
  }

  // 4) Index ALL Kenney Particle Pack CC0 PNGs
  for (const absPath of particlePngs) {
    const relFromRoot = relative(ROOT, absPath).replace(/\\/g, '/');
    const baseNoExt = basename(absPath, '.png');
    const cls = classifyVfxFilename(relFromRoot, 'kenney_particle');
    const id = `vfx_tex_kenney_${slugifyId(baseNoExt)}`;

    byId.set(id, {
      id,
      name: `Kenney Particle: ${cls.viName}`,
      category: 'vfx',
      genres: cls.genres,
      tags: [...new Set([...cls.tags, ...buildQualityTags(absPath), 'kenney', 'particle', 'texture_png', cls.role, 'auto_indexed_cc0'])],
      description: `Hạt hiệu ứng CC0 Kenney (${baseNoExt}.png) dùng cho three.quarks & lớp VFX động.`,
      source: 'cc0_builtin',
      license: 'CC0-1.0 (Kenney Particle Pack)',
      filePath: relFromRoot,
      previewPath: relFromRoot,
      createdAt: now,
    });
    added.kenneyParticles++;
  }

  // 5) Index ALL Kenney Emotes Pack CC0 PNGs (Comic Speech/Reaction Bubbles)
  for (const absPath of emotePngs) {
    const relFromRoot = relative(ROOT, absPath).replace(/\\/g, '/');
    const baseNoExt = basename(absPath, '.png');
    const matched = EMOTE_CLASSIFY_RULES.find((r) => r.re.test(baseNoExt));
    const id = `prop_emote_${slugifyId(baseNoExt)}`;

    byId.set(id, {
      id,
      name: matched ? `${matched.viName} (${baseNoExt})` : `Bong Bóng Biểu Cảm Comic (${baseNoExt})`,
      category: 'prop',
      genres: ALL_GENRES,
      tags: [...new Set([...(matched?.tags ?? ['emote', 'comic', 'bong bong', 'bieu cam']), ...buildQualityTags(absPath), baseNoExt.toLowerCase(), 'kenney', 'auto_indexed_cc0'])],
      description: `Bong bóng cảm xúc truyện tranh CC0 Kenney (${baseNoExt}.png) gắn trên đầu nhân vật Shadiao.`,
      source: 'cc0_builtin',
      license: 'CC0-1.0 (Kenney Emote Pack)',
      filePath: relFromRoot,
      previewPath: relFromRoot,
      createdAt: now,
    });
    added.kenneyEmotes++;
  }

  // 6) Index ALL Kenney Runes Pack CC0 PNGs (Ancient Cultivation / Magic Symbols)
  for (const absPath of runePngs) {
    const relFromRoot = relative(ROOT, absPath).replace(/\\/g, '/');
    const baseNoExt = basename(absPath, '.png');
    const id = `vfx_rune_${slugifyId(baseNoExt)}`;

    byId.set(id, {
      id,
      name: `Phù Văn Cổ Đại / Trận Pháp (${baseNoExt})`,
      category: 'vfx',
      genres: ['xianxia', 'xuanhuan'],
      tags: [...new Set(['rune', 'phu van', 'tran phap', 'magic_array', 'tu tien', 'huyen huyen', 'kenney', 'texture_png', ...buildQualityTags(absPath), baseNoExt.toLowerCase(), 'auto_indexed_cc0'])],
      description: `Biểu tượng phù văn cổ đại CC0 (${baseNoExt}.png) dùng cho trận pháp tu tiên, bùa chú và đột phá cảnh giới.`,
      source: 'cc0_builtin',
      license: 'CC0-1.0 (Kenney Rune Pack)',
      filePath: relFromRoot,
      previewPath: relFromRoot,
      createdAt: now,
    });
    added.kenneyRunes++;
  }

  // 7) Index ALL Kenney Crosshair Pack CC0 PNGs (Sniper / Tactical HUD)
  for (const absPath of crosshairPngs) {
    const relFromRoot = relative(ROOT, absPath).replace(/\\/g, '/');
    const baseNoExt = basename(absPath, '.png');
    const id = `vfx_crosshair_${slugifyId(baseNoExt)}`;

    byId.set(id, {
      id,
      name: `Tâm Ngắm Bắn Tỉa (${baseNoExt})`,
      category: 'vfx',
      genres: ['zombie', 'modern'],
      tags: [...new Set(['sniper_lock', 'crosshair', 'tam ngam', 'ban tia', 'gun_burst', 'zombie', 'modern', 'texture_png', ...buildQualityTags(absPath), baseNoExt.toLowerCase(), 'auto_indexed_cc0'])],
      description: `Tâm ngắm chiến thuật CC0 (${baseNoExt}.png) dùng cho cảnh bắn súng mạt thế Zombie hoặc hành động đô thị.`,
      source: 'cc0_builtin',
      license: 'CC0-1.0 (Kenney Crosshair Pack)',
      filePath: relFromRoot,
      previewPath: relFromRoot,
      createdAt: now,
    });
    added.kenneyCrosshairs++;
  }

  // 8) Index ALL Studio & Kenney CC0 SFX WAV/OGG files
  const sfxFiles = [
    ...walkFiles(resolve(ROOT, 'workspace/assets/sfx'), new Set(['.wav', '.mp3', '.ogg'])),
    ...walkFiles(join(VAULT_DIR, 'sfx'), new Set(['.wav', '.mp3', '.ogg'])),
  ];
  for (const absPath of sfxFiles) {
    const relFromRoot = relative(ROOT, absPath).replace(/\\/g, '/');
    const baseNoExt = basename(absPath, extname(absPath));
    const matched = SFX_CLASSIFY_RULES.find((r) => r.re.test(baseNoExt));
    const id = `sfx_${slugifyId(baseNoExt)}`;
    const tokens = baseNoExt
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2);

    byId.set(id, {
      id,
      name: matched ? `${matched.viName} (${baseNoExt})` : `Hiệu Ứng Âm Thanh CC0 (${baseNoExt})`,
      category: 'sfx',
      genres: matched?.genres ?? ALL_GENRES,
      tags: [...new Set([...(matched?.tags ?? ['sfx', 'am thanh']), ...tokens, 'auto_indexed_cc0'])],
      description: `Tệp âm thanh hiệu ứng CC0 (${relFromRoot}) sẵn sàng trộn tự động vào cảnh chiến đấu / tấu hài.`,
      source: 'cc0_builtin',
      license: 'CC0-1.0',
      filePath: relFromRoot,
      createdAt: now,
    });
    added.sfx++;
  }

  const allItems = [...byId.values()];
  writeVaultCatalog({ schemaVersion: 1, updatedAt: now, items: allItems });

  const byCategory: Record<string, number> = {};
  for (const it of allItems) {
    byCategory[it.category] = (byCategory[it.category] || 0) + 1;
  }

  let embeddedVectors = 0;
  if (!opts.skipEmbeddings) {
    const embRes = await syncCatalogEmbeddings(allItems);
    embeddedVectors = embRes.ok ? embRes.embeddedCount + embRes.reusedCount : 0;
  }

  return {
    totalIndexed: allItems.length,
    byCategory,
    added,
    embeddedVectors,
  };
}

// CLI execution when run via `npm run shadiao:index-vault`
const isDirectRun = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isDirectRun) {
  const skipEmb = process.argv.includes('--skip-embeddings');
  indexAllVaultAssets({ skipEmbeddings: skipEmb })
    .then((report) => {
      console.log('✅ Shadiao Vault Auto-Index Complete (0 API Tokens):');
      console.log(JSON.stringify(report, null, 2));
    })
    .catch((err) => {
      console.error('❌ Vault indexing failed:', err);
      process.exit(1);
    });
}
