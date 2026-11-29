// Captures the four screenshots with a real headless Chromium: serve.ts serves game/, Playwright
// opens each staged scene, waits for window.__shotReady, and writes a 1280x720 JPEG kept under
// 256 KiB. Run from the repository root:
//
//   node tools/shots.mjs
//
// Playwright and its Chromium are expected in tools/node_modules (npm install in tools/ installs
// both; `npx playwright install chromium` adds the browser if the cache lacks it).

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = 8099;
const base = `http://127.0.0.1:${port}/`;
const scenes = [
  ['1-start.jpg', 'start'],
  ['2-play.jpg', 'play'],
  ['3-build.jpg', 'build'],
  ['4-end.jpg', 'end'],
];
const MAX_BYTES = 262144;

/** Poll the dev server until it answers, or give up after a few seconds. */
async function waitForServer(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`serve.ts did not answer on ${url}`);
}

/** Capture a scene, lowering JPEG quality if the file would pass the byte cap. */
async function capture(page, name, shot) {
  await page.goto(`${base}?shot=${shot}&seed=7`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 20000 });
  await page.waitForTimeout(400);
  let buffer = null;
  for (const quality of [80, 72, 64, 56]) {
    buffer = await page.screenshot({ type: 'jpeg', quality });
    if (buffer.length <= MAX_BYTES) break;
  }
  if (buffer === null || buffer.length > MAX_BYTES) throw new Error(`${name} is over ${MAX_BYTES} bytes`);
  writeFileSync(join(root, 'screenshots', name), buffer);
  const dims = await page.evaluate(() => ({ w: document.getElementById('game').width, h: document.getElementById('game').height }));
  console.log(`${name}  ${buffer.length} bytes  ${dims.w}x${dims.h}  (${shot})`);
}

const server = spawn(process.execPath, [join(root, 'serve.ts'), '--port', String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
server.stdout.on('data', (data) => process.stdout.write(`serve: ${data}`));

let browser = null;
try {
  await waitForServer(base);
  mkdirSync(join(root, 'screenshots'), { recursive: true });
  browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  for (const [name, shot] of scenes) await capture(page, name, shot);
  if (errors.length > 0) {
    console.error('page errors:\n' + errors.join('\n'));
    process.exitCode = 1;
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
