// Fallup's renderer: the whole picture, drawn with the 2D canvas API only. One palette, one
// light source (a warm sun behind the sky island), and one rule for every tile — the face you
// can see takes the light, the face you cannot takes the shadow. Nothing here changes the
// world; the renderer only reads the game and paints what the run already knows.

import { BLOCK, BLOCKS, GEMS, HOTBAR, HOTBAR_NAMES, LIVES, SKY, TILE, UI, VIEW, WORLD } from './config.js';
import { hash2 } from './rng.js';

const TAU = Math.PI * 2;
const FONT = '"Segoe UI", "Trebuchet MS", system-ui, sans-serif';
const FONT_MONO = 'ui-monospace, "Cascadia Mono", "SFMono-Regular", Consolas, monospace';

/** Block ids that hide a metal or mineral in a stone shell. */
const ORE_IDS = new Set([BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD, BLOCK.CRYSTAL, BLOCK.SKYSILVER, BLOCK.LUMEN]);

// ---------------------------------------------------------------------- colour helpers

/** A hex colour as 0..255 channels. */
function channels(hex) {
  const value = hex.replace('#', '');
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

/** `hex` mixed toward white when amount is positive, toward black when negative. */
function shade(hex, amount) {
  const { r, g, b } = channels(hex);
  if (amount >= 0) {
    const k = Math.min(1, amount);
    return `rgb(${Math.round(r + (255 - r) * k)},${Math.round(g + (255 - g) * k)},${Math.round(b + (255 - b) * k)})`;
  }
  const k = Math.max(0, 1 + amount);
  return `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
}

/** `hex` at an alpha, for washes and glows. */
function alpha(hex, a) {
  const { r, g, b } = channels(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Two hex colours blended in sRGB. */
function mix(hexA, hexB, t) {
  const a = channels(hexA);
  const b = channels(hexB);
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(a.r + (b.r - a.r) * k)},${Math.round(a.g + (b.g - a.g) * k)},${Math.round(a.b + (b.b - a.b) * k)})`;
}

// ---------------------------------------------------------------------- canvas helpers

/** A rounded-rectangle path; older canvases lack ctx.roundRect, so this is drawn by hand. */
function roundRect(ctx, x, y, w, h, r) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + k);
  ctx.lineTo(x + w, y + h - k);
  ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.lineTo(x, y + k);
  ctx.quadraticCurveTo(x, y, x + k, y);
  ctx.closePath();
}

/** One framed panel, the shape every HUD cluster and every screen uses. */
function panel(ctx, x, y, w, h, r = 14, fill = UI.panel, stroke = UI.line) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Set the current font in one call. */
function setFont(ctx, size, weight = 600, family = FONT) {
  ctx.font = `${weight} ${size}px ${family}`;
}

/** Centered text with manual letter spacing, since the canvas API does not space for us. */
function spacedText(ctx, text, cx, y, spacing) {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * Math.max(0, chars.length - 1);
  let x = cx - total / 2;
  const align = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, y);
    x += widths[i] + spacing;
  }
  ctx.textAlign = align;
}

/** Seconds as m:ss, for the win and pause screens. */
function clockText(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** A diamond, used for every gem slot and every gem icon. */
function diamond(ctx, cx, cy, r) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.78, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.78, cy);
  ctx.closePath();
}

/** A heart, for the lives row. */
function heart(ctx, cx, cy, r) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.72);
  ctx.bezierCurveTo(cx - r * 1.35, cy - r * 0.28, cx - r * 0.62, cy - r * 1.12, cx, cy - r * 0.4);
  ctx.bezierCurveTo(cx + r * 0.62, cy - r * 1.12, cx + r * 1.35, cy - r * 0.28, cx, cy + r * 0.72);
  ctx.closePath();
}

// ---------------------------------------------------------------------- scenery data

/** The far clouds: world-ish x, screen y, size, depth, speed and a soft seed. */
function makeClouds() {
  const list = [];
  for (let i = 0; i < 16; i++) {
    list.push({
      x: hash2(i, 3, 11) * 4200 - 600,
      y: 40 + hash2(i, 7, 23) * 470,
      scale: 0.55 + hash2(i, 13, 31) * 1.15,
      depth: 0.16 + hash2(i, 17, 41) * 0.3,
      opacity: 0.1 + hash2(i, 19, 53) * 0.2,
      tint: hash2(i, 23, 61),
    });
  }
  return list;
}

/** Pale pinpricks in the upper sky. */
function makeStars() {
  const list = [];
  for (let i = 0; i < 72; i++) {
    list.push({
      x: hash2(i, 29, 71) * VIEW.width,
      y: hash2(i, 31, 83) * VIEW.height * 0.52,
      r: 0.6 + hash2(i, 37, 97) * 1.1,
      phase: hash2(i, 41, 101) * TAU,
    });
  }
  return list;
}

/** Small drifting rocks in the far distance, for parallax and depth. */
function makeFarRocks() {
  const list = [];
  for (let i = 0; i < 5; i++) {
    list.push({
      x: -400 + hash2(i, 43, 107) * 3600,
      y: 130 + hash2(i, 47, 113) * 470,
      w: 46 + hash2(i, 53, 127) * 96,
      h: 12 + hash2(i, 59, 131) * 30,
      depth: 0.1 + hash2(i, 61, 137) * 0.12,
      opacity: 0.1 + hash2(i, 67, 139) * 0.12,
    });
  }
  return list;
}

/** A pre-rendered soft cloud puff, so the sky layer costs one drawImage per cloud. */
function makeCloudSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = 220;
  sprite.height = 110;
  const ctx = sprite.getContext('2d');
  const puffs = [
    [70, 72, 52, 26],
    [108, 58, 58, 34],
    [146, 70, 46, 24],
    [92, 80, 74, 22],
  ];
  for (const [x, y, rx, ry] of puffs) {
    const grad = ctx.createRadialGradient(x, y, 1, x, y, Math.max(rx, ry));
    grad.addColorStop(0, 'rgba(247,239,220,0.9)');
    grad.addColorStop(0.55, 'rgba(233,240,246,0.5)');
    grad.addColorStop(1, 'rgba(220,235,245,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  return sprite;
}

// ---------------------------------------------------------------------- the renderer

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    this.ctx = ctx;
    this.width = canvas.width || VIEW.width;
    this.height = canvas.height || VIEW.height;
    ctx.imageSmoothingEnabled = false;
    this.clouds = makeClouds();
    this.stars = makeStars();
    this.farRocks = makeFarRocks();
    this.cloudSprite = makeCloudSprite();
    this.sky = null;
    this.vignette = null;
    this.hurt = null;
    this.buildGradients();
  }

  /** The full-screen washes are built once; the canvas never changes size mid-run. */
  buildGradients() {
    const ctx = this.ctx;
    const sky = ctx.createLinearGradient(0, 0, 0, this.height);
    sky.addColorStop(0, '#0a1124');
    sky.addColorStop(0.26, '#1a3054');
    sky.addColorStop(0.52, '#3d7597');
    sky.addColorStop(0.76, '#7fb9c2');
    sky.addColorStop(0.92, '#c9d9c6');
    sky.addColorStop(1, '#f0d3a2');
    this.sky = sky;

    const vignette = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      this.height * 0.34,
      this.width / 2,
      this.height / 2,
      this.height * 0.86,
    );
    vignette.addColorStop(0, 'rgba(7,11,22,0)');
    vignette.addColorStop(1, 'rgba(7,11,22,0.46)');
    this.vignette = vignette;

    const hurt = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      this.height * 0.22,
      this.width / 2,
      this.height / 2,
      this.height * 0.78,
    );
    hurt.addColorStop(0, 'rgba(255,93,108,0)');
    hurt.addColorStop(1, 'rgba(255,60,80,0.55)');
    this.hurt = hurt;
  }

  /** Paint one whole frame of the game. */
  draw(game) {
    const ctx = this.ctx;
    // Staged screenshots use a frozen clock so every capture is the same picture.
    const time = game.staged ? game.stageInfo?.time ?? 2 : game.clock;
    const camera = this.cameraOf(game, time);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    this.drawSky(ctx, camera, game, time);
    this.drawWorld(ctx, game, camera, time);
    this.drawPads(ctx, game, camera, time);
    this.drawAim(ctx, game, camera, time);
    this.drawParticles(ctx, game, camera);
    this.drawStageMotes(ctx, game, camera, time);
    this.drawPlayer(ctx, game, camera, time);
    this.drawFlashes(ctx, game, time);
    this.drawHud(ctx, game, time);
    this.drawScreens(ctx, game, time);
  }

  /** The camera in pixels, with a deterministic shake offset while the run is live. */
  cameraOf(game, time) {
    const shake = game.staged ? 0 : game.shake ?? 0;
    return {
      x: game.camera.x + (shake > 0 ? Math.sin(time * 91) * shake : 0),
      y: game.camera.y + (shake > 0 ? Math.cos(time * 137) * shake * 0.55 : 0),
    };
  }

  // -------------------------------------------------------------------- sky and sun

  /** The gradient sky, its stars, the sun, the warm halo behind the sky island and the clouds. */
  drawSky(ctx, camera, game, time) {
    const w = this.width;
    const h = this.height;
    ctx.fillStyle = this.sky;
    ctx.fillRect(0, 0, w, h);

    // Stars thin out toward the horizon, and twinkle only slightly.
    for (const star of this.stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.7 + star.phase);
      const depth = 1 - star.y / (h * 0.52);
      ctx.fillStyle = `rgba(247,239,220,${(0.18 + depth * 0.3) * twinkle})`;
      ctx.fillRect(star.x, star.y, star.r, star.r);
    }

    // The sun sits high and to the right, drifting a little with the camera.
    const sunX = w * 0.86 - camera.x * 0.05;
    const sunY = 104 - camera.y * 0.06;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 250);
    sunHalo.addColorStop(0, 'rgba(255,236,190,0.55)');
    sunHalo.addColorStop(0.32, 'rgba(255,207,92,0.18)');
    sunHalo.addColorStop(1, 'rgba(255,207,92,0)');
    ctx.fillStyle = sunHalo;
    ctx.fillRect(sunX - 260, sunY - 260, 520, 520);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 38, 0, TAU);
    ctx.fillStyle = '#ffeec2';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sunX, sunY, 27, 0, TAU);
    ctx.fillStyle = '#fff8e4';
    ctx.fill();

    // The island's own halo: the sun is behind it, so its whole hull glows.
    const islandX = ((SKY.left + SKY.right) / 2) * TILE - camera.x;
    const islandY = SKY.bottom * TILE - camera.y;
    const halo = ctx.createRadialGradient(islandX, islandY - 90, 30, islandX, islandY - 90, 430);
    halo.addColorStop(0, 'rgba(255,240,205,0.3)');
    halo.addColorStop(0.55, 'rgba(255,220,150,0.12)');
    halo.addColorStop(1, 'rgba(255,210,140,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(islandX - 440, islandY - 530, 880, 880);

    this.drawFarRocks(ctx, camera);

    // Clouds slide at their own depth, wrapping across the view.
    const span = 2400;
    for (const cloud of this.clouds) {
      const raw = cloud.x - camera.x * cloud.depth - time * 7 * cloud.depth;
      const x = ((raw % span) + span) % span - 320;
      const y = cloud.y - camera.y * cloud.depth * 0.55;
      const width = 220 * cloud.scale;
      const height = 110 * cloud.scale;
      ctx.globalAlpha = cloud.opacity;
      ctx.drawImage(this.cloudSprite, x, y, width, height);
    }
    ctx.globalAlpha = 1;
  }

  /** Distant floating rocks, barely there: they only sell the height. */
  drawFarRocks(ctx, camera) {
    for (const rock of this.farRocks) {
      const x = rock.x - camera.x * rock.depth;
      const y = rock.y - camera.y * rock.depth * 0.7;
      ctx.globalAlpha = rock.opacity;
      ctx.fillStyle = '#22405c';
      ctx.beginPath();
      ctx.moveTo(x - rock.w / 2, y);
      ctx.quadraticCurveTo(x - rock.w * 0.3, y - rock.h, x, y - rock.h * 0.55);
      ctx.quadraticCurveTo(x + rock.w * 0.3, y - rock.h, x + rock.w / 2, y);
      ctx.quadraticCurveTo(x + rock.w * 0.2, y + rock.h * 0.9, x, y + rock.h * 0.7);
      ctx.quadraticCurveTo(x - rock.w * 0.2, y + rock.h * 0.9, x - rock.w / 2, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // -------------------------------------------------------------------- the tile world

  /** Every visible solid tile, painted with its exposed faces lit and its body textured. */
  drawWorld(ctx, game, camera, time) {
    const world = game.world;
    const x0 = Math.max(0, Math.floor(camera.x / TILE));
    const y0 = Math.max(0, Math.floor(camera.y / TILE));
    const x1 = Math.min(WORLD.width - 1, Math.ceil((camera.x + this.width) / TILE));
    const y1 = Math.min(WORLD.height - 1, Math.ceil((camera.y + this.height) / TILE));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const id = world.get(tx, ty);
        if (id === BLOCK.AIR || id === BLOCK.PAD) continue;
        const px = Math.round(tx * TILE - camera.x);
        const py = Math.round(ty * TILE - camera.y);
        this.drawBlock(ctx, game, world, id, tx, ty, px, py, time);
      }
    }
  }

  /**
   * One tile. The body is the block's mid tone, lifted or dropped by a stable per-tile hash;
   * the upward face is brighter, the sides sit in the middle and the underside is darkest.
   * Grass and skygrass paint their living band on whichever face is open — the sky island is
   * walked on from below, so its band belongs at the bottom.
   */
  drawBlock(ctx, game, world, id, tx, ty, px, py, time) {
    const def = BLOCKS[id];
    if (!def || !def.base) return;
    if (id === BLOCK.GEM) {
      this.drawGemTile(ctx, world, tx, ty, px, py, time);
      return;
    }
    if (id === BLOCK.LUMEN) {
      this.drawLumenTile(ctx, world, tx, ty, px, py, time);
      return;
    }
    const seed = world.seed ?? 7;
    const variant = Math.floor(hash2(tx, ty, seed) * 4);
    const lift = (hash2(tx, ty, seed + 71) - 0.5) * 0.09;
    const upOpen = !world.isSolid(tx, ty - 1);
    const downOpen = !world.isSolid(tx, ty + 1);
    const leftOpen = !world.isSolid(tx - 1, ty);
    const rightOpen = !world.isSolid(tx + 1, ty);

    ctx.fillStyle = shade(def.base, lift);
    ctx.fillRect(px, py, TILE, TILE);

    this.textureTile(ctx, id, def, tx, ty, px, py, variant, seed);

    // Per-face lighting. The top band is a lit lip; the bottom is a shadow lip.
    if (upOpen) {
      const grad = ctx.createLinearGradient(0, py, 0, py + 9);
      grad.addColorStop(0, 'rgba(247,239,220,0.2)');
      grad.addColorStop(1, 'rgba(247,239,220,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, TILE, 9);
    }
    if (downOpen) {
      const grad = ctx.createLinearGradient(0, py + TILE - 9, 0, py + TILE);
      grad.addColorStop(0, 'rgba(6,10,18,0)');
      grad.addColorStop(1, 'rgba(6,10,18,0.34)');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py + TILE - 9, TILE, 9);
    }
    if (leftOpen) {
      ctx.fillStyle = 'rgba(6,10,18,0.1)';
      ctx.fillRect(px, py, 3, TILE);
    }
    if (rightOpen) {
      ctx.fillStyle = 'rgba(6,10,18,0.16)';
      ctx.fillRect(px + TILE - 3, py, 3, TILE);
    }

    // The living band, on the open face of grass and skygrass.
    if (def.top && (id === BLOCK.GRASS || id === BLOCK.SKYGRASS)) {
      if (upOpen) this.drawGrassBand(ctx, def.top, px, py, variant, true);
      if (downOpen) this.drawGrassBand(ctx, def.top, px, py + TILE - 10, variant, false);
    }

    // Rim light on every exposed edge: the sun catches the top face, the underside falls dark.
    if (upOpen) {
      ctx.fillStyle = 'rgba(255,248,226,0.2)';
      ctx.fillRect(px, py, TILE, 2);
    }
    if (downOpen) {
      ctx.fillStyle = 'rgba(6,10,18,0.42)';
      ctx.fillRect(px, py + TILE - 2, TILE, 2);
    }
    if (leftOpen) {
      ctx.fillStyle = 'rgba(255,248,226,0.06)';
      ctx.fillRect(px, py, 1.5, TILE);
    }
    if (rightOpen) {
      ctx.fillStyle = 'rgba(6,10,18,0.24)';
      ctx.fillRect(px + TILE - 1.5, py, 1.5, TILE);
    }

    // A crisp tile outline keeps every block readable, whichever way gravity points.
    ctx.strokeStyle = 'rgba(8,13,24,0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }

  /**
   * A grass lip with a couple of blades, along whichever face of the tile is open. The darker
   * seam sits on the inner edge: below the band on a top face, above it on an underside.
   */
  drawGrassBand(ctx, color, px, y, variant, seamBelow) {
    const h = 10;
    ctx.fillStyle = color;
    ctx.fillRect(px, y, TILE, h);
    ctx.fillStyle = shade(color, -0.22);
    ctx.fillRect(px, seamBelow ? y + h - 2 : y - 2, TILE, 2);
    ctx.fillStyle = shade(color, 0.18);
    for (let i = 0; i < 3; i++) {
      const bx = px + 3 + ((hash2(i, variant, 5) * 26) | 0);
      ctx.fillRect(bx, y + 2, 2, 5);
    }
  }

  /** Texture variety: a few deterministic variants per kind, chosen by the tile hash. */
  textureTile(ctx, id, def, tx, ty, px, py, variant, seed) {
    if (ORE_IDS.has(id)) {
      this.textureStone(ctx, tx, ty, px, py, seed);
      this.drawOre(ctx, id, def, tx, ty, px, py, variant, seed);
      return;
    }
    switch (id) {
      case BLOCK.DIRT:
        this.textureDirt(ctx, tx, ty, px, py, variant, seed);
        break;
      case BLOCK.STONE:
        this.textureStone(ctx, tx, ty, px, py, seed);
        break;
      case BLOCK.SAND:
        this.textureSand(ctx, tx, ty, px, py, variant, seed);
        break;
      case BLOCK.WOOD:
        this.textureWood(ctx, tx, ty, px, py, variant, seed);
        break;
      case BLOCK.LEAVES:
        this.textureLeaves(ctx, tx, ty, px, py, variant, seed);
        break;
      case BLOCK.GRASS:
      case BLOCK.SKYGRASS:
        this.textureDirt(ctx, tx, ty, px, py, variant, seed);
        break;
      case BLOCK.SKYSTONE:
        this.textureSkyStone(ctx, tx, ty, px, py, variant, seed);
        break;
      default:
        break;
    }
  }

  /** Dirt: small stones and a root or two. */
  textureDirt(ctx, tx, ty, px, py, variant, seed) {
    for (let i = 0; i < 6; i++) {
      const x = 2 + ((hash2(tx * 3 + i, ty + i, seed) * 27) | 0);
      const y = 2 + ((hash2(tx + i, ty * 5 + i, seed + 3) * 26) | 0);
      const size = 1 + ((variant + i) % 2);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(247,239,220,0.12)' : 'rgba(40,26,14,0.2)';
      ctx.fillRect(px + x, py + y, size + 1, size);
    }
    ctx.strokeStyle = 'rgba(40,26,14,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 4 + variant * 2, py + 20);
    ctx.lineTo(px + 13 + variant * 2, py + 24);
    ctx.stroke();
  }

  /** Stone: mottled patches and a thin fracture. */
  textureStone(ctx, tx, ty, px, py, seed) {
    for (let i = 0; i < 5; i++) {
      const x = 3 + ((hash2(tx + i * 2, ty + i, seed + 17) * 24) | 0);
      const y = 3 + ((hash2(tx + i, ty + i * 3, seed + 29) * 24) | 0);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(8,13,24,0.14)';
      ctx.fillRect(px + x, py + y, 4 + (i % 3), 3);
    }
    ctx.strokeStyle = 'rgba(8,13,24,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 8);
    ctx.lineTo(px + 11, py + 13);
    ctx.lineTo(px + 9, py + 21);
    ctx.stroke();
  }

  /** Sand: fine grains and one drifting ripple. */
  textureSand(ctx, tx, ty, px, py, variant, seed) {
    for (let i = 0; i < 10; i++) {
      const x = 2 + ((hash2(tx * 7 + i, ty, seed + 5) * 28) | 0);
      const y = 2 + ((hash2(tx, ty * 7 + i, seed + 11) * 28) | 0);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(92,72,32,0.18)';
      ctx.fillRect(px + x, py + y, 1, 1);
    }
    ctx.strokeStyle = 'rgba(92,72,32,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 2, py + 18 + variant);
    ctx.quadraticCurveTo(px + 10, py + 15 + variant, px + 17, py + 19 + variant);
    ctx.quadraticCurveTo(px + 24, py + 23 + variant, px + 30, py + 19 + variant);
    ctx.stroke();
  }

  /** Wood: vertical grain, a knot on one variant. */
  textureWood(ctx, tx, ty, px, py, variant, seed) {
    for (let i = 0; i < 4; i++) {
      const x = 4 + i * 7 + ((hash2(tx, ty + i, seed) * 2) | 0);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(40,24,10,0.22)' : 'rgba(255,225,180,0.09)';
      ctx.fillRect(px + x, py + 2, 2, TILE - 4);
    }
    if (variant % 2 === 1) {
      ctx.strokeStyle = 'rgba(40,24,10,0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px + 22, py + 12 + variant * 2, 3, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(40,24,10,0.16)';
    ctx.fillRect(px + 1, py + 1, TILE - 2, 2);
  }

  /** Leaves: clustered blobs in two greens with a couple of bright tips. */
  textureLeaves(ctx, tx, ty, px, py, variant, seed) {
    for (let i = 0; i < 7; i++) {
      const x = 5 + ((hash2(tx * 5 + i, ty, seed + 13) * 22) | 0);
      const y = 5 + ((hash2(tx, ty * 5 + i, seed + 19) * 22) | 0);
      const r = 4 + ((variant + i) % 3);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(20,70,40,0.3)' : 'rgba(160,230,160,0.14)';
      ctx.beginPath();
      ctx.arc(px + x, py + y, r, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(8,30,18,0.22)';
    ctx.fillRect(px, py, TILE, 2);
  }

  /** Skystone: cold, starry and a little cracked. */
  textureSkyStone(ctx, tx, ty, px, py, variant, seed) {
    for (let i = 0; i < 6; i++) {
      const x = 3 + ((hash2(tx + i, ty * 3 + i, seed + 37) * 26) | 0);
      const y = 3 + ((hash2(tx * 3 + i, ty + i, seed + 43) * 26) | 0);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(220,235,255,0.2)' : 'rgba(10,16,38,0.22)';
      ctx.fillRect(px + x, py + y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(220,235,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 8 + variant, py + 22);
    ctx.lineTo(px + 16, py + 16);
    ctx.lineTo(px + 23 - variant, py + 9);
    ctx.stroke();
  }

  /** A metal or mineral: three or four facets of colour set into the stone. */
  drawOre(ctx, id, def, tx, ty, px, py, variant, seed) {
    const color = def.shade ?? '#dfe6f7';
    const count = 3 + (variant % 2);
    for (let i = 0; i < count; i++) {
      const x = px + 7 + ((hash2(tx * 9 + i, ty + i, seed + 59) * 17) | 0);
      const y = py + 7 + ((hash2(tx + i, ty * 9 + i, seed + 61) * 17) | 0);
      const rx = 2.6 + hash2(tx + i, ty + i, seed + 67) * 2.2;
      ctx.fillStyle = shade(color, -0.22);
      ctx.beginPath();
      ctx.ellipse(x, y, rx, rx * 0.82, 0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x - 0.6, y - 0.8, rx * 0.7, rx * 0.55, 0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(x - rx * 0.5, y - rx * 0.7, 1.5, 1.5);
    }
  }

  /** A sky gem in its socket: a faceted diamond with its own colour and a slow pulse. */
  drawGemTile(ctx, world, tx, ty, px, py, time) {
    const gemId = world.gemAt(tx, ty);
    const gem = GEMS[gemId] ?? GEMS[0];
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    const pulse = 0.72 + 0.28 * Math.sin(time * 2.6 + tx * 0.7);

    ctx.fillStyle = shade(BLOCKS[BLOCK.GEM].base, 0.02);
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(8,13,24,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
    glow.addColorStop(0, alpha(gem.glow, 0.5 * pulse));
    glow.addColorStop(1, alpha(gem.glow, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 28, cy - 28, 56, 56);
    ctx.restore();

    // Socket rim.
    ctx.strokeStyle = alpha(gem.color, 0.42);
    ctx.lineWidth = 1.5;
    diamond(ctx, cx, cy, 12.5);
    ctx.stroke();

    // The stone: a dark facet, the gem colour, and a bright crown.
    diamond(ctx, cx, cy + 1, 9.5);
    ctx.fillStyle = shade(gem.color, -0.3);
    ctx.fill();
    diamond(ctx, cx, cy, 8.6);
    ctx.fillStyle = gem.color;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx + 4, cy - 2);
    ctx.lineTo(cx, cy + 1);
    ctx.lineTo(cx - 4, cy - 2);
    ctx.closePath();
    ctx.fillStyle = gem.glow;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(cx - 4.5, cy - 5, 1.6, 1.6);

    // A small cross-glint, blinking with the pulse.
    ctx.globalAlpha = 0.35 + 0.35 * pulse;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + 11, cy - 9);
    ctx.lineTo(cx + 17, cy - 9);
    ctx.moveTo(cx + 14, cy - 12);
    ctx.lineTo(cx + 14, cy - 6);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Lumen: cyan crystal shards in dark rock, with a wide cold glow. */
  drawLumenTile(ctx, world, tx, ty, px, py, time) {
    const seed = world.seed ?? 7;
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    const pulse = 0.7 + 0.3 * Math.sin(time * 1.9 + ty * 0.9);
    ctx.fillStyle = shade(BLOCKS[BLOCK.LUMEN].base, -0.08);
    ctx.fillRect(px, py, TILE, TILE);
    this.textureStone(ctx, tx, ty, px, py, seed);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(cx, cy, 3, cx, cy, 34);
    glow.addColorStop(0, `rgba(134,247,228,${0.38 * pulse})`);
    glow.addColorStop(0.5, `rgba(95,224,200,${0.14 * pulse})`);
    glow.addColorStop(1, 'rgba(95,224,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 24, py - 24, TILE + 48, TILE + 48);
    ctx.restore();

    for (let i = 0; i < 3; i++) {
      const x = px + 7 + ((hash2(tx * 5 + i, ty, seed + 73) * 18) | 0);
      const y = py + 9 + ((hash2(tx, ty * 5 + i, seed + 79) * 15) | 0);
      const h = 6 + ((hash2(i, tx + ty, seed + 83) * 6) | 0);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2.6, y + h * 0.55);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x - 2.6, y + h * 0.55);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#86f7e4' : '#4fc3b0';
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(x - 0.6, y + 2, 1.2, 3);
    }

    ctx.strokeStyle = 'rgba(8,13,24,0.34)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }

  // -------------------------------------------------------------------- pads, aim, effects

  /** Flip pads: a small plate of warm metal with chevrons pointing to the new floor. */
  drawPads(ctx, game, camera, time) {
    for (const key of game.world.pads) {
      const [tx, ty] = key.split(',').map(Number);
      const px = tx * TILE - camera.x;
      const py = ty * TILE - camera.y;
      if (px < -TILE || py < -TILE || px > this.width + TILE || py > this.height + TILE) continue;
      const pulse = 0.6 + 0.4 * Math.sin(time * 3 + tx);
      roundRect(ctx, px + 4, py + 11, TILE - 8, 10, 5);
      ctx.fillStyle = '#2a2342';
      ctx.fill();
      ctx.strokeStyle = alpha(UI.gold, 0.55 + 0.35 * pulse);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = alpha(UI.gold, 0.7 * pulse + 0.3);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + 10, py + 19);
      ctx.lineTo(px + 16, py + 14);
      ctx.lineTo(px + 22, py + 19);
      ctx.moveTo(px + 10, py + 24);
      ctx.lineTo(px + 16, py + 19);
      ctx.lineTo(px + 22, py + 24);
      ctx.stroke();
    }
  }

  /** The aimed tile: brackets and a fill, plus the cracks of a block that is giving way. */
  drawAim(ctx, game, camera, time) {
    const aim = game.aim;
    if (!aim || game.mode !== 'playing' || game.staged) return;
    const px = aim.x * TILE - camera.x;
    const py = aim.y * TILE - camera.y;
    if (px < -TILE || py < -TILE || px > this.width + TILE || py > this.height + TILE) return;
    const tone = !aim.inReach ? UI.danger : aim.solid ? UI.cream : UI.gold;
    const pulse = 0.6 + 0.4 * Math.sin(time * 6);

    ctx.save();
    ctx.globalAlpha = aim.inReach ? 0.5 + 0.3 * pulse : 0.32;
    ctx.fillStyle = alpha(tone, 0.16);
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = tone;
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    // Corner brackets, longer and brighter than the frame.
    ctx.lineWidth = 3;
    const arm = 8;
    const corners = [
      [px + 1, py + 1, 1, 1],
      [px + TILE - 1, py + 1, -1, 1],
      [px + 1, py + TILE - 1, 1, -1],
      [px + TILE - 1, py + TILE - 1, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * arm);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * arm, cy);
      ctx.stroke();
    }
    ctx.restore();

    // Building: a ghost of the selected block where a placement would be legal.
    if (aim.inReach && !aim.solid) {
      const world = game.world;
      const supported =
        world.isSolid(aim.x - 1, aim.y) ||
        world.isSolid(aim.x + 1, aim.y) ||
        world.isSolid(aim.x, aim.y - 1) ||
        world.isSolid(aim.x, aim.y + 1);
      if (supported) {
        const ghost = BLOCKS[HOTBAR[game.selected]];
        if (ghost && ghost.base) {
          ctx.save();
          ctx.globalAlpha = 0.32 + 0.08 * Math.sin(time * 4);
          ctx.fillStyle = ghost.base;
          ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
          if (ghost.top) {
            ctx.fillStyle = ghost.top;
            ctx.fillRect(px + 2, py + 2, TILE - 4, 8);
          }
          ctx.globalAlpha = 1;
          ctx.strokeStyle = alpha(UI.gold, 0.7);
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
          ctx.setLineDash([]);
          ctx.restore();
        }
      }
    }

    // Mining cracks grow out of the nearest edge and thicken as the block weakens.
    const target = game.mineTarget;
    if (target && target.x === aim.x && target.y === aim.y && game.mineProgress > 0.02) {
      const progress = Math.min(1, game.mineProgress);
      ctx.save();
      ctx.beginPath();
      ctx.rect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.clip();
      ctx.strokeStyle = `rgba(10,14,24,${0.35 + progress * 0.4})`;
      ctx.lineWidth = 1 + progress * 1.6;
      for (let i = 0; i < 5; i++) {
        const a = hash2(i, Math.floor(progress * 10), 17) * TAU;
        let x = px + TILE / 2 + Math.cos(a) * 4;
        let y = py + TILE / 2 + Math.sin(a) * 4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let step = 0; step < 3; step++) {
          x += Math.cos(a + (step - 1) * 0.8) * (5 + progress * 5);
          y += Math.sin(a + (step - 1) * 0.8) * (5 + progress * 5);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
      // A hairline progress bar along the tile's bottom.
      ctx.fillStyle = alpha(UI.gold, 0.75);
      ctx.fillRect(px + 4, py + TILE - 5, (TILE - 8) * progress, 2);
    }
  }

  /** Every spark in the particle list, as a small square in its own colour. */
  drawParticles(ctx, game, camera) {
    for (const p of game.particles.list) {
      const a = Math.max(0, Math.min(1, p.life / p.max));
      const x = p.x * TILE - camera.x - p.size / 2;
      const y = p.y * TILE - camera.y - p.size / 2;
      if (x < -20 || y < -20 || x > this.width + 20 || y > this.height + 20) continue;
      if (p.glow) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = p.color;
        ctx.fillRect(x, y, p.size, p.size);
        ctx.restore();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.fillRect(x, y, p.size, p.size);
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Fixed, deterministic sparkles for the staged screenshots (the live run uses Particles). */
  drawStageMotes(ctx, game, camera, time) {
    if (!game.staged) return;
    const stage = game.stageInfo?.name ?? game.shot ?? 'start';
    if (stage === 'play') {
      const px = game.player.x * TILE - camera.x;
      const py = game.player.y * TILE - camera.y;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) {
        const a = hash2(i, 3, 31) * TAU;
        const dist = 22 + hash2(i, 5, 37) * 70;
        const x = px + Math.cos(a) * dist;
        const y = py + Math.sin(a) * dist * 0.8;
        const size = 1.6 + hash2(i, 7, 41) * 2.6;
        ctx.globalAlpha = 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(time * 3 + i));
        ctx.fillStyle = i % 3 === 0 ? UI.cream : UI.teal;
        ctx.fillRect(x, y, size, size);
      }
      ctx.restore();
    } else if (stage === 'end') {
      ctx.save();
      for (let i = 0; i < 30; i++) {
        const x = 330 + hash2(i, 11, 43) * 620;
        const y = 150 + ((hash2(i, 13, 47) * 400 + time * 12 * (0.4 + hash2(i, 17, 53))) % 400);
        const gem = GEMS[i % 6];
        ctx.globalAlpha = 0.18 + 0.35 * hash2(i, 19, 59);
        ctx.fillStyle = gem.color;
        ctx.fillRect(x, y, 3, 3);
      }
      ctx.restore();
    }
  }

  /** The player: a small suited miner whose feet always point along gravity. */
  drawPlayer(ctx, game, camera, time) {
    const player = game.player;
    const cx = player.x * TILE - camera.x;
    const cy = player.y * TILE - camera.y;
    const flipped = game.gravity < 0;
    const walking = Math.abs(player.vx) > 0.6;
    const bob = walking ? Math.sin(player.walk * 7) * 1.6 : Math.sin(time * 2.2) * 0.8;

    ctx.save();
    ctx.translate(cx, cy + bob);
    if (flipped) ctx.rotate(Math.PI);
    ctx.scale(player.face < 0 ? -1 : 1, 1);

    // Boots.
    const stride = walking ? Math.sin(player.walk * 14) * 3 : 0;
    ctx.fillStyle = '#2b3352';
    roundRect(ctx, -9, 15 + stride * 0.3, 8, 8, 3);
    ctx.fill();
    roundRect(ctx, 1, 15 - stride * 0.3, 8, 8, 3);
    ctx.fill();

    // Backpack.
    roundRect(ctx, -15, -9, 7, 18, 3);
    ctx.fillStyle = '#b9753c';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-13.5, -6, 2, 4);

    // Torso.
    roundRect(ctx, -10, -10, 20, 26, 7);
    ctx.fillStyle = '#e8eef7';
    ctx.fill();
    ctx.fillStyle = alpha(UI.teal, 0.55);
    ctx.fillRect(-7, -2, 14, 4);
    ctx.fillStyle = 'rgba(13,19,34,0.18)';
    ctx.fillRect(-8, 9, 16, 2);

    // Arm and pick, swinging with the walk.
    const swing = walking ? Math.sin(player.walk * 14) * 5 : Math.sin(time * 1.8) * 2;
    roundRect(ctx, 8, -7 + swing, 6, 15, 3);
    ctx.fillStyle = '#dbe4ee';
    ctx.fill();
    ctx.save();
    ctx.translate(13, 5 + swing);
    ctx.rotate(-0.5 + (walking ? Math.sin(player.walk * 14) * 0.25 : 0));
    ctx.fillStyle = '#8a5b34';
    ctx.fillRect(-1.5, -14, 3, 18);
    ctx.fillStyle = '#c3cad6';
    roundRect(ctx, -7, -17, 14, 5, 2);
    ctx.fill();
    ctx.restore();

    // Helmet and visor.
    ctx.beginPath();
    ctx.arc(0, -17, 10, 0, TAU);
    ctx.fillStyle = '#f2f6fb';
    ctx.fill();
    ctx.strokeStyle = 'rgba(13,19,34,0.3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2, -17, 6.5, -0.6, 1.7);
    ctx.fillStyle = '#1b3b4a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(3.6, -19, 2.4, 0, TAU);
    ctx.fillStyle = 'rgba(127,220,220,0.85)';
    ctx.fill();
    // Helmet lamp.
    ctx.beginPath();
    ctx.arc(7, -23, 2.2, 0, TAU);
    ctx.fillStyle = UI.gold;
    ctx.fill();
    if (flipped) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.3 + 0.2 * Math.sin(time * 5);
      ctx.beginPath();
      ctx.arc(0, 2, 18, 0, TAU);
      ctx.fillStyle = UI.teal;
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Speed streaks while falling hard.
    if (Math.abs(player.vy) > 13 && game.mode === 'playing') {
      ctx.save();
      ctx.strokeStyle = alpha(UI.cream, 0.2);
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const x = cx - 8 + i * 8;
        const y = cy - Math.sign(player.vy) * (30 + i * 6);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + Math.sign(player.vy) * 12);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** Gravity flip and damage washes, then a gentle vignette over everything. */
  drawFlashes(ctx, game, time) {
    const flip = game.staged ? game.stageInfo?.flash ?? 0 : game.flipFlash ?? 0;
    if (flip > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const wash = ctx.createLinearGradient(0, 0, 0, this.height);
      wash.addColorStop(0, alpha(UI.teal, 0.05 * flip));
      wash.addColorStop(0.5, alpha(UI.teal, 0.16 * flip));
      wash.addColorStop(1, alpha(UI.teal, 0.04 * flip));
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.strokeStyle = alpha(UI.cream, 0.14 * flip);
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const y = ((time * 900 + i * 160) % (this.height + 200)) - 100;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y - 40);
        ctx.stroke();
      }
      ctx.restore();
    }
    const hurt = game.staged ? 0 : game.hurtFlash ?? 0;
    if (hurt > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, hurt);
      ctx.fillStyle = this.hurt;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  // -------------------------------------------------------------------- HUD

  /** The in-run HUD: gems, lives, score, gravity, hotbar, toast. Hidden behind end screens. */
  drawHud(ctx, game, time) {
    if (game.mode !== 'playing' && game.mode !== 'paused') return;
    this.drawGemPanel(ctx, game, time);
    this.drawGravityPanel(ctx, game, time);
    this.drawHotbar(ctx, game, time);
    this.drawToast(ctx, game, time);
  }

  /** Top-left: the six gem slots, the hearts and the score. */
  drawGemPanel(ctx, game, time) {
    const x = 16;
    const y = 16;
    const w = 302;
    const h = 108;
    panel(ctx, x, y, w, h, 16);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    setFont(ctx, 11, 700, FONT_MONO);
    ctx.fillStyle = UI.muted;
    ctx.fillText('S K Y   G E M S', x + 16, y + 26);

    ctx.textAlign = 'right';
    setFont(ctx, 12, 700, FONT_MONO);
    ctx.fillStyle = UI.gold;
    ctx.fillText(`${game.gemCount} / 6`, x + w - 18, y + 26);

    for (let i = 0; i < 6; i++) {
      this.gemIcon(ctx, x + 32 + i * 39, y + 52, 9, GEMS[i], game.gems[i], time);
    }

    // Hearts.
    for (let i = 0; i < LIVES; i++) {
      const hx = x + 26 + i * 24;
      const hy = y + 82;
      heart(ctx, hx, hy + 2, 7);
      if (i < game.lives) {
        ctx.fillStyle = UI.heart;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(hx - 4, hy - 3, 2, 2);
      } else {
        ctx.strokeStyle = 'rgba(247,239,220,0.25)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    ctx.textAlign = 'right';
    setFont(ctx, 12, 600, FONT_MONO);
    ctx.fillStyle = UI.muted;
    ctx.fillText('SCORE', x + w - 78, y + 86);
    setFont(ctx, 18, 700, FONT_MONO);
    ctx.fillStyle = UI.cream;
    ctx.fillText(String(game.score), x + w - 18, y + 88);
    ctx.textAlign = 'left';
  }

  /** Top-right: a big arrow and the one word that matters. */
  drawGravityPanel(ctx, game, time) {
    const w = 194;
    const x = this.width - w - 16;
    const y = 16;
    const up = game.gravity < 0;
    panel(ctx, x, y, w, 90, 16, 'rgba(13,19,34,0.78)', alpha(up ? UI.teal : UI.gold, 0.4));

    const ax = x + 40;
    const ay = y + 50;
    ctx.save();
    ctx.translate(ax, ay);
    if (up) ctx.rotate(Math.PI);
    ctx.fillStyle = alpha(up ? UI.teal : UI.gold, 0.9);
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.lineTo(14, -2);
    ctx.lineTo(5, -2);
    ctx.lineTo(5, -18);
    ctx.lineTo(-5, -18);
    ctx.lineTo(-5, -2);
    ctx.lineTo(-14, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'left';
    setFont(ctx, 10, 700, FONT_MONO);
    ctx.fillStyle = UI.muted;
    ctx.fillText('G R A V I T Y', x + 76, y + 32);
    setFont(ctx, 24, 800);
    ctx.fillStyle = up ? UI.teal : UI.gold;
    ctx.fillText(up ? 'UP' : 'DOWN', x + 76, y + 62);

    // The key that does it.
    roundRect(ctx, x + w - 34, y + 44, 22, 22, 6);
    ctx.fillStyle = 'rgba(247,239,220,0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,239,220,0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    setFont(ctx, 12, 700, FONT_MONO);
    ctx.fillStyle = UI.cream;
    ctx.fillText('G', x + w - 23, y + 59);
  }

  /** Bottom: the six placeable blocks, the selected one raised and lit. */
  drawHotbar(ctx, game, time) {
    const slot = 50;
    const gap = 8;
    const total = 6 * slot + 5 * gap;
    const x = (this.width - total) / 2;
    const y = this.height - 76;

    panel(ctx, x - 12, y - 10, total + 24, slot + 20, 14, 'rgba(13,19,34,0.6)');

    for (let i = 0; i < 6; i++) {
      const sx = x + i * (slot + gap);
      const selected = i === game.selected;
      const sy = selected ? y - 5 : y;
      if (selected) {
        ctx.save();
        ctx.globalAlpha = 0.28 + 0.12 * Math.sin(time * 4);
        roundRect(ctx, sx - 3, sy - 3, slot + 6, slot + 6, 10);
        ctx.fillStyle = UI.gold;
        ctx.fill();
        ctx.restore();
      }
      roundRect(ctx, sx, sy, slot, slot, 9);
      ctx.fillStyle = selected ? 'rgba(30,42,66,0.95)' : 'rgba(19,28,46,0.9)';
      ctx.fill();
      ctx.strokeStyle = selected ? UI.gold : UI.line;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.stroke();

      this.drawBlockIcon(ctx, HOTBAR[i], sx + slot / 2, sy + slot / 2 + 1, 28);

      ctx.textAlign = 'left';
      setFont(ctx, 9, 700, FONT_MONO);
      ctx.fillStyle = selected ? UI.gold : 'rgba(169,182,205,0.75)';
      ctx.fillText(String(i + 1), sx + 6, sy + 13);
    }

    ctx.textAlign = 'center';
    setFont(ctx, 12, 600, FONT_MONO);
    ctx.fillStyle = UI.cream;
    ctx.fillText(HOTBAR_NAMES[game.selected] ?? '', this.width / 2, y - 20);
    ctx.textAlign = 'left';
  }

  /** A short message above the hotbar, fading in its last moments. */
  drawToast(ctx, game, time) {
    let message = null;
    let life = 1;
    if (game.staged) {
      message = game.stageInfo?.toast ?? null;
    } else if (game.toast) {
      message = game.toast.text;
      life = Math.min(1, game.toast.time * 2);
    }
    if (!message) return;
    ctx.save();
    ctx.globalAlpha = life;
    setFont(ctx, 14, 600);
    const width = Math.min(this.width - 80, ctx.measureText(message).width + 56);
    const x = (this.width - width) / 2;
    const y = this.height - 124;
    roundRect(ctx, x, y, width, 36, 18);
    ctx.fillStyle = 'rgba(13,19,34,0.82)';
    ctx.fill();
    ctx.strokeStyle = alpha(UI.teal, 0.35);
    ctx.lineWidth = 1;
    ctx.stroke();
    diamond(ctx, x + 20, y + 18, 5);
    ctx.fillStyle = UI.gold;
    ctx.fill();
    ctx.textAlign = 'center';
    setFont(ctx, 14, 600);
    ctx.fillStyle = UI.cream;
    ctx.fillText(message, x + width / 2 + 6, y + 23);
    ctx.restore();
    ctx.textAlign = 'left';
  }

  // -------------------------------------------------------------------- icons and screen parts

  /** A gem slot icon: dim outline when uncollected, lit facet when collected. */
  gemIcon(ctx, cx, cy, r, gem, collected, time) {
    if (collected) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.65 + 0.35 * Math.sin(time * 2.4 + cx * 0.05);
      const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 2.6);
      glow.addColorStop(0, alpha(gem.glow, 0.5 * pulse));
      glow.addColorStop(1, alpha(gem.glow, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(cx - r * 2.8, cy - r * 2.8, r * 5.6, r * 5.6);
      ctx.restore();
      diamond(ctx, cx, cy, r);
      ctx.fillStyle = gem.color;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.42, cy - r * 0.16);
      ctx.lineTo(cx, cy + r * 0.18);
      ctx.lineTo(cx - r * 0.42, cy - r * 0.16);
      ctx.closePath();
      ctx.fillStyle = gem.glow;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      diamond(ctx, cx, cy, r);
      ctx.stroke();
    } else {
      diamond(ctx, cx, cy, r);
      ctx.fillStyle = 'rgba(247,239,220,0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(169,182,205,0.42)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }

  /** A tiny two-tone swatch of a block, for the hotbar. */
  drawBlockIcon(ctx, id, cx, cy, size) {
    const def = BLOCKS[id];
    if (!def || !def.base) return;
    const x = cx - size / 2;
    const y = cy - size / 2;
    ctx.fillStyle = def.base;
    ctx.fillRect(x, y, size, size);
    if (def.top) {
      ctx.fillStyle = def.top;
      ctx.fillRect(x, y, size, size * 0.3);
      ctx.fillStyle = shade(def.top, -0.18);
      ctx.fillRect(x, y + size * 0.3 - 2, size, 2);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(x + 2, y + size * 0.38, size * 0.35, 2);
    ctx.fillStyle = 'rgba(8,13,24,0.2)';
    ctx.fillRect(x + size * 0.55, y + size * 0.62, size * 0.3, 3);
    if (ORE_IDS.has(id)) {
      ctx.fillStyle = def.shade ?? '#dfe6f7';
      ctx.fillRect(x + size * 0.58, y + size * 0.55, 4, 4);
      ctx.fillRect(x + size * 0.24, y + size * 0.66, 3, 3);
    }
    ctx.strokeStyle = 'rgba(8,13,24,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  }

  /** One label/value row on a summary screen. */
  statRow(ctx, label, value, x, y, width, options = {}) {
    const { valueColor = UI.cream, size = 15, valueSize = 15, valueWeight = 700 } = options;
    ctx.textAlign = 'left';
    setFont(ctx, size, 500);
    ctx.fillStyle = UI.muted;
    ctx.fillText(label, x, y);
    ctx.textAlign = 'right';
    setFont(ctx, valueSize, valueWeight, FONT_MONO);
    ctx.fillStyle = valueColor;
    ctx.fillText(String(value), x + width, y);
    ctx.textAlign = 'left';
  }

  /** The big action button at the foot of a screen. */
  actionButton(ctx, cx, y, w, h, label, time, color = UI.gold) {
    const x = cx - w / 2;
    ctx.save();
    ctx.globalAlpha = 0.16 + 0.1 * Math.sin(time * 2.6);
    roundRect(ctx, x - 7, y - 7, w + 14, h + 14, 18);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();

    roundRect(ctx, x, y, w, h, 14);
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, shade(color, 0.22));
    grad.addColorStop(1, shade(color, -0.1));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = alpha('#ffffff', 0.28);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    setFont(ctx, 20, 800, FONT_MONO);
    ctx.fillStyle = UI.ink;
    spacedText(ctx, label, cx, y + h / 2 + 7, 2);
    ctx.textAlign = 'left';
  }

  // -------------------------------------------------------------------- screens

  /** Title, pause, win and game-over overlays. */
  drawScreens(ctx, game, time) {
    switch (game.mode) {
      case 'title':
        this.drawTitle(ctx, game, time);
        break;
      case 'paused':
        this.drawPause(ctx, game, time);
        break;
      case 'win':
        this.drawWin(ctx, game, time);
        break;
      case 'over':
        this.drawOver(ctx, game, time);
        break;
      default:
        break;
    }
  }

  /** The title: name, the goal, the controls and one gold button. */
  drawTitle(ctx, game, time) {
    const w = this.width;
    const h = this.height;
    const wash = ctx.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, 'rgba(6,10,20,0.82)');
    wash.addColorStop(0.42, 'rgba(6,10,20,0.38)');
    wash.addColorStop(1, 'rgba(6,10,20,0.84)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    // Layered title: a deep shadow, a soft glow, then the gold gradient face.
    setFont(ctx, 108, 900);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(3,6,14,0.9)';
    spacedText(ctx, 'FALLUP', cx + 6, 186, 12);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = UI.gold;
    spacedText(ctx, 'FALLUP', cx, 182, 12);
    ctx.restore();
    const face = ctx.createLinearGradient(0, 96, 0, 186);
    face.addColorStop(0, '#fff8e4');
    face.addColorStop(0.55, UI.gold);
    face.addColorStop(1, '#e0a83c');
    setFont(ctx, 108, 900);
    ctx.fillStyle = face;
    spacedText(ctx, 'FALLUP', cx, 182, 12);

    setFont(ctx, 14, 700, FONT_MONO);
    ctx.fillStyle = UI.teal;
    spacedText(ctx, 'MINE  ·  BUILD  ·  FALL UP', cx, 222, 5);

    for (let i = 0; i < 6; i++) {
      this.gemIcon(ctx, cx - 75 + i * 30, 250, 7.5, GEMS[i], false, time);
    }

    // How to play, two tidy columns.
    panel(ctx, 352, 276, 576, 184, 18);
    ctx.textAlign = 'left';
    setFont(ctx, 11, 700, FONT_MONO);
    ctx.fillStyle = UI.gold;
    spacedText(ctx, 'HOW TO PLAY', cx, 304, 2);
    const rows = [
      ['A / D', 'move', '1 – 6', 'pick a block'],
      ['W / Space', 'jump', 'G', 'flip gravity'],
      ['Click (hold)', 'mine', 'Esc', 'pause'],
      ['Right-click / Q', 'place', 'M', 'sound on / off'],
    ];
    for (let i = 0; i < rows.length; i++) {
      const y = 336 + i * 28;
      const [keyA, descA, keyB, descB] = rows[i];
      setFont(ctx, 13, 700, FONT_MONO);
      ctx.fillStyle = UI.cream;
      ctx.fillText(keyA, 390, y);
      setFont(ctx, 13, 500);
      ctx.fillStyle = UI.muted;
      ctx.fillText(descA, 522, y);
      setFont(ctx, 13, 700, FONT_MONO);
      ctx.fillStyle = UI.cream;
      ctx.fillText(keyB, 690, y);
      setFont(ctx, 13, 500);
      ctx.fillStyle = UI.muted;
      ctx.fillText(descB, 760, y);
    }

    ctx.textAlign = 'center';
    setFont(ctx, 16, 500);
    ctx.fillStyle = UI.cream;
    ctx.fillText('Collect all six sky gems. Only the flip reaches them.', cx, 494);

    this.actionButton(ctx, cx, 514, 272, 58, 'START', time);
    setFont(ctx, 13, 500, FONT_MONO);
    ctx.fillStyle = UI.muted;
    ctx.fillText('click anywhere  ·  or press Enter', cx, 596);

    ctx.textAlign = 'left';
    setFont(ctx, 12, 600, FONT_MONO);
    ctx.fillStyle = UI.muted;
    ctx.fillText(game.best > 0 ? `BEST ${game.best}` : 'BEST —', 28, 694);
    ctx.textAlign = 'right';
    ctx.fillText('3 LIVES  ·  6 GEMS  ·  1 SKY', w - 28, 694);
    ctx.textAlign = 'left';
  }

  /** Pause: a quiet panel over the frozen run. */
  drawPause(ctx, game, time) {
    ctx.fillStyle = 'rgba(6,10,20,0.66)';
    ctx.fillRect(0, 0, this.width, this.height);
    const w = 560;
    const x = (this.width - w) / 2;
    const y = 172;
    panel(ctx, x, y, w, 378, 20, 'rgba(15,22,38,0.94)');

    ctx.textAlign = 'center';
    setFont(ctx, 42, 900);
    ctx.fillStyle = UI.gold;
    spacedText(ctx, 'PAUSED', this.width / 2, y + 64, 6);
    setFont(ctx, 13, 500, FONT_MONO);
    ctx.fillStyle = UI.muted;
    ctx.fillText('the sky can wait', this.width / 2, y + 90);

    const left = x + 48;
    const right = x + w - 48;
    const rowW = right - left;
    ctx.strokeStyle = UI.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, y + 112);
    ctx.lineTo(right, y + 112);
    ctx.stroke();

    this.statRow(ctx, 'Sky gems', `${game.gemCount} / 6`, left, y + 146, rowW);
    this.statRow(ctx, 'Score', game.score, left, y + 176, rowW, { valueColor: UI.gold });
    this.statRow(ctx, 'Lives', game.lives, left, y + 206, rowW, { valueColor: UI.heart });
    this.statRow(ctx, 'Time', clockText(game.elapsed), left, y + 236, rowW);

    ctx.textAlign = 'center';
    setFont(ctx, 15, 600);
    ctx.fillStyle = UI.cream;
    ctx.fillText('Esc or Enter — resume', this.width / 2, y + 288);
    setFont(ctx, 13, 500, FONT_MONO);
    ctx.fillStyle = UI.muted;
    ctx.fillText('R — restart the run    ·    M — sound', this.width / 2, y + 316);

    ctx.textAlign = 'center';
    setFont(ctx, 12, 500, FONT_MONO);
    ctx.fillStyle = 'rgba(169,182,205,0.7)';
    ctx.fillText('gravity is still', this.width / 2, y + 372);
    ctx.textAlign = 'left';
  }

  /** Win: all six gems, the score breakdown, one more run. */
  drawWin(ctx, game, time) {
    const w = this.width;
    const h = this.height;
    const glow = ctx.createRadialGradient(w / 2, 320, 40, w / 2, 320, 760);
    glow.addColorStop(0, 'rgba(255,207,92,0.2)');
    glow.addColorStop(0.5, 'rgba(6,10,20,0.72)');
    glow.addColorStop(1, 'rgba(4,7,14,0.9)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const pw = 680;
    const px = (w - pw) / 2;
    const py = 126;
    panel(ctx, px, py, pw, 476, 22, 'rgba(15,22,38,0.94)', alpha(UI.gold, 0.4));

    ctx.textAlign = 'center';
    setFont(ctx, 15, 700, FONT_MONO);
    ctx.fillStyle = UI.teal;
    spacedText(ctx, 'ALL SIX GEMS', w / 2, py + 42, 4);
    setFont(ctx, 48, 900);
    ctx.fillStyle = UI.gold;
    spacedText(ctx, 'SKY CLEARED', w / 2, py + 94, 4);
    setFont(ctx, 14, 500);
    ctx.fillStyle = UI.cream;
    ctx.fillText('You mined the sky and made it your floor.', w / 2, py + 122);

    for (let i = 0; i < 6; i++) {
      this.gemIcon(ctx, w / 2 - 145 + i * 58, py + 166, 13, GEMS[i], game.gems[i], time);
    }

    ctx.strokeStyle = UI.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 48, py + 206);
    ctx.lineTo(px + pw - 48, py + 206);
    ctx.stroke();

    const left = px + 48;
    const rowW = pw - 96;
    this.statRow(ctx, 'Sky gems', `${game.gemCount} × 100`, left, py + 238, rowW, { valueColor: UI.gold });
    this.statRow(ctx, 'Ores mined', game.oresMined, left, py + 266, rowW);
    this.statRow(ctx, 'Blocks placed', game.blocksPlaced, left, py + 294, rowW);

    ctx.strokeStyle = UI.line;
    ctx.beginPath();
    ctx.moveTo(left, py + 312);
    ctx.lineTo(left + rowW, py + 312);
    ctx.stroke();

    ctx.textAlign = 'left';
    setFont(ctx, 17, 700, FONT_MONO);
    ctx.fillStyle = UI.cream;
    ctx.fillText('T O T A L', left, py + 344);
    ctx.textAlign = 'right';
    setFont(ctx, 38, 800, FONT_MONO);
    ctx.fillStyle = UI.gold;
    ctx.fillText(String(game.score), left + rowW, py + 346);

    ctx.textAlign = 'center';
    setFont(ctx, 12, 600, FONT_MONO);
    ctx.fillStyle = UI.muted;
    ctx.fillText(`TIME ${clockText(game.elapsed)}   ·   BEST ${Math.max(game.best, game.score)}`, w / 2, py + 372);

    this.actionButton(ctx, w / 2, py + 392, 300, 50, 'RUN AGAIN', time);
    setFont(ctx, 11, 500, FONT_MONO);
    ctx.fillStyle = 'rgba(169,182,205,0.75)';
    ctx.fillText('Enter  ·  take the sky once more', w / 2, py + 470);
    ctx.textAlign = 'left';
  }

  /** Game over: the gems that got away, the score, and a way back in. */
  drawOver(ctx, game, time) {
    const w = this.width;
    const h = this.height;
    const glow = ctx.createRadialGradient(w / 2, 330, 60, w / 2, 330, 760);
    glow.addColorStop(0, 'rgba(255,93,108,0.17)');
    glow.addColorStop(0.55, 'rgba(8,8,16,0.8)');
    glow.addColorStop(1, 'rgba(4,6,12,0.94)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const pw = 620;
    const px = (w - pw) / 2;
    const py = 168;
    panel(ctx, px, py, pw, 388, 22, 'rgba(24,16,28,0.94)', alpha(UI.danger, 0.4));

    ctx.textAlign = 'center';
    setFont(ctx, 14, 700, FONT_MONO);
    ctx.fillStyle = UI.danger;
    spacedText(ctx, 'NO LIVES LEFT', w / 2, py + 44, 4);
    setFont(ctx, 42, 900);
    ctx.fillStyle = UI.cream;
    spacedText(ctx, 'OUT OF LIVES', w / 2, py + 96, 3);
    setFont(ctx, 14, 500);
    ctx.fillStyle = UI.muted;
    ctx.fillText('The sky kept its gems this time.', w / 2, py + 124);

    for (let i = 0; i < 6; i++) {
      this.gemIcon(ctx, w / 2 - 125 + i * 50, py + 168, 10, GEMS[i], game.gems[i], time);
    }

    ctx.strokeStyle = UI.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 48, py + 198);
    ctx.lineTo(px + pw - 48, py + 198);
    ctx.stroke();

    const left = px + 48;
    const rowW = pw - 96;
    this.statRow(ctx, 'Sky gems', `${game.gemCount} / 6`, left, py + 232, rowW, { valueColor: UI.gold });
    this.statRow(ctx, 'Score', game.score, left, py + 262, rowW, { valueSize: 18 });
    this.statRow(ctx, 'Best', Math.max(game.best, game.score), left, py + 292, rowW, { valueColor: UI.teal });

    this.actionButton(ctx, w / 2, py + 318, 280, 48, 'TRY AGAIN', time, UI.gold);
    setFont(ctx, 11, 500, FONT_MONO);
    ctx.fillStyle = 'rgba(169,182,205,0.75)';
    ctx.fillText('Enter  ·  R  ·  the sky is still up there', w / 2, py + 384);
    ctx.textAlign = 'left';
  }
}
