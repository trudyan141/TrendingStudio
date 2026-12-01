import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractJsonFromText, sendToGeminiWeb } from '../llm/gemini_web.js';
import { readTrendSettings } from '../trends/radar.js';
import { targetWordBudget } from './monetization.js';
import { readRecap, recapDirFor, saveRecapProject } from './recap_store.js';
import type { CharacterAlias, RecapBeat, RecapConfig, RecapProject, TimelineFusion } from './types.js';

const STYLE_INSTRUCTIONS: Record<RecapConfig['style'], { vi: string; en: string }> = {
  story_recap: {
    vi: 'Kể chuyện trực tiếp, kịch tính theo cấu trúc 3 hồi (Mở màn kéo tò mò -> Cao trào -> Twist/Kết), nhập vai người kể chuyện cuốn hút như kênh Mystery Recapped / Review Phim triệu view — KHÔNG bình luận lan man về cách quay dựng hay viết kịch bản.',
    en: 'Fast-paced, dramatic 3-act direct storytelling (shocking hook -> escalating conflict -> twist/payoff), Mystery Recapped style — immerse in the story without meta-commentary on editing or scriptwriting.',
  },
  review_critique: {
    vi: 'Vừa kể lại trải nghiệm/diễn biến chính một cách lôi cuốn vừa lồng ghép nhận xét sắc bén về SỰ VIỆC, TÂM LÝ NHÂN VẬT, GIÁ TRỊ THẬT/GIẢ và tính hợp lý ngay trong câu chuyện (chỉ chốt 1 câu đánh giá tổng kết + điểm ở cuối video như 8.4/10 — KHÔNG giải thích kiểu "kịch bản khéo léo", "ê-kíp dùng góc máy").',
    en: 'Insightful story recap & critique: recount key events while weaving sharp reactions on character choices, logic, real-world value, and payoffs (save overall verdict + rating like 8.2/10 for the closing beat — never dissect video editing, camera angles, or crew techniques).',
  },
  funny_roast: {
    vi: 'Bình luận hài hước, duyên dáng, cà khịa trực tiếp những tình huống vô lý, pha xử lý "đi vào lòng đất" hoặc sự tương phản dở khóc dở cười của nhân vật (không bình luận kỹ thuật quay dựng).',
    en: 'Witty, entertaining commentary with playful sarcasm poking fun directly at absurd plot logic and character decisions (never dissect filming/editing).',
  },
  deep_analysis: {
    vi: 'Phân tích sâu tâm lý nhân vật, động cơ ẩn giấu, nghịch lý cuộc sống và thông điệp đằng sau câu chuyện (tập trung 100% vào nội dung & con người, không bình luận kỹ thuật dựng video).',
    en: 'Deep-dive video essay analyzing character psychology, hidden motives, irony, and human stakes (focus on substance and people, never video production techniques).',
  },
};

function compressTranscriptForPrompt(fusion: TimelineFusion, maxChars = 14000): string {
  if (!fusion.segments.length) {
    return '(Video không có lời thoại rõ ràng — hãy dựa vào các ảnh Contact Sheet và mốc chuyển cảnh để miêu tả & bình luận.)';
  }
  const lines = fusion.segments.map((s) => `[${s.start.toFixed(1)}-${s.end.toFixed(1)}] ${s.text}`);
  const joined = lines.join('\n');
  if (joined.length <= maxChars) return joined;

  // Smart sampling across the full duration so long 60-120m videos keep complete 0%->100% story arc
  const targetLines = Math.min(lines.length, 220);
  const step = lines.length / targetLines;
  const sampled: string[] = [];
  let charCount = 0;
  for (let i = 0; i < targetLines; i++) {
    const line = lines[Math.min(lines.length - 1, Math.floor(i * step))];
    if (charCount + line.length + 1 > maxChars) break;
    sampled.push(line);
    charCount += line.length + 1;
  }
  return sampled.join('\n');
}

export function buildRecapDirectorPrompt(project: RecapProject, fusion: TimelineFusion): string {
  const cfg = project.config;
  const isEn = cfg.targetLang === 'en';
  const budget = targetWordBudget(cfg.targetDurationSec, cfg.targetLang, cfg.audioOwnership);
  const estBeats = Math.max(6, Math.min(85, Math.round(cfg.targetDurationSec / Math.min(5.5, Math.max(3.0, cfg.maxContinuousClipSec + 0.8)))));
  const styleDesc = isEn ? STYLE_INSTRUCTIONS[cfg.style].en : STYLE_INSTRUCTIONS[cfg.style].vi;
  const summaryRatio = 100 - cfg.commentaryRatio;
  const transcriptBlock = compressTranscriptForPrompt(fusion);
  const cutsPreview = fusion.sceneCuts.slice(0, 180).join(', ');
  const chaptersBlock = fusion.chapters
    .map((c) => `Ch${c.chapterId} [${c.start}s-${c.end}s] (${c.sceneCount} cuts, speech ${Math.round(c.speechRatio * 100)}%): ${c.transcriptPreview.slice(0, 140)}`)
    .join('\n');

  const aliasRule = cfg.aliasCharacters
    ? isEn
      ? `CHARACTER & TITLE ALIASING (ENABLED — COPYRIGHT SAFETY): Detect EVERY real person/character name, movie/show title, or franchise IP in the core story and invent consistent, fun, copyright-safe nicknames (e.g. "Big Mike", "Officer Sarah", "Old Pete"). List ALL mappings in "characterAliases" and NEVER use the original trademarked names in "hookTitle" or "beats[].narrationText". Do NOT alias skipped sponsor brand names.`
      : `ĐỔI / BỊA TÊN NHÂN VẬT TỰ ĐỘNG (ĐANG BẬT — TRÁNH BẢN QUYỀN IP): Tự phát hiện MỌI tên nhân vật gốc, tên phim gốc hoặc tên địa danh/thương hiệu IP trong câu chuyện chính rồi bịa ra biệt danh tiếng Việt gần gũi, dễ nhớ và nhất quán (VD: "Anh Hùng", "Tiểu Mỹ", "Lão Hắc", "Cô Ba"). Ghi đầy đủ bảng ánh xạ vào "characterAliases" và TUYỆT ĐỐI chỉ dùng tên đã bịa trong "hookTitle" và "beats[].narrationText" (không nhắc tên gốc; KHÔNG đưa tên nhãn hàng quảng cáo đã cắt bỏ vào bảng này).`
    : isEn
      ? `CHARACTER ALIASING: Disabled — you may keep original character names found in the transcript.`
      : `ĐỔI TÊN NHÂN VẬT: Đang tắt — có thể giữ nguyên tên nhân vật gốc trong transcript.`;

  const audioOwnerRule = cfg.audioOwnership
    ? isEn
      ? `AUDIO OWNERSHIP (ENABLED): Mix 78-85% "narration" beats with 15-22% punchy "original_dialogue" or "action_sound" beats (2-4s each) at dramatic climaxes/jokes so the video feels alive. For "original_dialogue" beats, put the translated subtitle of the actor's line in "originalQuote" and leave "narrationText" empty.`
      : `QUYỀN ÂM THANH (AUDIO OWNERSHIP — ĐANG BẬT): Xen kẽ 78-85% đoạn "narration" (giọng review bình luận) với 15-22% đoạn "original_dialogue" hoặc "action_sound" (mỗi đoạn 2-4 giây) tại các câu thoại đắt giá / pha hành động cao trào để video có hồn. Với đoạn "original_dialogue", ghi câu dịch phụ đề thoại gốc vào "originalQuote" và để trống "narrationText".`
    : isEn
      ? `AUDIO OWNERSHIP: Disabled — set audioOwner="narration" for all beats.`
      : `QUYỀN ÂM THANH: Đang tắt — đặt audioOwner="narration" cho toàn bộ các đoạn.`;

  const displayTitle = (project.translatedTitle || project.title || '').replace(/^Review:\s*/i, '').trim();

  return `You are a viral Storyteller, Film Critic & Video Recap Director for TrendingStudio.
TASK: Create a complete ${isEn ? 'English' : 'Vietnamese'} Movie Review / Recap visual-audio storyboard JSON from the attached contact sheet(s) and timestamped transcript below.

SOURCE METADATA:
- Source Title: ${project.sourceTitle || project.title}
- Translated Title (${isEn ? 'EN' : 'VI'}): ${displayTitle || project.sourceTitle || project.title}
- Source Duration: ${fusion.durationSec}s (${fusion.width}x${fusion.height}, detected lang: ${fusion.sourceLang})
- Scene Cut Timestamps (sec): [${cutsPreview}]

CHAPTER OVERVIEW:
${chaptersBlock || '(single chapter)'}

TIMESTAMPED TRANSCRIPT:
${transcriptBlock}

MANDATORY CREATIVE & DURATION RULES:
1. TARGET DURATION: ~${cfg.targetDurationSec} seconds total (~${estBeats} beats).
2. WORD BUDGET: Total narration words across all "narration" beats MUST be close to ${budget.words} words (±12%, ~${budget.wpm} WPM).
3. STYLE & BLEND RATIO:
   - Style: ${styleDesc}
   - Exact Blend: ${summaryRatio}% Plot/Event Summary / ${cfg.commentaryRatio}% Original Commentary & Reaction.
   ${cfg.commentaryRatio >= 50 ? '- Because Commentary >= 50%, weave sharp personal reactions on THE EVENTS, VALUE, PSYCHOLOGY, IRONY, or CHARACTER CHOICES into almost every beat (high Fair Use / YPP value) — NEVER comment on video editing, camera angles, or script structure!' : ''}
4. OPENING PREMISE & HOOK (0-5s — CRITICAL):
   - Viewers MUST immediately understand WHAT this video is about from Beat #1 + the opening title banner ("hookTitle").
   - Use the Translated Title's core premise/question directly to craft a sharp "hookTitle" (6-14 words, displayed as an on-screen title banner during 0-4.5s — if Translated Title is already punchy like "${displayTitle.slice(0, 90)}", preserve its full core hook/question!).
   - Beat #1 MUST open with the central premise/bet/conflict directly (who is doing what and why the stakes are crazy) — NEVER start with vague side facts, meta-talk ("Mở đầu bằng cú sốc..."), or "Xin chào các bạn" / "Welcome back".
5. NO META-VIDEO EXPLAINER FILLER (STRICTLY BANNED):
   - Tell the story / experience DIRECTLY as if the viewer is living through it.
   - STRICTLY FORBIDDEN to describe how the video was scripted, filmed, or edited! NEVER write phrases like: "kịch bản khéo léo lồng ghép", "chiêu giữ chân khán giả của ê-kíp", "biên tập viên nghiên cứu", "cách chèn tư liệu cũ / đồ họa", "khung hình flycam / cú lia máy / cảnh quay cận", "thủ pháp dựng phim", "bài giải ngố", "biến một vlog thành phim tài liệu", "nhịp dẫn trước khi vào quán".
6. AUTO-CUT SPONSORED ADS & PRODUCT PLACEMENTS (MANDATORY):
   - Detect any sponsored segment, brand integration, mid-roll product showcase (e.g., an unrelated car/EV/phone/app/VPN/game sponsor inside a travel, food, or movie video), or "like & subscribe / merch" promo in the transcript.
   - COMPLETELY SKIP and EXCLUDE those timestamp ranges from "beats[]" and "characterAliases[]"! Never include ad clips, never summarize ad features, and NEVER narrate lines like "đến phút thứ ba, mục đích quảng bá sản phẩm bắt đầu lộ diện". (Only keep product details if the entire video's main title/topic itself is reviewing that product.)
7. CLIP BOUNDARIES & MICRO-CUTS: Every beat's [clipStart, clipEnd] MUST be within [0, ${fusion.durationSec}], snapped near real scene cuts, and keep (clipEnd - clipStart) <= ${cfg.maxContinuousClipSec}s whenever possible (max ${(cfg.maxContinuousClipSec + 1.5).toFixed(1)}s) to stay Content-ID safe.
8. ${audioOwnerRule}
9. ${aliasRule}

RETURN STRICT JSON ONLY (no markdown prose outside the JSON block):
{
  "title": "Clean engaging episode title in ${isEn ? 'English' : 'Vietnamese'}",
  "hookTitle": "6-14 word punchy opening title banner clearly stating what the video is about",
  "ratingScore": "${cfg.style === 'review_critique' ? '8.5/10' : ''}",
  "characterAliases": [
    { "original": "Original Name", "alias": "Invented Alias", "role": "Brief role" }
  ],
  "beats": [
    {
      "id": 1,
      "clipStart": 12.4,
      "clipEnd": 16.0,
      "audioOwner": "narration",
      "narrationText": "Direct spoken narration/commentary about what is happening on screen...",
      "originalQuote": "",
      "commentaryNote": "Optional brief story beat tag (e.g. Hook / Twist / Payoff)"
    }
  ]
}`;
}

interface DirectorParsedPayload {
  title?: string;
  hookTitle?: string;
  ratingScore?: string;
  characterAliases?: CharacterAlias[];
  beats?: RecapBeat[];
}

function collectContactSheetPaths(itemId: string, fusion: TimelineFusion): string[] {
  const dir = recapDirFor(itemId);
  return fusion.contactSheets
    .slice(0, 2)
    .map((s) => join(dir, s.file))
    .filter((p) => existsSync(p));
}

async function generateViaGeminiRestApi(
  prompt: string,
  imagePaths: string[],
  onProgress?: (pct: number, msg: string) => void,
): Promise<{ text: string; model: string; tokensUsed?: number }> {
  const settings = readTrendSettings();
  const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Chưa cấu hình Gemini API Key (vào Cài đặt nguồn hoặc chuyển sang chế độ Gemini Web 0-token).');
  }
  const preferred = (settings.geminiVisionModel || 'gemini-2.5-flash').trim();
  const candidates = Array.from(new Set([preferred, 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash']));

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  for (const img of imagePaths) {
    const b64 = readFileSync(img).toString('base64');
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: b64 } });
  }

  let lastErr = '';
  for (const model of candidates) {
    onProgress?.(35, `Đang gọi Gemini API (${model}) viết kịch bản review…`);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.75,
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

  params.onProgress?.(10, 'Đang chuẩn bị timeline, ảnh contact sheet & luật review…');
  const prompt = buildRecapDirectorPrompt(project, fusion);
  const images = collectContactSheetPaths(params.itemId, fusion);

  try {
    let rawText = '';
    let usedModel = params.engine === 'gemini_web' ? 'gemini-web' : '';
    let tokensUsed: number | undefined;

    if (params.engine === 'gemini_web') {
      params.onProgress?.(25, `Đang gửi kịch bản + ${images.length} ảnh contact sheet sang Gemini Web (0 token)…`);
      const res = await sendToGeminiWeb({
        prompt,
        files: images,
        timeoutMs: 240_000,
        onProgress: (p, m) => params.onProgress?.(25 + Math.round(p * 0.55), m),
      });
      if (!res.text?.trim()) {
        return {
          ok: false,
          engine: 'gemini_web',
          elapsedMs: Date.now() - t0,
          error: 'Gemini Web không trả về kịch bản.',
        };
      }
      rawText = res.text;
    } else {
      const apiRes = await generateViaGeminiRestApi(prompt, images, params.onProgress);
      rawText = apiRes.text;
      usedModel = apiRes.model;
      tokensUsed = apiRes.tokensUsed;
    }

    params.onProgress?.(85, 'Đang kiểm tra & lưu bảng Storyboard Review…');
    const parsed = extractJsonFromText<DirectorParsedPayload>(rawText);
    if (!parsed || !Array.isArray(parsed.beats) || !parsed.beats.length) {
      return {
        ok: false,
        engine: params.engine,
        model: usedModel,
        tokensUsed,
        elapsedMs: Date.now() - t0,
        error: 'AI trả về định dạng JSON chưa hợp lệ (thiếu danh sách beats). Thử bấm tạo lại.',
      };
    }

    const saved = saveRecapProject(params.itemId, {
      title: parsed.title || project.translatedTitle || project.title,
      hookTitle: parsed.hookTitle?.trim() || project.hookTitle || project.translatedTitle,
      ratingScore: parsed.ratingScore ?? project.ratingScore,
      characterAliases: Array.isArray(parsed.characterAliases) ? parsed.characterAliases : project.characterAliases,
      beats: parsed.beats,
    });

    params.onProgress?.(100, `Đã tạo xong kịch bản ${saved.beats.length} đoạn (${saved.characterAliases.length} tên nhân vật đổi)!`);
    return {
      ok: true,
      project: saved,
      engine: params.engine,
      model: usedModel,
      tokensUsed,
      elapsedMs: Date.now() - t0,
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
