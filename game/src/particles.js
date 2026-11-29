// The little squares thrown by mining, placing, flipping, landing and collecting. Plain objects in
// one list, updated with simple physics and drawn by the renderer.

import { SPARKS } from './config.js';
import { hash2 } from './rng.js';

export class Particles {
  constructor() {
    this.list = [];
    this.seed = 1;
  }

  /** A burst of coloured squares at a world point (tiles), biased along `vx`/`vy`. */
  burst(x, y, colors, count = 8, power = 4, vx = 0, vy = 0) {
    for (let i = 0; i < count; i++) {
      this.seed++;
      const a = hash2(this.seed, i, 7) * Math.PI * 2;
      const speed = power * (0.35 + hash2(i, this.seed, 11) * 0.9);
      const color = colors[Math.floor(hash2(i, this.seed, 3) * colors.length)] ?? '#fff';
      this.list.push({
        x,
        y,
        vx: Math.cos(a) * speed + vx,
        vy: Math.sin(a) * speed + vy,
        life: SPARKS.life * (0.55 + hash2(this.seed, i, 19) * 0.7),
        max: SPARKS.life,
        size: 2 + hash2(this.seed, i, 23) * 3.4,
        color,
        gravity: SPARKS.gravity,
      });
    }
    if (this.list.length > 420) this.list.splice(0, this.list.length - 420);
  }

  /** One drifting mote, used for the gem sparkle and the flip trail. */
  mote(x, y, color, vx = 0, vy = 0) {
    this.seed++;
    this.list.push({ x, y, vx, vy, life: 1.1, max: 1.1, size: 1.6, color, gravity: -2, glow: true });
  }

  update(dt, gravity) {
    const out = [];
    for (const p of this.list) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += p.gravity * gravity * dt;
      p.vx *= SPARKS.drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      out.push(p);
    }
    this.list = out;
  }

  clear() {
    this.list = [];
  }
}
