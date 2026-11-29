// The player's body: a small capsule the world pushes out of solid tiles, pulled by whichever
// direction gravity currently points. Every value is in tiles and seconds; the renderer scales it.

import { PLAYER } from './config.js';

/** A value moved toward a target by at most `step`. */
function approach(value, target, step) {
  if (value < target) return Math.min(value + step, target);
  if (value > target) return Math.max(value - step, target);
  return value;
}

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    /** Facing: 1 right, -1 left. */
    this.face = 1;
    /** Set each step: standing on the surface gravity pulls it against. */
    this.grounded = false;
    /** Seconds since the last time the player stood on something. */
    this.airTime = 0;
    /** Animation clock. */
    this.walk = 0;
    this.squash = 0;
  }

  get left() {
    return this.x - PLAYER.halfW;
  }
  get right() {
    return this.x + PLAYER.halfW;
  }
  get top() {
    return this.y - PLAYER.halfH;
  }
  get bottom() {
    return this.y + PLAYER.halfH;
  }

  /** Jump away from the surface, whichever way that is. */
  jump(gravity) {
    this.vy = -gravity * PLAYER.jump;
    this.grounded = false;
    this.airTime = 0.2;
    this.squash = -0.25;
  }

  /** A gentle push in the new gravity after a flip, so a standing player peels off the surface. */
  flip(gravity) {
    this.vy = gravity * 3.2;
    this.grounded = false;
    this.airTime = 0;
    this.squash = 0.2;
  }

  /**
   * Step the body: accelerate sideways toward the input, accelerate along gravity, then resolve
   * each axis against solid tiles. `move` is -1, 0 or 1.
   */
  update(dt, world, move, gravity) {
    const targetVx = move * PLAYER.speed;
    this.vx = approach(this.vx, targetVx, PLAYER.accel * dt);
    if (move !== 0) this.face = move;
    this.vy += PLAYER.gravity * gravity * dt;
    this.vy = Math.max(-PLAYER.maxFall, Math.min(PLAYER.maxFall, this.vy));

    this.grounded = false;
    this.x += this.vx * dt;
    this.resolveX(world);
    this.y += this.vy * dt;
    this.resolveY(world, gravity);

    if (this.grounded) this.airTime = 0;
    else this.airTime += dt;
    this.walk += Math.abs(this.vx) * dt + (this.grounded ? 0 : 0.2) * dt;
    this.squash = approach(this.squash, 0, dt * 2.4);
    // Do not let the body climb out of the world sideways without falling: the edges are open sky.
    if (this.x < -4) this.x = -4;
    if (this.x > world.width + 4) this.x = world.width + 4;
  }

  /** Push out of solid tiles along x, using the direction of travel to pick the side. */
  resolveX(world) {
    const x0 = Math.floor(this.left);
    const x1 = Math.floor(this.right - 1e-6);
    const y0 = Math.floor(this.top);
    const y1 = Math.floor(this.bottom - 1e-6);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!world.isSolid(tx, ty)) continue;
        if (this.vx > 0) {
          this.x = tx - PLAYER.halfW - 1e-4;
          this.vx = 0;
        } else if (this.vx < 0) {
          this.x = tx + 1 + PLAYER.halfW + 1e-4;
          this.vx = 0;
        }
      }
    }
  }

  /** Push out of solid tiles along y; landing means the collision is opposite gravity. */
  resolveY(world, gravity) {
    const x0 = Math.floor(this.left);
    const x1 = Math.floor(this.right - 1e-6);
    const y0 = Math.floor(this.top);
    const y1 = Math.floor(this.bottom - 1e-6);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!world.isSolid(tx, ty)) continue;
        if (gravity > 0 && this.vy > 0) {
          this.y = ty - PLAYER.halfH - 1e-4;
          this.vy = 0;
          this.grounded = true;
        } else if (gravity < 0 && this.vy < 0) {
          this.y = ty + 1 + PLAYER.halfH + 1e-4;
          this.vy = 0;
          this.grounded = true;
        } else if (this.vy === 0) {
          // Resting inside a block (a loose one landed here): nudge out the short way.
          if (gravity > 0) this.y = ty - PLAYER.halfH - 1e-4;
          else this.y = ty + 1 + PLAYER.halfH + 1e-4;
        }
      }
    }
  }

  /** Whether the body's rectangle overlaps a tile. */
  overlapsTile(tx, ty) {
    return this.right > tx && this.left < tx + 1 && this.bottom > ty && this.top < ty + 1;
  }

  /** Whether the body overlaps any flip pad. */
  onPad(world) {
    const x0 = Math.floor(this.left);
    const x1 = Math.floor(this.right - 1e-6);
    const y0 = Math.floor(this.top);
    const y1 = Math.floor(this.bottom - 1e-6);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (world.hasPad(tx, ty)) return true;
      }
    }
    return false;
  }
}
