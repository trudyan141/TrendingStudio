import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractJsonFromText, sendToGeminiWeb } from '../llm/gemini_web.js';
import { readTrendSettings } from '../trends/radar.js';
import { targetWordBudget } from './monetization.js';
import { buildCompactDigestFromFusion, resolveRecapBeatsAndLint } from './recap_matcher.js';
import { readRecap, recapDirFor, saveRecapProject } from './recap_store.js';
import type {
  CharacterAlias,
  RecapAdRange,
  RecapBeat,
  RecapBeatAct,
  RecapBeatDelivery,
  RecapConfig,
  RecapGenerationMode,
  RecapProject,
  RecapRatingCriterion,
  RecapSfxCue,
  RecapSourceGenre,
  RecapStoryBible,
  RecapStyle,
  TimelineFusion,
} from './types.js';

const STYLE_BIBLES: Record<RecapStyle, { vi: string; en: string }> = {
  story_recap: {
    vi: [
      'PHONG CÁCH: 🎬 TÓM TẮT KỊCH TÍNH (chuẩn Mystery Recapped / W2W / Gấu Review).',
      '- Xưng hô: Ngôi 3 khách quan đắm chìm trực tiếp vào câu chuyện (hạn chế xưng "mình/tôi").',
      '- Cấu trúc 4 hồi: (1) Cold Open 5s In Media Res ném thẳng vào khoảnh khắc căng/sốc nhất -> (2) Thiết lập nhân vật & mục tiêu -> (3) Leo thang xung đột + cài 2–3 Open Loops kéo tò mò -> (4) Cao trào/Twist + Dư âm.',
      '- Văn phong & nhịp: Dùng thì hiện tại, động từ mạnh, câu ngắn 5–9 chữ dồn dập khi cao trào xen câu dài dẫn cảm xúc. Nối mạch tự nhiên ("Nhưng đời đâu có dễ vậy...", "Chưa kịp thở phào thì...", "Thứ chờ phía sau mới thật sự...").',
    ].join('\n'),
    en: [
      'STYLE: 🎬 DRAMATIC STORY RECAP (Mystery Recapped style).',
      '- Voice: Immersive 3rd-person present tense.',
      '- Structure: 5s In Media Res cold open -> protagonist stakes -> escalating gauntlet with 2-3 open loops -> twist/climax + resonant closing.',
      '- Rhythm: Alternate punchy 5-9 word tension beats with flowing setup lines; strong active verbs.',
    ].join('\n'),
  },
  review_critique: {
    vi: [
      'PHONG CÁCH: ⭐ REVIEW & CHẤM ĐIỂM (chuẩn Phê Phim / Reviewer Việt Nam có gu & lập trường).',
      '- Xưng hô: Gần gũi, có cá tính như reviewer trò chuyện cùng người xem ("mình / anh em" hoặc "chúng ta").',
      '- Cấu trúc: Hook câu hỏi giá trị/nghịch lý -> Tóm gọn bối cảnh (25–35%, không kể lể lan man) -> Mổ xẻ 2–3 luận điểm KHEN / CHÊ sắc bén gắn trực tiếp dẫn chứng thật trong câu chuyện (tâm lý, logic, trải nghiệm, giá trị thật/giả) -> Chốt Verdict + điểm tổng (VD: 8.4/10) kèm 3 tiêu chí trong ratingBreakdown.',
      '- Văn phong: Sắc sảo, khách quan ("Điểm ăn tiền nhất nằm ở...", "Nhưng nói đi cũng phải nói lại...", "Cú trượt đáng tiếc nhất lại là..."). TUYỆT ĐỐI không khen sáo kỹ thuật quay/dựng!',
    ].join('\n'),
    en: [
      'STYLE: ⭐ REVIEW & CRITIQUE (opinionated, evidence-backed critic).',
      '- Voice: Direct, sharp 1st-person reviewer speaking to the audience.',
      '- Structure: Value/paradox hook -> tight premise summary (25-35%) -> 2-3 crisp pros/cons grounded in real choices/payoffs -> decisive verdict + 3-criterion ratingBreakdown + final score.',
      '- Never write generic praise about camera angles or editing.',
    ].join('\n'),
  },
  funny_roast: {
    vi: [
      'PHONG CÁCH: 😂 HÀI HƯỚC / CHÂM BIẾM (chuẩn CinemaSins / Roast duyên tiếng Việt).',
      '- Xưng hô: Đời thường, duyên dáng ("mình / anh em").',
      '- Cấu trúc: Hook cà khịa nghịch lý ngay 3s đầu -> Dẫn nghiêm túc rồi bẻ lái "bóc phốt" logic khó đỡ hoặc pha xử lý đi vào lòng đất của nhân vật -> Giữ nguyên câu thoại gốc "tấu hài tự hủy" -> Callback nhắc lại miếng hài đầu ở cuối bài để chốt cười.',
      '- Văn phong: Văn nói tự nhiên, dùng so sánh liên tưởng bất ngờ (analogy), mỉa mai thông minh. CẤM hài nhạt, CẤM spam teencode vô duyên, CẤM chửi thô tục.',
    ].join('\n'),
    en: [
      'STYLE: 😂 WITTY ROAST & SATIRE (CinemaSins / sharp comedic commentary).',
      '- Voice: Playful, sharp conversational wit.',
      '- Structure: Instant ironic hook -> deadpan setup into unexpected punchline/analogy -> let absurd original lines speak for themselves -> callback closer.',
      '- Keep humor smart and natural; zero cringe forced slang.',
    ].join('\n'),
  },
  deep_analysis: {
    vi: [
      'PHONG CÁCH: 🧠 PHÂN TÍCH ẨN Ý (chuẩn Nerdwriter / Every Frame a Painting / Video Essay).',
      '- Xưng hô: Ngôi 3 hoặc "chúng ta" trầm ấm, chiêm nghiệm, có chiều sâu.',
      '- Cấu trúc: Mở bằng 1 LUẬN ĐỀ TRUNG TÂM (Central Thesis) bất ngờ -> Bóc tách 3 lớp ý nghĩa (Bề mặt sự việc -> Động cơ/tâm lý ẩn sau lựa chọn nhân vật -> Biểu tượng/nghịch lý cuộc sống) -> Vòng tròn kết nối lại câu hỏi mở đầu.',
      '- Văn phong: Giàu hình ảnh, lập luận chặt chẽ, sâu lắng, KHÔNG kể lại tuần tự kiểu "sau đó... rồi thì...".',
    ].join('\n'),
    en: [
      'STYLE: 🧠 DEEP ANALYSIS VIDEO ESSAY (Nerdwriter style).',
      '- Voice: Thoughtful, evocative essayist ("we").',
      '- Structure: Surprising Central Thesis hook -> peel 3 layers (surface event -> hidden psychology -> symbolism/human truth) -> circular thematic closer.',
      '- Never retell chronologically like a book report.',
    ].join('\n'),
  },
};

const ANTI_SLOP_RULES_VI = `LUẬT CHỐNG VĂN MẪU AI & META-FILLER (BẮT BUỘC TUYỆT ĐỐI):
- Viết VĂN NÓI ĐỂ NGHE BẰNG TAI (oral storytelling), tuyệt đối KHÔNG viết văn gạch đầu dòng rời rạc hay văn dịch cứng.
- CẤM dùng các cụm từ AI sáo rỗng: "thực sự là", "mang lại cảm giác", "cho thấy sự", "gói gọn hoàn hảo", "khép lại trọn vẹn", "không chỉ... mà còn...", "một cách tinh tế", "kịch bản khéo léo", "chiêu giữ chân khán giả", "ê-kíp sản xuất", "góc quay flycam", "cú lia máy", "thủ pháp dựng phim", "bài giải ngố".
- ĐỔI TÊN GỌI ĐÚNG THỂ LOẠI (sourceGenre): Nếu video là vlog ẩm thực/du lịch/tài liệu, hãy gọi là "chuyến đi / hành trình / câu chuyện / quán ăn / trải nghiệm" — TUYỆT ĐỐI KHÔNG gọi vlog là "bộ phim" hay gọi chủ quán là "diễn viên"!
- TỰ ĐỘNG CẮT BỎ QUẢNG CÁO (adRanges): Nhận diện MỌI đoạn quảng cáo tài trợ xen giữa (VD: giới thiệu xe hơi, app, VPN, mã giảm giá không phải chủ đề chính) → ghi mốc giây vào "sb.ads" và CẤM nhắc tới hay chọn block đó trong kịch bản!`;

const ANTI_SLOP_RULES_EN = `ANTI-AI-SLOP & NO-META RULES (MANDATORY):
- Write for the EAR (spoken rhythm, contractions, varied sentence length), never robotic bullet-point summaries.
- BANNED phrases: "masterfully weaves", "cleverly keeps viewers hooked", "cinematic drone shot", "the crew/editors", "in conclusion", "truly a testament", "seamless blend".
- Match terminology to detected sourceGenre (never call a food/travel vlog a "movie" or a shop owner an "actor").
- AUTO-SKIP SPONSORED ADS: Put all mid-roll sponsor/promo ranges in "sb.ads" and NEVER include them in beats or character aliases.`;

function loadCompactDigest(itemId: string, fusion: TimelineFusion): string {
  const dir = recapDirFor(itemId);
  const digestPath = join(dir, fusion.digestFile || 'timeline_digest.txt');
  if (existsSync(digestPath)) {
    const raw = readFileSync(digestPath, 'utf8').trim();
    if (raw.length > 40) return raw.slice(0, 15_500);
  }
  return buildCompactDigestFromFusion(fusion, 15_000);
}

function collectPrimaryContactSheet(itemId: string, fusion: TimelineFusion): string[] {
  const dir = recapDirFor(itemId);
  // Send ONLY 1 crisp timestamped 4x4 sheet (~258 vision tokens) instead of multiple redundant images!
  for (const s of fusion.contactSheets ?? []) {
    const p = join(dir, s.file);
    if (existsSync(p)) return [p];
  }
  return [];
}

/**
 * Call #1 Prompt: Ultra-lean Unified Story Bible + Master Narrative Script.
 * AI focuses 100% on deep comprehension & brilliant spoken prose — ZERO timestamp/sceneCut math!
 */
export function buildRecapCall1Prompt(project: RecapProject, fusion: TimelineFusion): string {
  const cfg = project.config;
  const isEn = cfg.targetLang === 'en';
  const budget = targetWordBudget(cfg.targetDurationSec, cfg.targetLang, cfg.audioOwnership);
  // Fewer, richer narrative blocks (1-3 flowing sentences per beat -> local matcher puts 1-4 B-roll clips underneath!)
  const avgBeatSec = cfg.targetDurationSec <= 75 ? 4.8 : cfg.targetDurationSec <= 240 ? 6.5 : 8.0;
  const estBeats = Math.max(5, Math.min(55, Math.round(cfg.targetDurationSec / avgBeatSec)));
  const summaryRatio = 100 - cfg.commentaryRatio;
  const digest = loadCompactDigest(project.itemId, fusion);
  const displayTitle = (project.translatedTitle || project.title || '').replace(/^Review:\s*/i, '').trim();

  const aliasRule = cfg.aliasCharacters
    ? isEn
      ? `ALIASING ON: Replace every real character/IP name in the core story with consistent catchy aliases in "aliases" (NEVER alias skipped sponsor brands; NEVER use original trademarked names in "hookTitle" or beats).`
      : `ĐỔI TÊN NHÂN VẬT (BẬT): Tự phát hiện tên nhân vật/IP chính và đặt biệt danh tiếng Việt gần gũi, nhất quán trong "aliases" (KHÔNG đưa thương hiệu quảng cáo đã cắt bỏ vào bảng này; chỉ dùng biệt danh trong hookTitle và lời bình).`
    : isEn
      ? `ALIASING OFF: Keep original character names cleanly.`
      : `ĐỔI TÊN NHÂN VẬT (TẮT): Giữ nguyên tên nhân vật gốc (đã sửa lỗi ASR bằng OCR).`;

  const audioOwnerRule = cfg.audioOwnership
    ? isEn
      ? `AUDIO OWNERSHIP ON: Mix ~82% narration ("o":"n") with ~18% punchy original dialogue ("o":"d", put translated actor quote in "t" + short source words in "qh") or dramatic action ("o":"a") at key moments.`
      : `AUDIO OWNERSHIP (BẬT): Xen kẽ ~82% lời bình ("o":"n") với ~18% thoại gốc đắt giá ("o":"d", ghi bản dịch mượt câu thoại nhân vật vào "t" + vài chữ gốc vào "qh" để máy cắt đúng câu) hoặc tiếng hành động cao trào ("o":"a").`
    : isEn
      ? `AUDIO OWNERSHIP OFF: Use "o":"n" for all beats.`
      : `AUDIO OWNERSHIP (TẮT): Dùng "o":"n" cho tất cả các đoạn.`;

  const customAngleBlock = cfg.customAngle?.trim()
    ? `\n🎯 CREATOR CUSTOM ANGLE (ƯU TIÊN CAO NHẤT — HÃY BÁM SÁT ĐỊNH HƯỚNG NÀY):\n${cfg.customAngle.trim()}\n`
    : '';

  return `You are a top-tier ${isEn ? 'English' : 'Vietnamese'} Storyteller & Video Critic for TrendingStudio.
Read 100% of the compacted video digest below (each block B1..Bn shows [start-end sec speaker] + dialogue + OCR corrections) AND inspect the attached timestamped [MM:SS] contact sheet BEFORE writing a single word.

VIDEO INFO:
- Source Title: ${project.sourceTitle || project.title}
- Translated Title: ${displayTitle || project.sourceTitle || project.title}
- Duration: ${fusion.durationSec}s | Lang: ${fusion.sourceLang}

${isEn ? STYLE_BIBLES[cfg.style].en : STYLE_BIBLES[cfg.style].vi}
- Blend Ratio: ${summaryRatio}% Story/Facts ↔ ${cfg.commentaryRatio}% Original Commentary & Insight.
${customAngleBlock}
${isEn ? ANTI_SLOP_RULES_EN : ANTI_SLOP_RULES_VI}

PRODUCTION BUDGET & ANCHOR RULE (CRITICAL — ZERO TIMESTAMP MATH):
1. Target runtime ~${cfg.targetDurationSec}s (~${estBeats} flowing narrative beats). Total spoken words across "o":"n" beats MUST be close to ${budget.words} words (±12%).
2. Each narration beat ("o":"n") can be 1–3 connected, natural spoken sentences (15–45 words) — DO NOT chop a thought into robotic 1-line fragments! Our local editor automatically mounts 1–4 micro-cut B-roll clips under each beat!
3. DO NOT invent clipStart/clipEnd! Simply tag each beat with "b" = the Block number (e.g. 5) or range [5, 7] from the digest that visually matches what you're talking about.
4. Opening 0–5s: "hookTitle" (6–14 crisp words clearly stating what the video is about) + Beat #1 drops STRAIGHT into the central premise/stakes (no "Xin chào").
5. ${audioOwnerRule}
6. ${aliasRule}

COMPACT VIDEO DIGEST (100% STORY COVERAGE):
${digest}

RETURN STRICT COMPACT JSON ONLY (no prose outside JSON):
{
  "title": "Engaging episode title in ${isEn ? 'English' : 'Vietnamese'}",
  "hookTitle": "6-14 word punchy opening banner",
  "ratingScore": "${cfg.style === 'review_critique' ? '8.4/10' : ''}",
  "sb": {
    "sourceGenre": "movie_drama|anime_donghua|food_travel_vlog|documentary_knowledge|tech_product|comedy_skit|general",
    "premise": "1-sentence core question/conflict of this video",
    "storyArc": "2-3 sentence complete arc from start -> climax -> ending",
    "ads": [{"start": 165, "end": 220, "brand": "Sponsor name if any", "reason": "mid-roll ad"}],
    "verifiedFacts": ["Key corrected proper noun/number/place from OCR+ASR"],
    "pronounGuide": "Locked narrator & character addressing rule",
    "ratingBreakdown": ${cfg.style === 'review_critique' ? '[{"label":"Nội dung","score":"8.5/10"},{"label":"Trải nghiệm","score":"8.8/10"},{"label":"Nhịp độ","score":"7.8/10"}]' : '[]'}
  },
  "aliases": [{"original":"Orig","alias":"Alias","role":"Short role"}],
  "beats": [
    {"b":1,"o":"n","act":"hook","dlv":"punchy","sfx":"whoosh","t":"Spoken narration (1-3 natural connected sentences)..."},
    {"b":3,"o":"d","act":"setup","qh":"exact few source words","t":"Natural translated quote of actor's line"}
  ]
}`;
}

/**
 * Call #2 Prompt: Ultra-lean Native Copyeditor Reflection Pass (0 images, 0 raw transcript, patch-only!).
 */
export function buildRecapReflectionPrompt(
  project: RecapProject,
  beats: RecapBeat[],
  storyBible: RecapStoryBible | undefined,
): string {
  const cfg = project.config;
  const isEn = cfg.targetLang === 'en';
  const narrationLines = beats
    .filter((b) => b.audioOwner === 'narration' && b.narrationText.trim())
    .map((b) => `${b.id}|[${b.act || 'beat'}] ${b.narrationText.trim()}`)
    .join('\n');

  const facts = (storyBible?.verifiedFacts ?? []).slice(0, 10).join(' · ');
  const customNote = cfg.customAngle?.trim() ? `\nCreator Custom Angle: ${cfg.customAngle.trim()}` : '';

  return `You are a strict native ${isEn ? 'English' : 'Vietnamese'} Copyeditor for a 1M-subscriber ${cfg.style} channel.
Read the ENTIRE narration script below aloud in your head as a listener (source genre: ${storyBible?.sourceGenre || 'general'}).
${isEn ? STYLE_BIBLES[cfg.style].en : STYLE_BIBLES[cfg.style].vi}${customNote}
${facts ? `\nVerified Facts (do NOT contradict): ${facts}` : ''}
${storyBible?.pronounGuide ? `\nPronoun Rule: ${storyBible.pronounGuide}` : ''}

HUNT & FIX ONLY BEATS WITH THESE FLAWS:
1. Robotic AI clichés / meta-commentary ("thực sự là", "mang lại cảm giác", "cho thấy sự", "gói gọn hoàn hảo", "khép lại trọn vẹn", "kịch bản khéo léo", "ê-kíp", "góc quay", calling a vlog a "bộ phim").
2. Choppy/monotonous cadence or awkward transition from the previous beat — rewrite into vivid, crisp spoken ${isEn ? 'English' : 'Vietnamese'} with varied rhythm.
3. Tone drift from the chosen style (${cfg.style}) or weak hook/ending.
4. Keep roughly the same word count per beat (±15%) so total runtime stays on target.

Return ONLY a compact JSON array of patches for beats that genuinely improve (return [] if already great):
[[beatId, "polished natural spoken text"]]

DRAFT SCRIPT:
${narrationLines}`;
}

interface RawCall1Beat {
  id?: number;
  b?: number | number[];
  anchorBlock?: number;
  anchorBlocks?: number[];
  clipStart?: number;
  clipEnd?: number;
  o?: string;
  audioOwner?: string;
  act?: string;
  dlv?: string;
  delivery?: string;
  sfx?: string;
  sfxCue?: string;
  pause?: number;
  pauseAfterSec?: number;
  qh?: string;
  quoteHint?: string;
  t?: string;
  narrationText?: string;
  originalQuote?: string;
  commentaryNote?: string;
}

interface RawCall1Payload {
  title?: string;
  hookTitle?: string;
  ratingScore?: string;
  sb?: {
    sourceGenre?: string;
    premise?: string;
    storyArc?: string;
    ads?: RecapAdRange[];
    adRanges?: RecapAdRange[];
    verifiedFacts?: string[];
    pronounGuide?: string;
    visualNotes?: string[];
    ratingBreakdown?: RecapRatingCriterion[];
  };
  storyBible?: RawCall1Payload['sb'];
  aliases?: CharacterAlias[];
  characterAliases?: CharacterAlias[];
  beats?: RawCall1Beat[];
}

function normalizeOwner(o?: string): RecapBeat['audioOwner'] {
  const v = (o || '').toLowerCase().trim();
  if (v === 'd' || v === 'original_dialogue' || v === 'dialogue') return 'original_dialogue';
  if (v === 'a' || v === 'action_sound' || v === 'action') return 'action_sound';
  return 'narration';
}

function normalizeGenre(g?: string): RecapSourceGenre {
  const valid: RecapSourceGenre[] = [
    'movie_drama',
    'anime_donghua',
    'food_travel_vlog',
    'documentary_knowledge',
    'tech_product',
    'comedy_skit',
    'general',
  ];
  return valid.includes(g as RecapSourceGenre) ? (g as RecapSourceGenre) : 'general';
}

function normalizeStoryBible(raw?: RawCall1Payload['sb']): RecapStoryBible | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rawAds = Array.isArray(raw.ads) ? raw.ads : Array.isArray(raw.adRanges) ? raw.adRanges : [];
  const adRanges: RecapAdRange[] = rawAds
    .map((a) => ({
      start: Number(a?.start) || 0,
      end: Number(a?.end) || 0,
      ...(a?.brand ? { brand: String(a.brand).trim().slice(0, 80) } : {}),
      ...(a?.reason ? { reason: String(a.reason).trim().slice(0, 120) } : {}),
    }))
    .filter((a) => a.end > a.start + 1);

  const ratingBreakdown: RecapRatingCriterion[] = Array.isArray(raw.ratingBreakdown)
    ? raw.ratingBreakdown
        .filter((r) => r && typeof r.label === 'string' && typeof r.score === 'string')
        .map((r) => ({ label: r.label.trim().slice(0, 40), score: r.score.trim().slice(0, 20) }))
        .slice(0, 5)
    : [];

  return {
    sourceGenre: normalizeGenre(raw.sourceGenre),
    premise: String(raw.premise ?? '').trim().slice(0, 320),
    storyArc: String(raw.storyArc ?? '').trim().slice(0, 800),
    adRanges,
    verifiedFacts: Array.isArray(raw.verifiedFacts)
      ? raw.verifiedFacts.map((x) => String(x).trim().slice(0, 140)).filter(Boolean).slice(0, 16)
      : [],
    ...(raw.pronounGuide ? { pronounGuide: String(raw.pronounGuide).trim().slice(0, 220) } : {}),
    ...(Array.isArray(raw.visualNotes)
      ? { visualNotes: raw.visualNotes.map((x) => String(x).trim().slice(0, 140)).filter(Boolean).slice(0, 10) }
      : {}),
    ...(ratingBreakdown.length ? { ratingBreakdown } : {}),
  };
}

function normalizeRawBeats(rawBeats: RawCall1Beat[]): RecapBeat[] {
  const validActs = new Set<RecapBeatAct>(['hook', 'setup', 'rising', 'twist', 'climax', 'verdict']);
  const validDlv = new Set<RecapBeatDelivery>(['punchy', 'tense', 'warm', 'sarcastic', 'calm', 'normal']);
  const validSfx = new Set<RecapSfxCue>(['none', 'whoosh', 'slam', 'ding', 'pop']);

  return rawBeats
    .map((rb, idx): RecapBeat => {
      const owner = normalizeOwner(rb.o ?? rb.audioOwner);
      const text = String(rb.t ?? (owner === 'narration' ? rb.narrationText : rb.originalQuote) ?? '').trim();
      const act = validActs.has(rb.act as RecapBeatAct) ? (rb.act as RecapBeatAct) : undefined;
      const dlvRaw = rb.dlv ?? rb.delivery;
      const delivery = validDlv.has(dlvRaw as RecapBeatDelivery) ? (dlvRaw as RecapBeatDelivery) : undefined;
      const sfxRaw = rb.sfx ?? rb.sfxCue;
      const sfxCue = validSfx.has(sfxRaw as RecapSfxCue) ? (sfxRaw as RecapSfxCue) : undefined;

      let anchorBlock: number | undefined;
      let anchorBlocks: number[] | undefined;
      if (Array.isArray(rb.b)) {
        const nums = rb.b.map(Number).filter(Number.isFinite);
        if (nums.length === 1) anchorBlock = nums[0];
        else if (nums.length > 1) anchorBlocks = nums;
      } else if (Number.isFinite(Number(rb.b))) {
        anchorBlock = Number(rb.b);
      } else if (Array.isArray(rb.anchorBlocks) && rb.anchorBlocks.length) {
        anchorBlocks = rb.anchorBlocks.map(Number).filter(Number.isFinite);
      } else if (Number.isFinite(Number(rb.anchorBlock))) {
        anchorBlock = Number(rb.anchorBlock);
      }

      return {
        id: idx + 1,
        clipStart: Number.isFinite(Number(rb.clipStart)) ? Number(rb.clipStart) : -1,
        clipEnd: Number.isFinite(Number(rb.clipEnd)) ? Number(rb.clipEnd) : -1,
        ...(anchorBlock !== undefined ? { anchorBlock } : {}),
        ...(anchorBlocks ? { anchorBlocks } : {}),
        ...(rb.qh || rb.quoteHint ? { quoteHint: String(rb.qh ?? rb.quoteHint).trim().slice(0, 120) } : {}),
        audioOwner: owner,
        narrationText: owner === 'narration' ? text : '',
        ...(owner !== 'narration' && text ? { originalQuote: text } : {}),
        ...(rb.commentaryNote ? { commentaryNote: String(rb.commentaryNote).trim().slice(0, 220) } : {}),
        ...(act ? { act } : {}),
        ...(delivery ? { delivery } : {}),
        ...(Number.isFinite(Number(rb.pause ?? rb.pauseAfterSec)) ? { pauseAfterSec: Number(rb.pause ?? rb.pauseAfterSec) } : {}),
        ...(sfxCue ? { sfxCue } : {}),
        speed: 1.0,
      };
    })
    .filter((b) => b.narrationText.length > 0 || b.audioOwner !== 'narration');
}

function applyReflectionPatches(beats: RecapBeat[], rawPatchText: string): { beats: RecapBeat[]; fixedCount: number } {
  const parsed = extractJsonFromText<unknown>(rawPatchText);
  const arr: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { patches?: unknown[] }).patches)
      ? (parsed as { patches: unknown[] }).patches
      : [];

  let fixedCount = 0;
  const byId = new Map<number, RecapBeat>(beats.map((b) => [b.id, { ...b }]));

  for (const item of arr) {
    let id = -1;
    let nextText = '';
    if (Array.isArray(item) && item.length >= 2) {
      id = Number(item[0]);
      nextText = String(item[1] ?? '').trim();
    } else if (item && typeof item === 'object') {
      const obj = item as { id?: number; text?: string; t?: string; narrationText?: string };
      id = Number(obj.id);
      nextText = String(obj.text ?? obj.t ?? obj.narrationText ?? '').trim();
    }
    if (!Number.isFinite(id) || !nextText) continue;
    const target = byId.get(id);
    if (target && target.audioOwner === 'narration' && target.narrationText !== nextText) {
      target.narrationText = nextText;
      fixedCount++;
    }
  }

  return { beats: beats.map((b) => byId.get(b.id) ?? b), fixedCount };
}

/**
 * Gemini REST API caller synchronized with Studio Settings (Gemini 3.x family:
 * gemini-3.5-flash-lite default, gemini-3.8-flash deep context, 3.6-flash, 3.1-flash-lite).
 */
async function callGeminiRestApi(
  prompt: string,
  imagePaths: string[],
  opts: { temperature?: number; preferLite?: boolean; onProgress?: (pct: number, msg: string) => void; progressPct?: number; stepLabel?: string } = {},
): Promise<{ text: string; model: string; tokensUsed?: number }> {
  const settings = readTrendSettings();
  const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Chưa cấu hình Gemini API Key (vào Cài đặt hoặc chuyển sang chế độ Gemini Web 0-token).');
  }
  const configured = (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
  const candidates = opts.preferLite
    ? Array.from(new Set(['gemini-3.5-flash-lite', configured, 'gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash']))
    : Array.from(new Set([configured, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite']));

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  for (const img of imagePaths) {
    const b64 = readFileSync(img).toString('base64');
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: b64 } });
  }

  let lastErr = '';
  for (const model of candidates) {
    opts.onProgress?.(opts.progressPct ?? 35, `${opts.stepLabel || 'Đang gọi Gemini API'} (${model})…`);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: opts.temperature ?? 0.72,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      lastErr = `${model} HTTP ${res.status}: ${errText.slice(0, 220)}`;
      if ([404, 429, 500, 503].includes(res.status)) continue;
      throw new Error(lastErr);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { totalTokenCount?: number };
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n').trim() ?? '';
    if (text) {
      return { text, model, tokensUsed: json.usageMetadata?.totalTokenCount };
    }
    lastErr = `${model} trả về nội dung rỗng`;
  }
  throw new Error(lastErr || 'Không gọi được Gemini API.');
}

/**
 * Movie Recap Director v2 (Token-Optimized 2-Call + 0-Token Local Visual Matcher & Linter):
 * - Call #1: Read 100% compacted digest + 1 timestamped 4x4 contact sheet -> Story Bible + Master Narrative Script (anchorBlock only)
 * - Call #2 (Pro mode): Native Copyeditor Reflection (0 images, 0 transcript, patch-only!)
 * - Step 3 (0 token): Deterministic Local Visual Matcher & Linter -> multi-clip B-roll + word-exact dialogue + ad blocking
 */
export async function generateRecapScript(params: {
  itemId: string;
  engine: 'gemini_web' | 'gemini_api';
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{
  ok: boolean;
  project?: RecapProject;
  engine: string;
  model?: string;
  tokensUsed?: number;
  reflectionFixes?: number;
  elapsedMs: number;
  error?: string;
}> {
  const t0 = Date.now();
  const { fusion, project } = readRecap(params.itemId);
  if (!fusion || !project) {
    return {
      ok: false,
      engine: params.engine,
      elapsedMs: Date.now() - t0,
      error: 'Chưa trích xuất timeline phim — hãy bấm "1. Phân tích phim & cảnh (0 token)" trước.',
    };
  }

  const genMode: RecapGenerationMode = project.config.generationMode === 'fast' ? 'fast' : 'pro';
  const totalSteps = genMode === 'pro' ? 3 : 2;
  params.onProgress?.(6, `Bước 1/${totalSteps}: Nạp bản nén 100% nội dung & ảnh [MM:SS]…`);
  const call1Prompt = buildRecapCall1Prompt(project, fusion);
  const images = collectPrimaryContactSheet(params.itemId, fusion);

  try {
    let rawCall1 = '';
    let usedModel = params.engine === 'gemini_web' ? 'gemini-web' : '';
    let totalTokens = 0;

    if (params.engine === 'gemini_web') {
      params.onProgress?.(14, `Bước 1/${totalSteps}: Gemini Web (0 token) đang lập Story Bible & viết kịch bản…`);
      const res1 = await sendToGeminiWeb({
        prompt: call1Prompt,
        files: images,
        followUp: false,
        timeoutMs: 240_000,
        onProgress: (p, m) => params.onProgress?.(14 + Math.round(p * 0.44), m),
      });
      if (!res1.text?.trim()) {
        return { ok: false, engine: 'gemini_web', elapsedMs: Date.now() - t0, error: 'Gemini Web không trả về kịch bản.' };
      }
      rawCall1 = res1.text;
    } else {
      const api1 = await callGeminiRestApi(call1Prompt, images, {
        temperature: 0.75,
        progressPct: 22,
        stepLabel: `Bước 1/${totalSteps}: Đang lập Story Bible & viết kịch bản`,
        onProgress: params.onProgress,
      });
      rawCall1 = api1.text;
      usedModel = api1.model;
      totalTokens += api1.tokensUsed ?? 0;
    }

    const parsed = extractJsonFromText<RawCall1Payload>(rawCall1);
    if (!parsed || !Array.isArray(parsed.beats) || !parsed.beats.length) {
      return {
        ok: false,
        engine: params.engine,
        model: usedModel,
        tokensUsed: totalTokens || undefined,
        elapsedMs: Date.now() - t0,
        error: 'AI trả về định dạng JSON chưa hợp lệ (thiếu beats). Thử bấm tạo lại.',
      };
    }

    const storyBible = normalizeStoryBible(parsed.sb ?? parsed.storyBible);
    let draftBeats = normalizeRawBeats(parsed.beats);
    let reflectionFixes = 0;

    // Call #2: Native Vietnamese Copyeditor Reflection Pass (Pro mode only; 0 images, 0 raw transcript, patch-only!)
    if (genMode === 'pro' && draftBeats.filter((b) => b.audioOwner === 'narration').length >= 3) {
      try {
        const reflectPrompt = buildRecapReflectionPrompt(project, draftBeats, storyBible);
        if (params.engine === 'gemini_web') {
          params.onProgress?.(62, `Bước 2/${totalSteps}: Biên tập viên bản xứ đọc lại & chuốt mượt câu văn (0 token, cùng chat)…`);
          const res2 = await sendToGeminiWeb({
            prompt: reflectPrompt,
            followUp: true,
            timeoutMs: 150_000,
            onProgress: (p, m) => params.onProgress?.(62 + Math.round(p * 0.24), m),
          });
          if (res2.text?.trim()) {
            const patched = applyReflectionPatches(draftBeats, res2.text);
            draftBeats = patched.beats;
            reflectionFixes = patched.fixedCount;
          }
        } else {
          const api2 = await callGeminiRestApi(reflectPrompt, [], {
            temperature: 0.55,
            preferLite: true,
            progressPct: 68,
            stepLabel: `Bước 2/${totalSteps}: Biên tập viên bản xứ chuốt mượt câu văn`,
            onProgress: params.onProgress,
          });
          totalTokens += api2.tokensUsed ?? 0;
          const patched = applyReflectionPatches(draftBeats, api2.text);
          draftBeats = patched.beats;
          reflectionFixes = patched.fixedCount;
        }
      } catch {
        // Non-fatal: Call #1 draft is already complete and usable
      }
    }

    // Step 3 (0 token): Deterministic Local Visual Matcher & Linter
    params.onProgress?.(90, `Bước ${totalSteps}/${totalSteps}: Đang ghép Multi-Clip B-Roll, snap thoại gốc & chạy Linter (0 token)…`);
    const { beats: finalBeats, report } = resolveRecapBeatsAndLint({
      fusion,
      config: project.config,
      rawBeats: draftBeats,
      storyBible,
    });

    const aliases = Array.isArray(parsed.aliases)
      ? parsed.aliases
      : Array.isArray(parsed.characterAliases)
        ? parsed.characterAliases
        : project.characterAliases;

    const elapsedMs = Date.now() - t0;
    const saved = saveRecapProject(params.itemId, {
      title: parsed.title || project.translatedTitle || project.title,
      hookTitle: parsed.hookTitle?.trim() || project.hookTitle || project.translatedTitle,
      ratingScore: parsed.ratingScore ?? project.ratingScore,
      storyBible,
      characterAliases: aliases,
      beats: finalBeats,
      linterReport: report,
      lastGenStats: {
        engine: params.engine,
        model: usedModel || undefined,
        tokensUsed: totalTokens || undefined,
        mode: genMode,
        reflectionFixes,
        elapsedMs,
        generatedAt: new Date().toISOString(),
      },
    });

    params.onProgress?.(
      100,
      `Xong v2! ${saved.beats.length} đoạn (${report.multiClipBeatsCount} multi-clip · chuốt ${reflectionFixes} câu · né ${storyBible?.adRanges.length ?? 0} vùng QC)!`,
    );
    return {
      ok: true,
      project: saved,
      engine: params.engine,
      model: usedModel || undefined,
      tokensUsed: totalTokens || undefined,
      reflectionFixes,
      elapsedMs,
    };
  } catch (err) {
    return {
      ok: false,
      engine: params.engine,
      elapsedMs: Date.now() - t0,
      error: (err as Error).message,
    };
  }
}

/**
 * Standalone Copyeditor Re-Polish pass on an existing storyboard (ultra-cheap: ~1.5K tokens API or 0-token Gemini Web).
 */
export async function polishRecapScript(params: {
  itemId: string;
  engine: 'gemini_web' | 'gemini_api';
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{
  ok: boolean;
  project?: RecapProject;
  fixedCount: number;
  tokensUsed?: number;
  elapsedMs: number;
  error?: string;
}> {
  const t0 = Date.now();
  const { fusion, project } = readRecap(params.itemId);
  if (!fusion || !project || !project.beats.length) {
    return { ok: false, fixedCount: 0, elapsedMs: Date.now() - t0, error: 'Chưa có kịch bản để chuốt văn.' };
  }

  const prompt = buildRecapReflectionPrompt(project, project.beats, project.storyBible);
  try {
    let rawText = '';
    let tokensUsed: number | undefined;
    if (params.engine === 'gemini_web') {
      params.onProgress?.(18, 'Biên tập viên bản xứ đang đọc lại & chuốt mượt toàn bài (Gemini Web 0-token)…');
      const res = await sendToGeminiWeb({
        prompt,
        followUp: false,
        timeoutMs: 150_000,
        onProgress: (p, m) => params.onProgress?.(18 + Math.round(p * 0.7), m),
      });
      rawText = res.text;
    } else {
      const api = await callGeminiRestApi(prompt, [], {
        temperature: 0.55,
        preferLite: true,
        progressPct: 30,
        stepLabel: 'Biên tập viên bản xứ đang chuốt mượt toàn bài',
        onProgress: params.onProgress,
      });
      rawText = api.text;
      tokensUsed = api.tokensUsed;
    }

    const { beats: polished, fixedCount } = applyReflectionPatches(project.beats, rawText);
    const { beats: relinted, report } = resolveRecapBeatsAndLint({
      fusion,
      config: project.config,
      rawBeats: polished,
      storyBible: project.storyBible,
    });
    const saved = saveRecapProject(params.itemId, {
      beats: relinted,
      linterReport: report,
    });
    params.onProgress?.(100, `Đã chuốt mượt ${fixedCount} đoạn lời bình!`);
    return { ok: true, project: saved, fixedCount, tokensUsed, elapsedMs: Date.now() - t0 };
  } catch (err) {
    return { ok: false, fixedCount: 0, elapsedMs: Date.now() - t0, error: (err as Error).message };
  }
}
