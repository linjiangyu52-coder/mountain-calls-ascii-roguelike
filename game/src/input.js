// Keyboard turns. Arrows, WASD and HJKL move (bumping a foe strikes it);
// the encounter verbs each have one key, matching the priced panel exactly,
// so what the screenshot promises is what the fingers do.

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: null, n: null, // diagonals only where they do not steal a verb key
};

const VERBS = {
  f: 'strike', x: 'shove', p: 'pin', r: 'ring', c: 'salt',
  '.': 'brace', ' ': 'brace', e: 'interact',
};

/**
 * Translate one keydown into a game action, or a shell command
 * ({type:'new-seed'} / {type:'retry'}), or null for keys the game ignores.
 * Bait is B and new seed is N, so vi diagonals b/n are deliberately not moves.
 */
export function actionForKey(event, game) {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (game.pendingSwap && ['1', '2', '3', '4'].includes(key)) {
    return { type: 'drop', index: Number(key) - 1 };
  }
  if (game.pendingSwap && key === 'l') return { type: 'leave' };
  if (key === 'n' && !game.pendingSwap) return { type: 'new-seed' };
  if (key === 'r' && game.over) return { type: 'retry' };
  if (key === 'b') return { type: 'bait' };
  if (key === '1') return { type: 'eat' };
  if (key === '2') return { type: 'throw' };
  const move = MOVES[key] || MOVES[event.key];
  if (move) return { type: 'move', dx: move[0], dy: move[1] };
  if (VERBS[key]) return { type: VERBS[key] };
  return null;
}

export const CONTROLS_LINE =
  'Move: arrows / WASD / HJKL · F strike · X shove · P pin · B bait · . brace · E use · 1 herb · 2 stone · N new seed';
