// Boot: one canvas, one seeded run, keyboard turns. ?seed=<word> shares a
// mountain; ?shot=cover|clue|return|end stages the dossier screenshots from
// the same rules and renderer the player uses.
import { Game } from './state.js';
import { draw, VIEW_W, VIEW_H } from './render.js';
import { actionForKey } from './input.js';
import { stageShot } from './shots.js';
import { freshSeed } from './rng.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

let game = params.has('shot')
  ? stageShot(params.get('shot'), params.get('seed') || 'kestrel-482')
  : new Game(params.get('seed') || freshSeed());

function frame() {
  draw(ctx, game);
  const last = game.logLines[game.logLines.length - 1] || '';
  status.textContent = `Turn ${game.turn}. ${last}`;
}

window.addEventListener('keydown', (event) => {
  const action = actionForKey(event, game);
  if (!action) return;
  event.preventDefault();
  if (action.type === 'new-seed') {
    game = new Game(freshSeed());
  } else if (action.type === 'retry') {
    game = new Game(game.seed);
  } else {
    game.act(action);
  }
  frame();
});

canvas.addEventListener('click', () => canvas.focus());
window.__mountain = { get game() { return game; } };
frame();
