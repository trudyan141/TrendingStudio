import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { loadAllCustomCharParts } from '../../core/threejs/character_vault.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
};

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function startServer(sceneDir: string, threeDir: string): Promise<{ url: string; close: () => void }> {
  return new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0];
      const filePath = reqPath.startsWith('/three/')
        ? resolve(threeDir, reqPath.replace('/three/', ''))
        : resolve(sceneDir, reqPath === '/' ? 'sheet.html' : reqPath.replace(/^\//, ''));

      if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME_TYPES[extname(filePath)] ?? 'application/octet-stream' });
      createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolvePromise({ url: `http://127.0.0.1:${port}/`, close: () => server.close() });
    });
  });
}

async function main() {
  const scriptPath = resolve(getFlag('--script') ?? 'workspace/output/demo_01/script.json');
  const epDir = dirname(scriptPath);
  const outPng = resolve(getFlag('--out') ?? resolve(epDir, 'bang_nhan_vat.png'));
  const scriptData = JSON.parse(readFileSync(scriptPath, 'utf8')) as Record<string, unknown>;

  // Load customCharParts from 3d_char_vault + episode world_plan.json so bang_nhan_vat.png matches 3D 100%
  const vaultParts = loadAllCustomCharParts();
  let planParts: Record<string, unknown> = {};
  const planPath = resolve(epDir, 'world_plan.json');
  if (existsSync(planPath)) {
    try {
      const plan = JSON.parse(readFileSync(planPath, 'utf8')) as { customCharParts?: Record<string, unknown> };
      if (plan.customCharParts && typeof plan.customCharParts === 'object') {
        planParts = plan.customCharParts;
      }
    } catch {
      // ignore malformed plan
    }
  }
  const customCharParts = { ...vaultParts, ...planParts };

  const castCount =
    scriptData.cast && typeof scriptData.cast === 'object' ? Object.keys(scriptData.cast as object).length : 1;
  const width = castCount >= 6 ? 2040 : castCount === 5 ? 1840 : 1600;
  const height = 1020;

  const server = await startServer(resolve('engines/threejs-2d3d'), resolve('node_modules/three/build'));
  const chromePath = existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';

  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(server.url, { waitUntil: 'networkidle' });
  await page.evaluate(
    (payload) => {
      (window as unknown as { renderSheet: (d: unknown) => void }).renderSheet(payload);
    },
    { scriptData, customCharParts, width, height },
  );
  await page.screenshot({ path: outPng });

  await browser.close();
  server.close();
  console.log(JSON.stringify({ ok: true, outPng, castCount, customPartsLoaded: Object.keys(customCharParts).length }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
