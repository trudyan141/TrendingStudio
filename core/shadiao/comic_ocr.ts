import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { readTrendSettings } from '../trends/radar.js';
import type { ShadiaoGenre } from './types.js';

const ROOT = resolve('.');
const COMIC_OCR_PY = resolve(ROOT, 'core/shadiao/comic_ocr.py');

export interface ComicOcrPageResult {
  page: number;
  file: string;
  blocksCount?: number;
  text: string;
  error?: string;
}

export interface ComicOcrResult {
  ok: boolean;
  engine: 'apple_vision_0_token' | 'gemini_vision_fallback' | 'error';
  modelUsed?: string;
  pages: ComicOcrPageResult[];
  combinedText: string;
  /** Ready-to-compile distilled story lines for Tab 2 Paste/Comic mode */
  storyDigest: string;
  error?: string;
}

function getPythonBin(): string {
  const venvPy = resolve(ROOT, '.venv/bin/python3');
  return existsSync(venvPy) ? venvPy : 'python3';
}

function mimeForFile(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

async function runGeminiVisionComicOcr(imagePaths: string[], genre: ShadiaoGenre): Promise<ComicOcrResult> {
  const settings = readTrendSettings();
  const apiKey = (process.env.GEMINI_API_KEY || settings.geminiApiKey || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      engine: 'error',
      pages: [],
      combinedText: '',
      storyDigest: '',
      error: 'Apple Vision không khả dụng và chưa cấu hình GEMINI_API_KEY cho fallback Vision OCR.',
    };
  }
  // Rule 10: Always read active Gemini 3.x Vision model dynamically (default gemini-3.5-flash-lite)
  const model = (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const parts: Array<Record<string, unknown>> = [
    {
      text: `Đọc toàn bộ lời thoại & diễn biến hành động từ ${imagePaths.length} trang truyện tranh (thể loại ${genre}) theo đúng thứ tự trang. Xuất ra từng dòng ngắn gọn dạng "Tên/Người dẫn: Lời thoại hoặc hành động" bằng tiếng Việt tự nhiên để chuyển thể thành kịch bản Hoạt hình Gấu. Không thêm lời giải thích thừa.`,
    },
  ];
  for (const p of imagePaths.slice(0, 12)) {
    if (!existsSync(p)) continue;
    parts.push({
      inlineData: {
        mimeType: mimeForFile(p),
        data: readFileSync(p).toString('base64'),
      },
    });
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts }] }),
  });
  if (!resp.ok) {
    return {
      ok: false,
      engine: 'error',
      pages: [],
      combinedText: '',
      storyDigest: '',
      error: `Gemini Vision OCR HTTP ${resp.status}: ${(await resp.text()).slice(0, 220)}`,
    };
  }
  const data = (await resp.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('\n')
    .trim();

  return {
    ok: true,
    engine: 'gemini_vision_fallback',
    modelUsed: model,
    pages: imagePaths.map((p, idx) => ({ page: idx + 1, file: p.split('/').pop() || `page_${idx + 1}`, text: idx === 0 ? text : '' })),
    combinedText: text,
    storyDigest: text,
  };
}

/**
 * Extracts comic/manhua dialogue & story beats from 1..15 page images:
 *  - Priority 1 (0 Tokens!): macOS Native Apple Vision OCR (`VNRecognizeTextRequest`)
 *  - Priority 2 (Cross-platform / Vision Digest): Active Gemini 3.x Vision model (`gemini-3.5-flash-lite`)
 */
export async function extractComicPagesText(opts: {
  imagePaths?: string[];
  base64Pages?: Array<{ name: string; dataUrl: string }>;
  genre?: ShadiaoGenre;
  rtl?: boolean;
  preferVisionAi?: boolean;
}): Promise<ComicOcrResult> {
  const genre = opts.genre ?? 'xianxia';
  const resolvedPaths: string[] = [];

  if (opts.imagePaths && opts.imagePaths.length > 0) {
    for (const p of opts.imagePaths) {
      const abs = resolve(ROOT, p);
      if (existsSync(abs)) resolvedPaths.push(abs);
    }
  }

  if (opts.base64Pages && opts.base64Pages.length > 0) {
    const tmpDir = resolve(ROOT, 'workspace/.cache/comic_ocr', `batch_${Date.now()}`);
    mkdirSync(tmpDir, { recursive: true });
    for (let i = 0; i < Math.min(15, opts.base64Pages.length); i++) {
      const item = opts.base64Pages[i];
      const m = item.dataUrl.match(/^data:image\/(\w+);base64,(.+)$/);
      if (!m) continue;
      const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
      const outAbs = join(tmpDir, `page_${String(i + 1).padStart(2, '0')}.${ext}`);
      writeFileSync(outAbs, Buffer.from(m[2], 'base64'));
      resolvedPaths.push(outAbs);
    }
  }

  if (resolvedPaths.length === 0) {
    return {
      ok: false,
      engine: 'error',
      pages: [],
      combinedText: '',
      storyDigest: '',
      error: 'Chưa nhận được trang ảnh truyện tranh hợp lệ nào.',
    };
  }

  if (!opts.preferVisionAi && process.platform === 'darwin' && existsSync(COMIC_OCR_PY)) {
    const args = [COMIC_OCR_PY, '--images', ...resolvedPaths];
    if (opts.rtl) args.push('--rtl');
    const proc = spawnSync(getPythonBin(), args, { encoding: 'utf8', timeout: 120_000 });
    if (proc.status === 0 && proc.stdout.trim()) {
      try {
        const parsed = JSON.parse(proc.stdout.trim().split('\n').pop() || '{}') as {
          ok?: boolean;
          pages?: ComicOcrPageResult[];
          combinedText?: string;
        };
        if (parsed.ok && parsed.combinedText && parsed.combinedText.trim().length > 10) {
          return {
            ok: true,
            engine: 'apple_vision_0_token',
            pages: parsed.pages ?? [],
            combinedText: parsed.combinedText,
            storyDigest: parsed.combinedText,
          };
        }
      } catch {
        // Fall through to Gemini Vision fallback
      }
    }
  }

  return await runGeminiVisionComicOcr(resolvedPaths, genre);
}
