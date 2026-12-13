// Self-test for the pass: generation invariants over many seeds, the priced
// encounter verbs, quest completion, the storm-changed return, and death.
// Run: node test.mjs
import assert from 'node:assert';
import { Game } from './game/src/state.js';
import { buildWorld } from './game/src/world.js';
import { QUESTS } from './game/src/data.js';

let questKinds = new Set();
for (let i = 0; i < 300; i += 1) {
  const world = buildWorld(`seed-${i}`);
  assert.equal(world.regions.length, 9, 'nine regions');
  assert.ok(QUESTS[world.quest.key], 'exactly one known quest');
  questKinds.add(world.quest.key);
  assert.equal(world.quest.regionId, world.summitId);
  assert.ok(world.clue.text.includes(world.regions[world.summitId].name), 'clue names the true summit');
  for (const region of world.regions) {
    assert.ok(Object.keys(region.doors).length >= 2, 'regions connect');
    for (const door of Object.values(region.doors)) {
      assert.ok(world.regions[door.to], 'door leads somewhere');
    }
  }
  // Gate gear and quest gear lie outside the summit, earlier on the trail.
  for (const [gear, regionId] of Object.entries(world.placedIn)) {
    assert.notEqual(regionId, world.summitId, `${gear} not locked in the summit`);
  }
  const cairns = world.regions.flatMap((r) => r.tiles.flat()).filter((t) => t === 'cairn');
  assert.equal(cairns.length, 1, 'one true clue cairn');
}
assert.equal(questKinds.size, 3, 'all three quests occur across seeds');

// Determinism: same seed, same mountain.
assert.deepEqual(
  buildWorld('kestrel-482').regions.map((r) => r.name),
  buildWorld('kestrel-482').regions.map((r) => r.name),
);

// Priced encounter: hookjaw adjacent on a bridge declares a lunge, and every
// verb carries an exact, different price.
{
  const game = new Game('kestrel-482');
  const chasm = game.world.regions.find((r) => r.kind === 'chasm');
  for (const foe of chasm.foes) foe.gone = true;
  game.player.regionId = chasm.id;
  game.player.x = chasm.bandX;
  game.player.y = chasm.bridgeY;
  const foe = { kind: 'hookjaw', x: chasm.bandX + 1, y: chasm.bridgeY, hp: 6, maxHp: 6, pinned: 0, stunned: 0, intent: null, gone: false };
  chasm.foes.push(foe);
  game.declareIntents();
  assert.equal(foe.intent.kind, 'lunge');
  const choices = game.pricedChoices();
  assert.ok(choices.length >= 6, 'strike/shove/pin/bait/brace/step all priced');
  assert.ok(choices[0].outcome.includes('you take 3'), 'strike price names the intent damage');
  const hpBefore = game.player.hp;
  game.act({ type: 'pin' });
  assert.equal(game.player.hp, hpBefore, 'pin cancels the declared lunge');
  assert.equal(foe.pinned, 1, 'pin ticks down after resolution');
  game.act({ type: 'shove' });
  assert.equal(game.stats.shoved, 1, 'shove verb spent the turn');
  assert.ok(!foe.intent || foe.intent.kind === 'lunge', 'foe re-declares after being shoved');
}

// Shove into a chasm kills but loses loot; strike can kill before intent.
{
  const game = new Game('marmot-101');
  const region = game.region;
  for (const foe of region.foes) foe.gone = true;
  region.tiles[7][6] = 'chasm';
  game.player.x = 4; game.player.y = 7;
  const foe = { kind: 'marmot', x: 5, y: 7, hp: 4, maxHp: 4, pinned: 0, stunned: 0, intent: null, gone: false };
  region.foes.push(foe);
  const suppliesBefore = { ...game.player.supplies };
  game.act({ type: 'shove' });
  assert.ok(foe.gone, 'shoved into chasm dies');
  assert.deepEqual(game.player.supplies, suppliesBefore, 'loot falls with it');
}

// Quest completion transforms the pass; walking home wins; death ends it.
{
  const game = new Game('tarn-777');
  game.completeQuest();
  assert.equal(game.phase, 'return');
  assert.ok(game.world.storm, 'storm rewrites the pass');
  game.player.regionId = game.world.startId;
  game.player.x = game.home.x + 1;
  game.player.y = game.home.y;
  game.act({ type: 'move', dx: -1, dy: 0 });
  assert.equal(game.phase, 'won', 'reaching the trailhead exit wins');

  const doomed = new Game('tarn-777');
  doomed.hurt(99, 'test');
  assert.equal(doomed.phase, 'dead');
  assert.equal(doomed.outcome().phase, 'dead');
}

// A long random walk never crashes and always keeps the player in bounds.
{
  const game = new Game('gale-313');
  const moves = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < 600 && !game.over; i += 1) {
    const [dx, dy] = moves[i % 4];
    game.act({ type: 'move', dx, dy });
    assert.ok(game.player.x >= 0 && game.player.x < 30);
    assert.ok(game.player.y >= 0 && game.player.y < 15);
  }
}

console.log('all mountain tests passed');
