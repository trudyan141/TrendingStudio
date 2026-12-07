import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type BrowserContext, type Locator, type Page } from 'playwright-core';
import {
  ATTACHMENT_LOADING_SELECTORS,
  CREATE_IMAGE_TOOL_SELECTORS,
  DOWNLOAD_IMAGE_BUTTON_SELECTORS,
  GEMINI_WEB_URL,
  LOGIN_REQUIRED_INDICATORS,
  PROMPT_INPUT_SELECTORS,
  RESPONSE_CONTAINER_SELECTORS,
  RESPONSE_DONE_ACTION_SELECTORS,
  SEND_BUTTON_SELECTORS,
  STOP_BUTTON_SELECTORS,
  TOOLS_BUTTON_SELECTORS,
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

const trackedPages = new WeakSet<Page>();

function isClosedTargetError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /target page, context or browser has been closed|targetclosederror|browser has been closed|page has been closed|session closed/i.test(
    msg,
  );
}

function resetGeminiBrowserRefs(): void {
  activePage = null;
  activeContext = null;
}

export async function closeGeminiWebSession(): Promise<void> {
  const ctx = activeContext;
  resetGeminiBrowserRefs();
  if (ctx) {
    try {
      await ctx.close();
    } catch {
      // ignore close errors
    }
  }
}

let shutdownHookRegistered = false;

function registerShutdownCleanup(): void {
  if (shutdownHookRegistered) return;
  shutdownHookRegistered = true;
  const closeCtx = () => {
    const ctx = activeContext;
    activeContext = null;
    activePage = null;
    if (ctx) {
      void ctx.close().catch(() => {});
    }
  };
  process.once('exit', closeCtx);
}

/**
 * Kills any orphaned Chrome processes still holding `GEMINI_PROFILE_DIR` from a previous
 * server run (never touches user's personal Chrome) and clears stale Singleton* locks.
 */
async function cleanupOrphanedGeminiChrome(): Promise<void> {
  if (process.platform !== 'win32') {
    try {
      const out = execFileSync('pgrep', ['-f', `user-data-dir=${GEMINI_PROFILE_DIR}`], {
        encoding: 'utf8',
        timeout: 3000,
      });
      const pids = out
        .split(/\s+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0 && n !== process.pid);
      if (pids.length > 0) {
        for (const pid of pids) {
          try {
            process.kill(pid, 'SIGTERM');
          } catch {
            // already exited
          }
        }
        await new Promise((r) => setTimeout(r, 700));
        for (const pid of pids) {
          try {
            process.kill(pid, 0);
            process.kill(pid, 'SIGKILL');
          } catch {
            // already exited
          }
        }
      }
    } catch {
      // pgrep exits 1 when no matching process exists
    }
  }

  for (const lockName of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
    const lockPath = join(GEMINI_PROFILE_DIR, lockName);
    try {
      lstatSync(lockPath);
      rmSync(lockPath, { force: true });
    } catch {
      // does not exist
    }
  }
}

async function ensureContext(): Promise<BrowserContext> {
  registerShutdownCleanup();
  if (activeContext) {
    try {
      const browser = activeContext.browser();
      if (browser && !browser.isConnected()) {
        throw new Error('Browser disconnected');
      }
      // Touch pages() to verify context is still alive
      activeContext.pages();
      return activeContext;
    } catch {
      activeContext = null;
      activePage = null;
    }
  }

  mkdirSync(GEMINI_PROFILE_DIR, { recursive: true });
  await cleanupOrphanedGeminiChrome();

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
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isMissingSystemChrome =
      /executable doesn't exist|enoent|not found|cannot find/i.test(msg) &&
      !/singleton|target.*closed|opening in existing browser/i.test(msg);
    if (!isMissingSystemChrome) {
      throw err;
    }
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

async function setGeminiWindowState(page: Page, windowState: 'minimized' | 'normal'): Promise<void> {
  try {
    const cdp = await page.context().newCDPSession(page);
    try {
      const { windowId } = (await cdp.send('Browser.getWindowForTarget')) as { windowId?: number };
      if (typeof windowId === 'number') {
        await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState } });
      }
    } finally {
      await cdp.detach().catch(() => {});
    }
  } catch {
    // non-fatal if browser/platform doesn't support window bounds
  }
}

async function ensureGeminiPage(bringToFront = false): Promise<Page> {
  let ctx = await ensureContext();
  if (activePage && !activePage.isClosed()) {
    if (bringToFront) {
      await setGeminiWindowState(activePage, 'normal');
      await activePage.bringToFront().catch(() => {});
    }
    return activePage;
  }

  let page: Page;
  try {
    const existing = ctx.pages().find((p) => !p.isClosed() && p.url().includes('gemini.google.com'));
    if (existing) {
      page = existing;
    } else {
      const firstOpen = ctx.pages().find((p) => !p.isClosed());
      page = firstOpen ?? (await ctx.newPage());
    }
  } catch (err) {
    if (!isClosedTargetError(err)) throw err;
    // Context died right before newPage(); reset and relaunch cleanly once
    resetGeminiBrowserRefs();
    ctx = await ensureContext();
    const firstOpen = ctx.pages().find((p) => !p.isClosed());
    page = firstOpen ?? (await ctx.newPage());
  }

  activePage = page;
  if (!trackedPages.has(page)) {
    trackedPages.add(page);
    page.on('close', () => {
      if (activePage === page) activePage = null;
    });
  }

  if (bringToFront) {
    await setGeminiWindowState(activePage, 'normal');
    await activePage.bringToFront().catch(() => {});
  }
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

    const targetChatUrl = opts.chatUrl?.trim();
    if (targetChatUrl && targetChatUrl.includes('gemini.google.com/app/')) {
      const targetSlug = targetChatUrl.split('/app/')[1]?.split(/[?#]/)[0] || '';
      if (!targetSlug || !page.url().includes(targetSlug)) {
        opts.onProgress?.(12, 'Đang mở lại đúng luồng chat Story Bible trên Gemini Web…');
        await page.goto(targetChatUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        await page.waitForTimeout(1500);
      }
    } else if (!opts.followUp || !page.url().includes('gemini.google.com')) {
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
    const clickSendOrEnter = async (waitMs = 8000): Promise<void> => {
      const sendBtn = await findFirstVisible(page, SEND_BUTTON_SELECTORS, waitMs);
      if (sendBtn) {
        await sendBtn.click();
      } else {
        await page.keyboard.press('Enter');
      }
    };
    await clickSendOrEnter(opts.files && opts.files.length > 0 ? 12_000 : 5000);

    // Wait for streaming response to appear and settle
    const deadline = Date.now() + timeoutMs;
    const sentAt = Date.now();
    let retriedSubmit = false;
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

      // Guard: if attachment was still finalizing when Send was clicked, the text stays in the input box.
      // Retry submitting once after 8s if no new turn started and Gemini is not generating.
      if (!sawNewTurn && !generating && !retriedSubmit && Date.now() - sentAt >= 8000) {
        retriedSubmit = true;
        const stillInBox = await page
          .evaluate((selectors) => {
            for (const sel of selectors) {
              const el = document.querySelector(sel) as HTMLElement | null;
              if (el && el.offsetParent !== null) {
                const txt =
                  el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
                    ? el.value.trim()
                    : (el.innerText || el.textContent || '').trim();
                if (txt.length >= 8) return true;
              }
            }
            return false;
          }, PROMPT_INPUT_SELECTORS)
          .catch(() => false);
        if (stillInBox) {
          opts.onProgress?.(36, 'Đang gửi lại prompt (chờ tệp đính kèm hoàn tất)…');
          await clickSendOrEnter(6000);
        }
      }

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
            if (!opts.bringToFront) await setGeminiWindowState(page, 'minimized');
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
      if (!opts.bringToFront) await setGeminiWindowState(page, 'minimized');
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

/**
 * Extracts pipe-delimited SHADIAO-DSL (META| / CHAR| / BG| / S1| / DELTA|) from Gemini Web output.
 */
export function extractShadiaoDslFromText(raw: string): string {
  const dslLineRe = /^(?:META|CHAR|BG|S\d+|DELTA|OUTRO|ASSET_DECISION)\s*\|/im;
  const fenceRe = /```(?:[a-zA-Z0-9_-]*)?\s*([\s\S]*?)```/gi;
  const blocks: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(raw)) !== null) {
    const body = m[1]?.trim() ?? '';
    if (body && dslLineRe.test(body)) blocks.push(body);
  }
  blocks.sort((a, b) => b.length - a.length);
  if (blocks.length > 0) return blocks[0];

  const matchingLines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^(?:META|CHAR|BG|S\d+|DELTA|OUTRO|ASSET_DECISION)\s*\|/i.test(l));
  if (matchingLines.length >= 2) return matchingLines.join('\n');

  throw new Error(`Không trích xuất được SHADIAO-DSL hợp lệ từ phản hồi Gemini Web. Đoạn đầu: ${raw.trim().slice(0, 240)}`);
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

async function trySelectImageTool(page: Page): Promise<boolean> {
  try {
    // Check if an image-creation chip/mode is already active near the composer
    const alreadyActive = await page.evaluate(() => {
      const chips = Array.from(document.querySelectorAll('button, [role="button"]')) as HTMLElement[];
      return chips.some((el) => {
        if (el.offsetParent === null) return false;
        const txt = (el.innerText || el.getAttribute('aria-label') || '').trim();
        const selected = el.getAttribute('aria-pressed') === 'true' || el.classList.contains('selected');
        return selected && /Create images|Tạo hình ảnh|Imagen/i.test(txt);
      });
    });
    if (alreadyActive) return true;

    // 1. Direct "Create images" / "Tạo hình ảnh" chip if visible
    const directChip = await findFirstVisible(page, CREATE_IMAGE_TOOL_SELECTORS, 900);
    if (directChip) {
      await directChip.click().catch(() => {});
      await page.waitForTimeout(300);
      return true;
    }

    // 2. Open "Tools" / "Công cụ" menu then click "Create images" / "Tạo hình ảnh"
    const toolsBtn = await findFirstVisible(page, TOOLS_BUTTON_SELECTORS, 1800);
    if (toolsBtn) {
      await toolsBtn.click().catch(() => {});
      await page.waitForTimeout(350);
      const menuItem = await findFirstVisible(page, CREATE_IMAGE_TOOL_SELECTORS, 2000);
      if (menuItem) {
        await menuItem.click().catch(() => {});
        await page.waitForTimeout(350);
        return true;
      }
      // Close menu if image item wasn't found
      await page.keyboard.press('Escape').catch(() => {});
    }
  } catch {
    // Non-fatal: Gemini Web may auto-route or use a different A/B layout
  }
  return false;
}

export function isTextModelRefusal(text: string): boolean {
  return /mô hình ngôn ngữ|language model|nằm ngoài mục đích|ngoài phạm vi|outside (?:the )?(?:purpose|scope)|beyond my (?:purpose|capabilities)|cannot (?:create|generate|draw|edit|render|make) (?:an? )?(?:image|video)|không thể tạo (?:hình )?(?:ảnh|video)|unable to (?:generate|create)|having a hard time fulfilling your request|can i help you with something else|can(?:'t|not) help with that|unable to fulfill/i.test(
    text,
  );
}

export function isServiceUnavailableReply(text: string): boolean {
  return /image generation service is (?:currently unavailable|temporarily overloaded)|temporarily overloaded|could not generate the image|not able to generate the image|try again in a moment|please try again shortly|high demand.*try again|service is overloaded|encountered an error doing what you asked|sorry,?\s+something went wrong|something went wrong\.?\s*please try|dịch vụ tạo ảnh.*(?:không khả dụng|quá tải)/i.test(
    text,
  );
}

function formatRetryClock(secondsFromNow: number): string {
  const dt = new Date(Date.now() + Math.max(5, Math.round(secondsFromNow)) * 1000);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function sanitizeImagePromptForRetry(rawPrompt: string): string {
  const cleaned = rawPrompt
    .replace(/Preserve the exact likeness,\s*facial features,\s*/gi, 'Match the visual style, ')
    .replace(/Video story & real context:[^\n]+/gi, '')
    // Soften mild cartoon trigger words that can trip Gemini Web's soft refusal filter
    .replace(/\b(?:poison(?:ous)?|toxic)\s+(?:flask|vial|bottle|potion)\b/gi, 'glowing green cartoon chemistry flask')
    .replace(/\bwith\s+skull\s+label\b/gi, 'with a stylized cartoon caution symbol')
    .replace(/\bskull\b/gi, 'caution emblem')
    .replace(/\bradioactive\b/gi, 'glowing atomic')
    .replace(/\b(?:crimson\s+)?(?:chibi\s+)?(?:imp|demon)\b/gi, 'playful tiny red cartoon fantasy sprite')
    .replace(/\b(?:smug\s+grin|evil\s+grin|wide\s+grin|grinning|sneering)\b/gi, 'friendly closed-mouth expression')
    .replace(/\b(?:on|matching a)\s+3D diorama(?:\s+explainer video)?\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (/^(?:Generate|Create|Draw|Illustrate) (?:an? |a single )?(?:image|2D|illustration)/i.test(cleaned)) return cleaned;
  return `Generate a 2D cartoon illustration: ${cleaned}`;
}

/**
 * Generates or edits an image via the logged-in Gemini Web session (Nano Banana 2, $0 / 0 AGY tokens).
 * Activates the "Create images" tool when available, uploads reference images, verifies the prompt text
 * is populated in Quill before sending, retries once with a sanitized image-first prompt if Gemini
 * routes to text-only mode, attempts full-size download (2K+), and falls back to the rendered <img> payload.
 */
export async function generateImageViaGeminiWeb(opts: {
  prompt: string;
  referenceImagePath?: string;
  referenceImagePaths?: string[];
  outputPath: string;
  /** Stay in the current Gemini Web conversation (or resume `chatUrl`) to preserve Story Bible & Art Style! */
  followUp?: boolean;
  chatUrl?: string;
  timeoutMs?: number;
  bringToFront?: boolean;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{ outputPath: string; durationMs: number; fullSizeDownloaded?: boolean; chatUrl?: string }> {
  return withQueue(async () => {
    const startedAt = Date.now();
    const timeoutMs = opts.timeoutMs ?? 150_000;
    opts.onProgress?.(8, 'Đang kết nối phiên Chrome Gemini Web (Nano Banana 2 · $0)…');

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

    let page: Page | null = null;
    let extractedBase64: string | null = null;
    let extractedImgSrc: string | null = null;
    let textReplyFallback = '';
    let beforeTurns = 0;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        page = await ensureGeminiPage(Boolean(opts.bringToFront));
        const promptToUse = attempt === 0 ? opts.prompt : sanitizeImagePromptForRetry(opts.prompt);
        if (attempt > 0 && textReplyFallback) {
          opts.onProgress?.(16, `Đang thử lại lần ${attempt + 1}/3 trên phiên Gemini Web mới…`);
        }

        const targetChatUrl = opts.chatUrl?.trim();
        const targetSlug = targetChatUrl?.includes('/app/') ? targetChatUrl.split('/app/')[1]?.split(/[?#]/)[0] : '';
        const shouldStayInThread = attempt === 0 && Boolean(opts.followUp || targetSlug);

        if (shouldStayInThread && targetChatUrl && targetSlug) {
          if (!page.url().includes(targetSlug)) {
            await page.goto(targetChatUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 });
            await page.waitForTimeout(1500);
          }
        } else if (shouldStayInThread && page.url().includes('gemini.google.com/app/')) {
          // Stay right inside the active Story Bible conversation thread!
          await page.waitForTimeout(450);
        } else {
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
          throw new Error('Chưa đăng nhập Gemini Web. Hãy mở Cài đặt → Kết nối Gemini Web rồi thử lại.');
        }
        writeMeta({ loggedIn: true, lastVerifiedAt: new Date().toISOString() });

        beforeTurns = await page.locator('model-response').count();
        const imgToolPicked = await trySelectImageTool(page);
        if (imgToolPicked) {
          opts.onProgress?.(18, 'Đã bật công cụ Tạo hình ảnh (Nano Banana 2) trên Gemini Web.');
        }

        if (refs.length > 0) {
          opts.onProgress?.(22, `Đang đính kèm ${refs.length} ảnh tham chiếu…`);
          await attachFilesToGemini(page, refs);
        }

        const input = await findFirstVisible(page, PROMPT_INPUT_SELECTORS, 10_000);
        if (!input) {
          throw new Error('Không tìm thấy ô nhập prompt trên Gemini Web.');
        }
        opts.onProgress?.(32, 'Đang nhập đầy đủ prompt tạo ảnh vào Gemini Web…');
        await fillGeminiPromptBox(page, input, promptToUse);
        await page.waitForTimeout(450);

        const sendBtn = await findFirstVisible(page, SEND_BUTTON_SELECTORS, 3000);
        if (sendBtn) {
          await sendBtn.click();
        } else {
          await page.keyboard.press('Enter');
        }

        opts.onProgress?.(45, 'Nano Banana 2 đang dựng ảnh trên Gemini Web…');

        extractedBase64 = null;
        extractedImgSrc = null;
        textReplyFallback = '';
        const deadline = Date.now() + timeoutMs;

        while (Date.now() < deadline) {
          await page.waitForTimeout(1600);
          const elapsed = Date.now() - startedAt;
          const pct = Math.min(88, 45 + Math.round((elapsed / Math.max(25_000, timeoutMs * 0.6)) * 43));
          opts.onProgress?.(pct, `Nano Banana 2 đang tạo ảnh… (${Math.round(elapsed / 1000)}s)`);

          const imgProbe = await page.evaluate(async (prevCount) => {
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
            let dataUrl: string | null = null;
            try {
              const resp = await fetch(target.src, { credentials: 'include' });
              if (resp.ok) {
                const blob = await resp.blob();
                const res: string = await new Promise((resolve, reject) => {
                  const r = new FileReader();
                  r.onload = () => resolve(String(r.result || ''));
                  r.onerror = () => reject(new Error('FileReader failed'));
                  r.readAsDataURL(blob);
                });
                if (res.startsWith('data:image/')) dataUrl = res;
              }
            } catch {
              // CORS blocked in-page fetch; Node page.request.get / Download button will handle it!
            }
            if (!dataUrl) {
              try {
                const c = document.createElement('canvas');
                c.width = target.naturalWidth;
                c.height = target.naturalHeight;
                const ctx = c.getContext('2d');
                if (ctx) {
                  ctx.drawImage(target, 0, 0);
                  dataUrl = c.toDataURL('image/png');
                }
              } catch {
                // Tainted cross-origin canvas; Node layer will fetch via page.request.get or Download!
              }
            }
            return { found: true, imgSrc: target.src || '', dataUrl, width: target.naturalWidth, height: target.naturalHeight };
          }, beforeTurns);

          if (imgProbe?.found) {
            extractedBase64 = imgProbe.dataUrl;
            extractedImgSrc = imgProbe.imgSrc || null;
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

        if (extractedBase64 || extractedImgSrc) break;
        if (attempt < 2 && textReplyFallback && isServiceUnavailableReply(textReplyFallback)) {
          const waitSec = attempt === 0 ? 12 : 25;
          opts.onProgress?.(20, `Gemini Web báo lỗi tạm thời / quá tải — tự đợi ${waitSec}s rồi thử lại trong luồng mới (lần ${attempt + 2}/3)…`);
          await new Promise((r) => setTimeout(r, waitSec * 1000));
          continue;
        }
        if (attempt < 2 && textReplyFallback && isTextModelRefusal(textReplyFallback)) {
          const waitSec = attempt === 0 ? 6 : 14;
          opts.onProgress?.(20, `Gemini Web từ chối/chuyển sang text — tự làm gọn prompt & thử lại sau ${waitSec}s trong luồng mới (lần ${attempt + 2}/3)…`);
          await new Promise((r) => setTimeout(r, waitSec * 1000));
          continue;
        }
        break;
      } catch (err) {
        if (isClosedTargetError(err)) {
          resetGeminiBrowserRefs();
          if (attempt === 0) {
            opts.onProgress?.(14, 'Cửa sổ Chrome Gemini Web vừa đóng — đang mở lại phiên mới…');
            continue;
          }
        }
        throw err;
      }
    }

    if ((!extractedBase64 && !extractedImgSrc) || !page) {
      const hint = textReplyFallback ? ` Phản hồi từ Gemini: "${textReplyFallback.slice(0, 220)}"` : '';
      const refusalReason =
        textReplyFallback && isServiceUnavailableReply(textReplyFallback)
          ? `Dịch vụ tạo ảnh Gemini Web đang quá tải tạm thời (temporarily overloaded). Có thể thử lại sau 45 giây (lúc ${formatRetryClock(45)}).`
          : textReplyFallback && isTextModelRefusal(textReplyFallback)
            ? 'Gemini Web đã chuyển sang chế độ chat văn bản hoặc từ chối prompt (kiểm tra lại prompt 100% tiếng Anh gọn gàng hoặc thử lại).'
            : `Gemini Web không xuất thẻ ảnh lớn sau khi chờ (hãy thử lại sau 30 giây lúc ${formatRetryClock(30)} hoặc kiểm tra cửa sổ Chrome Gemini Web).`;
      throw new Error(`${refusalReason}${hint}`);
    }

    // 4-Layer Guaranteed CORS-Free Image Extraction Cascade:
    //  A) Full-Size Download Button (2K+) -> B) page.request.get(imgSrc) (CORS-free with session cookies!)
    //  C) In-page base64 dataUrl -> D) Direct Playwright <img> element screenshot!
    opts.onProgress?.(92, 'Đang tải bản ảnh độ phân giải cao từ Gemini Web…');
    mkdirSync(resolve(opts.outputPath, '..'), { recursive: true });
    let saved = false;
    const fullSizeDownloaded = await tryDownloadFullSizeImage(page, beforeTurns, opts.outputPath).catch(() => false);
    if (fullSizeDownloaded) {
      saved = true;
    }
    if (!saved && extractedImgSrc && /^https?:\/\//i.test(extractedImgSrc)) {
      try {
        const resp = await page.request.get(extractedImgSrc, { timeout: 25_000 });
        if (resp.ok()) {
          const buf = await resp.body();
          if (buf.length > 8_000) {
            writeFileSync(opts.outputPath, buf);
            saved = true;
          }
        }
      } catch {
        // fall through to layer C/D
      }
    }
    if (!saved && extractedBase64 && extractedBase64.startsWith('data:image/')) {
      const commaIdx = extractedBase64.indexOf(',');
      const rawBuf = Buffer.from(extractedBase64.slice(commaIdx + 1), 'base64');
      if (rawBuf.length > 4_000) {
        writeFileSync(opts.outputPath, rawBuf);
        saved = true;
      }
    }
    if (!saved) {
      try {
        const lastTurn = page.locator('model-response').last();
        const imgs = lastTurn.locator('img');
        const cnt = await imgs.count();
        for (let i = 0; i < cnt; i++) {
          const box = await imgs.nth(i).boundingBox().catch(() => null);
          if (box && box.width >= 240 && box.height >= 180) {
            await imgs.nth(i).screenshot({ path: opts.outputPath });
            saved = true;
            break;
          }
        }
      } catch {
        // ignore
      }
    }
    if (!saved) {
      throw new Error('Đã thấy ảnh trên Gemini Web nhưng không thể lưu về máy (hãy thử lại).');
    }

    const finalChatUrl = page.url().includes('gemini.google.com/app/') ? page.url() : opts.chatUrl;
    opts.onProgress?.(100, fullSizeDownloaded ? 'Đã tải ảnh Full-Size từ Gemini Web!' : 'Đã nhận ảnh Nano Banana 2 từ Gemini Web!');
    if (!opts.bringToFront) await setGeminiWindowState(page, 'minimized');
    return { outputPath: opts.outputPath, durationMs: Date.now() - startedAt, fullSizeDownloaded, chatUrl: finalChatUrl };
  });
}
