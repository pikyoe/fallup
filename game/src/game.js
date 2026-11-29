// The run: title, play, pause, win and game over; gravity that flips; mining and placing; lives,
// score and the six gems. This file owns the rules and the clock, and asks the renderer to draw.

import { BEST_KEY, BLOCK, BLOCKS, GEMS, HOTBAR, LIVES, REACH, STEP, TILE, UI, VIEW, WORLD } from './config.js';
import { Input } from './input.js';
import { Particles } from './particles.js';
import { Player } from './player.js';
import { Renderer } from './render.js';
import { Sound } from './sound.js';
import { stageShot } from './shots.js';
import { World } from './world.js';

/** Block ids that count as ore when mined. */
const ORES = new Set([BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD, BLOCK.CRYSTAL, BLOCK.SKYSILVER, BLOCK.LUMEN]);

export class Game {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.seed = Number.isFinite(options.seed) ? options.seed : 7;
    this.shot = options.shot ?? null;
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.sound = new Sound();
    this.particles = new Particles();
    this.world = new World(this.seed);
    this.player = new Player(0, 0);
    this.camera = { x: 0, y: 0 };
    this.clock = 0;
    this.mode = 'title';
    this.staged = false;
    this.frames = 0;
    this.reset();
    window.__game = this;
  }

  get gemCount() {
    return this.gems.filter(Boolean).length;
  }

  get score() {
    return this.gemCount * 100 + this.oresMined + this.blocksPlaced;
  }

  reset() {
    this.world = new World(this.seed);
    this.player = new Player(0, 0);
    const spawn = this.world.spawnPoint();
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.gravity = 1;
    this.lives = LIVES;
    this.gems = new Array(6).fill(false);
    this.oresMined = 0;
    this.blocksPlaced = 0;
    this.elapsed = 0;
    this.selected = 0;
    this.aim = null;
    this.mineTarget = null;
    this.mineProgress = 0;
    this.mineTick = 0;
    this.flipCooldown = 0;
    this.padCooldown = 0;
    this.wasOnPad = false;
    this.flipFlash = 0;
    this.hurtFlash = 0;
    this.shake = 0;
    this.toast = null;
    this.best = this.readBest();
    this.particles.clear();
    this.camera = this.cameraTarget();
    this.mode = 'title';
    this.staged = false;
    if (this.shot) stageShot(this, this.shot);
    // The title screen looks at both islands at once, not at the player's feet.
    if (this.mode === 'title' && !this.shot) this.camera = { x: 768, y: 514 };
  }

  readBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      return 0;
    }
  }

  writeBest() {
    try {
      if (this.score > this.best) {
        this.best = this.score;
        localStorage.setItem(BEST_KEY, String(this.best));
      }
    } catch {
      // Storage can be blocked; a best score is a nicety, not a rule.
    }
  }

  start() {
    this.mode = 'playing';
    this.sound.ensure();
    this.sound.ui();
    this.toastMessage('Find the six sky gems. Press G to fall up.', 3.4);
  }

  restart() {
    const seed = this.seed;
    this.reset();
    this.seed = seed;
    this.mode = 'playing';
    this.camera = this.cameraTarget();
    this.sound.ui();
  }

  toastMessage(text, seconds = 2) {
    this.toast = { text, time: seconds };
  }

  /** Start the main loop. */
  run() {
    let last = performance.now();
    let accumulator = 0;
    const frame = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      accumulator += dt;
      let steps = 0;
      while (accumulator >= STEP && steps < 6) {
        this.update(STEP);
        accumulator -= STEP;
        steps++;
      }
      this.renderer.draw(this);
      this.frames++;
      if (this.shot && this.frames >= 3) window.__shotReady = true;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /** One fixed step. */
  update(dt) {
    this.clock += dt;
    this.flipFlash = Math.max(0, this.flipFlash - dt * 2.2);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.8);
    this.shake = Math.max(0, this.shake - dt * 18);
    this.flipCooldown = Math.max(0, this.flipCooldown - dt);
    this.padCooldown = Math.max(0, this.padCooldown - dt);
    if (this.toast) {
      this.toast.time -= dt;
      if (this.toast.time <= 0) this.toast = null;
    }
    this.particles.update(dt, this.gravity);

    const events = this.input.drain();
    this.input.tickBuffers(dt);
    this.handleEvents(events);

    if (this.staged) return;

    if (this.mode === 'playing') {
      this.elapsed += dt;
      this.player.update(dt, this.world, this.input.move, this.gravity);
      this.world.updateSand(dt);
      this.checkPads();
      this.computeAim();
      this.doMining(dt);
      if (this.input.takeJump() && this.player.grounded) {
        this.player.jump(this.gravity);
        this.sound.jump();
        this.dustAtFeet();
      }
      if (this.input.takePlace() || (this.input.mouse.right && this.input.placeBuffer > 0)) this.tryPlace();
      this.checkFallen();
      this.camera = this.lerpCamera(this.camera, this.cameraTarget(), dt);
    } else if (this.mode === 'title') {
      // Hold the composed title view: the ground island below, the sky island above.
      this.camera = { x: 768, y: 514 + Math.sin(this.clock * 0.35) * 5 };
      this.player.walk += dt * 0.4;
    } else {
      this.camera = this.cameraTarget();
    }
  }

  handleEvents(events) {
    for (const event of events) {
      if (event.type === 'click') {
        this.sound.ensure();
        if (this.mode === 'title') this.start();
        else if (this.mode === 'win' || this.mode === 'over') this.restart();
        continue;
      }
      if (event.type !== 'key' || event.repeat) continue;
      switch (event.code) {
        case 'Enter':
        case 'NumpadEnter':
          this.sound.ensure();
          if (this.mode === 'title') this.start();
          else if (this.mode === 'win' || this.mode === 'over') this.restart();
          else if (this.mode === 'paused') this.mode = 'playing';
          break;
        case 'KeyG':
          if (this.mode === 'playing') this.flipGravity();
          break;
        case 'Escape':
          if (this.mode === 'playing') {
            this.mode = 'paused';
            this.sound.ui();
          } else if (this.mode === 'paused') {
            this.mode = 'playing';
            this.sound.ui();
          }
          break;
        case 'KeyQ':
          if (this.mode === 'playing') this.tryPlace();
          break;
        case 'KeyR':
          if (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'win' || this.mode === 'over') this.restart();
          break;
        case 'KeyM':
          this.sound.muted = !this.sound.muted;
          this.toastMessage(this.sound.muted ? 'Sound off' : 'Sound on', 1.2);
          break;
        default:
          if (/^Digit[1-6]$/.test(event.code)) {
            this.selected = Number(event.code.slice(5)) - 1;
            this.sound.ui();
          }
      }
    }
  }

  /** Turn gravity over, give the player a nudge the new way, and let the screen flash. */
  flipGravity(fromPad = false) {
    if (this.flipCooldown > 0) return;
    this.gravity *= -1;
    this.player.flip(this.gravity);
    this.flipCooldown = 0.4;
    if (fromPad) this.padCooldown = 0.7;
    this.flipFlash = 1;
    this.shake = 7;
    this.mineTarget = null;
    this.mineProgress = 0;
    this.sound.flip();
    const x = this.player.x;
    const y = this.player.y;
    this.particles.burst(x, y, ['#5fe0c8', '#f7efdc', '#ffcf5c'], 18, 5.5, 0, -this.gravity * 3);
    this.toastMessage(this.gravity < 0 ? 'GRAVITY UP — the sky is your floor' : 'GRAVITY DOWN — the ground is your floor', 1.6);
  }

  checkPads() {
    const onPad = this.player.onPad(this.world);
    if (onPad && !this.wasOnPad && this.padCooldown === 0 && this.flipCooldown === 0) this.flipGravity(true);
    this.wasOnPad = onPad;
  }

  checkFallen() {
    if (this.player.y > WORLD.height + 1.2 || this.player.y < -2.5) this.loseLife();
  }

  loseLife() {
    this.lives -= 1;
    this.hurtFlash = 1;
    this.shake = 12;
    this.particles.burst(this.player.x, Math.max(0.5, Math.min(this.player.y, WORLD.height - 0.5)), [UI.danger, '#ffb0b8', '#f7efdc'], 20, 6);
    if (this.lives <= 0) {
      this.mode = 'over';
      this.sound.lose();
      this.writeBest();
      return;
    }
    this.sound.hurt();
    this.gravity = 1;
    const spawn = this.world.spawnPoint();
    this.player = new Player(spawn.x, spawn.y);
    this.camera = this.cameraTarget();
    this.mineTarget = null;
    this.mineProgress = 0;
    this.padCooldown = 0.9;
    this.wasOnPad = false;
    this.toastMessage('Fell into the sky — one life gone', 2.2);
  }

  /** The aimed tile, from the mouse, with whether it is solid and within reach. */
  computeAim() {
    const wx = (this.input.mouse.x + this.camera.x) / TILE;
    const wy = (this.input.mouse.y + this.camera.y) / TILE;
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    const id = this.world.get(tx, ty);
    const dist = Math.hypot(tx + 0.5 - this.player.x, ty + 0.5 - this.player.y);
    this.aim = {
      x: tx,
      y: ty,
      id,
      solid: this.world.isSolid(tx, ty),
      inReach: dist <= REACH,
      dist,
    };
  }

  doMining(dt) {
    const aim = this.aim;
    if (!this.input.mouse.left || !aim || !aim.inReach || !aim.solid) {
      this.mineTarget = null;
      this.mineProgress = 0;
      return;
    }
    if (!this.mineTarget || this.mineTarget.x !== aim.x || this.mineTarget.y !== aim.y) {
      this.mineTarget = { x: aim.x, y: aim.y };
      this.mineProgress = 0;
    }
    const id = this.world.get(aim.x, aim.y);
    const hardness = BLOCKS[id]?.hardness ?? 0.5;
    this.mineProgress += dt / Math.max(0.12, hardness);
    this.mineTick += dt;
    if (this.mineTick > 0.16) {
      this.mineTick = 0;
      this.chipAt(aim.x, aim.y, id);
      this.sound.mine(Math.min(1, this.mineProgress));
    }
    if (this.mineProgress >= 1) this.breakTile(aim.x, aim.y);
  }

  chipAt(tx, ty, id) {
    const block = BLOCKS[id];
    const colors = [block?.top ?? block?.base ?? '#fff', block?.shade ?? '#888', '#f7efdc'];
    this.particles.burst(tx + 0.5, ty + 0.5, colors, 2, 2.2);
  }

  breakTile(tx, ty) {
    const id = this.world.get(tx, ty);
    if (id === BLOCK.AIR) return;
    const gem = this.world.gemAt(tx, ty);
    this.world.set(tx, ty, BLOCK.AIR);
    this.mineTarget = null;
    this.mineProgress = 0;
    this.sound.breakBlock();
    const block = BLOCKS[id];
    this.particles.burst(tx + 0.5, ty + 0.5, [block?.top ?? block?.base ?? '#fff', block?.shade ?? '#888', '#f7efdc'], 10, 4);
    if (gem >= 0) this.collectGem(gem, tx, ty);
    else if (ORES.has(id)) {
      this.oresMined += 1;
      this.toastMessage(`${block.name} mined`, 1.1);
    }
  }

  collectGem(id, tx, ty) {
    if (this.gems[id]) return;
    this.gems[id] = true;
    const gem = GEMS[id];
    this.sound.gem();
    this.particles.burst(tx + 0.5, ty + 0.5, [gem.color, gem.glow, '#ffffff'], 26, 6);
    for (let i = 0; i < 12; i++) this.particles.mote(tx + 0.5, ty + 0.5, gem.color, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2);
    this.toastMessage(`${gem.name} collected — ${this.gemCount} of 6`, 2.4);
    if (this.gemCount === 6) {
      this.mode = 'win';
      this.shake = 5;
      this.sound.win();
      this.writeBest();
    }
  }

  tryPlace() {
    if (this.mode !== 'playing' || !this.aim) return;
    const { x: tx, y: ty, inReach } = this.aim;
    if (!inReach) return;
    if (this.world.get(tx, ty) !== BLOCK.AIR) return;
    const neighbour =
      this.world.isSolid(tx - 1, ty) ||
      this.world.isSolid(tx + 1, ty) ||
      this.world.isSolid(tx, ty - 1) ||
      this.world.isSolid(tx, ty + 1);
    if (!neighbour) return;
    // Never place a block inside the player.
    if (this.player.right > tx && this.player.left < tx + 1 && this.player.bottom > ty && this.player.top < ty + 1) return;
    const id = HOTBAR[this.selected];
    this.world.set(tx, ty, id);
    this.blocksPlaced += 1;
    const block = BLOCKS[id];
    this.particles.burst(tx + 0.5, ty + 0.5, [block.top ?? block.base, block.shade, '#f7efdc'], 7, 3);
    this.sound.place();
  }

  dustAtFeet() {
    const y = this.gravity > 0 ? this.player.bottom : this.player.top;
    this.particles.burst(this.player.x, y, ['#d9c485', '#a9b6cd'], 6, 2.4, 0, -this.gravity * 1);
  }

  cameraTarget() {
    const px = this.player.x * TILE;
    const py = this.player.y * TILE;
    const maxX = Math.max(0, WORLD.width * TILE - VIEW.width);
    const maxY = Math.max(0, WORLD.height * TILE - VIEW.height);
    return {
      x: Math.max(0, Math.min(maxX, px - VIEW.width / 2)),
      y: Math.max(0, Math.min(maxY, py - VIEW.height / 2)),
    };
  }

  lerpCamera(from, to, dt) {
    const k = 1 - Math.exp(-dt * 7.5);
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
  }
}
