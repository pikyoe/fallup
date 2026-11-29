// The page's entry point: find the canvas, read the seed and the staged-shot name from the query,
// then hand everything to the Game and start its loop. No other setup is needed to play.

import { Game } from './game.js';

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam !== null && seedParam !== '' && Number.isFinite(Number(seedParam)) ? Math.floor(Number(seedParam)) : 7;
const shotParam = params.get('shot');
const shot = shotParam === 'start' || shotParam === 'play' || shotParam === 'build' || shotParam === 'end' ? shotParam : null;

const canvas = document.getElementById('game');
const game = new Game(canvas, { seed, shot });
game.run();

// A tiny handle for debugging and for the play-test script.
window.__fallup = game;
