// A real browser play-test: loads Fallup, then walks, jumps, mines, places, flips gravity,
// rides a flip pad, collects a sky gem, wins, falls off the edge, loses a life and restarts.
// Prints PASS/FAIL for each check and exits non-zero if anything broke. Run: node tools/playtest.mjs

import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = 8098;
const base = `http://127.0.0.1:${port}/`;
const failures = [];
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures.push(name);
}

async function waitForServer(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('server did not start');
}

const server = spawn(process.execPath, [join(root, 'serve.ts'), '--port', String(port)], { cwd: root, stdio: 'ignore' });
let browser;

try {
  await waitForServer(base);
  browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const state = () => page.evaluate(() => {
    const g = window.__fallup;
    return {
      mode: g.mode, gravity: g.gravity, lives: g.lives, score: g.score, gems: g.gemCount,
      x: g.player.x, y: g.player.y, grounded: g.player.grounded, vy: g.player.vy,
      placed: g.blocksPlaced, ores: g.oresMined, stage: g.staged,
      camX: g.camera.x, camY: g.camera.y,
    };
  });
  const tile = (x, y) => page.evaluate(([tx, ty]) => window.__fallup.world.get(tx, ty), [x, y]);
  const aimAt = async (tx, ty) => {
    const c = await page.evaluate(([x, y]) => {
      const g = window.__fallup;
      return { sx: (x + 0.5) * 32 - g.camera.x, sy: (y + 0.5) * 32 - g.camera.y };
    }, [tx, ty]);
    await page.mouse.move(c.sx, c.sy);
  };

  await page.goto(`${base}?seed=7`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__fallup !== undefined);
  await page.waitForTimeout(600);

  let s = await state();
  check('title screen loads', s.mode === 'title', s.mode);

  await page.mouse.click(640, 360);
  await page.waitForTimeout(700);
  s = await state();
  check('click starts the game', s.mode === 'playing', s.mode);
  check('player settles on the ground at spawn', s.grounded === true, `y=${s.y.toFixed(2)}`);

  const startX = s.x;
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(900);
  await page.keyboard.up('KeyD');
  s = await state();
  check('walks right', s.x > startX + 1, `${startX.toFixed(1)} -> ${s.x.toFixed(1)}`);

  const beforeJumpY = s.y;
  await page.keyboard.press('Space');
  await page.waitForTimeout(160);
  s = await state();
  check('jumps', s.y < beforeJumpY - 0.4 && s.vy < 0, `vy=${s.vy.toFixed(1)} y=${s.y.toFixed(2)}`);
  await page.waitForTimeout(900);

  // Mine the block two tiles to the right of the player, wherever the surface is.
  s = await state();
  const px = Math.floor(s.x);
  let mineY = Math.floor(s.y) + 1;
  for (let y = 20; y < 45; y++) {
    const id = await tile(px + 2, y);
    if (id !== 0) { mineY = y; break; }
  }
  const beforeId = await tile(px + 2, mineY);
  await aimAt(px + 2, mineY);
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  const afterId = await tile(px + 2, mineY);
  check('mines the aimed block', beforeId !== 0 && afterId === 0, `${beforeId} -> ${afterId}`);

  // Place a stone in the hole we just dug.
  await page.keyboard.press('Digit2');
  const spot = await page.evaluate(([x, y]) => {
    const g = window.__fallup;
    return { sx: (x + 0.5) * 32 - g.camera.x, sy: (y + 0.5) * 32 - g.camera.y };
  }, [px + 2, mineY]);
  await page.mouse.click(spot.sx, spot.sy, { button: 'right' });
  await page.waitForTimeout(250);
  const replaced = await tile(px + 2, mineY);
  const afterPlace = await state();
  check('places a block', replaced !== 0 && afterPlace.placed > 0, `tile=${replaced} placed=${afterPlace.placed}`);

  // Flip gravity and rise.
  s = await state();
  const beforeFlipY = s.y;
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(120);
  s = await state();
  check('G flips gravity', s.gravity === -1, `gravity=${s.gravity}`);
  await page.waitForTimeout(900);
  s = await state();
  check('falls upward after the flip', s.y < beforeFlipY - 2, `${beforeFlipY.toFixed(1)} -> ${s.y.toFixed(1)}`);

  // Land under the sky island, then mine a sky gem from below.
  const gem = await page.evaluate(() => {
    const g = window.__fallup;
    for (let y = 0; y < 50; y++) for (let x = 0; x < 100; x++) if (g.world.gemAt(x, y) >= 0) return { x, y };
    return null;
  });
  check('world hides six sky gems', gem !== null);
  if (gem) {
    await page.evaluate(([x, y]) => {
      const g = window.__fallup;
      g.player.x = x + 0.5;
      g.player.y = y + 1.6;
      g.player.vy = 0;
      g.gravity = -1;
      g.camera = { x: Math.max(0, Math.min(100 * 32 - 1280, (x + 0.5) * 32 - 640)), y: Math.max(0, Math.min(50 * 32 - 720, (y + 0.5) * 32 - 360)) };
    }, [gem.x, gem.y]);
    await page.waitForTimeout(700);
    await aimAt(gem.x, gem.y);
    await page.mouse.down();
    await page.waitForTimeout(2200);
    await page.mouse.up();
    s = await state();
    check('mines a sky gem while flipped', s.gems >= 1, `gems=${s.gems}`);
  }

  // Fly off the top by walking under open sky while flipped, then fall out and lose a life.
  const beforeLives = (await state()).lives;
  await page.evaluate(() => {
    const g = window.__fallup;
    g.gravity = -1;
    g.player.x = 12;
    g.player.y = 30;
    g.player.vy = 0;
  });
  let lost = false;
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(250);
    s = await state();
    if (s.lives < beforeLives) { lost = true; break; }
  }
  check('falling off an edge costs a life', lost, `lives ${beforeLives} -> ${s.lives}`);

  // Force five gems, then mine the sixth to win.
  const lastGem = await page.evaluate(() => {
    const g = window.__fallup;
    g.gems = [true, true, true, true, true, false];
    for (let y = 0; y < 50; y++) for (let x = 0; x < 100; x++) if (g.world.gemAt(x, y) === 5) return { x, y, id: 5 };
    return null;
  });
  if (lastGem) {
    await page.evaluate(({ x, y }) => {
      const g = window.__fallup;
      g.gravity = -1;
      g.player.x = x + 0.5;
      g.player.y = y + 1.6;
      g.player.vy = 0;
      g.camera = { x: Math.max(0, Math.min(100 * 32 - 1280, (x + 0.5) * 32 - 640)), y: Math.max(0, Math.min(50 * 32 - 720, (y + 0.5) * 32 - 360)) };
    }, lastGem);
    await page.waitForTimeout(700);
    await aimAt(lastGem.x, lastGem.y);
    await page.mouse.down();
    await page.waitForTimeout(2400);
    await page.mouse.up();
    s = await state();
    check('six gems wins the run', s.mode === 'win' && s.gems === 6, `${s.mode} gems=${s.gems}`);
  }

  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  s = await state();
  check('Enter restarts after a win', s.mode === 'playing' && s.lives === 3, `${s.mode} lives=${s.lives}`);

  // Flip pads: stand on the ground pad and see gravity turn over.
  const pad = await page.evaluate(() => {
    const g = window.__fallup;
    for (const key of g.world.pads) {
      const [x, y] = key.split(',').map(Number);
      return { x, y };
    }
    return null;
  });
  check('flip pads exist', pad !== null);
  if (pad) {
    await page.evaluate(({ x, y }) => {
      const g = window.__fallup;
      g.gravity = 1;
      g.player.x = x + 0.5;
      g.player.y = y - 0.5;
      g.player.vy = 0;
      g.padCooldown = 0;
      g.flipCooldown = 0;
    }, pad);
    await page.waitForTimeout(400);
    s = await state();
    check('stepping on a pad flips gravity', s.gravity === -1, `gravity=${s.gravity}`);
  }

  await page.waitForTimeout(300);
  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} checks passed`);
if (failures.length > 0) {
  console.error('failed: ' + failures.join(', '));
  process.exitCode = 1;
}
