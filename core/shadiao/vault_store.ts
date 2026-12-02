import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import type { ShadiaoGenre, VaultAssetCategory, VaultAssetItem, VaultCatalog } from './types.js';

const ROOT = resolve('.');
export const VAULT_DIR = resolve(ROOT, 'workspace/assets/shadiao_vault');
export const VAULT_CATALOG_PATH = join(VAULT_DIR, 'catalog.json');
const SFX_DIR = resolve(ROOT, 'workspace/assets/sfx');

function writeWavMono16(absPath: string, sampleRate: number, samples: Float32Array): void {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  mkdirSync(resolve(absPath, '..'), { recursive: true });
  writeFileSync(absPath, buf);
}

/**
 * Generates clean, 100% CC0 procedural combat & Shadiao comedy SFX WAVs into workspace/assets/sfx/
 * if missing (sword_slash, domain_boom, lightning_strike, gun_burst, system_ding, comic_crow, impact_punch).
 */
export function ensureCombatSfxPack(): string[] {
  mkdirSync(SFX_DIR, { recursive: true });
  const sr = 44100;
  const created: string[] = [];

  const specs: Array<{ name: string; dur: number; gen: (t: number, dur: number, i: number) => number }> = [
    {
      name: 'sword_slash',
      dur: 0.42,
      gen: (t, dur) => {
        const env = Math.exp(-t * 9.5) * Math.min(1, t / 0.015);
        const freq = 2400 * Math.exp(-t * 6) + 380;
        const metallic = Math.sin(2 * Math.PI * freq * t) * 0.45 + Math.sin(2 * Math.PI * freq * 1.47 * t) * 0.25;
        const whoosh = (Math.random() * 2 - 1) * Math.sin((t / dur) * Math.PI) * 0.4;
        return (metallic + whoosh) * env * 0.85;
      },
    },
    {
      name: 'domain_boom',
      dur: 0.95,
      gen: (t) => {
        const env = Math.exp(-t * 3.4) * Math.min(1, t / 0.012);
        const sub = Math.sin(2 * Math.PI * (92 * Math.exp(-t * 2.4) + 32) * t) * 0.72;
        const rumble = (Math.random() * 2 - 1) * Math.exp(-t * 5.2) * 0.35;
        const chime = Math.sin(2 * Math.PI * 520 * t) * Math.exp(-t * 7.5) * 0.16;
        return (sub + rumble + chime) * env * 0.9;
      },
    },
    {
      name: 'lightning_strike',
      dur: 0.72,
      gen: (t) => {
        const crack = t < 0.09 ? (Math.random() * 2 - 1) * (1 - t / 0.09) * 0.95 : 0;
        const thunder =
          (Math.random() * 2 - 1) * Math.exp(-t * 4.5) * 0.42 +
          Math.sin(2 * Math.PI * (140 * Math.exp(-t * 3.5) + 45) * t) * Math.exp(-t * 4.0) * 0.45;
        return Math.max(-1, Math.min(1, crack + thunder)) * 0.85;
      },
    },
    {
      name: 'gun_burst',
      dur: 0.52,
      gen: (t) => {
        let val = 0;
        for (const offset of [0.0, 0.12, 0.24]) {
          const dt = t - offset;
          if (dt >= 0 && dt < 0.11) {
            const env = Math.exp(-dt * 38);
            val += ((Math.random() * 2 - 1) * 0.75 + Math.sin(2 * Math.PI * 190 * dt) * 0.35) * env;
          }
        }
        return val * 0.9;
      },
    },
    {
      name: 'system_ding',
      dur: 0.55,
      gen: (t) => {
        const bell1 = Math.sin(2 * Math.PI * 1318.5 * t) * Math.exp(-t * 6.5);
        const bell2 = t > 0.09 ? Math.sin(2 * Math.PI * 1760.0 * (t - 0.09)) * Math.exp(-(t - 0.09) * 5.5) : 0;
        return (bell1 * 0.5 + bell2 * 0.55) * 0.85;
      },
    },
    {
      name: 'comic_crow',
      dur: 0.65,
      gen: (t) => {
        let out = 0;
        for (const offset of [0.0, 0.32]) {
          const dt = t - offset;
          if (dt >= 0 && dt < 0.22) {
            const f = 680 - dt * 950;
            const env = Math.sin((dt / 0.22) * Math.PI);
            out += (Math.sin(2 * Math.PI * f * dt) + 0.5 * Math.sin(4 * Math.PI * f * dt)) * env * 0.45;
          }
        }
        return out;
      },
    },
    {
      name: 'impact_punch',
      dur: 0.28,
      gen: (t) => {
        const env = Math.exp(-t * 18);
        const thud = Math.sin(2 * Math.PI * (165 * Math.exp(-t * 14) + 50) * t) * 0.78;
        const slap = (Math.random() * 2 - 1) * Math.exp(-t * 32) * 0.5;
        return (thud + slap) * env * 0.9;
      },
    },
    {
      name: 'power_up_aura',
      dur: 0.88,
      gen: (t, dur) => {
        const env = Math.sin((t / dur) * Math.PI) * 0.88;
        const f = 140 + (t / dur) * 620;
        const hum = Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * f * 1.5 * t) * 0.25;
        const wind = (Math.random() * 2 - 1) * 0.25;
        return (hum + wind) * env;
      },
    },
    {
      name: 'sword_clash_metal',
      dur: 0.48,
      gen: (t) => {
        const env = Math.exp(-t * 8.5);
        const ring =
          Math.sin(2 * Math.PI * 2680 * t) * 0.4 +
          Math.sin(2 * Math.PI * 3920 * t) * 0.3 +
          Math.sin(2 * Math.PI * 5180 * t) * 0.2;
        const hit = t < 0.03 ? (Math.random() * 2 - 1) * 0.7 : 0;
        return (ring + hit) * env * 0.85;
      },
    },
    {
      name: 'explosion_heavy',
      dur: 1.1,
      gen: (t) => {
        const env = Math.exp(-t * 3.1) * Math.min(1, t / 0.01);
        const boom = Math.sin(2 * Math.PI * (110 * Math.exp(-t * 3.5) + 28) * t) * 0.7;
        const blast = (Math.random() * 2 - 1) * Math.exp(-t * 4.2) * 0.65;
        return Math.max(-1, Math.min(1, (boom + blast) * env * 0.95));
      },
    },
    {
      name: 'teleport_blink',
      dur: 0.32,
      gen: (t, dur) => {
        const env = Math.sin((t / dur) * Math.PI);
        const f = 1900 * Math.exp(-t * 7.5) + 320;
        return (Math.sin(2 * Math.PI * f * t) * 0.6 + (Math.random() * 2 - 1) * 0.28) * env * 0.82;
      },
    },
    {
      name: 'comic_boing',
      dur: 0.46,
      gen: (t) => {
        const env = Math.exp(-t * 5.2);
        const f = 220 + Math.sin(t * 42) * 95 + t * 240;
        return Math.sin(2 * Math.PI * f * t) * env * 0.78;
      },
    },
    {
      name: 'comic_record_scratch',
      dur: 0.36,
      gen: (t, dur) => {
        const env = Math.sin((t / dur) * Math.PI);
        const f = 980 - Math.sin((t / dur) * Math.PI * 2.5) * 620;
        return (Math.sin(2 * Math.PI * f * t) * 0.55 + (Math.random() * 2 - 1) * 0.35) * env * 0.8;
      },
    },
    {
      name: 'comic_gasp_shock',
      dur: 0.44,
      gen: (t) => {
        const env = Math.exp(-t * 7.0);
        const chord =
          Math.sin(2 * Math.PI * 523.25 * t) * 0.35 +
          Math.sin(2 * Math.PI * 739.99 * t) * 0.35 +
          Math.sin(2 * Math.PI * 987.77 * t) * 0.25;
        return chord * env * 0.85;
      },
    },
    {
      name: 'magic_cast_chime',
      dur: 0.68,
      gen: (t) => {
        const env = Math.exp(-t * 4.5);
        const notes = [880, 1174.66, 1396.91, 1760];
        let v = 0;
        notes.forEach((f, idx) => {
          const dt = t - idx * 0.08;
          if (dt > 0) v += Math.sin(2 * Math.PI * f * dt) * Math.exp(-dt * 6.5) * 0.32;
        });
        return v * env * 0.9;
      },
    },
    {
      name: 'zombie_growl',
      dur: 0.75,
      gen: (t, dur) => {
        const env = Math.sin((t / dur) * Math.PI);
        const f = 82 + Math.sin(t * 28) * 18;
        const grit = Math.sin(2 * Math.PI * f * t) * 0.55 + Math.sin(2 * Math.PI * f * 2.03 * t) * 0.3;
        const rasp = (Math.random() * 2 - 1) * 0.35;
        return Math.max(-1, Math.min(1, (grit + rasp) * env * 0.85));
      },
    },
    {
      name: 'slap_face_vamat',
      dur: 0.24,
      gen: (t) => {
        const crack = t < 0.04 ? (Math.random() * 2 - 1) * (1 - t / 0.04) * 0.95 : 0;
        const sting = Math.sin(2 * Math.PI * 420 * Math.exp(-t * 16) * t) * Math.exp(-t * 20) * 0.55;
        return Math.max(-1, Math.min(1, (crack + sting) * 0.92));
      },
    },
  ];

  for (const spec of specs) {
    const target = join(SFX_DIR, `${spec.name}.wav`);
    if (existsSync(target)) continue;
    const len = Math.floor(sr * spec.dur);
    const samples = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      samples[i] = spec.gen(i / sr, spec.dur, i);
    }
    writeWavMono16(target, sr, samples);
    created.push(spec.name);
  }
  return created;
}

const STARTER_VAULT_ITEMS: Array<Omit<VaultAssetItem, 'createdAt'>> = [
  // ---- CHARACTERS: XIANXIA ----
  {
    id: 'char_xianxia_mc_white_blue',
    name: 'Nam Tu Tiên Tóc Trắng Đạo Bào Xanh',
    category: 'character',
    genres: ['xianxia', 'xuanhuan'],
    gender: 'male',
    age: 'young',
    tags: ['xianxia', 'tu tien', 'toc trang', 'white hair', 'dao bao xanh', 'blue robe', 'mc', 'nam chinh', 'lao luc', 'dai de', 'cool'],
    description: 'Thanh niên tu tiên tóc trắng dài thướt tha, mặc đạo bào xanh lam viền bạc, khí chất lười biếng nhưng ẩn tàng thực lực đại lão.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://char_xianxia_mc_white_blue',
    palette: { primary: '#1e3a5f', secondary: '#e2e8f0', accent: '#38bdf8', hair: '#f1f5f9' },
    rigMeta: { hasTransparentBg: true, hasBackView: true, headAnchorY: 0.28 },
  },
  {
    id: 'char_xianxia_rival_black_red',
    name: 'Sư Huynh Áo Đen Đỏ Cơ Bắp',
    category: 'character',
    genres: ['xianxia', 'xuanhuan'],
    gender: 'male',
    age: 'young',
    tags: ['xianxia', 'su huynh', 'phan dien', 'villain', 'giap den', 'black armor', 'ao do', 'red trim', 'toc cot cao', 'topknot', 'co bap', 'hung du'],
    description: 'Đệ tử nội môn kiêu ngạo tóc đen cột cao, mặc chiến bào đen viền đỏ, dáng người vạm vỡ, hay khiêu khích.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://char_xianxia_rival_black_red',
    palette: { primary: '#292524', secondary: '#991b1b', accent: '#f59e0b', hair: '#18181b' },
    rigMeta: { hasTransparentBg: true, hasBackView: true, headAnchorY: 0.28 },
  },
  {
    id: 'char_xianxia_system_fairy',
    name: 'Loli Hệ Thống Cánh Dơi',
    category: 'character',
    genres: ['xianxia', 'xuanhuan', 'modern'],
    gender: 'female',
    age: 'child',
    tags: ['system', 'he thong', 'loli', 'fairy', 'tinh linh', 'canh doi', 'wings', 'toc trang', 'vay do den', 'bay lo lung'],
    description: 'Tiểu tinh linh Hệ Thống tóc trắng dài, váy đỏ đen có đôi cánh nhỏ, bay lơ lửng cạnh ký chủ.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://char_xianxia_system_fairy',
    palette: { primary: '#312e81', secondary: '#f43f5e', accent: '#38bdf8', hair: '#f8fafc' },
    rigMeta: { hasTransparentBg: true, hasBackView: false, headAnchorY: 0.3 },
  },
  {
    id: 'char_xianxia_elder_gold',
    name: 'Trưởng Lão / Tông Chủ Râu Bạc',
    category: 'character',
    genres: ['xianxia', 'xuanhuan'],
    gender: 'male',
    age: 'elder',
    tags: ['truong lao', 'tong chu', 'elder', 'su phu', 'rau bac', 'dao bao vang', 'gold robe', 'lao to', 'kim dan', 'nguyen anh'],
    description: 'Trưởng lão tông môn tóc râu bạc phơ, mặc trường bào cổ trang viền vàng uy nghiêm.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://char_xianxia_elder_gold',
    palette: { primary: '#78350f', secondary: '#fef3c7', accent: '#fbbf24', hair: '#e2e8f0' },
    rigMeta: { hasTransparentBg: true, hasBackView: true, headAnchorY: 0.28 },
  },
  {
    id: 'char_xianxia_sister_jade',
    name: 'Sư Muội Tiên Nữ Áo Ngọc',
    category: 'character',
    genres: ['xianxia', 'xuanhuan'],
    gender: 'female',
    age: 'young',
    tags: ['su muoi', 'tien nu', 'female', 'nu chinh', 'ao ngoc', 'green robe', 'toc bui tram', 'kiem tu'],
    description: 'Nữ tu sĩ thanh tú mặc váy lụa xanh ngọc bích, tóc búi cài trâm vàng.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://char_xianxia_sister_jade',
    palette: { primary: '#065f46', secondary: '#ecfdf5', accent: '#fbbf24', hair: '#1e1b4b' },
    rigMeta: { hasTransparentBg: true, hasBackView: true, headAnchorY: 0.28 },
  },
  // ---- CHARACTERS: ZOMBIE / MODERN / XUANHUAN ----
  {
    id: 'char_zombie_survivor_mc',
    name: 'Chiến Binh Sinh Tồn Mạt Thế',
    category: 'character',
    genres: ['zombie', 'modern'],
    gender: 'male',
    age: 'young',
    tags: ['zombie', 'mat the', 'sinh ton', 'survivor', 'ao khoac', 'sung', 'rifle', 'doi truong', 'tac chien'],
    description: 'Thanh niên sinh tồn mạt thế mặc áo khoác chiến thuật màu xám đen, đeo balo vật tư và súng.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://char_zombie_survivor_mc',
    palette: { primary: '#3f3f46', secondary: '#71717a', accent: '#f59e0b', hair: '#18181b' },
    rigMeta: { hasTransparentBg: true, hasBackView: true, headAnchorY: 0.28 },
  },
  {
    id: 'char_zombie_mutant_boss',
    name: 'Tang Thi Biến Dị Cấp S',
    category: 'character',
    genres: ['zombie'],
    gender: 'male',
    age: 'middle',
    tags: ['zombie', 'tang thi', 'bien di', 'mutant', 'boss', 'ao rach', 'da xanh', 'vuot sac', 'quai vat'],
    description: 'Tang thi biến dị da xanh xám, quần áo rách tả tơi, móng vuốt đỏ phát sáng.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://char_zombie_mutant_boss',
    palette: { primary: '#14532d', secondary: '#365314', accent: '#84cc16', hair: '#09090b' },
    rigMeta: { hasTransparentBg: true, hasBackView: false, headAnchorY: 0.28 },
  },
  {
    id: 'char_modern_ceo_suit',
    name: 'Tổng Tài / Nhân Viên Vest Đen',
    category: 'character',
    genres: ['modern', 'xuanhuan'],
    gender: 'male',
    age: 'young',
    tags: ['modern', 'do thi', 'tong tai', 'ceo', 'vest', 'suit', 'cong so', 'nhan vien', 'sep'],
    description: 'Thanh niên đô thị mặc bộ vest đen lịch lãm cà vạt đỏ.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://char_modern_ceo_suit',
    palette: { primary: '#1e293b', secondary: '#f8fafc', accent: '#ef4444', hair: '#0f172a' },
    rigMeta: { hasTransparentBg: true, hasBackView: true, headAnchorY: 0.28 },
  },

  // ---- BACKGROUNDS: ALL 4 GENRES ----
  {
    id: 'bg_xianxia_sect_arena',
    name: 'Lôi Đài Đá Cổ Tông Môn',
    category: 'background',
    genres: ['xianxia', 'xuanhuan'],
    tags: ['loi dai', 'arena', 'tong mon', 'bac thang da', 'stone stairs', 'dai chien', 'ty thi', 'san da'],
    description: 'Sân lôi đài lát đá xanh rộng lớn với bậc thang cổ và núi mây phía xa — chuẩn sân khấu đại chiến tu tiên.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://bg_xianxia_sect_arena',
    palette: { primary: '#64748b', secondary: '#94a3b8', accent: '#22c55e', skyTop: '#94a3b8', skyBottom: '#e2e8f0', ground: '#cbd5e1' },
  },
  {
    id: 'bg_xianxia_bamboo_pavilion',
    name: 'Đình Viện Gỗ Hồ Sen Rừng Trúc',
    category: 'background',
    genres: ['xianxia'],
    tags: ['dinh vien', 'pavilion', 'ho sen', 'lotus pond', 'rung truc', 'bamboo', 'phong tra', 'rem cua', 'an cu'],
    description: 'Đình gỗ cổ trang thanh tịnh cạnh hồ sen xanh mát và rặng trúc cao vút.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://bg_xianxia_bamboo_pavilion',
    palette: { primary: '#78350f', secondary: '#15803d', accent: '#38bdf8', skyTop: '#38bdf8', skyBottom: '#dcfce7', ground: '#78350f' },
  },
  {
    id: 'bg_xianxia_snow_cliff',
    name: 'Đỉnh Núi Tuyết Bồng Lai',
    category: 'background',
    genres: ['xianxia', 'xuanhuan'],
    tags: ['nui tuyet', 'snow peak', 'vach da', 'cliff', 'may mu', 'dot pha', 'an the'],
    description: 'Đỉnh núi tuyết phủ trắng giữa biển mây, phù hợp cảnh ẩn thế đại lão hoặc độ kiếp.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://bg_xianxia_snow_cliff',
    palette: { primary: '#334155', secondary: '#f8fafc', accent: '#60a5fa', skyTop: '#1e3a8a', skyBottom: '#bfdbfe', ground: '#e2e8f0' },
  },
  {
    id: 'bg_xuanhuan_magic_citadel',
    name: 'Đấu Trường Ma Pháp Huyền Huyễn',
    category: 'background',
    genres: ['xuanhuan', 'xianxia'],
    tags: ['dau truong', 'ma phap', 'huyen huyen', 'di nang', 'thuc tinh', 'magic hall', 'anh sang tim'],
    description: 'Đại điện đá cổ huyền huyễn rực sáng cột năng lượng tím và tinh vân bầu trời đêm.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://bg_xuanhuan_magic_citadel',
    palette: { primary: '#312e81', secondary: '#6d28d9', accent: '#c084fc', skyTop: '#0f172a', skyBottom: '#4c1d95', ground: '#1e1b4b' },
  },
  {
    id: 'bg_zombie_ruined_city',
    name: 'Thành Phố Đổ Nát Mạt Thế',
    category: 'background',
    genres: ['zombie'],
    tags: ['thanh pho', 'do nat', 'ruined city', 'mat the', 'zombie', 'xe chay', 'duong pho', 'hoang tan', 'khoi lua'],
    description: 'Con phố đổ nát mạt thế với tòa nhà vỡ kính, bầu trời ám khói đỏ xám và chướng ngại vật.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://bg_zombie_ruined_city',
    palette: { primary: '#292524', secondary: '#78716c', accent: '#ef4444', skyTop: '#1c1917', skyBottom: '#7f1d1d', ground: '#44403c' },
  },
  {
    id: 'bg_modern_office_hall',
    name: 'Văn Phòng / Đại Sảnh Đô Thị Hiện Đại',
    category: 'background',
    genres: ['modern', 'xuanhuan'],
    tags: ['van phong', 'office', 'phong hop', 'cong ty', 'do thi', 'hien dai', 'cua kinh', 'cao oc'],
    description: 'Văn phòng hiện đại cửa kính lớn nhìn ra thành phố, bàn họp và ánh đèn trần sắc nét.',
    source: 'procedural',
    license: 'CC0-1.0',
    filePath: 'procedural://bg_modern_office_hall',
    palette: { primary: '#1e293b', secondary: '#e2e8f0', accent: '#38bdf8', skyTop: '#0284c7', skyBottom: '#e0f2fe', ground: '#cbd5e1' },
  },

  // ---- VFX PRESETS (CC0 / MIT Built-in + Effekseer/three.quarks hooks) ----
  {
    id: 'vfx_domain_dark',
    name: 'Lĩnh Vực Cổ Giới (Đen-Đỏ Xung Kích)',
    category: 'vfx',
    genres: ['xianxia', 'xuanhuan'],
    tags: ['domain_dark', 'co gioi', 'linh vuc', 'tran phap', 'qua cau den', 'hac hong'],
    description: 'Vòng trận pháp đỏ rực mở ra quả cầu hắc ám nuốt trọn đối thủ kèm tia va chạm comic (chuẩn @凡十三).',
    source: 'cc0_builtin',
    license: 'MIT/CC0-1.0',
    filePath: 'vfx://domain_dark',
  },
  {
    id: 'vfx_sword_qi',
    name: 'Kiếm Khí Trảm Nguyệt',
    category: 'vfx',
    genres: ['xianxia', 'xuanhuan'],
    tags: ['sword_qi', 'kiem khi', 'slash', 'chem', 'anh sang xanh'],
    description: 'Vệt kiếm khí lưỡi liềm phát sáng HDR kèm tia lửa linh khí.',
    source: 'cc0_builtin',
    license: 'MIT/CC0-1.0',
    filePath: 'vfx://sword_qi',
  },
  {
    id: 'vfx_ten_thousand_swords',
    name: 'Vạn Kiếm Quy Tông',
    category: 'vfx',
    genres: ['xianxia', 'xuanhuan'],
    tags: ['ten_thousand_swords', 'van kiem', 'mua kiem', 'kiem tran'],
    description: 'Hàng chục thanh linh kiếm phát sáng xếp vòng trên trời phóng xuống mục tiêu.',
    source: 'cc0_builtin',
    license: 'MIT/CC0-1.0',
    filePath: 'vfx://ten_thousand_swords',
  },
  {
    id: 'vfx_magic_array',
    name: 'Trận Pháp Bát Quái / Ma Pháp 3D',
    category: 'vfx',
    genres: ['xianxia', 'xuanhuan'],
    tags: ['magic_array', 'tran phap', 'bat quai', 'vong ma phap', 'rune'],
    description: 'Vòng trận pháp ký tự xoay ngược chiều phát sáng vàng/xanh có Bloom.',
    source: 'cc0_builtin',
    license: 'MIT/CC0-1.0',
    filePath: 'vfx://magic_array',
  },
  {
    id: 'vfx_energy_clash',
    name: 'Chưởng Lực Đọ Sức (Beam Clash)',
    category: 'vfx',
    genres: ['xianxia', 'xuanhuan'],
    tags: ['energy_clash', 'ban chuong', 'beam', 'do luc', 'tia nang luong'],
    description: 'Hai luồng chưởng khí đối đầu nổ tia sét tại điểm va chạm giữa màn hình.',
    source: 'cc0_builtin',
    license: 'MIT/CC0-1.0',
    filePath: 'vfx://energy_clash',
  },
  {
    id: 'vfx_lightning_tribulation',
    name: 'Thiên Lôi Độ Kiếp',
    category: 'vfx',
    genres: ['xianxia', 'xuanhuan'],
    tags: ['lightning_tribulation', 'loi kiep', 'sam set', 'thien loi', 'thunder'],
    description: 'Tia lôi kiếp tím-xanh đánh thẳng từ trời xuống kèm chớp màn hình.',
    source: 'cc0_builtin',
    license: 'MIT/CC0-1.0',
    filePath: 'vfx://lightning_tribulation',
  },
  {
    id: 'vfx_gun_burst',
    name: 'Liên Thanh Đạn Lửa & Vỏ Đạn',
    category: 'vfx',
    genres: ['zombie', 'modern'],
    tags: ['gun_burst', 'ban sung', 'muzzle flash', 'dan lua', 'tracer'],
    description: 'Tia lửa nòng súng, vệt đạn bay tốc độ cao và vỏ đạn văng cho cảnh Zombie/Hiện đại.',
    source: 'cc0_builtin',
    license: 'MIT/CC0-1.0',
    filePath: 'vfx://gun_burst',
  },
  {
    id: 'vfx_explosion',
    name: 'Vụ Nổ Xung Kích & Khói Lửa',
    category: 'vfx',
    genres: ['zombie', 'modern', 'xuanhuan'],
    tags: ['explosion', 'vu no', 'bom', 'luu dan', 'fireball'],
    description: 'Quả cầu lửa nở rộng, vòng sóng xung kích và cột khói đen.',
    source: 'cc0_builtin',
    license: 'MIT/CC0-1.0',
    filePath: 'vfx://explosion',
  },
  {
    id: 'vfx_zombie_slash',
    name: 'Vết Cào Móng Vuốt Tang Thi',
    category: 'vfx',
    genres: ['zombie'],
    tags: ['zombie_slash', 'mong vuot', 'claw', 'vet cao'],
    description: 'Ba vệt cào đỏ thẫm xé ngang khung hình kèm tia bắn.',
    source: 'cc0_builtin',
    license: 'MIT/CC0-1.0',
    filePath: 'vfx://zombie_slash',
  },
];

export function ensureVaultInitialized(): VaultCatalog {
  for (const sub of ['characters/xianxia', 'characters/xuanhuan', 'characters/zombie', 'characters/modern', 'backgrounds/xianxia', 'backgrounds/xuanhuan', 'backgrounds/zombie', 'backgrounds/modern', 'props', 'vfx', 'faces', 'sfx']) {
    mkdirSync(join(VAULT_DIR, sub), { recursive: true });
  }
  ensureCombatSfxPack();

  if (existsSync(VAULT_CATALOG_PATH)) {
    try {
      const existing = JSON.parse(readFileSync(VAULT_CATALOG_PATH, 'utf8')) as VaultCatalog;
      const existingIds = new Set(existing.items.map((i) => i.id));
      let added = false;
      const now = new Date().toISOString();
      for (const starter of STARTER_VAULT_ITEMS) {
        if (!existingIds.has(starter.id)) {
          existing.items.push({ ...starter, createdAt: now });
          added = true;
        }
      }
      if (added) {
        existing.updatedAt = now;
        writeFileSync(VAULT_CATALOG_PATH, JSON.stringify(existing, null, 2), 'utf8');
      }
      return existing;
    } catch {
      // fall through and rebuild
    }
  }

  const now = new Date().toISOString();
  const catalog: VaultCatalog = {
    schemaVersion: 1,
    updatedAt: now,
    items: STARTER_VAULT_ITEMS.map((item) => ({ ...item, createdAt: now })),
  };
  writeFileSync(VAULT_CATALOG_PATH, JSON.stringify(catalog, null, 2), 'utf8');
  return catalog;
}

export function readVaultCatalog(): VaultCatalog {
  return ensureVaultInitialized();
}

export function writeVaultCatalog(catalog: VaultCatalog): void {
  mkdirSync(VAULT_DIR, { recursive: true });
  writeFileSync(VAULT_CATALOG_PATH, JSON.stringify(catalog, null, 2), 'utf8');
}

export function listVaultAssets(filter?: {
  category?: VaultAssetCategory;
  genre?: ShadiaoGenre;
  search?: string;
}): VaultAssetItem[] {
  const cat = readVaultCatalog();
  const q = (filter?.search ?? '').trim().toLowerCase();
  return cat.items.filter((item) => {
    if (filter?.category && item.category !== filter.category) return false;
    if (filter?.genre && !item.genres.includes(filter.genre)) return false;
    if (q) {
      const hay = `${item.id} ${item.name} ${item.description} ${item.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function saveAssetToVault(opts: {
  id?: string;
  name: string;
  category: VaultAssetCategory;
  genres: ShadiaoGenre[];
  gender?: 'male' | 'female' | 'neutral';
  age?: 'child' | 'young' | 'middle' | 'elder';
  tags: string[];
  description: string;
  source: VaultAssetItem['source'];
  license?: string;
  /** Either an existing absolute/relative image path to copy into vault, OR a virtual URI like procedural://... */
  sourceFilePath: string;
  palette?: VaultAssetItem['palette'];
  rigMeta?: VaultAssetItem['rigMeta'];
}): VaultAssetItem {
  const catalog = ensureVaultInitialized();
  const slug = (opts.id || opts.name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 44);
  const id = slug || `${opts.category}_${Date.now()}`;

  let storedRelPath = opts.sourceFilePath;
  const subDir =
    opts.category === 'character' || opts.category === 'background'
      ? join(VAULT_DIR, `${opts.category}s`, opts.genres[0] || 'xianxia')
      : join(VAULT_DIR, opts.category === 'prop' ? 'props' : opts.category === 'face' ? 'faces' : opts.category);

  const copyCompanion = (relOrAbs: string | undefined, suffix: string): string | undefined => {
    if (!relOrAbs || relOrAbs.includes('://')) return relOrAbs;
    const absSrc = resolve(ROOT, relOrAbs);
    if (!existsSync(absSrc)) return relOrAbs;
    const ext = extname(absSrc).toLowerCase() || '.png';
    mkdirSync(subDir, { recursive: true });
    const destAbs = join(subDir, `${id}_${suffix}${ext}`);
    if (resolve(destAbs) !== absSrc) {
      copyFileSync(absSrc, destAbs);
    }
    return relative(ROOT, destAbs).replace(/\\/g, '/');
  };

  if (!opts.sourceFilePath.includes('://')) {
    const absSrc = resolve(ROOT, opts.sourceFilePath);
    if (existsSync(absSrc)) {
      const ext = extname(absSrc).toLowerCase() || '.png';
      mkdirSync(subDir, { recursive: true });
      const destAbs = join(subDir, `${id}${ext}`);
      if (resolve(destAbs) !== absSrc) {
        copyFileSync(absSrc, destAbs);
      }
      storedRelPath = relative(ROOT, destAbs).replace(/\\/g, '/');
    }
  }

  const rigMeta = opts.rigMeta ? { ...opts.rigMeta } : undefined;
  if (rigMeta) {
    if (rigMeta.headFilePath) rigMeta.headFilePath = copyCompanion(rigMeta.headFilePath, 'head');
    if (rigMeta.bodyFilePath) rigMeta.bodyFilePath = copyCompanion(rigMeta.bodyFilePath, 'body');
    if (rigMeta.actionFilePath) rigMeta.actionFilePath = copyCompanion(rigMeta.actionFilePath, 'action');
    if (rigMeta.backFilePath) rigMeta.backFilePath = copyCompanion(rigMeta.backFilePath, 'back');
    if (rigMeta.bangsMaskPath) rigMeta.bangsMaskPath = copyCompanion(rigMeta.bangsMaskPath, 'bangs');
    if (rigMeta.actionBangsMaskPath) rigMeta.actionBangsMaskPath = copyCompanion(rigMeta.actionBangsMaskPath, 'action_bangs');
    if (rigMeta.foregroundFilePath) rigMeta.foregroundFilePath = copyCompanion(rigMeta.foregroundFilePath, 'fg');
    if (rigMeta.midPropFilePath) rigMeta.midPropFilePath = copyCompanion(rigMeta.midPropFilePath, 'prop');
  }

  const now = new Date().toISOString();
  const item: VaultAssetItem = {
    id,
    name: opts.name,
    category: opts.category,
    genres: opts.genres.length > 0 ? opts.genres : ['xianxia'],
    gender: opts.gender,
    age: opts.age,
    tags: Array.from(new Set(opts.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))),
    description: opts.description,
    source: opts.source,
    license: opts.license ?? (opts.source === 'ai_generated' ? 'AI-Generated-Owned' : 'User-Owned'),
    filePath: storedRelPath,
    previewPath: storedRelPath.includes('://') ? undefined : storedRelPath,
    palette: opts.palette,
    rigMeta,
    createdAt: now,
  };

  const idx = catalog.items.findIndex((x) => x.id === id);
  if (idx >= 0) {
    catalog.items[idx] = item;
  } else {
    catalog.items.unshift(item);
  }
  catalog.updatedAt = now;
  writeFileSync(VAULT_CATALOG_PATH, JSON.stringify(catalog, null, 2), 'utf8');
  return item;
}
