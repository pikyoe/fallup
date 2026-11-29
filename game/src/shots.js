// Staged screenshot scenes for ?shot=start|play|build|end. Each stage owns a fixed world seed, a
// fixed camera and a fixed animation time, so the query string's ?seed= cannot change the picture
// and every capture of a stage is identical. Nothing here runs during normal play.
//
// The renderer reads `game.staged` and `game.stageInfo.time`, so the staged scene is frozen even
// though the main loop keeps asking for frames.

import { BLOCK, LIVES, PLAYER, TILE, VIEW, WORLD } from './config.js';
import { Player } from './player.js';
import { World } from './world.js';

/** Four distinct seeds, one per scene, and the frozen clock each scene is drawn at. */
const STAGES = {
  start: { seed: 1429, time: 2.4 },
  play: { seed: 2731, time: 1.8 },
  build: { seed: 3911, time: 2.2 },
  end: { seed: 5573, time: 3.0 },
};

const WORLD_PX = { width: WORLD.width * TILE, height: WORLD.height * TILE };

/** Keep a camera inside the world's pixel bounds. */
function clampCamera(camera) {
  return {
    x: Math.max(0, Math.min(WORLD_PX.width - VIEW.width, camera.x)),
    y: Math.max(0, Math.min(WORLD_PX.height - VIEW.height, camera.y)),
  };
}

/** A camera centred on a tile, with an optional vertical bias. */
function cameraOn(tx, ty, biasY = 0) {
  return clampCamera({
    x: tx * TILE + TILE / 2 - VIEW.width / 2,
    y: ty * TILE + TILE / 2 - VIEW.height / 2 + biasY,
  });
}

/** First solid tile in a column at or below `fromY`; the ground island's surface. */
function surfaceAt(world, x, fromY = 20) {
  for (let y = fromY; y < WORLD.height; y++) {
    if (world.isSolid(x, y)) return y;
  }
  return WORLD.height - 1;
}

/** The lowest solid tile of a sky-island column: the face you stand on when flipped. */
function undersideAt(world, x) {
  let found = -1;
  for (let y = 0; y < 30; y++) {
    if (world.isSolid(x, y)) found = y;
  }
  return found;
}

/** Where a given sky gem sits, or null when this seed does not hold it. */
function findGem(world, index) {
  for (let y = 0; y < WORLD.height; y++) {
    for (let x = 0; x < WORLD.width; x++) {
      if (world.gemAt(x, y) === index) return { x, y };
    }
  }
  return null;
}

/** The player standing on a surface, feet down, centred on a column. */
function standOnGround(player, world, x) {
  const top = surfaceAt(world, x);
  player.x = x + 0.5;
  player.y = top - PLAYER.halfH - 0.001;
  player.vx = 0;
  player.vy = 0;
  player.grounded = true;
  player.face = 1;
  return player;
}

/** The player hanging under the sky island's lowest tile, feet toward the sky. */
function hangUnderSky(player, world, tx, ty, offsetX = 0) {
  player.x = tx + 0.5 + offsetX;
  player.y = ty + 1 + PLAYER.halfH + 0.001;
  player.vx = 0;
  player.vy = 0;
  player.grounded = true;
  player.face = 1;
  return player;
}

/** Reset everything the stages do not set explicitly, so no live run leaks in. */
function baseState(game, stage) {
  game.seed = stage.seed;
  game.world = new World(stage.seed);
  game.particles.clear();
  game.player = new Player(0, 0);
  game.stageInfo = { name: '', time: stage.time, flash: 0, toast: null };
  game.staged = true;
  game.gravity = 1;
  game.lives = LIVES;
  game.gems = new Array(6).fill(false);
  game.oresMined = 0;
  game.blocksPlaced = 0;
  game.elapsed = 0;
  game.best = 0;
  game.selected = 0;
  game.aim = null;
  game.mineTarget = null;
  game.mineProgress = 0;
  game.toast = null;
  game.flipFlash = 0;
  game.hurtFlash = 0;
  game.shake = 0;
  game.flipCooldown = 99;
  game.padCooldown = 99;
  game.mode = 'title';
}

/** The title screen: both islands in view, the miner at spawn, the story unstarted. */
function stageStart(game) {
  const world = game.world;
  standOnGround(game.player, world, 30);
  game.mode = 'title';
  game.best = 0;
  game.camera = clampCamera({ x: 768, y: 514 });
  game.stageInfo.toast = null;
}

/** Mid-game with the twist at work: gravity up, cracked open a sky gem from below. */
function stagePlay(game) {
  const world = game.world;
  const gem = findGem(world, 3) ?? findGem(world, 0);
  game.mode = 'playing';
  game.gravity = -1;
  game.gems = [true, true, false, false, true, false];
  game.oresMined = 3;
  game.blocksPlaced = 2;
  game.elapsed = 138;
  game.selected = 5;

  let focusX = 48;
  let focusY = 14;
  if (gem) {
    hangUnderSky(game.player, world, gem.x, gem.y, 1.35);
    focusX = gem.x;
    focusY = gem.y;
    game.aim = {
      x: gem.x,
      y: gem.y,
      id: BLOCK.GEM,
      solid: true,
      inReach: true,
      dist: 1.5,
    };
    game.mineTarget = { x: gem.x, y: gem.y };
    game.mineProgress = 0.58;
  }
  game.player.face = -1;
  game.camera = cameraOn(focusX, focusY, 120);
  game.stageInfo.name = 'play';
  game.stageInfo.flash = 0.5;
  game.stageInfo.toast = 'GRAVITY UP — mine the sky gems from below';
}

/** A player-built cabin on the ground island: walls, leafy roof, chimney, lanterns and a path. */
function buildCabin(game) {
  const world = game.world;
  const anchor = 40;
  const gy = surfaceAt(world, anchor);
  let placed = 0;

  // Clear the plot of any tree that drifted in, keeping the ground itself.
  for (let x = 32; x <= 46; x++) {
    for (let y = gy - 10; y < gy; y++) {
      if (world.get(x, y) !== BLOCK.AIR) world.set(x, y, BLOCK.AIR);
    }
  }

  const put = (x, y, id) => {
    if (!world.inside(x, y)) return;
    world.set(x, y, id);
    placed += 1;
  };

  // Stone footing along the whole plot.
  for (let x = 36; x <= 44; x++) put(x, gy, BLOCK.STONE);

  // A full plank facade, a wooden header, a doorway and two blue glass windows.
  for (let y = gy - 3; y <= gy - 1; y++) {
    for (let x = 37; x <= 43; x++) put(x, y, BLOCK.WOOD);
  }
  for (let x = 37; x <= 43; x++) put(x, gy - 4, BLOCK.WOOD);
  put(40, gy - 1, BLOCK.AIR);
  put(40, gy - 2, BLOCK.AIR);
  put(38, gy - 2, BLOCK.SKYSTONE);
  put(42, gy - 2, BLOCK.SKYSTONE);
  // Two wall lanterns beside the door.
  put(37, gy - 3, BLOCK.LUMEN);
  put(43, gy - 3, BLOCK.LUMEN);

  // Leafy roof, overhanging a tile on each side.
  for (let x = 36; x <= 44; x++) put(x, gy - 5, BLOCK.LEAVES);
  for (let x = 38; x <= 42; x++) put(x, gy - 6, BLOCK.LEAVES);

  // Chimney up the right side of the roof, capped with a glowing stone.
  for (let y = gy - 8; y <= gy - 6; y++) put(43, y, BLOCK.STONE);
  put(43, gy - 9, BLOCK.LUMEN);

  // A sand path out to the east and a lamplit post to the west.
  for (let x = 44; x <= 48; x++) put(x, gy, BLOCK.SAND);
  for (let y = gy - 2; y <= gy - 1; y++) put(32, y, BLOCK.WOOD);
  put(32, gy - 3, BLOCK.LUMEN);

  return { placed, gy };
}

/** A built scene on the ground island, the miner standing in front of the cabin. */
function stageBuild(game) {
  const world = game.world;
  const anchor = 40;
  const { placed, gy } = buildCabin(game);
  game.mode = 'playing';
  game.gravity = 1;
  game.gems = [false, true, false, false, false, false];
  game.oresMined = 6;
  game.blocksPlaced = placed;
  game.elapsed = 246;
  game.selected = 3;
  standOnGround(game.player, world, 31);
  game.player.face = 1;
  // The door and the lanterns are nearly out of reach: a clean scene, no aim bracket.
  game.aim = null;
  game.camera = clampCamera({
    x: anchor * TILE - VIEW.width / 2 + 10,
    y: (gy - 4) * TILE - VIEW.height / 2 + 40,
  });
  game.stageInfo.name = 'build';
  game.stageInfo.toast = `A cabin of your own — ${placed} blocks placed`;
}

/** The win screen, with the sky island in view behind it. */
function stageEnd(game) {
  const world = game.world;
  game.mode = 'win';
  game.gravity = -1;
  game.gems = new Array(6).fill(true);
  game.oresMined = 14;
  game.blocksPlaced = 27;
  game.elapsed = 412;
  game.lives = 2;
  game.best = 1480;
  game.selected = 5;
  game.stageInfo.name = 'end';

  const middle = Math.round((27 + 73) / 2);
  const under = undersideAt(world, middle);
  const floor = under > 0 ? under : 17;
  if (under > 0) hangUnderSky(game.player, world, middle, under, -3);
  game.camera = clampCamera({ x: middle * TILE - VIEW.width / 2, y: (floor - 2) * TILE - 80 });
  game.stageInfo.toast = null;
}

/**
 * Stage one shot scene on the game. Called from Game.reset(); a stage lays down its own world, so
 * ?seed= is ignored whenever a stage is active.
 */
export function stageShot(game, name) {
  const stage = STAGES[name];
  if (!stage) return;
  baseState(game, stage);

  switch (name) {
    case 'start':
      stageStart(game);
      break;
    case 'play':
      stagePlay(game);
      break;
    case 'build':
      stageBuild(game);
      break;
    case 'end':
      stageEnd(game);
      break;
    default:
      break;
  }

  game.stageInfo.name = name;
  game.stageInfo.time = stage.time;

  // Ready only once real frames have been painted. The game loop also flips this after three
  // frames; this second guard keeps the contract even if a stage is driven outside that loop.
  if (typeof window !== 'undefined' && typeof requestAnimationFrame === 'function') {
    window.__shotReady = false;
    let painted = 0;
    const mark = () => {
      painted += 1;
      if (painted >= 3) window.__shotReady = true;
      else requestAnimationFrame(mark);
    };
    requestAnimationFrame(mark);
  }
}
