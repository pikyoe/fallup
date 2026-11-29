// The tile world: a floating ground island, an upside-down sky island above it, the ores and gems
// each hides, a few trees, two flip pads, and the rule that loose blocks fall the way gravity does.
// Generation is a pure function of the seed; nothing here draws or knows about the player.

import { BLOCK, SKY, GROUND, WORLD } from './config.js';
import { between, mulberry32 } from './rng.js';

const W = WORLD.width;
const H = WORLD.height;
const AIR = BLOCK.AIR;

/** A surface that gently rolls, as a whole number of tiles. */
function rollingSurface(x, seed) {
  return GROUND.surface + Math.round(Math.sin(x * 0.16 + seed * 0.7) * 1.4 + Math.sin(x * 0.37 + seed * 0.31) * 0.7);
}

/** The sky island's underside; it hangs a little lower in its middle. */
function skyUnderside(x, seed) {
  const middle = (SKY.left + SKY.right) / 2;
  const bulge = Math.cos(((x - middle) / ((SKY.right - SKY.left) / 2)) * Math.PI * 0.5);
  return SKY.bottom + Math.round(Math.sin(x * 0.23 + seed * 0.4) * 0.9 - bulge * 0.6);
}

export class World {
  constructor(seed) {
    this.seed = seed;
    this.tiles = new Uint8Array(W * H);
    /** Which gem (0..5) a GEM tile holds, or -1. */
    this.gemOf = new Int8Array(W * H).fill(-1);
    /** "x,y" keys of the flip pads; pads are drawn but never solid. */
    this.pads = new Set();
    /** Sand moves on this clock so a stack slides down one tile at a time. */
    this.sandTimer = 0;
    this.generate();
  }

  index(x, y) {
    return y * W + x;
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < W && y < H;
  }

  get(x, y) {
    return this.inside(x, y) ? this.tiles[y * W + x] : AIR;
  }

  set(x, y, id) {
    if (!this.inside(x, y)) return;
    this.tiles[y * W + x] = id;
    if (id !== BLOCK.GEM) this.gemOf[y * W + x] = -1;
  }

  isSolid(x, y) {
    const id = this.get(x, y);
    return id !== AIR && id !== BLOCK.PAD;
  }

  /** Whether a world-space point is inside a solid tile. */
  solidAtPixel(px, py) {
    return this.isSolid(Math.floor(px), Math.floor(py));
  }

  /** The gem id hidden in a tile, or -1. */
  gemAt(x, y) {
    return this.inside(x, y) ? this.gemOf[y * W + x] : -1;
  }

  /** Place a flip pad on an empty tile (or clear it first). */
  addPad(x, y) {
    if (!this.inside(x, y)) return;
    this.pads.add(`${x},${y}`);
  }

  hasPad(x, y) {
    return this.pads.has(`${x},${y}`);
  }

  generate() {
    this.tiles.fill(AIR);
    this.gemOf.fill(-1);
    this.pads.clear();
    this.carveGround();
    this.carveSky();
    this.growTrees();
    this.addPads();
  }

  /** The lower island: a rolling grass line over dirt and stone, sand at the beaches, ores deeper. */
  carveGround() {
    const rng = mulberry32(this.seed * 2654435761 + 17);
    const cx = (GROUND.left + GROUND.right) / 2;
    const half = (GROUND.right - GROUND.left) / 2;
    for (let x = GROUND.left; x <= GROUND.right; x++) {
      const top = rollingSurface(x, this.seed);
      const taper = Math.max(0, 1 - Math.pow(Math.abs(x - cx) / (half + 1), 2.4));
      const depth = Math.max(2, Math.round(2 + 12 * taper));
      const beach = x < GROUND.left + 5 || x > GROUND.right - 5;
      for (let d = 0; d < depth; d++) {
        const y = top + d;
        if (!this.inside(x, y)) continue;
        let id = BLOCK.STONE;
        if (d === 0) id = beach ? BLOCK.SAND : BLOCK.GRASS;
        else if (d <= 2) id = beach && d === 1 ? BLOCK.SAND : BLOCK.DIRT;
        this.set(x, y, id);
      }
    }
    // A couple of sandy pockets just under the grass, and ores in the stone below the soil.
    for (let x = GROUND.left + 1; x < GROUND.right; x++) {
      const top = rollingSurface(x, this.seed);
      for (let y = top + 3; y < top + 15; y++) {
        if (!this.inside(x, y) || this.get(x, y) !== BLOCK.STONE) continue;
        const depth = y - top;
        const r = rng();
        if (depth < 5 && r < 0.11) this.set(x, y, BLOCK.COPPER);
        else if (depth >= 4 && depth < 10 && r < 0.085) this.set(x, y, BLOCK.IRON);
        else if (depth >= 8 && r < 0.055) this.set(x, y, BLOCK.GOLD);
        else if (depth >= 10 && r < 0.028) this.set(x, y, BLOCK.CRYSTAL);
      }
    }
  }

  /** The upper island, hanging upside down: skygrass on both faces, skystone and skysilver inside, six gems below. */
  carveSky() {
    const rng = mulberry32(this.seed * 1597334677 + 91);
    const cx = (SKY.left + SKY.right) / 2;
    const half = (SKY.right - SKY.left) / 2;
    for (let x = SKY.left; x <= SKY.right; x++) {
      const bottom = skyUnderside(x, this.seed);
      const taper = Math.max(0, 1 - Math.pow(Math.abs(x - cx) / (half + 1), 2.6));
      const depth = Math.max(2, Math.round(1 + SKY.depth * taper));
      for (let d = 0; d < depth; d++) {
        const y = bottom - d;
        if (!this.inside(x, y)) continue;
        let id = BLOCK.SKYSTONE;
        if (d === 0 || d === depth - 1) id = BLOCK.SKYGRASS;
        this.set(x, y, id);
      }
    }
    // Skysilver and a little gold deep in the sky rock.
    for (let x = SKY.left + 1; x < SKY.right; x++) {
      const bottom = skyUnderside(x, this.seed);
      for (let y = bottom - SKY.depth; y <= bottom - 1; y++) {
        if (!this.inside(x, y) || this.get(x, y) !== BLOCK.SKYSTONE) continue;
        const r = rng();
        if (r < 0.16) this.set(x, y, BLOCK.SKYSILVER);
        else if (r < 0.2) this.set(x, y, BLOCK.GOLD);
        else if (r < 0.215) this.set(x, y, BLOCK.CRYSTAL);
      }
    }
    // Six gems set into the island's underside, spread across its width; each hides in a pocket
    // the player can only mine from below, so all six need flipped gravity.
    const span = SKY.right - SKY.left - 12;
    for (let g = 0; g < 6; g++) {
      const x = SKY.left + 6 + Math.round((span * g) / 5) + between(rng, -2, 2);
      const bottom = skyUnderside(x, this.seed);
      // Each gem sits in the island's lowest row: visible, and mineable only from below.
      if (!this.inside(x, bottom)) continue;
      this.set(x, bottom, BLOCK.GEM);
      this.gemOf[this.index(x, bottom)] = g;
    }
  }

  /** Three or four trees on the ground island, with round leafy crowns. */
  growTrees() {
    const rng = mulberry32(this.seed * 3665989 + 7);
    const count = between(rng, 3, 4);
    const used = new Set();
    for (let t = 0; t < count; t++) {
      let x = 0;
      for (let tries = 0; tries < 32; tries++) {
        x = between(rng, GROUND.left + 8, GROUND.right - 8);
        // Never crowd the spawn or the flip pad: a trunk around the player would trap it.
        if (Math.abs(x - 30) < 7) continue;
        if (Math.abs(x - 35) < 4) continue;
        if ([...used].every((u) => Math.abs(u - x) > 8)) break;
      }
      if (Math.abs(x - 30) < 7) continue;
      used.add(x);
      const top = rollingSurface(x, this.seed);
      const trunk = between(rng, 3, 5);
      for (let i = 1; i <= trunk; i++) this.set(x, top - i, BLOCK.WOOD);
      const crownY = top - trunk;
      const radius = 2;
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = -radius; dy <= 1; dy++) {
          const reach = Math.abs(dx) + Math.abs(dy);
          if (reach > radius + 1) continue;
          if (dx === 0 && dy <= 0 && dy > -trunk) continue;
          if (this.get(x + dx, crownY + dy) === AIR) this.set(x + dx, crownY + dy, BLOCK.LEAVES);
        }
      }
      this.set(x, top, BLOCK.GRASS);
    }
  }

  /** One flip pad on the ground near the spawn, one hung under the middle of the sky island. */
  addPads() {
    const spawnTop = rollingSurface(30, this.seed);
    this.preparePad(30 + 5, spawnTop - 1);
    this.preparePad(52, skyUnderside(52, this.seed) + 1);
  }

  /** Clear a pocket of air around a pad tile so it is visible and reachable. */
  preparePad(x, y) {
    if (!this.inside(x, y)) return;
    if (this.isSolid(x, y)) this.set(x, y, AIR);
    if (this.get(x, y) === BLOCK.GEM) this.gemOf[this.index(x, y)] = -1;
    this.set(x, y, AIR);
    this.addPad(x, y);
  }

  /** The spawn point (tile center coordinates) on the ground island. */
  spawnPoint() {
    return { x: 30.5, y: rollingSurface(30, this.seed) - 0.86 };
  }

  /**
   * Move every loose block one tile down, when the tile under it is air. Loose blocks keep their
   * own downward pull (the flip is the player's rule, not the beach's); runs a few times a second.
   */
  updateSand(dt) {
    this.sandTimer += dt;
    if (this.sandTimer < 0.09) return;
    this.sandTimer = 0;
    // Collect first so a block is never moved twice in one pass, and walk upward so a stack
    // settles a tile at a time instead of teleporting to the bottom.
    const moving = [];
    for (let y = H - 2; y >= 0; y--) {
      for (let x = 0; x < W; x++) {
        if (this.tiles[y * W + x] !== BLOCK.SAND) continue;
        if (this.get(x, y + 1) === AIR) moving.push([x, y]);
      }
    }
    for (const [x, y] of moving) {
      if (this.get(x, y) !== BLOCK.SAND) continue;
      if (this.get(x, y + 1) !== AIR) continue;
      this.set(x, y + 1, BLOCK.SAND);
      this.set(x, y, AIR);
    }
  }
}

export { W as WORLD_COLUMNS, H as WORLD_ROWS };
