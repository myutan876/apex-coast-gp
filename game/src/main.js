// main.js — bootstrap: wires the canvas, input and game together, runs the
// fixed-step loop, and stages deterministic screenshots. A `?shot=` query
// picks a frozen moment of the game (title, mid-race, or the results) by
// driving the autopilot for a fixed number of steps and rendering once, so
// the screenshots are real renders of this code.

import { RaceGame } from './game.js';
import { Input } from './input.js';

const canvas = document.querySelector('#game');
const game = new RaceGame(canvas);
const input = new Input(canvas, () => {
  game.sound.unlock();
  if (game.phase === 'title') game.startRace();
});

function handleKeys() {
  if (input.wasPressed('enter')) {
    game.sound.unlock();
    if (game.phase === 'title') game.startRace();
  }
  if (input.wasPressed('r')) {
    if (game.phase === 'finished' || game.phase === 'racing') game.startRace();
  }
  if (input.wasPressed('p')) game.togglePause();
  if (input.wasPressed('m')) game.toggleMute();
  input.clearPressed();
}

// ---- screenshot mode ----------------------------------------------------
// ?shot=start   the title screen over the circuit
// ?shot=play    lap 1, mid-pack, at speed
// ?shot=battle  lap 2, fighting a rival through the beach bend
// ?shot=finish  the results table after a full 3-lap race
function stageShot(kind) {
  if (kind === 'start') {
    game.draw();
    return;
  }
  game.startRacingNow();
  if (kind === 'play') game.simulate(6);
  else if (kind === 'battle') game.simulate(32);
  else if (kind === 'finish') game.simulate(400);
  game.draw();
}

// ---- live play ----------------------------------------------------------
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(shot);
} else {
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 60;
  const loop = (now) => {
    requestAnimationFrame(loop);
    const frame = Math.min((now - last) / 1000, 0.1);
    last = now;
    handleKeys();
    accumulator += frame;
    while (accumulator >= STEP) {
      game.update(STEP, input.driving());
      accumulator -= STEP;
    }
    game.draw();
  };
  requestAnimationFrame(loop);
}
