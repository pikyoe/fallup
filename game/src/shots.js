// The four staged scenes the screenshot script captures. Each one arranges the world, the player and
// the camera so a still frame tells the story of that moment: the title, gravity flipped at the sky
// island, a player-built cabin, and the win screen.

import { BLOCK, PLAYER, SKY, TILE, VIEW } from './config.js';

/** Place the player standing under the sky island at column x (gravity up). */
function hangUnderSky(game, x, offset = 0) {
  const world = game.world;
  let bottom = SKY.bottom;
  // Only look above the gap: the first solid tile below y=26 is the sky island's lowest row.
  for (let y = 26; y >= 0; y--) {
    if (world.isSolid(x, y)) {
      bottom = y;
      break;
    }
  }
  game.player.x = x + 0.5 + offset;
  game.player.y = bottom + 1 + PLAYER.halfH - 0.12;
  game.player.vy = 0;
  game.player.vx = 0;
}

/** Find the tile a gem with this id sits in, or null. */
function gemTile(world, id) {
  for (let y = 0; y < 50; y++) {
    for (let x = 0; x < 100; x++) {
      if (world.gemAt(x, y) === id) return { x, y };
    }
  }
  return null;
}

/** Snap the camera to a tile-space point (center of view), clamped to the world. */
function lookAt(game, tx, ty) {
  const maxX = Math.max(0, 100 * TILE - VIEW.width);
  const maxY = Math.max(0, 50 * TILE - VIEW.height);
  game.camera = {
    x: Math.max(0, Math.min(maxX, tx * TILE - VIEW.width / 2)),
    y: Math.max(0, Math.min(maxY, ty * TILE - VIEW.height / 2)),
  };
}

/** The ground island's grass line at a column: the first earth tile with earth beneath it. */
function groundTop(world, x) {
  const earth = new Set([BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.SAND]);
  for (let y = 26; y < 48; y++) {
    if (earth.has(world.get(x, y)) && earth.has(world.get(x, y + 1))) return y;
  }
  return 37;
}

/** Put a small cabin of wood, stone and leaves on the ground around column cx. */
function buildCabin(game, cx) {
  const world = game.world;
  const top = groundTop(world, cx);
  // Clear the air the cabin and its little yard occupy, so no tree grows through the roof.
  for (let x = cx - 7; x <= cx + 9; x++) {
    for (let y = top - 10; y < top; y++) {
      if (world.get(x, y) !== BLOCK.AIR) world.set(x, y, BLOCK.AIR);
    }
  }
  // Stone footing set into the grass line.
  for (let x = cx - 3; x <= cx + 4; x++) world.set(x, top, BLOCK.STONE);
  // Walls three high.
  for (let y = top - 3; y <= top - 1; y++) {
    world.set(cx - 3, y, BLOCK.WOOD);
    world.set(cx + 4, y, BLOCK.WOOD);
  }
  // A doorway post inside, and a window of skystone.
  world.set(cx + 1, top - 1, BLOCK.WOOD);
  world.set(cx, top - 2, BLOCK.SKYSTONE);
  // Leaf roof, wider than the walls, with skystone at the ridge.
  for (let x = cx - 5; x <= cx + 6; x++) world.set(x, top - 4, BLOCK.LEAVES);
  for (let x = cx - 4; x <= cx + 5; x++) world.set(x, top - 5, BLOCK.LEAVES);
  world.set(cx - 1, top - 5, BLOCK.SKYSTONE);
  world.set(cx, top - 5, BLOCK.SKYSTONE);
  world.set(cx + 1, top - 5, BLOCK.SKYSTONE);
  // A little sand path and a lantern post.
  world.set(cx + 7, top - 1, BLOCK.SAND);
  world.set(cx + 8, top - 1, BLOCK.SAND);
  world.set(cx + 7, top - 2, BLOCK.WOOD);
  world.set(cx + 7, top - 3, BLOCK.LEAVES);
  game.blocksPlaced = 41;
  return { top };
}

export function stageShot(game, name) {
  game.staged = false;
  if (name === 'start') {
    game.mode = 'title';
    const spawn = game.world.spawnPoint();
    game.player.x = spawn.x;
    game.player.y = spawn.y;
    game.player.face = 1;
    game.gravity = 1;
    game.camera = { x: 768, y: 514 };
    return;
  }

  if (name === 'play') {
    game.mode = 'playing';
    game.staged = true;
    game.gravity = -1;
    game.gems[0] = true;
    game.gems[2] = true;
    game.lives = 2;
    game.oresMined = 9;
    game.blocksPlaced = 12;
    game.elapsed = 74;
    const target = gemTile(game.world, 1) ?? gemTile(game.world, 3);
    if (target) {
      hangUnderSky(game, target.x);
      game.aim = { x: target.x, y: target.y, id: BLOCK.GEM, solid: true, inReach: true, dist: 1.2 };
      game.mineTarget = { x: target.x, y: target.y };
      game.mineProgress = 0.55;
      lookAt(game, target.x, target.y + 2.5);
      game.particles.burst(target.x + 0.5, target.y + 0.5, ['#ffb03a', '#ffe6a8', '#ffffff'], 14, 4);
    } else {
      hangUnderSky(game, 50);
      lookAt(game, 50, 22);
    }
    return;
  }

  if (name === 'build') {
    game.mode = 'playing';
    game.staged = true;
    game.gravity = 1;
    game.gems[0] = true;
    game.gems[1] = true;
    game.gems[3] = true;
    game.lives = 3;
    game.oresMined = 15;
    const { top } = buildCabin(game, 38);
    game.player.x = 33.5;
    game.player.y = top - PLAYER.halfH - 0.02;
    game.player.face = 1;
    game.aim = { x: 34, y: top - 3, id: BLOCK.AIR, solid: false, inReach: true, dist: 2 };
    lookAt(game, 37, top - 3);
    return;
  }

  if (name === 'end') {
    game.mode = 'win';
    game.staged = true;
    game.gravity = -1;
    game.gems = new Array(6).fill(true);
    game.lives = 2;
    game.oresMined = 17;
    game.blocksPlaced = 24;
    game.elapsed = 118;
    hangUnderSky(game, 46);
    lookAt(game, 47, 14);
    game.aim = null;
    game.mineTarget = null;
  }
}
