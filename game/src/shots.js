// Screenshot scenes behind ?shot=cover|clue|return|end. Each one puts a real
// game into a real state — same rules, same renderer, no compositing — so
// the dossier shows what play actually looks like: the priced ordinary
// encounter (cover), the seed/quest/clue/gear panel, the storm-changed pass
// on the way home, and the run's outcome.
import { Game } from './state.js';

function grant(game, gear, supplies) {
  game.player.pack = gear.slice();
  Object.assign(game.player.supplies, supplies);
}

function place(game, regionId, x, y) {
  game.player.regionId = regionId;
  game.player.x = x;
  game.player.y = y;
  game.world.regions[regionId].visited = true;
}

function clearFoes(region) {
  for (const foe of region.foes) foe.gone = true;
}

function addFoe(game, region, kind, x, y, hp) {
  const foe = { kind, x, y, hp, maxHp: hp, pinned: 0, stunned: 0, intent: null, gone: false };
  region.foes.push(foe);
  return foe;
}

/** Find a floor tile in a region with a solid tile to its east. */
function backedSpot(region) {
  for (let y = 3; y < 12; y += 1) {
    for (let x = 4; x < 24; x += 1) {
      const here = region.tiles[y][x];
      const west = region.tiles[y][x - 1];
      const east = region.tiles[y][x + 1];
      if ((here === 'floor' || here === 'scree' || here === 'ice')
        && (west === 'floor' || west === 'scree' || west === 'bridge')
        && (east === 'rock' || east === 'pine')) return { x, y };
    }
  }
  return { x: 14, y: 7 };
}

function coverScene(game) {
  const chasm = game.world.regions.find((r) => r.kind === 'chasm');
  clearFoes(chasm);
  chasm.items = chasm.items.filter((i) => i.kind !== 'gear');
  const bridgeY = chasm.bridgeY;
  const foeX = chasm.bandX + 1;
  place(game, chasm.id, foeX - 1, bridgeY);
  game.player.facing = { dx: 1, dy: 0 };
  game.player.hp = 9;
  game.player.warmth = 11;
  game.turn = 68;
  game.clueKnown = true;
  grant(game, ['rope', 'axe', 'crampons'], { piton: 1, herb: 2, stone: 1, salt: 1 });
  addFoe(game, chasm, 'hookjaw', foeX, bridgeY, 6);
  addFoe(game, chasm, 'crow', foeX + 4, bridgeY, 3);
  game.logLines = [
    'The plank span creaks over the gorge. A hookjaw takes the bridge.',
    'It declares a lunge. Six answers, six prices — none of them free.',
  ];
  game.declareIntents();
}

function clueScene(game) {
  const cairnRegion = game.world.regions[game.world.clue.regionId];
  let cairn = { x: 8, y: 7 };
  cairnRegion.tiles.forEach((row, y) => row.forEach((tile, x) => {
    if (tile === 'cairn') cairn = { x, y };
  }));
  clearFoes(cairnRegion);
  cairnRegion.items = cairnRegion.items.filter((i) => i.kind !== 'gear');
  place(game, cairnRegion.id, Math.max(2, cairn.x - 1), cairn.y);
  game.clueKnown = true;
  game.turn = 21;
  grant(game, ['lantern', 'cloak'], { piton: 2, herb: 1, stone: 2, salt: 0 });
  const marmotSpot = { x: Math.min(27, cairn.x + 4), y: Math.max(2, cairn.y - 2) };
  addFoe(game, cairnRegion, 'marmot', marmotSpot.x, marmotSpot.y, 4);
  game.logLines = [
    'The clue cairn never lies. The seed has set one quest, and named its price.',
    game.world.clue.text,
  ];
  game.declareIntents();
}

function returnScene(game) {
  grant(game, ['rope', 'axe', 'crampons', 'cloak'], { piton: 1, herb: 1, stone: 0, salt: 0 });
  game.clueKnown = true;
  game.turn = 141;
  game.player.hp = 8;
  game.player.warmth = 7;
  game.completeQuest();
  const ice = game.world.regions.find((r) => r.kind === 'icefall');
  clearFoes(ice);
  const spot = backedSpot(ice);
  place(game, ice.id, spot.x - 1, spot.y);
  game.player.facing = { dx: 1, dy: 0 };
  addFoe(game, ice, 'warden', spot.x, spot.y, 8);
  addFoe(game, ice, 'wisp', Math.min(27, spot.x + 3), Math.max(2, spot.y - 3), 4);
  game.logLines = [
    'Quest settled. Storm rises: ice melts to water, fires die, wardens take the trail.',
    'The way home is the same map at new prices. Get to the trailhead exit.',
  ];
  game.declareIntents();
}

function endScene(game) {
  grant(game, ['rope', 'axe', 'crampons', 'cloak'], { piton: 0, herb: 1, stone: 0, salt: 0 });
  game.clueKnown = true;
  game.turn = 196;
  game.player.hp = 6;
  game.world.quest.done = true;
  game.stats = { struck: 9, shoved: 7, pinned: 4, baited: 5, braced: 6, foesDown: 11, regionsSeen: 9 };
  for (const region of game.world.regions) region.visited = true;
  place(game, game.world.startId, game.home.x, game.home.y);
  game.phase = 'won';
  game.logLines = ['You step off the pass alive. The mountain lets you go — this time.'];
}

/** Build the named screenshot scene as a fresh game on a fixed seed. */
export function stageShot(name, seed = 'kestrel-482') {
  const game = new Game(seed);
  if (name === 'clue') clueScene(game);
  else if (name === 'return') returnScene(game);
  else if (name === 'end') endScene(game);
  else coverScene(game);
  return game;
}
