import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { BrowserContext, Locator, Page } from 'playwright-core';
import type { Timeline } from '../postprocess/tts_pipeline.js';
import { getSharedBrowserContext } from '../../core/llm/gemini_web.js';
import { extractEpisodeChainFrames } from './anchors.js';
import { estimateEpisodeCost } from './cost.js';
import { exportGoogleFlowPack } from './providers/google_flow.js';
import { GOOGLE_FLOW_URL } from './schema.js';

export interface FlowAutomateOptions {
  episodeId: string;
  episodeDir: string;
  sceneIds?: number[];
  syncOnly?: boolean;
  timeoutPerShotMs?: number;
  onProgress?: (pct: number, message: string) => void;
}

export interface FlowShotResult {
  sceneId: number;
  ok: boolean;
  clipPath?: string;
  skipped?: boolean;
  error?: string;
}

export interface FlowShotCheckpoint {
  status: 'pending' | 'submitted' | 'downloaded' | 'failed';
  clipPath?: string;
  videoUrl?: string;
  error?: string;
  updatedAt: string;
}

export interface FlowEpisodeState {
  episodeId: string;
  projectUrl?: string;
  projectRenamed?: boolean;
  knownVideoUrls?: string[];
  updatedAt: string;
  shots: Record<string, FlowShotCheckpoint>;
}

export interface FlowAutomateResult {
  ok: boolean;
  needsLogin?: boolean;
  projectUrl?: string;
  syncedScenes: number[];
  completedScenes: number[];
  skippedScenes: number[];
  failedScenes: Array<{ sceneId: number; error: string }>;
  nextSceneId: number | null;
  shots: FlowShotResult[];
  message: string;
}

let flowBusy = false;

export function isFlowAutomationBusy(): boolean {
  return flowBusy;
}

const FLOW_HOST_RE = /(?:labs\.google\/fx\/tools\/flow|flow\.google\.com)/i;
const FLOW_PROJECT_URL_RE = /flow\.google\.com\/project\/[a-zA-Z0-9_-]+/i;
const LOGIN_URL_RE = /accounts\.google\.com/i;

function flowStatePath(episodeDir: string): string {
  return join(episodeDir, 'flow_state.json');
}

export function readFlowState(episodeDir: string, episodeId: string): FlowEpisodeState {
  const p = flowStatePath(episodeDir);
  if (existsSync(p)) {
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8')) as FlowEpisodeState;
      if (parsed && typeof parsed === 'object') {
        return {
          episodeId: parsed.episodeId || episodeId,
          projectUrl: parsed.projectUrl,
          projectRenamed: parsed.projectRenamed,
          knownVideoUrls: Array.isArray(parsed.knownVideoUrls) ? parsed.knownVideoUrls : [],
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          shots: parsed.shots && typeof parsed.shots === 'object' ? parsed.shots : {},
        };
      }
    } catch {
      // fall through
    }
  }
  return { episodeId, updatedAt: new Date().toISOString(), shots: {} };
}

function saveFlowState(episodeDir: string, state: FlowEpisodeState): void {
  state.updatedAt = new Date().toISOString();
  writeFileSync(flowStatePath(episodeDir), JSON.stringify(state, null, 2));
}

function getPromptLocator(page: Page): Locator {
  // Exact primary selector observed on flow.google.com/project/*
  return page
    .getByRole('textbox', { name: /what do you want to create/i })
    .or(page.locator('[aria-label*="What do you want to create" i]'))
    .or(page.locator('textarea[placeholder*="What do you want to create" i], textarea[placeholder*="Generate" i], textarea[placeholder*="prompt" i]'))
    .first();
}

function getStartGenerationLocator(page: Page): Locator {
  // Exact primary submit button observed on flow.google.com/project/*
  return page
    .getByRole('button', { name: /start generation/i })
    .or(page.locator('button[aria-label*="Start generation" i]'))
    .or(page.locator('button[aria-label*="Generate" i]'))
    .or(page.locator('button:has-text("Generate")'))
    .first();
}

async function waitForVisible(loc: Locator, timeoutMs = 5000): Promise<boolean> {
  try {
    await loc.waitFor({ state: 'visible', timeout: timeoutMs });
    return true;
  } catch {
    return false;
  }
}

async function detectNeedsLogin(page: Page): Promise<boolean> {
  if (LOGIN_URL_RE.test(page.url())) return true;
  const signInBtn = page
    .locator('a:has-text("Sign in"), button:has-text("Sign in"), a:has-text("Đăng nhập"), button:has-text("Đăng nhập")')
    .first();
  try {
    if (await signInBtn.isVisible({ timeout: 1000 })) {
      const hasPrompt = await getPromptLocator(page).isVisible({ timeout: 800 }).catch(() => false);
      const hasNewProj = await page
        .locator('button:has-text("New project"), button:has-text("Create with Flow")')
        .first()
        .isVisible({ timeout: 800 })
        .catch(() => false);
      if (!hasPrompt && !hasNewProj) return true;
    }
  } catch {
    // ignore
  }
  return false;
}

async function ensureSingleEpisodeProject(
  ctx: BrowserContext,
  episodeId: string,
  title: string,
  flowState: FlowEpisodeState,
  episodeDir: string,
): Promise<{ page: Page; needsLogin?: boolean; ready: boolean; error?: string }> {
  const savedUrl = flowState.projectUrl && FLOW_PROJECT_URL_RE.test(flowState.projectUrl) ? flowState.projectUrl : null;

  // Reuse an already-open Flow tab if present (prefer exact saved project URL)
  const openPages = ctx.pages().filter((p) => !p.isClosed());
  const exactTab = savedUrl ? openPages.find((p) => p.url().startsWith(savedUrl)) : undefined;
  const anyFlowTab = openPages.find((p) => FLOW_HOST_RE.test(p.url()));
  const page = exactTab ?? anyFlowTab ?? (await ctx.newPage());
  await page.bringToFront().catch(() => {});

  if (savedUrl) {
    if (!page.url().startsWith(savedUrl)) {
      await page.goto(savedUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForTimeout(3000);
    }
    if (await detectNeedsLogin(page)) return { page, needsLogin: true, ready: false };
    if (await waitForVisible(getPromptLocator(page), 10_000)) {
      return { page, ready: true };
    }
    // Saved project may have been deleted by user -> fall through to create a fresh single project
  }

  // Open Flow dashboard and create ONE project for this episode
  if (!FLOW_HOST_RE.test(page.url()) || FLOW_PROJECT_URL_RE.test(page.url())) {
    await page.goto(GOOGLE_FLOW_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForTimeout(3000);
  }
  if (await detectNeedsLogin(page)) return { page, needsLogin: true, ready: false };

  // If landing page has "Create with Flow", click it first
  const createWithFlow = page.locator('button:has-text("Create with Flow"), a:has-text("Create with Flow")').first();
  if (await createWithFlow.isVisible({ timeout: 2000 }).catch(() => false)) {
    await createWithFlow.click().catch(() => {});
    await page.waitForTimeout(3000);
  }

  // Click "+ New project" on dashboard to open a clean project for this episode
  if (!FLOW_PROJECT_URL_RE.test(page.url())) {
    const newProjBtn = page
      .locator('button:has-text("New project"), a:has-text("New project"), button[aria-label*="New project" i]')
      .first();
    if (await newProjBtn.isVisible({ timeout: 8000 }).catch(() => false)) {
      await newProjBtn.click().catch(() => {});
      await page.waitForTimeout(3500);
    }
  }

  const promptReady = await waitForVisible(getPromptLocator(page), 15_000);
  if (!promptReady) {
    return {
      page,
      ready: false,
      error:
        'Không tìm thấy ô nhập prompt "What do you want to create?" trên Google Flow. Hãy kiểm tra cửa sổ Chrome (có thể cần đồng ý điều khoản lần đầu) rồi bấm chạy lại.',
    };
  }

  // Persist the single project URL immediately so subsequent scenes & retries always reuse it
  if (FLOW_PROJECT_URL_RE.test(page.url())) {
    flowState.projectUrl = page.url().split('?')[0];
    saveFlowState(episodeDir, flowState);
  }

  // Rename the project to "<episodeId> · <title>" for easy identification on Flow dashboard
  if (!flowState.projectRenamed) {
    try {
      const titleBox = page.getByRole('textbox', { name: /editable text/i }).first();
      if (await titleBox.isVisible({ timeout: 1500 })) {
        await titleBox.click();
        await titleBox.fill(`${episodeId} · ${title}`.slice(0, 60));
        await page.keyboard.press('Enter');
        await page.waitForTimeout(400);
        flowState.projectRenamed = true;
        saveFlowState(episodeDir, flowState);
      }
    } catch {
      // non-fatal
    }
  }

  return { page, ready: true };
}

async function tryConfigureFlowSettings(page: Page, aspectRatio: string, model: string): Promise<void> {
  try {
    const settingsBtn = page.getByRole('button', { name: /settings trigger/i }).first();
    if (!(await settingsBtn.isVisible({ timeout: 2000 }).catch(() => false))) return;

    await settingsBtn.click();
    await page.waitForTimeout(600);

    // Ensure Video mode
    const videoTab = page.locator('button:has-text("Video"), [role="tab"]:has-text("Video"), [role="menuitem"]:has-text("Video")').first();
    if (await videoTab.isVisible({ timeout: 800 }).catch(() => false)) {
      await videoTab.click().catch(() => {});
      await page.waitForTimeout(250);
    }

    // Aspect ratio 9:16 Portrait or 16:9 Landscape
    const targetRatioRe = aspectRatio === '16:9' ? /16:9|landscape/i : /9:16|portrait/i;
    const ratioOpt = page
      .locator('button, [role="option"], [role="menuitem"], [role="radio"]')
      .filter({ hasText: targetRatioRe })
      .first();
    if (await ratioOpt.isVisible({ timeout: 1000 }).catch(() => false)) {
      await ratioOpt.click().catch(() => {});
      await page.waitForTimeout(250);
    }

    // Outputs per prompt = x1 to save credits
    const x1Opt = page
      .locator('button, [role="option"], [role="menuitem"], [role="radio"]')
      .filter({ hasText: /^\s*(?:x1|1)\s*$/i })
      .first();
    if (await x1Opt.isVisible({ timeout: 800 }).catch(() => false)) {
      await x1Opt.click().catch(() => {});
      await page.waitForTimeout(200);
    }

    // Prefer Fast model if requested
    if (model.includes('fast')) {
      const fastOpt = page
        .locator('button, [role="option"], [role="menuitem"]')
        .filter({ hasText: /fast/i })
        .first();
      if (await fastOpt.isVisible({ timeout: 800 }).catch(() => false)) {
        await fastOpt.click().catch(() => {});
        await page.waitForTimeout(200);
      }
    }

    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);
  } catch {
    // Non-fatal
  }
}

async function collectVideoSources(page: Page): Promise<string[]> {
  try {
    return await page.evaluate(() => {
      const urls = new Set<string>();
      document.querySelectorAll('video').forEach((v) => {
        if (v.currentSrc) urls.add(v.currentSrc);
        if (v.src) urls.add(v.src);
        v.querySelectorAll('source').forEach((s) => {
          if (s.src) urls.add(s.src);
        });
      });
      return Array.from(urls).filter((u) => u && !u.startsWith('data:'));
    });
  } catch {
    return [];
  }
}

async function collectMediaThumbSources(page: Page): Promise<string[]> {
  try {
    return await page.evaluate(() => {
      const urls = new Set<string>();
      document.querySelectorAll('main img').forEach((img) => {
        const el = img as HTMLImageElement;
        if (el.src && el.naturalWidth >= 100 && !el.src.startsWith('data:')) {
          urls.add(el.src);
        }
      });
      return Array.from(urls);
    });
  } catch {
    return [];
  }
}

async function collectAllProjectVideoUrls(page: Page): Promise<string[]> {
  // Click "Videos" filter in the left sidebar if visible so we only inspect rendered video clips (not anchor images)
  try {
    const videosTab = page.locator('button:has-text("Videos"), a:has-text("Videos"), [role="tab"]:has-text("Videos")').first();
    if (await videosTab.isVisible({ timeout: 1500 }).catch(() => false)) {
      await videosTab.click().catch(() => {});
      await page.waitForTimeout(1200);
    }
  } catch {
    // non-fatal
  }

  const found = new Set<string>(await collectVideoSources(page));
  const thumbs = await collectMediaThumbSources(page);
  for (const thumb of thumbs) {
    const imgLoc = page.locator(`main img[src="${thumb.replace(/"/g, '\\"')}"]`).first();
    if (!(await imgLoc.isVisible({ timeout: 800 }).catch(() => false))) continue;
    await imgLoc.hover().catch(() => {});
    await page.waitForTimeout(900);
    for (const u of await collectVideoSources(page)) found.add(u);
  }

  // If hovering didn't mount all videos (e.g. Flow requires clicking a card), click cards whose video wasn't mounted yet
  if (found.size < thumbs.length) {
    for (const thumb of thumbs) {
      if (found.size >= thumbs.length) break;
      const beforeCount = found.size;
      const imgLoc = page.locator(`main img[src="${thumb.replace(/"/g, '\\"')}"]`).first();
      if (!(await imgLoc.isVisible({ timeout: 800 }).catch(() => false))) continue;
      await imgLoc.click().catch(() => {});
      await page.waitForTimeout(1800);
      for (const u of await collectVideoSources(page)) found.add(u);
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(500);
      if (found.size === beforeCount) continue;
    }
  }

  // Switch back to "All media" so prompt composer stays in its standard state
  try {
    const allTab = page.locator('button:has-text("All media"), a:has-text("All media")').first();
    if (await allTab.isVisible({ timeout: 800 }).catch(() => false)) {
      await allTab.click().catch(() => {});
      await page.waitForTimeout(500);
    }
  } catch {
    // ignore
  }

  return Array.from(found);
}

async function revealVideoFromNewThumb(page: Page, thumbSrc: string, beforeVideos: Set<string>): Promise<string | null> {
  try {
    const imgLoc = page.locator(`main img[src="${thumbSrc.replace(/"/g, '\\"')}"]`).first();
    if (!(await imgLoc.isVisible({ timeout: 2000 }).catch(() => false))) return null;
    // Hover first (Flow mounts <video> on hover in All media grid)
    await imgLoc.hover().catch(() => {});
    await page.waitForTimeout(1800);
    let vids = await collectVideoSources(page);
    let added = vids.find((u) => !beforeVideos.has(u));
    if (added) return added;

    // Fallback: click card to open detail player modal so <video> mounts
    await imgLoc.click().catch(() => {});
    await page.waitForTimeout(2500);
    vids = await collectVideoSources(page);
    added = vids.find((u) => !beforeVideos.has(u));
    return added ?? null;
  } catch {
    return null;
  }
}

async function saveVideoSourceToFile(
  ctx: BrowserContext,
  page: Page,
  videoUrl: string,
  destPath: string,
): Promise<boolean> {
  try {
    if (videoUrl.startsWith('http://') || videoUrl.startsWith('https://')) {
      const resp = await ctx.request.get(videoUrl, { timeout: 60_000 });
      if (resp.ok()) {
        const buf = await resp.body();
        if (buf.length > 10_000) {
          writeFileSync(destPath, buf);
          return true;
        }
      }
    }
  } catch {
    // fall through
  }

  try {
    const b64 = await page.evaluate(async (url: string) => {
      const r = await fetch(url);
      if (!r.ok) return '';
      const ab = await r.arrayBuffer();
      const bytes = new Uint8Array(ab);
      let bin = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return btoa(bin);
    }, videoUrl);
    if (b64 && b64.length > 12_000) {
      writeFileSync(destPath, Buffer.from(b64, 'base64'));
      return true;
    }
  } catch {
    // fall through
  }

  return false;
}

async function tryDownloadViaButton(page: Page, destPath: string): Promise<boolean> {
  try {
    const dlBtn = page
      .locator(
        'button[aria-label*="Download" i], a[download], button:has-text("Download"), [role="menuitem"]:has-text("Download")',
      )
      .first();
    if (!(await dlBtn.isVisible({ timeout: 2000 }))) return false;
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      dlBtn.click(),
    ]);
    await download.saveAs(destPath);
    return existsSync(destPath) && statSync(destPath).size > 10_000;
  } catch {
    return false;
  }
}

async function tryAttachStartFrame(page: Page, imagePaths: string[]): Promise<void> {
  const existing = imagePaths.filter((p) => existsSync(p));
  if (existing.length === 0) return;
  try {
    const fileInput = page.locator('input[type="file"][accept*="image" i], input[type="file"]').first();
    if ((await fileInput.count()) > 0) {
      await fileInput.setInputFiles(existing[0]);
      await page.waitForTimeout(1500);
    }
  } catch {
    // Best-effort
  }
}

async function fillPromptAndSubmitVerified(page: Page, prompt: string): Promise<{ ok: boolean; error?: string }> {
  const input = getPromptLocator(page);
  if (!(await waitForVisible(input, 10_000))) {
    return { ok: false, error: 'Không tìm thấy ô nhập prompt "What do you want to create?" trên Google Flow.' };
  }

  await input.click();
  await page.waitForTimeout(200);
  const tagName = await input.evaluate((el) => el.tagName.toLowerCase()).catch(() => 'div');
  if (tagName === 'textarea' || tagName === 'input') {
    await input.fill('');
    await input.fill(prompt);
  } else {
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A').catch(() => {});
    await page.keyboard.press('Backspace').catch(() => {});
    await page.keyboard.insertText(prompt);
  }
  await page.waitForTimeout(500);

  const submitBtn = getStartGenerationLocator(page);
  if (!(await waitForVisible(submitBtn, 5000))) {
    return { ok: false, error: 'Không tìm thấy nút "Start generation" trên Google Flow.' };
  }

  // Verify the Start generation button actually became enabled (meaning Flow accepted our prompt input)
  let enabled = false;
  for (let attempt = 0; attempt < 10; attempt++) {
    if (await submitBtn.isEnabled().catch(() => false)) {
      enabled = true;
      break;
    }
    await page.waitForTimeout(400);
  }
  if (!enabled) {
    return {
      ok: false,
      error: 'Nút "Start generation" vẫn bị khóa sau khi điền prompt (có thể hết credit hoặc Flow yêu cầu tương tác trên cửa sổ Chrome).',
    };
  }

  await submitBtn.click();
  await page.waitForTimeout(1500);

  // Check for immediate policy/credit error banner on Flow
  const errBanner = page
    .locator('[role="alert"], .error-message')
    .filter({ hasText: /credit|limit|policy|failed|unable|violat/i })
    .first();
  if (await errBanner.isVisible({ timeout: 800 }).catch(() => false)) {
    const txt = (await errBanner.innerText().catch(() => '')).trim();
    if (txt) return { ok: false, error: `Google Flow báo lỗi: ${txt.slice(0, 140)}` };
  }

  return { ok: true };
}

export async function automateGoogleFlowEpisode(opts: FlowAutomateOptions): Promise<FlowAutomateResult> {
  if (flowBusy) {
    return {
      ok: false,
      syncedScenes: [],
      completedScenes: [],
      skippedScenes: [],
      failedScenes: [],
      nextSceneId: null,
      shots: [],
      message: 'Google Flow Playwright đang chạy một tiến trình khác. Hãy chờ hoàn tất.',
    };
  }

  const timelinePath = join(opts.episodeDir, 'timeline.json');
  if (!existsSync(timelinePath)) {
    return {
      ok: false,
      syncedScenes: [],
      completedScenes: [],
      skippedScenes: [],
      failedScenes: [],
      nextSceneId: null,
      shots: [],
      message: 'Chưa có timeline.json. Hãy chạy Bước 2 (Tạo & nghe thử Audio) trước.',
    };
  }

  flowBusy = true;
  const emit = (pct: number, msg: string) => {
    try {
      opts.onProgress?.(pct, msg);
    } catch {
      // ignore
    }
  };

  try {
    const timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as Timeline;
    const estimate = estimateEpisodeCost(timeline, opts.episodeDir);
    const { packJsonPath } = exportGoogleFlowPack(timeline, estimate, opts.episodeDir);
    const pack = JSON.parse(readFileSync(packJsonPath, 'utf8')) as {
      title?: string;
      aspectRatio?: string;
      shots: Array<{
        sceneId: number;
        continuityMode?: string;
        expectedClipFile?: string;
        expectedClipPath?: string;
        prompt?: string;
        fullPrompt?: string;
        attachFiles?: string[];
        expectedFirstFrame?: string | null;
        referenceImages?: string[];
      }>;
    };

    const clipRelFor = (s: { sceneId: number; expectedClipFile?: string; expectedClipPath?: string }) =>
      s.expectedClipFile || s.expectedClipPath || `clips/scene_${String(s.sceneId).padStart(2, '0')}.mp4`;
    const clipsDir = join(opts.episodeDir, 'clips');
    mkdirSync(clipsDir, { recursive: true });

    const flowState = readFlowState(opts.episodeDir, opts.episodeId);

    // Sync already-downloaded clips into flow_state.json so resume is always accurate
    for (const s of pack.shots) {
      const rel = clipRelFor(s);
      const abs = join(opts.episodeDir, rel);
      if (existsSync(abs) && statSync(abs).size > 10_000) {
        flowState.shots[String(s.sceneId)] = {
          status: 'downloaded',
          clipPath: rel,
          updatedAt: flowState.shots[String(s.sceneId)]?.updatedAt || new Date().toISOString(),
        };
      }
    }
    saveFlowState(opts.episodeDir, flowState);

    const requestedSet =
      Array.isArray(opts.sceneIds) && opts.sceneIds.length > 0 ? new Set(opts.sceneIds.map(Number)) : null;

    const skippedScenes: number[] = [];
    const targetShots = pack.shots.filter((s) => {
      if (requestedSet) return requestedSet.has(s.sceneId);
      const clipFile = join(opts.episodeDir, clipRelFor(s));
      const ready = existsSync(clipFile) && statSync(clipFile).size > 10_000;
      if (ready) skippedScenes.push(s.sceneId);
      return !ready;
    });

    if (targetShots.length === 0) {
      return {
        ok: true,
        projectUrl: flowState.projectUrl,
        syncedScenes: [],
        completedScenes: [],
        skippedScenes,
        failedScenes: [],
        nextSceneId: null,
        shots: pack.shots.map((s) => ({ sceneId: s.sceneId, ok: true, skipped: true })),
        message: 'Tất cả các cảnh đã có đủ clip MP4.',
      };
    }

    const hadSavedProject = Boolean(flowState.projectUrl && FLOW_PROJECT_URL_RE.test(flowState.projectUrl));
    emit(
      5,
      hadSavedProject
        ? `Đang mở lại đúng Project Google Flow của tập ${opts.episodeId} để kiểm tra tiến độ…`
        : `Đang mở Google Flow tạo 1 Project chung cho tập ${opts.episodeId}…`,
    );
    const ctx = await getSharedBrowserContext();
    const project = await ensureSingleEpisodeProject(
      ctx,
      opts.episodeId,
      pack.title || timeline.title || opts.episodeId,
      flowState,
      opts.episodeDir,
    );

    if (project.needsLogin) {
      return {
        ok: false,
        needsLogin: true,
        projectUrl: project.page.url(),
        syncedScenes: [],
        completedScenes: [],
        skippedScenes,
        failedScenes: [],
        nextSceneId: targetShots[0]?.sceneId ?? null,
        shots: [],
        message:
          'Google Flow yêu cầu đăng nhập Google. Cửa sổ Chrome đã được mở — hãy đăng nhập 1 lần rồi bấm lại nút Render Video.',
      };
    }

    if (!project.ready) {
      return {
        ok: false,
        projectUrl: project.page.url(),
        syncedScenes: [],
        completedScenes: [],
        skippedScenes,
        failedScenes: [],
        nextSceneId: targetShots[0]?.sceneId ?? null,
        shots: [],
        message: project.error || 'Không mở được trình tạo video trên Google Flow.',
      };
    }

    const page = project.page;
    const syncedScenes: number[] = [];

    // AUTO-SYNC: Before generating anything new on an existing Flow project, scan for videos that already finished on Flow!
    if (hadSavedProject && !requestedSet) {
      emit(9, `Đang quét các clip đã render xong trên Project Google Flow để đồng bộ tự động…`);
      const projectVideoUrls = await collectAllProjectVideoUrls(page);
      const knownSet = new Set<string>(flowState.knownVideoUrls ?? []);

      // If knownVideoUrls is empty (e.g. upgraded from earlier run where scene 1 already downloaded),
      // skip the oldest N already-downloaded clips and sync any newly finished clips beyond skippedScenes.length.
      let candidateUrls: string[] = [];
      if (knownSet.size > 0) {
        candidateUrls = projectVideoUrls.filter((u) => !knownSet.has(u));
      } else if (projectVideoUrls.length > skippedScenes.length) {
        // Flow lists newest first in All media / Videos; take the extra (projectVideoUrls.length - skippedScenes.length) newest videos
        const extraCount = projectVideoUrls.length - skippedScenes.length;
        candidateUrls = projectVideoUrls.slice(0, extraCount).reverse();
      }

      if (candidateUrls.length > 0) {
        let idx = 0;
        for (const shot of [...targetShots]) {
          if (idx >= candidateUrls.length) break;
          const urlToSave = candidateUrls[idx++];
          const clipRel = clipRelFor(shot);
          const destPath = resolve(opts.episodeDir, clipRel);
          emit(11, `Phát hiện clip đã xong trên Flow → đang tự tải về Cảnh ${shot.sceneId} (${clipRel})…`);
          const okSave = await saveVideoSourceToFile(ctx, page, urlToSave, destPath);
          if (okSave && existsSync(destPath) && statSync(destPath).size > 10_000) {
            syncedScenes.push(shot.sceneId);
            skippedScenes.push(shot.sceneId);
            knownSet.add(urlToSave);
            flowState.shots[String(shot.sceneId)] = {
              status: 'downloaded',
              clipPath: clipRel,
              videoUrl: urlToSave,
              updatedAt: new Date().toISOString(),
            };
          }
        }
        // Also record all currently seen URLs so next sync won't re-import them
        for (const u of projectVideoUrls) knownSet.add(u);
        flowState.knownVideoUrls = Array.from(knownSet);
        saveFlowState(opts.episodeDir, flowState);
      } else if (projectVideoUrls.length > 0 && knownSet.size === 0) {
        flowState.knownVideoUrls = projectVideoUrls;
        saveFlowState(opts.episodeDir, flowState);
      }
    }

    // Recompute remaining shots after auto-sync
    const remainingShots = requestedSet
      ? targetShots
      : pack.shots.filter((s) => {
          const clipFile = join(opts.episodeDir, clipRelFor(s));
          return !(existsSync(clipFile) && statSync(clipFile).size > 10_000);
        });

    const nextSceneAfterSync = remainingShots[0]?.sceneId ?? null;
    if (opts.syncOnly || remainingShots.length === 0) {
      const readyCount = pack.shots.length - remainingShots.length;
      emit(100, `Đồng bộ xong: ${readyCount}/${pack.shots.length} cảnh đã có clip.`);
      return {
        ok: true,
        projectUrl: flowState.projectUrl || page.url(),
        syncedScenes,
        completedScenes: [],
        skippedScenes,
        failedScenes: [],
        nextSceneId: nextSceneAfterSync,
        shots: syncedScenes.map((id) => ({ sceneId: id, ok: true, clipPath: `clips/scene_${String(id).padStart(2, '0')}.mp4` })),
        message:
          remainingShots.length === 0
            ? `Đã đồng bộ xong! Đủ ${readyCount}/${pack.shots.length} clip — sẵn sàng ghép Video MP4.`
            : syncedScenes.length > 0
              ? `Đã tự tải thêm ${syncedScenes.length} clip đã xong từ Flow (Cảnh ${syncedScenes.join(', ')}). Hiện có ${readyCount}/${pack.shots.length} cảnh — sẵn sàng tiếp tục từ Cảnh ${nextSceneAfterSync}/${pack.shots.length}.`
              : `Đã kiểm tra Project Flow: hiện có ${readyCount}/${pack.shots.length} cảnh. Bước tiếp theo: tiếp tục từ Cảnh ${nextSceneAfterSync}/${pack.shots.length}.`,
      };
    }

    emit(14, `Đã đồng bộ xong (${pack.shots.length - remainingShots.length}/${pack.shots.length}) · Tiếp tục từ Cảnh ${remainingShots[0].sceneId}/${pack.shots.length}…`);
    await tryConfigureFlowSettings(page, pack.aspectRatio || estimate.aspectRatio, estimate.model);

    const completedScenes: number[] = [];
    const failedScenes: Array<{ sceneId: number; error: string }> = [];
    const shotResults: FlowShotResult[] = [];
    const timeoutPerShotMs = opts.timeoutPerShotMs ?? 300_000;

    for (let i = 0; i < remainingShots.length; i++) {
      const shot = remainingShots[i];
      const basePct = 15 + Math.round((i / remainingShots.length) * 80);
      const clipRel = clipRelFor(shot);
      const destPath = resolve(opts.episodeDir, clipRel);
      const promptText = (shot.prompt || shot.fullPrompt || '').trim();

      // Extract chain frame from previous scene right before generating this shot
      if (shot.continuityMode === 'chain_last_frame') {
        try {
          extractEpisodeChainFrames(timeline, opts.episodeDir);
        } catch {
          // non-fatal
        }
      }

      emit(basePct, `Cảnh ${shot.sceneId}/${pack.shots.length}: đang điền prompt & gửi lên Google Flow…`);

      const refRelList = [
        ...(shot.expectedFirstFrame ? [shot.expectedFirstFrame] : []),
        ...(shot.attachFiles ?? []),
        ...(shot.referenceImages ?? []),
      ].filter((r): r is string => typeof r === 'string' && r.length > 0);
      const refAbsPaths = refRelList.map((rel) => resolve(opts.episodeDir, rel));
      await tryAttachStartFrame(page, refAbsPaths);

      const beforeVideos = new Set(await collectVideoSources(page));
      const beforeThumbs = new Set(await collectMediaThumbSources(page));
      const submitRes = await fillPromptAndSubmitVerified(page, promptText);
      if (!submitRes.ok) {
        const err = submitRes.error || 'Không gửi được prompt lên Google Flow.';
        flowState.shots[String(shot.sceneId)] = { status: 'failed', error: err, updatedAt: new Date().toISOString() };
        saveFlowState(opts.episodeDir, flowState);
        failedScenes.push({ sceneId: shot.sceneId, error: err });
        shotResults.push({ sceneId: shot.sceneId, ok: false, error: err });
        // Fail-fast: stop immediately on submit failure instead of hanging 4 minutes x remaining shots
        break;
      }

      flowState.shots[String(shot.sceneId)] = { status: 'submitted', updatedAt: new Date().toISOString() };
      saveFlowState(opts.episodeDir, flowState);
      emit(basePct + 5, `Cảnh ${shot.sceneId}/${pack.shots.length}: đã bấm Start generation · chờ Veo render (40–150s)…`);

      const startedWait = Date.now();
      const deadline = startedWait + timeoutPerShotMs;
      let newVideoUrl: string | null = null;
      let lastTickSec = 0;
      let openedModal = false;
      while (Date.now() < deadline) {
        await page.waitForTimeout(3000);
        const currentVideos = await collectVideoSources(page);
        const added = currentVideos.find((u) => !beforeVideos.has(u));
        if (added) {
          newVideoUrl = added;
          break;
        }
        // Flow's "All media" grid often renders completed videos as thumbnail cards until hovered/clicked
        const currentThumbs = await collectMediaThumbSources(page);
        const newThumb = currentThumbs.find((u) => !beforeThumbs.has(u));
        if (newThumb) {
          const revealed = await revealVideoFromNewThumb(page, newThumb, beforeVideos);
          if (revealed) {
            newVideoUrl = revealed;
            openedModal = true;
            break;
          }
        }
        const elapsedSec = Math.round((Date.now() - startedWait) / 1000);
        if (elapsedSec - lastTickSec >= 15) {
          lastTickSec = elapsedSec;
          emit(
            basePct + 7,
            `Cảnh ${shot.sceneId}/${pack.shots.length}: Veo đang render… (${elapsedSec}s)`,
          );
        }
      }

      let saved = false;
      if (newVideoUrl) {
        emit(basePct + 12, `Cảnh ${shot.sceneId}: đang tải MP4 về ${clipRel}…`);
        saved = await saveVideoSourceToFile(ctx, page, newVideoUrl, destPath);
      }
      if (!saved) {
        saved = await tryDownloadViaButton(page, destPath);
      }
      if (openedModal) {
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(400);
      }

      if (saved && existsSync(destPath) && statSync(destPath).size > 10_000) {
        completedScenes.push(shot.sceneId);
        shotResults.push({ sceneId: shot.sceneId, ok: true, clipPath: clipRel });
        const known = new Set<string>(flowState.knownVideoUrls ?? []);
        if (newVideoUrl) known.add(newVideoUrl);
        flowState.knownVideoUrls = Array.from(known);
        flowState.shots[String(shot.sceneId)] = {
          status: 'downloaded',
          clipPath: clipRel,
          videoUrl: newVideoUrl || undefined,
          updatedAt: new Date().toISOString(),
        };
        saveFlowState(opts.episodeDir, flowState);
        emit(
          Math.min(95, basePct + Math.round(75 / remainingShots.length)),
          `Cảnh ${shot.sceneId}: đã lưu checkpoint ${clipRel} ✓`,
        );
      } else {
        const err = newVideoUrl
          ? 'Clip đã render nhưng không tải tự động được — bấm "Check & Đồng bộ Flow" để thử tải lại.'
          : 'Hết thời gian chờ render trên Google Flow (5 phút) hoặc hết credit.';
        flowState.shots[String(shot.sceneId)] = { status: 'failed', error: err, updatedAt: new Date().toISOString() };
        saveFlowState(opts.episodeDir, flowState);
        failedScenes.push({ sceneId: shot.sceneId, error: err });
        shotResults.push({ sceneId: shot.sceneId, ok: false, error: err });
        // Fail-fast on timeout so we don't burn 20 minutes when Flow is stuck or out of credits
        break;
      }
    }

    const remainingAfter = pack.shots.filter((s) => {
      const clipFile = join(opts.episodeDir, clipRelFor(s));
      return !(existsSync(clipFile) && statSync(clipFile).size > 10_000);
    });
    const totalReady = pack.shots.length - remainingAfter.length;
    const nextSceneId = remainingAfter[0]?.sceneId ?? null;
    emit(100, `Hoàn tất Google Flow: ${totalReady}/${pack.shots.length} cảnh đã có clip.`);
    return {
      ok: failedScenes.length === 0 && (completedScenes.length > 0 || syncedScenes.length > 0),
      projectUrl: flowState.projectUrl || page.url(),
      syncedScenes,
      completedScenes,
      skippedScenes,
      failedScenes,
      nextSceneId,
      shots: shotResults,
      message:
        failedScenes.length === 0
          ? `Đã đồng bộ/tạo thành công ${completedScenes.length + syncedScenes.length} clip trong cùng 1 Project Flow (${totalReady}/${pack.shots.length} cảnh sẵn sàng).`
          : `Đã lưu checkpoint ${totalReady}/${pack.shots.length} cảnh. Dừng tại Cảnh ${failedScenes[0].sceneId}: ${failedScenes[0].error} — bấm "Check & Đồng bộ Flow" hoặc "Tiếp tục từ Cảnh ${nextSceneId ?? failedScenes[0].sceneId}".`,
    };
  } finally {
    flowBusy = false;
  }
}
