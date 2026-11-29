// Everything the player sees: the dusk sky and its parallax islands, the tile islands, the explorer,
// sparks, the aiming brackets and the HUD, then the title, pause, win and game-over panels. The world
// is drawn in one softened palette; the only bright things are the six gems and the flip chevrons.

import { BLOCK, BLOCKS, GEMS, HOTBAR, HOTBAR_NAMES, LIVES, TILE, UI, VIEW, WORLD } from './config.js';
import { hash2, mulberry32 } from './rng.js';

const FONT = "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif";
const GEM_TEX = { size: TILE };

/** Rounded rectangle path, with a fallback for browsers without ctx.roundRect. */
function rr(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, radius);
  else {
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}

function text(ctx, str, x, y, size, color, weight = 'bold', align = 'center') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** A four-pointed diamond, the shape of every gem in the game. */
function diamond(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
}

function drawGem(ctx, cx, cy, rx, ry, gem, collected, clock) {
  const pulse = 0.75 + Math.sin(clock * 2.6 + cx * 0.02) * 0.25;
  if (collected) {
    ctx.save();
    ctx.globalAlpha = 0.35 * pulse;
    ctx.fillStyle = gem.glow;
    ctx.beginPath();
    ctx.arc(cx, cy, rx * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  diamond(ctx, cx, cy, rx, ry);
  ctx.fillStyle = collected ? gem.color : 'rgba(9,14,26,0.9)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = collected ? gem.glow : 'rgba(247,239,220,0.24)';
  ctx.stroke();
  if (collected) {
    // Facets: a lighter top-left half and a white glint.
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx - rx, cy);
    ctx.lineTo(cx, cy + ry);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx - rx * 0.35, cy - ry * 0.1);
    ctx.lineTo(cx, cy - ry * 0.05);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry * 0.55);
    ctx.lineTo(cx - rx * 0.32, cy);
    ctx.lineTo(cx, cy + ry * 0.55);
    ctx.lineTo(cx + rx * 0.32, cy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = VIEW.width;
    canvas.height = VIEW.height;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.textures = new Map();
    this.gemTextures = [];
    this.skySeed = 1;
  }

  /** A cached TILE x TILE canvas for one block, painted deterministically from its id. */
  texture(id) {
    if (this.textures.has(id)) return this.textures.get(id);
    const block = BLOCKS[id];
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const g = c.getContext('2d');
    const rng = mulberry32(9001 + id * 733);
    if (!block.base) {
      this.textures.set(id, c);
      return c;
    }
    g.fillStyle = block.base;
    g.fillRect(0, 0, TILE, TILE);
    // Shade the lower and right edges a touch: every block reads as a little cube.
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(0, TILE - 3, TILE, 3);
    g.fillRect(TILE - 3, 0, 3, TILE);

    const speckles = (count, color, maxSize = 3) => {
      g.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const x = Math.floor(rng() * TILE);
        const y = Math.floor(rng() * TILE);
        const s = 1 + Math.floor(rng() * maxSize);
        g.fillRect(x, y, s, s);
      }
    };

    switch (id) {
      case BLOCK.GRASS: {
        g.fillStyle = block.top;
        g.fillRect(0, 0, TILE, 11);
        g.fillStyle = block.shade;
        for (let x = 0; x < TILE; x += 4) g.fillRect(x, 9 + Math.floor(rng() * 4), 3, 3);
        speckles(18, 'rgba(0,0,0,0.14)', 2);
        speckles(10, 'rgba(255,255,255,0.14)', 2);
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.fillRect(0, 0, TILE, 2);
        break;
      }
      case BLOCK.SKYGRASS: {
        g.fillStyle = block.top;
        g.fillRect(0, 0, TILE, 7);
        g.fillStyle = block.shade;
        g.fillRect(0, 7, TILE, 3);
        g.fillStyle = block.top;
        g.fillRect(0, TILE - 7, TILE, 7);
        speckles(14, 'rgba(255,255,255,0.16)', 2);
        speckles(10, 'rgba(0,0,0,0.16)', 2);
        break;
      }
      case BLOCK.LEAVES: {
        g.fillStyle = block.base;
        g.fillRect(0, 0, TILE, TILE);
        for (let i = 0; i < 9; i++) {
          g.fillStyle = i % 2 ? block.shade : 'rgba(255,255,255,0.12)';
          g.beginPath();
          g.arc(rng() * TILE, rng() * TILE, 3 + rng() * 5, 0, Math.PI * 2);
          g.fill();
        }
        break;
      }
      case BLOCK.WOOD: {
        g.fillStyle = block.base;
        g.fillRect(0, 0, TILE, TILE);
        for (let i = 0; i < 6; i++) {
          g.fillStyle = i % 2 ? block.shade : 'rgba(255,255,255,0.1)';
          g.fillRect(3 + Math.floor(rng() * 26), 0, 1 + Math.floor(rng() * 2), TILE);
        }
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(0, 15, TILE, 2);
        break;
      }
      case BLOCK.SAND: {
        speckles(40, 'rgba(0,0,0,0.1)', 2);
        speckles(24, 'rgba(255,255,255,0.28)', 1);
        g.fillStyle = 'rgba(0,0,0,0.1)';
        for (let y = 7; y < TILE; y += 9) g.fillRect(0, y, TILE, 1);
        break;
      }
      case BLOCK.DIRT: {
        speckles(36, 'rgba(0,0,0,0.18)', 3);
        speckles(20, 'rgba(255,255,255,0.1)', 2);
        break;
      }
      case BLOCK.STONE:
      case BLOCK.SKYSTONE: {
        speckles(44, 'rgba(0,0,0,0.16)', 3);
        speckles(22, 'rgba(255,255,255,0.1)', 2);
        if (id === BLOCK.SKYSTONE) {
          g.strokeStyle = 'rgba(150,200,255,0.16)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(6, 24);
          g.lineTo(15, 8);
          g.lineTo(26, 20);
          g.stroke();
        }
        break;
      }
      default: {
        // Ores: stone with coloured blobs.
        if (block.shade) {
          const colors = [block.shade, 'rgba(255,255,255,0.35)'];
          for (let i = 0; i < 4; i++) {
            const cx = 6 + rng() * 20;
            const cy = 6 + rng() * 20;
            g.fillStyle = colors[i % 2];
            g.beginPath();
            g.arc(cx, cy, 2.5 + rng() * 2.5, 0, Math.PI * 2);
            g.fill();
          }
          speckles(16, 'rgba(0,0,0,0.15)', 2);
        }
      }
    }
    this.textures.set(id, c);
    return c;
  }

  /** A TILE x TILE gem block in one gem's colour, with a dark socket around it. */
  gemTexture(gem) {
    if (this.gemTextures[gem.name]) return this.gemTextures[gem.name];
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const g = c.getContext('2d');
    g.fillStyle = '#2b3352';
    g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, TILE - 3, TILE, 3);
    g.fillRect(TILE - 3, 0, 3, TILE);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(2, 2, TILE - 4, 2);
    g.save();
    g.translate(TILE / 2, TILE / 2);
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.beginPath();
    g.arc(0, 0, 11, 0, Math.PI * 2);
    g.fill();
    drawGem(g, 0, 0, 8, 10, gem, true, 0);
    g.restore();
    this.gemTextures[gem.name] = c;
    return c;
  }

  draw(game) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    this.drawSky(game);
    const shake = game.shake > 0.2 ? game.shake : 0;
    const sx = shake ? Math.sin(game.clock * 71) * shake : 0;
    const sy = shake ? Math.cos(game.clock * 53) * shake * 0.7 : 0;
    ctx.save();
    ctx.translate(-Math.round(game.camera.x) + sx, -Math.round(game.camera.y) + sy);
    this.drawWorld(game);
    this.drawParticles(game);
    this.drawPlayer(game);
    this.drawAim(game);
    ctx.restore();
    this.drawVignette();
    if (game.mode !== 'title') this.drawHud(game);
    this.drawToast(game);
    if (game.flipFlash > 0) {
      ctx.fillStyle = `rgba(95,224,200,${game.flipFlash * 0.12})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (game.hurtFlash > 0) {
      ctx.fillStyle = `rgba(255,60,80,${game.hurtFlash * 0.18})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (game.mode === 'title') this.drawTitle(game);
    else if (game.mode === 'paused') this.drawPaused();
    else if (game.mode === 'win') this.drawWin(game);
    else if (game.mode === 'over') this.drawOver(game);
  }

  // ---------------------------------------------------------------- sky

  drawSky(game) {
    const ctx = this.ctx;
    const cam = game.camera;
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, '#0a1024');
    grad.addColorStop(0.42, '#1d2b4d');
    grad.addColorStop(0.72, '#4b4a78');
    grad.addColorStop(1, '#c48577');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // Stars, denser at the top, twinkling on their own clocks.
    for (let i = 0; i < 120; i++) {
      const x = hash2(i, 3, 11) * VIEW.width;
      const y = hash2(i, 7, 13) * VIEW.height * 0.62;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(game.clock * (0.5 + hash2(i, 9, 5) * 1.6) + i));
      ctx.fillStyle = `rgba(226,236,255,${0.16 + tw * 0.55})`;
      const s = hash2(i, 5, 17) > 0.86 ? 2.4 : 1.4;
      ctx.fillRect(x, y, s, s);
    }

    // A warm low sun, half hidden by haze.
    const sunX = VIEW.width * 0.79 - cam.x * 0.04;
    const sunY = 196 - cam.y * 0.06;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255,226,164,0.9)');
    glow.addColorStop(0.22, 'rgba(255,190,120,0.35)');
    glow.addColorStop(1, 'rgba(255,170,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 190, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe6b0';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
    ctx.fill();

    this.drawFarIslands(game, 0.1, 0.2, '#202b4b', 0.55, 470);
    this.drawClouds(game, 0.18, 420, 0.16);
    this.drawFarIslands(game, 0.26, 0.34, '#2a3556', 0.8, 600);
    this.drawClouds(game, 0.4, 300, 0.11);
  }

  /** Soft drifting clouds made of overlapping ellipses. */
  drawClouds(game, parallax, baseY, alpha) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = `rgba(224,214,236,${alpha})`;
    for (let i = 0; i < 7; i++) {
      const span = VIEW.width + 700;
      const x = ((i * 277 + game.clock * 7 - game.camera.x * parallax) % span) - 240;
      const y = baseY + hash2(i, 4, 2) * 150 - game.camera.y * 0.05;
      const s = 0.7 + hash2(i, 8, 6) * 0.8;
      ctx.beginPath();
      ctx.ellipse(x, y, 90 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 70 * s, y - 12 * s, 60 * s, 17 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 70 * s, y + 5 * s, 55 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Distant floating rock silhouettes, scrolling slower than the world: the depth of the sky. */
  drawFarIslands(game, parallax, yFactor, color, alpha, baseY) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (let i = 0; i < 4; i++) {
      const span = VIEW.width + 900;
      const x = ((i * 421 - game.camera.x * parallax) % span) - 300;
      const y = baseY + i * 37 - game.camera.y * yFactor;
      const w = 150 + hash2(i, 2, 9) * 150;
      const h = 26 + hash2(i, 5, 4) * 24;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y);
      ctx.quadraticCurveTo(x, y - h, x + w / 2, y);
      ctx.quadraticCurveTo(x + w / 4, y + h * 1.9, x + w * 0.06, y + h * 2.6);
      ctx.quadraticCurveTo(x, y + h * 1.3, x - w * 0.08, y + h * 2.4);
      ctx.quadraticCurveTo(x - w / 3, y + h * 1.5, x - w / 2, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawVignette() {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.45, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95);
    g.addColorStop(0, 'rgba(5,8,18,0)');
    g.addColorStop(1, 'rgba(5,8,18,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  // ---------------------------------------------------------------- world

  drawWorld(game) {
    const ctx = this.ctx;
    const world = game.world;
    const cam = game.camera;
    const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
    const x1 = Math.min(WORLD.width - 1, Math.ceil((cam.x + VIEW.width) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
    const y1 = Math.min(WORLD.height - 1, Math.ceil((cam.y + VIEW.height) / TILE) + 1);

    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const id = world.get(tx, ty);
        if (id === BLOCK.AIR) continue;
        const px = tx * TILE;
        const py = ty * TILE;
        if (id === BLOCK.GEM) {
          const gemId = world.gemAt(tx, ty);
          const gem = GEMS[gemId] ?? GEMS[0];
          const tex = this.gemTexture(gem);
          ctx.drawImage(tex, px, py);
          const pulse = 0.5 + Math.sin(game.clock * 2.2 + tx) * 0.5;
          ctx.save();
          ctx.globalAlpha = 0.1 + pulse * 0.22;
          ctx.fillStyle = gem.color;
          ctx.beginPath();
          ctx.arc(px + TILE / 2, py + TILE / 2, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }
        if (id === BLOCK.PAD) {
          this.drawPad(game, tx, ty);
          continue;
        }
        const tex = this.texture(id);
        // Skygrass under the island's lowest tile is drawn upside down so its green faces the player below.
        if (id === BLOCK.SKYGRASS && !world.isSolid(tx, ty + 1)) {
          ctx.save();
          ctx.translate(px, py + TILE);
          ctx.scale(1, -1);
          ctx.drawImage(tex, 0, 0);
          ctx.restore();
        } else {
          ctx.drawImage(tex, px, py);
        }
      }
    }

    // Mining cracks grow over the aimed block as the pick bites in.
    if (game.mineTarget && game.mineProgress > 0.04) {
      this.drawCracks(game.mineTarget.x * TILE, game.mineTarget.y * TILE, game.mineProgress);
    }
  }

  drawPad(game, tx, ty) {
    const ctx = this.ctx;
    const x = tx * TILE;
    const y = ty * TILE;
    ctx.save();
    ctx.fillStyle = 'rgba(23,29,48,0.85)';
    rr(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(95,224,200,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const dir = game.gravity > 0 ? 1 : -1;
    for (let i = 0; i < 2; i++) {
      const phase = ((game.clock * 1.6 + i * 0.5) % 1);
      ctx.globalAlpha = 0.9 - phase * 0.7;
      ctx.fillStyle = UI.gold;
      const cy = y + 16 + dir * (phase * 18 - 9);
      ctx.beginPath();
      ctx.moveTo(x + 6, cy - dir * 5);
      ctx.lineTo(x + TILE - 6, cy - dir * 5);
      ctx.lineTo(x + TILE / 2, cy + dir * 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawCracks(x, y, progress) {
    const ctx = this.ctx;
    const stage = Math.min(4, Math.floor(progress * 4.4));
    if (stage <= 0) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(10,12,20,0.72)';
    ctx.lineWidth = 1.6;
    const lines = [
      [[16, 4], [13, 13], [18, 19], [15, 28]],
      [[4, 12], [12, 15], [8, 24]],
      [[27, 9], [21, 16], [26, 22]],
      [[6, 27], [15, 22], [23, 27]],
    ];
    for (let i = 0; i < stage; i++) {
      const line = lines[i];
      ctx.beginPath();
      line.forEach(([lx, ly], j) => (j === 0 ? ctx.moveTo(x + lx, y + ly) : ctx.lineTo(x + lx, y + ly)));
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- actors

  drawParticles(game) {
    const ctx = this.ctx;
    for (const p of game.particles.list) {
      const alpha = Math.max(0, Math.min(1, p.life / p.max));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.glow) {
        ctx.beginPath();
        ctx.arc(p.x * TILE, p.y * TILE, p.size * 1.7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(p.x * TILE - p.size / 2, p.y * TILE - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawPlayer(game) {
    const ctx = this.ctx;
    const p = game.player;
    const px = p.x * TILE;
    const py = p.y * TILE;
    const walkPhase = p.walk * 7.5;
    const moving = Math.abs(p.vx) > 0.4;
    const swing = moving && p.grounded ? Math.sin(walkPhase) * 4 : p.grounded ? 0 : 2.5;
    const bob = moving && p.grounded ? Math.abs(Math.sin(walkPhase)) * 1.4 : 0;

    ctx.save();
    ctx.translate(px, py - bob);
    ctx.scale(p.face, game.gravity);

    // Scarf tails, streaming behind the run.
    ctx.fillStyle = '#d8494f';
    ctx.beginPath();
    ctx.moveTo(-4, -18);
    ctx.quadraticCurveTo(-18 - Math.abs(p.vx) * 2, -20 + Math.sin(game.clock * 8) * 2, -22 - Math.abs(p.vx) * 2.5, -12);
    ctx.quadraticCurveTo(-15, -13, -3, -13);
    ctx.closePath();
    ctx.fill();

    // Backpack.
    ctx.fillStyle = '#3d4a68';
    rr(ctx, -17, -12, 11, 23, 4);
    ctx.fill();
    ctx.fillStyle = '#5b6b90';
    rr(ctx, -15, 6, 7, 6, 2);
    ctx.fill();

    // Legs and boots.
    ctx.fillStyle = '#c96a3d';
    rr(ctx, -9, 10, 8, 14 + swing * 0.4, 3);
    ctx.fill();
    rr(ctx, 1, 10, 8, 14 - swing * 0.4, 3);
    ctx.fill();
    ctx.fillStyle = '#2f3a52';
    rr(ctx, -10, 22 + swing * 0.4, 10, 5, 2);
    ctx.fill();
    rr(ctx, 0, 22 - swing * 0.4, 10, 5, 2);
    ctx.fill();

    // Body.
    ctx.fillStyle = '#e08148';
    rr(ctx, -11, -14, 22, 27, 6);
    ctx.fill();
    ctx.fillStyle = '#f7efdc';
    rr(ctx, -11, 1, 22, 4, 1);
    ctx.fill();
    ctx.fillStyle = '#5fe0c8';
    ctx.fillRect(-3, -9, 7, 5);

    // Arms.
    ctx.fillStyle = '#c96a3d';
    rr(ctx, -15, -9 - swing * 0.5, 6, 17, 3);
    ctx.fill();
    rr(ctx, 9, -9 + swing * 0.5, 6, 17, 3);
    ctx.fill();
    ctx.fillStyle = '#2f3a52';
    rr(ctx, -16, 6 - swing * 0.5, 8, 5, 2);
    ctx.fill();
    rr(ctx, 8, 6 + swing * 0.5, 8, 5, 2);
    ctx.fill();

    // Head, helmet and visor.
    ctx.fillStyle = '#f0cfa7';
    ctx.beginPath();
    ctx.arc(0, -26, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.arc(0, -27, 11.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dfe6f7';
    rr(ctx, -12, -28, 24, 4, 2);
    ctx.fill();
    ctx.fillStyle = '#16324a';
    rr(ctx, -8, -29, 15, 10, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,230,255,0.55)';
    rr(ctx, -6.5, -27.5, 5, 4, 2);
    ctx.fill();
    ctx.fillStyle = '#ffcf5c';
    ctx.beginPath();
    ctx.arc(10, -30, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(10, -30, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  drawAim(game) {
    const ctx = this.ctx;
    const aim = game.aim;
    if (!aim) return;
    if (!aim.inReach) return;
    const x = aim.x * TILE;
    const y = aim.y * TILE;
    const color = aim.solid ? UI.cream : 'rgba(247,239,220,0.45)';
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    const c = 8;
    const corners = [
      [x + 2, y + 2, c, 0, 0, c],
      [x + TILE - 2, y + 2, -c, 0, 0, c],
      [x + 2, y + TILE - 2, c, 0, 0, -c],
      [x + TILE - 2, y + TILE - 2, -c, 0, 0, -c],
    ];
    for (const [cx, cy, dx, dy, ex, ey] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy + dy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + ex, cy + ey);
      ctx.stroke();
    }
    if (aim.solid) {
      ctx.strokeStyle = 'rgba(255,207,92,0.7)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 4, y + 4, TILE - 8, TILE - 8);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- HUD

  drawHud(game) {
    const ctx = this.ctx;
    this.drawHearts(game);
    this.drawScore(game);
    this.drawGravity(game);
    this.drawGems(game);
    this.drawHotbar(game);
    this.drawHint();
  }

  drawHearts(game) {
    const ctx = this.ctx;
    for (let i = 0; i < LIVES; i++) {
      const x = 34 + i * 32;
      const y = 34;
      const filled = i < game.lives;
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.bezierCurveTo(-13, -3, -8, -14, 0, -6);
      ctx.bezierCurveTo(8, -14, 13, -3, 0, 7);
      ctx.closePath();
      ctx.fillStyle = filled ? UI.heart : 'rgba(13,19,34,0.7)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = filled ? '#ffd0d6' : 'rgba(247,239,220,0.3)';
      ctx.stroke();
      if (filled) {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-4, -4, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawScore(game) {
    text(this.ctx, 'SCORE', 26, 64, 12, UI.muted, 'bold', 'left');
    this.ctx.font = `900 28px ${FONT}`;
    this.ctx.fillStyle = UI.cream;
    this.ctx.textAlign = 'left';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillText(String(game.score).padStart(3, '0'), 26, 85);
    text(this.ctx, `BEST ${String(game.best).padStart(3, '0')}`, 26, 106, 12, UI.muted, 'bold', 'left');
  }

  drawGravity(game) {
    const ctx = this.ctx;
    const cx = VIEW.width / 2;
    const w = 238;
    const h = 62;
    const x = cx - w / 2;
    const y = 18;
    ctx.save();
    ctx.fillStyle = UI.panel;
    rr(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = game.gravity < 0 ? 'rgba(95,224,200,0.7)' : 'rgba(255,207,92,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const arrowX = x + 34;
    const arrowY = y + h / 2;
    const dir = game.gravity > 0 ? 1 : -1;
    ctx.fillStyle = game.gravity < 0 ? UI.teal : UI.gold;
    ctx.beginPath();
    ctx.moveTo(arrowX - 11, arrowY - dir * 11);
    ctx.lineTo(arrowX + 11, arrowY - dir * 11);
    ctx.lineTo(arrowX, arrowY + dir * 12);
    ctx.closePath();
    ctx.fill();

    text(ctx, 'GRAVITY', x + 82, y + 18, 12, UI.muted, 'bold', 'left');
    text(ctx, game.gravity > 0 ? 'DOWN' : 'UP', x + 58, y + 41, 25, game.gravity < 0 ? UI.teal : UI.gold, '900', 'left');
    // The G keycap on the pill's right edge.
    ctx.fillStyle = 'rgba(247,239,220,0.1)';
    rr(ctx, x + w - 52, y + 12, 38, 38, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,239,220,0.24)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, 'G', x + w - 33, y + 32, 20, UI.cream, '900');
    ctx.restore();
  }

  drawGems(game) {
    const ctx = this.ctx;
    const slot = 38;
    const gap = 8;
    const total = slot * 6 + gap * 5;
    const startX = VIEW.width - 28 - total;
    const y = 34;
    text(ctx, `SKY GEMS  ${game.gemCount}/6`, VIEW.width - 28, 18, 12, UI.muted, 'bold', 'right');
    for (let i = 0; i < 6; i++) {
      const x = startX + i * (slot + gap);
      ctx.fillStyle = 'rgba(13,19,34,0.7)';
      rr(ctx, x, y, slot, slot, 9);
      ctx.fill();
      ctx.strokeStyle = game.gems[i] ? 'rgba(255,255,255,0.4)' : UI.line;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawGem(ctx, x + slot / 2, y + slot / 2, 8, 11, GEMS[i], game.gems[i], game.clock + i);
    }
  }

  drawHotbar(game) {
    const ctx = this.ctx;
    const slot = 60;
    const gap = 8;
    const total = slot * 6 + gap * 5;
    const x0 = VIEW.width / 2 - total / 2;
    const y = VIEW.height - 78;
    ctx.save();
    ctx.fillStyle = UI.panel;
    rr(ctx, x0 - 12, y - 12, total + 24, slot + 24, 16);
    ctx.fill();
    ctx.strokeStyle = UI.line;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const x = x0 + i * (slot + gap);
      const selected = i === game.selected;
      const lift = selected ? 4 : 0;
      if (selected) {
        ctx.fillStyle = 'rgba(255,207,92,0.16)';
        rr(ctx, x - 3, y - lift - 3, slot + 6, slot + 6, 12);
        ctx.fill();
      }
      ctx.fillStyle = selected ? 'rgba(40,52,80,0.95)' : 'rgba(27,36,58,0.9)';
      rr(ctx, x, y - lift, slot, slot, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? UI.gold : 'rgba(247,239,220,0.14)';
      ctx.lineWidth = selected ? 2.5 : 1.2;
      ctx.stroke();
      const tex = this.texture(HOTBAR[i]);
      ctx.drawImage(tex, x + 8, y - lift + 5, 44, 44);
      text(ctx, String(i + 1), x + 8, y - lift + 8, 11, 'rgba(247,239,220,0.75)', 'bold', 'center');
    }
    text(ctx, HOTBAR_NAMES[game.selected].toUpperCase(), VIEW.width / 2, y + slot + 26, 13, UI.gold, 'bold');
    ctx.restore();
  }

  drawHint() {
    text(this.ctx, 'A/D move   W jump   G flip   hold click mine   Q place   Esc pause', 24, VIEW.height - 24, 12, 'rgba(169,182,205,0.75)', 'bold', 'left');
  }

  drawToast(game) {
    if (!game.toast || game.mode === 'title') return;
    const ctx = this.ctx;
    const alpha = Math.min(1, game.toast.time * 3);
    ctx.save();
    ctx.globalAlpha = alpha;
    const label = game.toast.text;
    ctx.font = `bold 15px ${FONT}`;
    const w = Math.min(560, ctx.measureText(label).width + 44);
    const x = VIEW.width / 2 - w / 2;
    const y = VIEW.height - 142;
    ctx.fillStyle = 'rgba(13,19,34,0.82)';
    rr(ctx, x, y, w, 34, 17);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,92,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, label, VIEW.width / 2, y + 18, 15, UI.cream, 'bold');
    ctx.restore();
  }

  // ---------------------------------------------------------------- screens

  drawTitle(game) {
    const ctx = this.ctx;
    ctx.save();
    const dim = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    dim.addColorStop(0, 'rgba(6,10,22,0.72)');
    dim.addColorStop(0.55, 'rgba(6,10,22,0.5)');
    dim.addColorStop(1, 'rgba(6,10,22,0.82)');
    ctx.fillStyle = dim;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // Logo: a heavy wordmark with the second half lifted, as if falling up.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 104px ${FONT}`;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText('FALLUP', VIEW.width / 2 + 5, 122 + 6);
    const logo = ctx.createLinearGradient(0, 60, 0, 150);
    logo.addColorStop(0, '#fff3d2');
    logo.addColorStop(0.55, '#ffcf5c');
    logo.addColorStop(1, '#f2944a');
    ctx.fillStyle = logo;
    ctx.fillText('FALLUP', VIEW.width / 2, 122);
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = UI.teal;
    ctx.letterSpacing = '6px';
    ctx.fillText('MINE  ·  BUILD  ·  FALL UP', VIEW.width / 2, 186);
    ctx.letterSpacing = '0px';

    // The control card.
    const panelW = 744;
    const panelX = VIEW.width / 2 - panelW / 2;
    const panelY = 218;
    const panelH = 268;
    ctx.fillStyle = 'rgba(11,17,31,0.8)';
    rr(ctx, panelX, panelY, panelW, panelH, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,92,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const rows = [
      ['A / D  or  ← →', 'walk the island'],
      ['W / Space', 'jump away from the surface'],
      ['Hold left-click', 'mine the aimed block'],
      ['Right-click / Q', 'place the chosen block'],
      ['1 – 6', 'choose a block'],
      ['G', 'flip gravity'],
      ['Esc', 'pause'],
    ];
    const colW = panelW / 2;
    rows.forEach(([keys, what], i) => {
      const col = i < 4 ? 0 : 1;
      const row = i < 4 ? i : i - 4;
      const x = panelX + 40 + col * colW;
      const y = panelY + 36 + row * 54;
      text(ctx, keys, x, y, 15, UI.gold, 'bold', 'left');
      text(ctx, what, x, y + 20, 14, UI.muted, 'bold', 'left');
    });

    // Start button.
    const bw = 300;
    const bh = 62;
    const bx = VIEW.width / 2 - bw / 2;
    const by = 512;
    const hover = game.input.mouse.x > bx && game.input.mouse.x < bx + bw && game.input.mouse.y > by && game.input.mouse.y < by + bh;
    const pulse = 0.5 + Math.sin(game.clock * 3) * 0.5;
    ctx.save();
    ctx.shadowColor = 'rgba(255,207,92,0.6)';
    ctx.shadowBlur = 18 + pulse * 16;
    ctx.fillStyle = hover ? '#ffe091' : UI.gold;
    rr(ctx, bx, by, bw, bh, 31);
    ctx.fill();
    ctx.restore();
    text(ctx, 'START', VIEW.width / 2, by + 25, 26, '#241a08', '900');
    text(ctx, 'click anywhere or press ENTER', VIEW.width / 2, by + 46, 11, 'rgba(36,26,8,0.75)', 'bold');

    text(ctx, 'Collect all six sky gems — press G to fall up onto the far island.', VIEW.width / 2, 622, 16, UI.cream, 'bold');
    text(ctx, `world ${game.seed}   ·   three lives   ·   the sky is a floor`, VIEW.width / 2, 650, 12, UI.muted, 'bold');
    ctx.restore();
  }

  drawPaused() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6,10,22,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 360;
    const h = 150;
    const x = VIEW.width / 2 - w / 2;
    const y = VIEW.height / 2 - h / 2;
    ctx.fillStyle = 'rgba(11,17,31,0.92)';
    rr(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,92,0.3)';
    ctx.stroke();
    text(ctx, 'PAUSED', VIEW.width / 2, y + 52, 34, UI.gold, '900');
    text(ctx, 'Esc or Enter to keep digging', VIEW.width / 2, y + 96, 14, UI.muted, 'bold');
  }

  drawWin(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6,10,22,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Gem sparkles across the panel.
    for (let i = 0; i < 40; i++) {
      const x = hash2(i, 2, 7) * VIEW.width;
      const y = ((game.clock * (18 + i) + hash2(i, 4, 9) * VIEW.height) % VIEW.height);
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(game.clock * 2 + i));
      ctx.fillStyle = GEMS[i % 6].color;
      ctx.fillRect(x, y, 3, 3);
    }
    ctx.globalAlpha = 1;

    const w = 640;
    const h = 430;
    const x = VIEW.width / 2 - w / 2;
    const y = VIEW.height / 2 - h / 2;
    ctx.fillStyle = 'rgba(11,17,31,0.94)';
    rr(ctx, x, y, w, h, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,92,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    text(ctx, 'SKY CLEARED', VIEW.width / 2, y + 58, 46, UI.gold, '900');
    text(ctx, 'All six gems pulled out of the upside-down island.', VIEW.width / 2, y + 96, 14, UI.muted, 'bold');
    for (let i = 0; i < 6; i++) {
      const gx = x + 92 + i * 91;
      drawGem(ctx, gx, y + 142, 15, 20, GEMS[i], true, game.clock + i);
    }
    text(ctx, `SCORE  ${game.score}`, VIEW.width / 2, y + 212, 34, UI.cream, '900');
    text(ctx, `ores ${game.oresMined}   ·   blocks placed ${game.blocksPlaced}   ·   ${this.timeText(game.elapsed)}`, VIEW.width / 2, y + 248, 14, UI.muted, 'bold');
    text(ctx, game.score >= game.best && game.score > 0 ? 'NEW BEST' : `best ${game.best}`, VIEW.width / 2, y + 274, 12, UI.teal, 'bold');

    const bw = 280;
    const bh = 56;
    const bx = VIEW.width / 2 - bw / 2;
    const by = y + 316;
    ctx.fillStyle = UI.gold;
    rr(ctx, bx, by, bw, bh, 28);
    ctx.fill();
    text(ctx, 'PLAY AGAIN', VIEW.width / 2, by + 21, 21, '#241a08', '900');
    text(ctx, 'click or press ENTER', VIEW.width / 2, by + 40, 10, 'rgba(36,26,8,0.72)', 'bold');
  }

  drawOver(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6,10,22,0.68)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 600;
    const h = 360;
    const x = VIEW.width / 2 - w / 2;
    const y = VIEW.height / 2 - h / 2;
    ctx.fillStyle = 'rgba(11,17,31,0.94)';
    rr(ctx, x, y, w, h, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,93,108,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, 'OUT OF LIVES', VIEW.width / 2, y + 66, 42, UI.danger, '900');
    text(ctx, 'The sky kept the rest of your gems.', VIEW.width / 2, y + 104, 15, UI.muted, 'bold');
    text(ctx, `SCORE  ${game.score}`, VIEW.width / 2, y + 160, 32, UI.cream, '900');
    text(ctx, `gems ${game.gemCount}/6   ·   ores ${game.oresMined}   ·   placed ${game.blocksPlaced}`, VIEW.width / 2, y + 194, 14, UI.muted, 'bold');
    text(ctx, `best ${game.best}`, VIEW.width / 2, y + 220, 12, UI.teal, 'bold');
    const bw = 280;
    const bh = 56;
    const bx = VIEW.width / 2 - bw / 2;
    const by = y + 254;
    ctx.fillStyle = UI.gold;
    rr(ctx, bx, by, bw, bh, 28);
    ctx.fill();
    text(ctx, 'TRY AGAIN', VIEW.width / 2, by + 21, 21, '#241a08', '900');
    text(ctx, 'click or press ENTER', VIEW.width / 2, by + 40, 10, 'rgba(36,26,8,0.72)', 'bold');
  }

  timeText(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
}

export { GEM_TEX, diamond };
