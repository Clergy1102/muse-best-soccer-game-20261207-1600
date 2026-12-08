// LAST LIGHT DERBY — entry point: the loop, the wiring, and the screenshot
// scenes (?shot=kickoff|buildup|goal|fulltime draws one staged frame).
import { createMatch, startMatch, stepFrame } from './world.js';
import { decideAll } from './playerAI.js';
import { drawFrame } from './render.js';
import { attachInput, createInput } from './input.js';
import { buildScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const input = createInput();
attachInput(canvas, input);

if (shot) {
  // Screenshot mode: build the staged scene and keep painting it.
  const state = buildScene(shot);
  const paint = () => {
    drawFrame(ctx, state);
    requestAnimationFrame(paint);
  };
  paint();
} else {
  let state = createMatch(20261208);
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    if (state.phase === 'title' && input.clickPressed) {
      input.clickPressed = false;
      startMatch(state);
    } else if (state.phase === 'fulltime' && input.restartPressed) {
      input.restartPressed = false;
      state = createMatch(20261208 + Math.floor(Math.random() * 1000));
      startMatch(state);
    } else {
      input.clickPressed = false;
      input.restartPressed = false;
    }
    stepFrame(state, input, dt, decideAll);
    drawFrame(ctx, state);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
