// Small deterministic random helpers. The world is a pure function of its seed, and every tile
// texture is a pure function of its block id and the world seed, so two loads look identical.

/** Mulberry32: a tiny seeded generator, good enough for terrain and texture speckles. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 0..1 value for a tile coordinate and seed, used for speckles and tiny variations. */
export function hash2(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A whole number in [min, max] from a generator. */
export function between(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one entry from a list with a generator. */
export function pick(rng, list) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}
