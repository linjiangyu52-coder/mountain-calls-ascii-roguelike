// Drawing the pass. One canvas, 1280x800: the ASCII map on the left where it
// reads at a glance, and on the right the panels a decision needs — seed,
// region 1-9, quest, the true clue, the pack, and the priced choices against
// the nearest foe's declared intent. Intent lines paint red on the map, so a
// screenshot alone shows what the next turn will cost.
import { MAP_W, MAP_H, PACK_SLOTS, TERRAIN, GEAR, CONSUMABLES, FOES } from './data.js';
import { regionLabel, DISPLAY_NO } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const CELL_W = 24;
const CELL_H = 34;
const MAP_X = 16;
const MAP_Y = 62;
const PANEL_X = 756;
const PANEL_W = 508;

const INK = '#e8e0c8';
const DIM = '#9a927c';
const ACCENT = '#ffd75e';
const DANGER = '#ff5a4e';
const PANEL_BG = '#171e29';
const LINE = '#2c3646';

function wrap(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = PANEL_BG;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = LINE;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (title) {
    ctx.fillStyle = ACCENT;
    ctx.font = 'bold 15px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(title, x + 12, y + 22);
  }
}

function bar(ctx, x, y, w, value, max, color, label) {
  ctx.fillStyle = DIM;
  ctx.font = '14px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(label, x, y + 13);
  ctx.fillStyle = '#0b0f16';
  ctx.fillRect(x + 86, y, w, 14);
  ctx.fillStyle = color;
  ctx.fillRect(x + 86, y, Math.max(0, (w * value) / max), 14);
  ctx.strokeStyle = LINE;
  ctx.strokeRect(x + 86.5, y + 0.5, w - 1, 14 - 1);
  ctx.fillStyle = INK;
  ctx.fillText(`${value}/${max}`, x + 92 + w, y + 13);
}

function drawMap(ctx, game) {
  const region = game.region;
  const p = game.player;
  const dark = region.dark && !game.hasGear('lantern');
  ctx.fillStyle = '#0b0f16';
  ctx.fillRect(MAP_X - 4, MAP_Y - 4, MAP_W * CELL_W + 8, MAP_H * CELL_H + 8);
  ctx.strokeStyle = LINE;
  ctx.strokeRect(MAP_X - 3.5, MAP_Y - 3.5, MAP_W * CELL_W + 7, MAP_H * CELL_H + 7);

  const intentTiles = new Set();
  for (const foe of region.foes) {
    if (foe.intent) for (const t of foe.intent.tiles) intentTiles.add(`${t.x},${t.y}`);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      const tile = region.tiles[y][x];
      const spec = TERRAIN[tile];
      const cx = MAP_X + x * CELL_W + CELL_W / 2;
      const cy = MAP_Y + y * CELL_H + CELL_H / 2 + 1;
      const far = dark && Math.abs(x - p.x) + Math.abs(y - p.y) > 4;
      if (intentTiles.has(`${x},${y}`)) {
        ctx.fillStyle = 'rgba(255,60,45,0.30)';
        ctx.fillRect(MAP_X + x * CELL_W, MAP_Y + y * CELL_H, CELL_W, CELL_H);
      }
      if (tile === 'chasm') {
        ctx.fillStyle = far ? '#05070c' : '#131a26';
        ctx.fillRect(MAP_X + x * CELL_W, MAP_Y + y * CELL_H, CELL_W, CELL_H);
        continue;
      }
      const tint = { ice: 'rgba(120,190,225,0.13)', water: 'rgba(60,130,200,0.20)',
        grass: 'rgba(110,160,80,0.10)', scree: 'rgba(170,155,120,0.04)',
        bridge: 'rgba(196,154,92,0.22)', wind: 'rgba(200,220,230,0.10)',
        fire: 'rgba(255,140,50,0.20)', dark: 'rgba(70,80,100,0.10)' }[tile];
      if (tint && !far) {
        ctx.fillStyle = tint;
        ctx.fillRect(MAP_X + x * CELL_W, MAP_Y + y * CELL_H, CELL_W, CELL_H);
      }
      ctx.font = tile === 'exit' || tile === 'relic' || tile === 'cairn'
        ? 'bold 21px ui-monospace, Menlo, Consolas, monospace'
        : '19px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillStyle = far ? '#232a36' : spec.color;
      ctx.fillText(spec.glyph, cx, cy);
    }
  }

  for (const item of region.items) {
    const cx = MAP_X + item.x * CELL_W + CELL_W / 2;
    const cy = MAP_Y + item.y * CELL_H + CELL_H / 2 + 1;
    ctx.font = 'bold 19px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = item.kind === 'gear' ? ACCENT : '#b7e3a8';
    ctx.fillText(item.kind === 'gear' ? GEAR[item.key].glyph : CONSUMABLES[item.key].glyph, cx, cy);
  }

  for (const foe of region.foes) {
    if (foe.gone) continue;
    const cx = MAP_X + foe.x * CELL_W + CELL_W / 2;
    const cy = MAP_Y + foe.y * CELL_H + CELL_H / 2 + 1;
    if (foe.intent) {
      ctx.fillStyle = 'rgba(255,60,45,0.45)';
      ctx.fillRect(MAP_X + foe.x * CELL_W, MAP_Y + foe.y * CELL_H, CELL_W, CELL_H);
    }
    ctx.font = 'bold 22px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = FOES[foe.kind].color;
    ctx.fillText(FOES[foe.kind].glyph, cx, cy);
    ctx.font = '11px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = foe.pinned > 0 || foe.stunned > 0 ? '#8fd0ff' : DIM;
    const tag = foe.pinned > 0 ? `pin${foe.pinned}` : foe.stunned > 0 ? `stun${foe.stunned}` : `${foe.hp}hp`;
    ctx.fillText(tag, cx, cy + 13);
  }

  const px = MAP_X + p.x * CELL_W;
  const py = MAP_Y + p.y * CELL_H;
  ctx.fillStyle = 'rgba(255,215,94,0.35)';
  ctx.fillRect(px, py, CELL_W, CELL_H);
  ctx.font = 'bold 24px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('@', px + CELL_W / 2, py + CELL_H / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawMinimap(ctx, game, x, y) {
  const cell = 26;
  for (let id = 0; id < 9; id += 1) {
    const region = game.world.regions[id];
    const cx = x + (id % 3) * (cell + 4);
    const cy = y + Math.floor(id / 3) * (cell + 4);
    ctx.fillStyle = id === game.player.regionId ? '#3d3420' : region.visited ? '#1f2a3a' : '#121822';
    ctx.fillRect(cx, cy, cell, cell);
    ctx.strokeStyle = id === game.player.regionId ? ACCENT : LINE;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cell - 1, cell - 1);
    ctx.font = 'bold 14px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = id === game.player.regionId ? '#ffffff' : region.visited ? INK : '#4a5468';
    ctx.textAlign = 'center';
    const mark = id === game.player.regionId ? '@'
      : id === game.world.summitId ? (game.world.quest.done ? '✓' : '♦')
        : id === game.world.startId ? '⌂' : String(DISPLAY_NO[id]);
    ctx.fillText(mark, cx + cell / 2, cy + cell / 2 + 5);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = DIM;
  ctx.font = '12px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('♦ quest · ⌂ home', x, y + 3 * (cell + 4) + 14);
}

function drawSidePanel(ctx, game) {
  const p = game.player;
  const quest = game.world.quest;
  let y = MAP_Y - 4;
  panel(ctx, PANEL_X, y, PANEL_W, 164, regionLabel(game.region) + (game.world.storm ? ' · STORM' : ''));
  ctx.font = '15px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = INK;
  ctx.fillText(`Quest: ${quest.title}${quest.done ? ' ✓ — get home' : ''}`, PANEL_X + 12, y + 46);
  ctx.fillStyle = DIM;
  const clueText = game.clueKnown
    ? game.world.clue.text
    : 'Clue: not yet read — find the cairn (?) near the trailhead. It never lies.';
  let lineY = y + 68;
  for (const line of wrap(ctx, clueText, PANEL_W - 140).slice(0, 3)) {
    ctx.fillText(line, PANEL_X + 12, lineY);
    lineY += 19;
  }
  drawMinimap(ctx, game, PANEL_X + PANEL_W - 112, y + 36);
  bar(ctx, PANEL_X + 12, y + 118, 170, Math.max(0, p.hp), p.maxHp, '#e06c5a', 'HP');
  bar(ctx, PANEL_X + 12, y + 140, 170, p.warmth, p.maxWarmth, '#4a90c4', 'Warmth');

  y += 172;
  panel(ctx, PANEL_X, y, PANEL_W, 96, `Pack (${p.pack.length}/${PACK_SLOTS}) — gear is verbs`);
  ctx.font = '15px ui-monospace, Menlo, Consolas, monospace';
  if (!p.pack.length) {
    ctx.fillStyle = DIM;
    ctx.fillText('empty — gear on the trail is lettered gold', PANEL_X + 12, y + 48);
  }
  p.pack.forEach((key, i) => {
    const colX = PANEL_X + 12 + (i % 2) * 252;
    const rowY = y + 48 + Math.floor(i / 2) * 22;
    ctx.fillStyle = ACCENT;
    ctx.fillText(`${i + 1}. ${GEAR[key].glyph} ${GEAR[key].name}`, colX, rowY);
  });
  ctx.fillStyle = '#b7e3a8';
  const supplies = Object.entries(p.supplies).map(([k, n]) => `${CONSUMABLES[k].glyph} ${k}×${n}`).join('   ');
  ctx.fillText(supplies, PANEL_X + 12, y + 84);

  y += 104;
  const choices = game.pricedChoices();
  const foe = game.targetFoe();
  const title = choices.length && game.adjacentFoe()
    ? `Ordinary encounter, priced — ${FOES[game.adjacentFoe().kind].name} ${game.adjacentFoe().hp} HP`
    : 'Declared intents — no foe in reach';
  panel(ctx, PANEL_X, y, PANEL_W, 348, title);
  let cy = y + 44;
  if (foe && foe.intent) {
    ctx.font = 'bold 15px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = DANGER;
    for (const line of wrap(ctx, `⚠ ${foe.intent.text}.`, PANEL_W - 24).slice(0, 2)) {
      ctx.fillText(line, PANEL_X + 12, cy);
      cy += 20;
    }
    cy += 2;
  } else if (foe) {
    ctx.font = '15px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = DIM;
    ctx.fillText(`Nearest foe: ${FOES[foe.kind].name} — ${FOES[foe.kind].tell}.`, PANEL_X + 12, cy);
    cy += 24;
  }
  ctx.font = '14px ui-monospace, Menlo, Consolas, monospace';
  if (!choices.length) {
    ctx.fillStyle = DIM;
    const hint = 'Walk into a foe (or press F beside one) and every answer is priced here before you commit: strike, shove, pin, bait, brace, step. Terrain and gear change the price.';
    for (const line of wrap(ctx, hint, PANEL_W - 24)) {
      ctx.fillText(line, PANEL_X + 12, cy);
      cy += 20;
    }
  }
  for (const choice of choices.slice(0, 7)) {
    ctx.fillStyle = choice.available ? ACCENT : '#5a6270';
    ctx.font = 'bold 14px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(`[${choice.key}] ${choice.label}`, PANEL_X + 12, cy);
    ctx.font = '14px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = choice.available ? INK : '#5a6270';
    const text = `${choice.price} — ${choice.outcome}`;
    const lines = wrap(ctx, text, PANEL_W - 162).slice(0, 2);
    lines.forEach((line, i) => ctx.fillText(line, PANEL_X + 150, cy + i * 18));
    cy += Math.max(20, lines.length * 18 + 4);
    if (cy > y + 332) break;
  }
}

function drawLog(ctx, game) {
  const y = MAP_Y + MAP_H * CELL_H + 14;
  panel(ctx, 12, y, 728, 112, 'Trail log');
  ctx.font = '15px ui-monospace, Menlo, Consolas, monospace';
  const lines = [];
  for (const entry of game.logLines.slice(-6)) lines.push(...wrap(ctx, entry, 700));
  ctx.fillStyle = INK;
  lines.slice(-4).forEach((line, i) => ctx.fillText(line, 24, y + 46 + i * 20));
  ctx.fillStyle = DIM;
  ctx.font = '13px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('Move: arrows / WASD / HJKL · F strike · X shove · P pin · B bait · . brace · E use · 1 herb · 2 stone · N new seed', 12, y + 140);
  ctx.fillText('Original ASCII art drawn in code — no external assets. Gear letters are gold; red paint is a declared intent.', 12, y + 160);
}

function drawOutcome(ctx, game) {
  const outcome = game.outcome();
  ctx.fillStyle = 'rgba(5,8,13,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 640;
  const h = 420;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  panel(ctx, x, y, w, h, outcome.phase === 'won' ? 'RUN COMPLETE — THE PASS LETS YOU GO' : 'RUN ENDED — DEATH ON THE PASS');
  ctx.font = '17px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = INK;
  const rows = [
    `Seed ${outcome.seed} · Quest: ${outcome.quest} ${outcome.questDone ? '✓ settled' : '— unsettled'}`,
    `Turns ${outcome.turns} · Regions seen ${outcome.regionsSeen}/9 · Foes dealt with ${outcome.foesDown}`,
    `How ordinary encounters ended: strike×${outcome.verbs.struck} shove×${outcome.verbs.shoved} ` +
      `pin×${outcome.verbs.pinned} bait×${outcome.verbs.baited} brace×${outcome.verbs.braced}`,
    `Pack at the end: ${outcome.pack.join(', ') || 'empty'}`,
    outcome.phase === 'won'
      ? 'You crossed nine regions, settled the quest, and walked the storm-changed pass home.'
      : 'Death ends the run. The clue was true; the prices were exact; the choice was yours.',
    '',
    'Press N for a new seed, or R to retry this mountain.',
  ];
  let ry = y + 64;
  for (const row of rows) {
    for (const line of wrap(ctx, row, w - 48)) {
      ctx.fillText(line, x + 24, ry);
      ry += 26;
    }
    ry += 8;
  }
}

/** Draw one full frame of the game. */
export function draw(ctx, game) {
  ctx.fillStyle = '#10151d';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = INK;
  ctx.font = 'bold 26px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 16, 36);
  ctx.font = '15px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = ACCENT;
  ctx.fillText('every ordinary encounter, priced', 430, 36);
  ctx.fillStyle = DIM;
  const phase = game.phase === 'return' ? 'RETURN · STORM' : game.phase.toUpperCase();
  ctx.fillText(`seed ${game.seed} · turn ${game.turn} · ${phase}`, 880, 36);
  drawMap(ctx, game);
  drawSidePanel(ctx, game);
  drawLog(ctx, game);
  if (game.over) drawOutcome(ctx, game);
}
