// Every tuning number and every block of Fallup: one palette, one size for the world, and the
// handful of speeds the loop multiplies by time.

/** Fixed physics step, seconds. The loop runs one or more of these per animation frame. */
export const STEP = 1 / 60;
/** The logical canvas. The page scales it to the window without changing these numbers. */
export const VIEW = { width: 1280, height: 720 };
/** One tile on screen, in pixels. */
export const TILE = 32;
/** The world, in tiles. Width 100 gives a long island to walk; height 50 leaves sky above and below. */
export const WORLD = { width: 100, height: 50 };

/** The lower (ground) island: columns and the row its grass line sits on. */
export const GROUND = { left: 9, right: 90, surface: 37 };
/** The upper (sky) island: columns and the row of its underside. */
export const SKY = { left: 27, right: 73, bottom: 17, depth: 8 };

/** How far the player can mine, in tiles, from its center. */
export const REACH = 5.4;
/** The player's body, its speed and the gravity it is pulled by (both directions). */
export const PLAYER = {
  halfW: 0.34,
  halfH: 0.86,
  speed: 6.6,
  accel: 58,
  jump: 11.4,
  gravity: 31,
  maxFall: 27,
};
/** Cosmetic physics of the particles thrown by mining, placing and flipping. */
export const SPARKS = { gravity: 22, drag: 0.94, life: 0.75 };

/** Block ids. AIR is 0 so a fresh Uint8Array is already sky. */
export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WOOD: 5,
  LEAVES: 6,
  COPPER: 7,
  IRON: 8,
  GOLD: 9,
  CRYSTAL: 10,
  SKYGRASS: 11,
  SKYSTONE: 12,
  GEM: 13,
  SKYSILVER: 14,
  PAD: 15,
  LUMEN: 16,
};

/**
 * Each block kind: its display name, whether it stops the player, how many seconds a held
 * click takes to break it, whether it is loose (falls in the current gravity), and its colours.
 * `top` is the band drawn along the block's upward face (grass and skygrass have one).
 */
export const BLOCKS = [
  { name: 'Sky', solid: false, hardness: 0, loose: false, base: null, top: null, shade: null },
  { name: 'Grass', solid: true, hardness: 0.28, loose: false, base: '#83603c', top: '#57a34b', shade: '#3f7c38' },
  { name: 'Dirt', solid: true, hardness: 0.32, loose: false, base: '#7c5839', top: null, shade: '#63452c' },
  { name: 'Stone', solid: true, hardness: 0.72, loose: false, base: '#6b7280', top: null, shade: '#565d68' },
  { name: 'Sand', solid: true, hardness: 0.3, loose: true, base: '#d9c485', top: null, shade: '#b9a369' },
  { name: 'Wood', solid: true, hardness: 0.55, loose: false, base: '#8a5b34', top: null, shade: '#6c4527' },
  { name: 'Leaves', solid: true, hardness: 0.2, loose: false, base: '#3e8f4e', top: null, shade: '#2e703c' },
  { name: 'Copper Ore', solid: true, hardness: 1.0, loose: false, base: '#6b7280', top: null, shade: '#b9753c' },
  { name: 'Iron Ore', solid: true, hardness: 1.1, loose: false, base: '#6b7280', top: null, shade: '#c3cad6' },
  { name: 'Gold Ore', solid: true, hardness: 1.25, loose: false, base: '#6b7280', top: null, shade: '#e9c554' },
  { name: 'Crystal Ore', solid: true, hardness: 1.4, loose: false, base: '#6b7280', top: null, shade: '#83dfe6' },
  { name: 'Skygrass', solid: true, hardness: 0.3, loose: false, base: '#465a72', top: '#4fc3b0', shade: '#379a8b' },
  { name: 'Skystone', solid: true, hardness: 0.68, loose: false, base: '#49587a', top: null, shade: '#3a4664' },
  { name: 'Sky Gem', solid: true, hardness: 1.5, loose: false, base: '#2b3352', top: null, shade: null },
  { name: 'Skysilver Ore', solid: true, hardness: 1.2, loose: false, base: '#49587a', top: null, shade: '#dfe6f7' },
  { name: 'Flip Pad', solid: false, hardness: 0, loose: false, base: '#3b2f57', top: null, shade: '#ffcf5c' },
  { name: 'Lumen Ore', solid: true, hardness: 1.35, loose: false, base: '#5d6879', top: null, shade: '#86f7e4' },
];

/** The six sky gems, in the order the HUD shows them. */
export const GEMS = [
  { name: 'Sunstone', color: '#ffb03a', glow: '#ffe6a8' },
  { name: 'Moonpearl', color: '#dfe9ff', glow: '#ffffff' },
  { name: 'Ember Shard', color: '#ff6b4a', glow: '#ffd0b8' },
  { name: 'Frost Crystal', color: '#8fe6ff', glow: '#d9f7ff' },
  { name: 'Void Opal', color: '#b58cff', glow: '#e7d8ff' },
  { name: 'Heart Ruby', color: '#ff4f7e', glow: '#ffc2d2' },
];

/** The blocks that can be placed, in hotbar order (keys 1 to 6). */
export const HOTBAR = [BLOCK.DIRT, BLOCK.STONE, BLOCK.SAND, BLOCK.WOOD, BLOCK.LEAVES, BLOCK.SKYSTONE];

/** The original one-word names of the placeable blocks, for the HUD. */
export const HOTBAR_NAMES = ['Dirt', 'Stone', 'Sand', 'Wood', 'Leaves', 'Skystone'];

/** The palette's interface colours, kept apart from the terrain. */
export const UI = {
  ink: '#0d1322',
  panel: 'rgba(13,19,34,0.78)',
  panelSolid: '#151d30',
  cream: '#f7efdc',
  muted: '#a9b6cd',
  gold: '#ffcf5c',
  goldDark: '#c9962f',
  danger: '#ff5d6c',
  teal: '#5fe0c8',
  line: 'rgba(247,239,220,0.16)',
  heart: '#ff5d6c',
};

/** How many lives a run starts with, and the six gems the goal asks for. */
export const LIVES = 3;
/** The localStorage key that remembers the best score. */
export const BEST_KEY = 'fallup-best';
