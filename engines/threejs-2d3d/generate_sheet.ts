import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';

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
  const outPng = resolve(getFlag('--out') ?? resolve(dirname(scriptPath), 'bang_nhan_vat.png'));
  const scriptData = JSON.parse(readFileSync(scriptPath, 'utf8'));

  const server = await startServer(resolve('engines/threejs-2d3d'), resolve('node_modules/three/build'));
  const chromePath = existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';

  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  await page.goto(server.url, { waitUntil: 'networkidle' });
  await page.evaluate((data) => {
    (window as unknown as { renderSheet: (d: unknown) => void }).renderSheet(data);
  }, scriptData);
  await page.screenshot({ path: outPng });

  await browser.close();
  server.close();
  console.log(JSON.stringify({ ok: true, outPng }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
