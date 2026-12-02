import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type BrowserContext, type Locator, type Page } from 'playwright-core';
import {
  ATTACHMENT_LOADING_SELECTORS,
  DOWNLOAD_IMAGE_BUTTON_SELECTORS,
  GEMINI_WEB_URL,
  LOGIN_REQUIRED_INDICATORS,
  PROMPT_INPUT_SELECTORS,
  RESPONSE_CONTAINER_SELECTORS,
  RESPONSE_DONE_ACTION_SELECTORS,
  SEND_BUTTON_SELECTORS,
  STOP_BUTTON_SELECTORS,
  UPLOAD_LOCAL_MENU_SELECTORS,
  UPLOAD_TRIGGER_SELECTORS,
} from './gemini_web_selectors.js';
import type { GeminiWebSendOptions, GeminiWebSendResult, GeminiWebStatus } from './types.js';

const ROOT = resolve('.');
export const GEMINI_PROFILE_DIR = resolve(ROOT, 'workspace/.browser_profiles/gemini-web');
const META_PATH = join(GEMINI_PROFILE_DIR, '.studio_meta.json');

interface ProfileMeta {
  loggedIn?: boolean;
  lastVerifiedAt?: string;
}

let activeContext: BrowserContext | null = null;
let activePage: Page | null = null;
let isBusy = false;
let queueTail: Promise<void> = Promise.resolve();

function readMeta(): ProfileMeta {
  if (!existsSync(META_PATH)) return {};
  try {
    return JSON.parse(readFileSync(META_PATH, 'utf8')) as ProfileMeta;
  } catch {
    return {};
  }
}

function writeMeta(patch: ProfileMeta) {
  mkdirSync(GEMINI_PROFILE_DIR, { recursive: true });
  const next = { ...readMeta(), ...patch };
  writeFileSync(META_PATH, JSON.stringify(next, null, 2));
}

function withQueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = queueTail.then(async () => {
    isBusy = true;
    try {
      return await fn();
    } finally {
      isBusy = false;
    }
  });
  queueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function getSharedBrowserContext(): Promise<BrowserContext> {
  return ensureContext();
}

async function ensureContext(): Promise<BrowserContext> {
  if (activeContext) {
    try {
      // Touch pages() to verify context is still alive
      activeContext.pages();
      return activeContext;
    } catch {
      activeContext = null;
      activePage = null;
    }
  }

  mkdirSync(GEMINI_PROFILE_DIR, { recursive: true });

  const launchArgs = [
    '--disable-blink-features=AutomationControlled',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--no-first-run',
    '--no-default-browser-check',
  ];

  // Prefer system Chrome so Google does not flag bundled Chromium during sign-in
  try {
    activeContext = await chromium.launchPersistentContext(GEMINI_PROFILE_DIR, {
      channel: 'chrome',
      headless: false,
      viewport: null,
      args: launchArgs,
    });
  } catch {
    activeContext = await chromium.launchPersistentContext(GEMINI_PROFILE_DIR, {
      headless: false,
      viewport: null,
      args: launchArgs,
    });
  }

  activeContext.on('close', () => {
    activeContext = null;
    activePage = null;
  });

  return activeContext;
}

async function ensureGeminiPage(bringToFront = false): Promise<Page> {
  const ctx = await ensureContext();
  if (activePage && !activePage.isClosed()) {
    if (bringToFront) await activePage.bringToFront().catch(() => {});
    return activePage;
  }

  const existing = ctx.pages().find((p) => !p.isClosed() && p.url().includes('gemini.google.com'));
  if (existing) {
    activePage = existing;
  } else {
    const firstOpen = ctx.pages().find((p) => !p.isClosed());
    activePage = firstOpen ?? (await ctx.newPage());
  }

  if (bringToFront) await activePage.bringToFront().catch(() => {});
  return activePage;
}

async function findFirstVisible(page: Page, selectors: string[], timeoutMs = 4000): Promise<Locator | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const sel of selectors) {
      const loc = page.locator(sel).last();
      try {
        if (await loc.isVisible({ timeout: 120 })) return loc;
      } catch {
        // try next selector
      }
    }
    await page.waitForTimeout(200);
  }
  return null;
}

async function detectAuthOrCaptcha(page: Page): Promise<'ok' | 'login' | 'captcha'> {
  const url = page.url();
  if (url.includes('accounts.google.com')) return 'login';
  if (url.includes('/sorry/') || url.includes('recaptcha')) return 'captcha';

  // If the prompt box is visible, we are logged in and ready
  const input = await findFirstVisible(page, PROMPT_INPUT_SELECTORS, 1500);
  if (input) {
    // Still double-check there is no prominent Sign-In button gating the page
    for (const sel of LOGIN_REQUIRED_INDICATORS) {
      try {
        const visible = await page.locator(sel).first().isVisible({ timeout: 120 });
        if (visible) return 'login';
      } catch {
        // ignore
      }
    }
    return 'ok';
  }

  for (const sel of LOGIN_REQUIRED_INDICATORS) {
    try {
      if (await page.locator(sel).first().isVisible({ timeout: 150 })) return 'login';
    } catch {
      // ignore
    }
  }
  return 'login';
}

export function getGeminiWebStatus(): GeminiWebStatus {
  const profileExists = existsSync(join(GEMINI_PROFILE_DIR, 'Default')) || existsSync(META_PATH);
  const meta = readMeta();
  const browserOpen = Boolean(activeContext && activePage && !activePage.isClosed());
  const loggedIn = Boolean(meta.loggedIn);
  return {
    profileExists,
    browserOpen,
    loggedIn,
    busy: isBusy,
    lastVerifiedAt: meta.lastVerifiedAt ?? null,
    profileDir: 'workspace/.browser_profiles/gemini-web',
    note: loggedIn
      ? 'Đã đăng nhập sẵn Gemini Web (giữ phiên vĩnh viễn trong Chrome profile riêng).'
      : 'Chưa đăng nhập Gemini Web — bấm "🔑 Mở Chrome đăng nhập Gemini Web" để đăng nhập 1 lần.',
  };
}

export async function openGeminiWebLogin(): Promise<GeminiWebStatus> {
  const page = await ensureGeminiPage(true);
  await page.goto(GEMINI_WEB_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.waitForTimeout(1500);
  const auth = await detectAuthOrCaptcha(page);
  if (auth === 'ok') {
    writeMeta({ loggedIn: true, lastVerifiedAt: new Date().toISOString() });
  }
  return getGeminiWebStatus();
}

export async function verifyGeminiWebLogin(): Promise<GeminiWebStatus> {
  const page = await ensureGeminiPage(false);
  if (!page.url().includes('gemini.google.com')) {
    await page.goto(GEMINI_WEB_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForTimeout(1500);
  }
  const auth = await detectAuthOrCaptcha(page);
  writeMeta({
    loggedIn: auth === 'ok',
    lastVerifiedAt: new Date().toISOString(),
  });
  return getGeminiWebStatus();
}

async function waitForAttachmentsReady(page: Page, expectedCount: number, timeoutMs = 25_000): Promise<void> {
  if (expectedCount <= 0) return;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const state = await page.evaluate(
      ({ loadingSelectors }) => {
        const bodyText = document.body?.innerText || '';
        const uploadingText = /Uploading image|Loading image|Đang tải ảnh|Đang tải tệp/i.test(bodyText);
        const spinnerVisible = loadingSelectors.some((sel) => {
          const el = document.querySelector(sel) as HTMLElement | null;
          return Boolean(el && el.offsetParent !== null);
        });
        const previews = document.querySelectorAll(
          'uploader-file-preview, .file-preview-chip, .file-preview-container, img[data-test-id="image-preview"], img[data-test-id="uploaded-img"]',
        ).length;
        return { uploading: uploadingText || spinnerVisible, previews };
      },
      { loadingSelectors: ATTACHMENT_LOADING_SELECTORS },
    );
    if (!state.uploading && state.previews >= expectedCount) {
      await page.waitForTimeout(450);
      return;
    }
    await page.waitForTimeout(350);
  }
  await page.waitForTimeout(1000);
}

/**
 * Reliably populates Gemini Web's Quill rich-textarea and verifies the prompt text actually stuck
 * before Send is clicked (prevents sending attachments with an empty prompt).
 */
async function fillGeminiPromptBox(page: Page, input: Locator, text: string): Promise<void> {
  const clean = text.trim();
  if (!clean) throw new Error('Prompt trống — không thể gửi lên Gemini Web.');

  await input.click();
  await page.waitForTimeout(150);

  // Pass 1: selectAll + insertText preserves Quill's <p> paragraph wrapper
  await page.evaluate(
    ({ promptText, selectors }) => {
      let el: HTMLElement | null = null;
      for (const sel of selectors) {
        const found = document.querySelector(sel) as HTMLElement | null;
        if (found && found.offsetParent !== null) {
          el = found;
          break;
        }
      }
      if (!el) return;
      el.focus();
      document.execCommand('selectAll', false);
      const inserted = document.execCommand('insertText', false, promptText);
      if (!inserted || !(el.innerText || '').trim()) {
        el.textContent = promptText;
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: promptText }));
    },
    { promptText: clean, selectors: PROMPT_INPUT_SELECTORS },
  );
  await page.waitForTimeout(250);

  const checkHasText = async (): Promise<boolean> => {
    const current = await page.evaluate((selectors) => {
      for (const sel of selectors) {
        const el = document.querySelector(sel) as HTMLElement | null;
        if (el && el.offsetParent !== null) {
          if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
            return el.value.trim();
          }
          return (el.innerText || el.textContent || '').trim();
        }
      }
      return '';
    }, PROMPT_INPUT_SELECTORS);
    return current.length >= Math.min(8, clean.length);
  };

  if (await checkHasText()) return;

  // Pass 2: Playwright keyboard.insertText fallback (triggers native browser input events)
  await input.click();
  await page.keyboard.press('Meta+A').catch(() => {});
  await page.keyboard.press('Control+A').catch(() => {});
  await page.keyboard.insertText(clean);
  await page.waitForTimeout(300);

  if (!(await checkHasText())) {
    throw new Error('Không thể nhập nội dung prompt vào ô chat Gemini Web (Quill editor từ chối input).');
  }
}

async function attachFilesToGemini(page: Page, files: string[]): Promise<void> {
  const existing = files.map((f) => resolve(f)).filter((f) => existsSync(f));
  if (!existing.length) return;

  // Try direct hidden <input type="file"> first if already mounted
  const directInput = page.locator('input[type="file"]').first();
  if ((await directInput.count()) > 0) {
    try {
      await directInput.setInputFiles(existing);
      await waitForAttachmentsReady(page, existing.length);
      return;
    } catch {
      // fall through to clicking upload button
    }
  }

  const trigger = await findFirstVisible(page, UPLOAD_TRIGGER_SELECTORS, 5000);
  if (!trigger) {
    throw new Error('Không tìm thấy nút đính kèm ảnh/tệp trên Gemini Web.');
  }

  // Some versions open a file chooser directly; others open a menu with "Upload files"
  const chooserPromise = page.waitForEvent('filechooser', { timeout: 2500 }).catch(() => null);
  await trigger.click();
  let chooser = await chooserPromise;

  if (!chooser) {
    const menuBtn = await findFirstVisible(page, UPLOAD_LOCAL_MENU_SELECTORS, 3000);
    if (menuBtn) {
      const chooser2 = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
      await menuBtn.click();
      chooser = await chooser2;
    }
  }

  if (chooser) {
    await chooser.setFiles(existing);
    await waitForAttachmentsReady(page, existing.length);
    return;
  }

  const fallbackInput = page.locator('input[type="file"]').first();
  if ((await fallbackInput.count()) > 0) {
    await fallbackInput.setInputFiles(existing);
    await waitForAttachmentsReady(page, existing.length);
    return;
  }

  throw new Error('Không thể đính kèm tệp lên Gemini Web (không mở được file chooser).');
}

async function readResponseSnapshot(page: Page): Promise<{ count: number; lastText: string; hasActions: boolean }> {
  return page.evaluate(
    ({ selectors, actionSelectors }) => {
      // Count top-level model-response turns so Thinking sub-blocks don't inflate count
      const turns = Array.from(document.querySelectorAll('model-response'));
      if (turns.length > 0) {
        const lastTurn = turns[turns.length - 1] as HTMLElement;
        // Prefer main answer container (skip collapsible model-thoughts)
        const answerEl =
          (lastTurn.querySelector('message-content .markdown') as HTMLElement | null) ||
          (lastTurn.querySelector('message-content') as HTMLElement | null) ||
          (lastTurn.querySelector('.response-content .markdown') as HTMLElement | null) ||
          lastTurn;
        const text = (answerEl.innerText || answerEl.textContent || '').trim();
        const hasActions = actionSelectors.some((sel) => {
          const scope = sel.startsWith('model-response ') ? sel.replace(/^model-response\s+/, '') : sel;
          const el = lastTurn.querySelector(scope) as HTMLElement | null;
          return Boolean(el && el.offsetParent !== null);
        });
        return { count: turns.length, lastText: text, hasActions };
      }

      for (const sel of selectors) {
        const nodes = Array.from(document.querySelectorAll(sel));
        if (nodes.length > 0) {
          const last = nodes[nodes.length - 1] as HTMLElement;
          const text = (last.innerText || last.textContent || '').trim();
          return { count: nodes.length, lastText: text, hasActions: false };
        }
      }
      return { count: 0, lastText: '', hasActions: false };
    },
    { selectors: RESPONSE_CONTAINER_SELECTORS, actionSelectors: RESPONSE_DONE_ACTION_SELECTORS },
  );
}

function hasCompleteJsonPayload(text: string): boolean {
  if (!text || text.length < 12) return false;
  try {
    extractJsonFromText(text);
    return true;
  } catch {
    return false;
  }
}

async function isStillGenerating(page: Page): Promise<boolean> {
  for (const sel of STOP_BUTTON_SELECTORS) {
    try {
      if (await page.locator(sel).first().isVisible({ timeout: 80 })) return true;
    } catch {
      // ignore
    }
  }
  return false;
}

export async function sendToGeminiWeb(opts: GeminiWebSendOptions): Promise<GeminiWebSendResult> {
  return withQueue(async () => {
    const startedAt = Date.now();
    const timeoutMs = opts.timeoutMs ?? 240_000;
    opts.onProgress?.(6, 'Đang kết nối phiên Chrome Gemini Web…');

    const page = await ensureGeminiPage(Boolean(opts.bringToFront));

    if (!opts.followUp || !page.url().includes('gemini.google.com')) {
      opts.onProgress?.(12, 'Đang mở cuộc trò chuyện mới trên Gemini Web…');
      await page.goto(GEMINI_WEB_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForTimeout(1500);
    }

    const auth = await detectAuthOrCaptcha(page);
    if (auth === 'captcha') {
      await page.bringToFront().catch(() => {});
      throw new Error('Gemini Web đang yêu cầu xác minh (CAPTCHA). Hãy hoàn thành trên cửa sổ Chrome rồi thử lại.');
    }
    if (auth === 'login') {
      writeMeta({ loggedIn: false, lastVerifiedAt: new Date().toISOString() });
      await page.bringToFront().catch(() => {});
      throw new Error('Chưa đăng nhập Gemini Web. Hãy đăng nhập trên cửa sổ Chrome vừa mở (hoặc trong Cài đặt) rồi thử lại.');
    }

    writeMeta({ loggedIn: true, lastVerifiedAt: new Date().toISOString() });

    const before = await readResponseSnapshot(page);

    if (opts.files && opts.files.length > 0) {
      opts.onProgress?.(20, `Đang đính kèm ${opts.files.length} tệp/ảnh lên Gemini Web…`);
      await attachFilesToGemini(page, opts.files);
    }

    const input = await findFirstVisible(page, PROMPT_INPUT_SELECTORS, 10_000);
    if (!input) {
      throw new Error('Không tìm thấy ô nhập prompt trên Gemini Web (có thể Google vừa đổi DOM).');
    }

    opts.onProgress?.(28, 'Đang nhập prompt vào Gemini Web…');
    await fillGeminiPromptBox(page, input, opts.prompt);
    await page.waitForTimeout(400);

    opts.onProgress?.(34, 'Đang gửi prompt sang Gemini Web…');
    const sendBtn = await findFirstVisible(page, SEND_BUTTON_SELECTORS, 4000);
    if (sendBtn) {
      await sendBtn.click();
    } else {
      await page.keyboard.press('Enter');
    }

    // Wait for streaming response to appear and settle
    const deadline = Date.now() + timeoutMs;
    let lastSeenText = '';
    let stableSince = 0;
    let sawNewTurn = false;
    let lastPct = 38;

    while (Date.now() < deadline) {
      await page.waitForTimeout(700);
      const snap = await readResponseSnapshot(page);
      const generating = await isStillGenerating(page);

      const hasNew =
        snap.count > before.count ||
        (snap.count === before.count && snap.lastText.length > 0 && snap.lastText !== before.lastText);

      if (hasNew) sawNewTurn = true;

      if (sawNewTurn) {
        if (snap.lastText !== lastSeenText) {
          lastSeenText = snap.lastText;
          stableSince = Date.now();
          lastPct = Math.min(88, lastPct + 3);
          opts.onProgress?.(lastPct, `Gemini Web đang trả lời (${lastSeenText.length.toLocaleString()} ký tự)…`);
        } else if (lastSeenText.length > 0) {
          const idleMs = Date.now() - stableSince;
          const doneNormal = !generating && idleMs >= (snap.hasActions ? 1200 : 2200);
          // Safety net: if stop-button selector false-positives after Chrome already finished streaming
          const doneJsonFallback = idleMs >= 5000 && hasCompleteJsonPayload(lastSeenText);
          const doneIdleFallback = idleMs >= 12_000 && (snap.hasActions || lastSeenText.length >= 40);
          if (doneNormal || doneJsonFallback || doneIdleFallback) {
            opts.onProgress?.(92, 'Gemini Web đã trả lời xong — đang trích xuất kết quả…');
            return {
              text: lastSeenText,
              elapsedMs: Date.now() - startedAt,
              url: page.url(),
            };
          }
        }
      }
    }

    if (lastSeenText.length > 0) {
      return {
        text: lastSeenText,
        elapsedMs: Date.now() - startedAt,
        url: page.url(),
      };
    }
    throw new Error(`Hết thời gian chờ Gemini Web trả lời (${Math.round(timeoutMs / 1000)}s).`);
  });
}

export async function testGeminiWebConnection(): Promise<{ ok: boolean; reply?: string; elapsedMs?: number; error?: string }> {
  try {
    const res = await sendToGeminiWeb({
      prompt: 'Reply with ONLY this exact JSON and nothing else: {"ok":true,"source":"gemini_web"}',
      timeoutMs: 45_000,
    });
    const parsed = extractJsonFromText<{ ok?: boolean }>(res.text);
    return {
      ok: Boolean(parsed?.ok ?? res.text.includes('gemini_web')),
      reply: res.text.slice(0, 200),
      elapsedMs: res.elapsedMs,
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

/**
 * Robustly extracts a JSON object or array from Gemini Web markdown/prose output.
 */
export function extractJsonFromText<T = unknown>(raw: string): T {
  const trimmed = raw.trim();

  // 1. Prefer fenced ```json ... ``` blocks (take the largest valid JSON block)
  const fenceRe = /```(?:json)?\s*([\s\S]*?)```/gi;
  const candidates: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(trimmed)) !== null) {
    if (m[1]?.trim()) candidates.push(m[1].trim());
  }
  candidates.sort((a, b) => b.length - a.length);
  for (const c of candidates) {
    try {
      return JSON.parse(c) as T;
    } catch {
      // try next
    }
  }

  // 2. Direct parse
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // fall through
  }

  // 3. Extract outermost {...} or [...]
  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');
  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');

  const spans: Array<[number, number]> = [];
  if (firstObj !== -1 && lastObj > firstObj) spans.push([firstObj, lastObj + 1]);
  if (firstArr !== -1 && lastArr > firstArr) spans.push([firstArr, lastArr + 1]);
  spans.sort((a, b) => a[0] - b[0]);

  for (const [s, e] of spans) {
    try {
      return JSON.parse(trimmed.slice(s, e)) as T;
    } catch {
      // try next
    }
  }

  throw new Error(`Không trích xuất được JSON hợp lệ từ phản hồi Gemini Web. Đoạn đầu: ${trimmed.slice(0, 240)}`);
}

/**
 * Extracts a JavaScript/ESM code block from Gemini Web output (for worlds/*.js).
 */
export function extractJsCodeFromText(raw: string): string {
  const fenceRe = /```(?:javascript|js|mjs)?\s*([\s\S]*?)```/gi;
  const blocks: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(raw)) !== null) {
    if (m[1]?.trim()) blocks.push(m[1].trim());
  }
  blocks.sort((a, b) => b.length - a.length);
  if (blocks.length > 0 && blocks[0].includes('createWorld')) return blocks[0];
  if (raw.includes('export function createWorld')) return raw.trim();
  throw new Error('Không tìm thấy code block `export function createWorld` trong phản hồi Gemini Web.');
}

async function tryDownloadFullSizeImage(page: Page, prevTurns: number, outputPath: string): Promise<boolean> {
  try {
    const lastTurn = page.locator('model-response').nth(prevTurns);
    if ((await lastTurn.count()) === 0) return false;
    // Hover generated image container in case download button appears on hover
    const imgLoc = lastTurn.locator('img').first();
    if ((await imgLoc.count()) > 0) {
      await imgLoc.hover().catch(() => {});
      await page.waitForTimeout(350);
    }

    for (const sel of DOWNLOAD_IMAGE_BUTTON_SELECTORS) {
      const btn = lastTurn.locator(sel.replace(/^model-response\s+/, '')).last();
      if ((await btn.count()) > 0 && (await btn.isVisible({ timeout: 250 }).catch(() => false))) {
        const dlPromise = page.waitForEvent('download', { timeout: 9000 }).catch(() => null);
        await btn.click({ force: true }).catch(() => {});
        const dl = await dlPromise;
        if (dl) {
          const dlPath = await dl.path();
          if (dlPath && existsSync(dlPath)) {
            mkdirSync(resolve(outputPath, '..'), { recursive: true });
            copyFileSync(dlPath, outputPath);
            return true;
          }
        }
      }
    }
  } catch {
    // fallback to inline base64 image
  }
  return false;
}

/**
 * Generates or edits an image via the logged-in Gemini Web session (Nano Banana 2, $0 / 0 AGY tokens).
 * Uploads one or more reference images (e.g. merged clip storyboard grid + hero frame), verifies the
 * prompt text is populated in Quill before sending, attempts full-size download (2K+), and falls back
 * to the rendered <img> payload.
 */
export async function generateImageViaGeminiWeb(opts: {
  prompt: string;
  referenceImagePath?: string;
  referenceImagePaths?: string[];
  outputPath: string;
  timeoutMs?: number;
  bringToFront?: boolean;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{ outputPath: string; durationMs: number; fullSizeDownloaded?: boolean }> {
  return withQueue(async () => {
    const startedAt = Date.now();
    const timeoutMs = opts.timeoutMs ?? 150_000;
    opts.onProgress?.(8, 'Đang kết nối phiên Chrome Gemini Web (Nano Banana 2 · $0)…');

    const page = await ensureGeminiPage(Boolean(opts.bringToFront));
    await page.goto(GEMINI_WEB_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForTimeout(1500);

    const auth = await detectAuthOrCaptcha(page);
    if (auth === 'captcha') {
      await page.bringToFront().catch(() => {});
      throw new Error('Gemini Web đang yêu cầu xác minh (CAPTCHA). Hãy hoàn thành trên cửa sổ Chrome rồi thử lại.');
    }
    if (auth === 'login') {
      writeMeta({ loggedIn: false, lastVerifiedAt: new Date().toISOString() });
      await page.bringToFront().catch(() => {});
      throw new Error('Chưa đăng nhập Gemini Web. Hãy mở Cài đặt → Kết nối Gemini Web rồi thử lại.');
    }
    writeMeta({ loggedIn: true, lastVerifiedAt: new Date().toISOString() });

    const beforeTurns = await page.locator('model-response').count();

    const refs = Array.from(
      new Set(
        [
          ...(opts.referenceImagePaths ?? []),
          ...(opts.referenceImagePath ? [opts.referenceImagePath] : []),
        ]
          .map((p) => resolve(p))
          .filter((p) => existsSync(p)),
      ),
    );

    if (refs.length > 0) {
      opts.onProgress?.(20, `Đang đính kèm ${refs.length} ảnh tham chiếu clip…`);
      await attachFilesToGemini(page, refs);
    }

    const input = await findFirstVisible(page, PROMPT_INPUT_SELECTORS, 10_000);
    if (!input) {
      throw new Error('Không tìm thấy ô nhập prompt trên Gemini Web.');
    }
    opts.onProgress?.(32, 'Đang nhập đầy đủ prompt tạo ảnh vào Gemini Web…');
    await fillGeminiPromptBox(page, input, opts.prompt);
    await page.waitForTimeout(450);

    const sendBtn = await findFirstVisible(page, SEND_BUTTON_SELECTORS, 3000);
    if (sendBtn) {
      await sendBtn.click();
    } else {
      await page.keyboard.press('Enter');
    }

    opts.onProgress?.(45, 'Nano Banana 2 đang dựng ảnh trên Gemini Web…');

    let extractedBase64: string | null = null;
    let textReplyFallback = '';
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      await page.waitForTimeout(1600);
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(88, 45 + Math.round((elapsed / Math.max(25_000, timeoutMs * 0.6)) * 43));
      opts.onProgress?.(pct, `Nano Banana 2 đang tạo ảnh… (${Math.round(elapsed / 1000)}s)`);

      const imgData = await page.evaluate(async (prevCount) => {
        const turns = Array.from(document.querySelectorAll('model-response'));
        if (turns.length <= prevCount) return null;
        const last = turns[turns.length - 1];
        const imgs = Array.from(last.querySelectorAll('img')) as HTMLImageElement[];
        const big = imgs.filter(
          (im) =>
            im.complete &&
            im.naturalWidth >= 420 &&
            im.naturalHeight >= 300 &&
            !/googleusercontent\.com\/a\//i.test(im.src),
        );
        if (!big.length) return null;
        big.sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight);
        const target = big[0];
        try {
          const resp = await fetch(target.src, { credentials: 'include' });
          if (resp.ok) {
            const blob = await resp.blob();
            const dataUrl: string = await new Promise((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ''));
              r.onerror = () => reject(new Error('FileReader failed'));
              r.readAsDataURL(blob);
            });
            if (dataUrl.startsWith('data:image/')) return dataUrl;
          }
        } catch {
          // fallback to canvas drawImage
        }
        try {
          const c = document.createElement('canvas');
          c.width = target.naturalWidth;
          c.height = target.naturalHeight;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(target, 0, 0);
            return c.toDataURL('image/jpeg', 0.95);
          }
        } catch {
          // ignore tainted canvas
        }
        return null;
      }, beforeTurns);

      if (imgData && imgData.startsWith('data:image/')) {
        extractedBase64 = imgData;
        break;
      }

      const generating = await isStillGenerating(page);
      const snap = await readResponseSnapshot(page);
      if (!generating && snap.count > beforeTurns && snap.hasActions && snap.lastText.length > 20) {
        textReplyFallback = snap.lastText;
        await page.waitForTimeout(1200);
        break;
      }
    }

    if (!extractedBase64) {
      const hint = textReplyFallback ? ` Phản hồi từ Gemini: "${textReplyFallback.slice(0, 180)}"` : '';
      throw new Error(
        `Gemini Web không trả về ảnh (có thể đã hết lượt tạo ảnh hôm nay hoặc cần chọn công cụ Tạo hình ảnh trên giao diện Gemini Web).${hint}`,
      );
    }

    opts.onProgress?.(92, 'Đang tải bản ảnh độ phân giải cao từ Gemini Web…');
    const fullSizeDownloaded = await tryDownloadFullSizeImage(page, beforeTurns, opts.outputPath);
    if (!fullSizeDownloaded) {
      const commaIdx = extractedBase64.indexOf(',');
      const rawBuf = Buffer.from(extractedBase64.slice(commaIdx + 1), 'base64');
      mkdirSync(resolve(opts.outputPath, '..'), { recursive: true });
      writeFileSync(opts.outputPath, rawBuf);
    }

    opts.onProgress?.(100, fullSizeDownloaded ? 'Đã tải ảnh Full-Size từ Gemini Web!' : 'Đã nhận ảnh Nano Banana 2 từ Gemini Web!');
    return { outputPath: opts.outputPath, durationMs: Date.now() - startedAt, fullSizeDownloaded };
  });
}
