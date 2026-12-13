// The rules of the run. Keyboard turns, one @, nine regions. The heart of
// the game is the priced encounter: every foe declares its next turn before
// you move (a lunge paints its line, a marmot names its theft), and
// pricedChoices() spells out what strike, shove, pin, bait, brace or a step
// aside will cost against that declaration — exact numbers, changed by the
// terrain behind the foe and the gear on your back. No dice hide the price.
import { Rng } from './rng.js';
import { MAP_W, MAP_H, PACK_SLOTS, TERRAIN, GEAR, CONSUMABLES, FOES } from './data.js';
import { buildWorld, transformPass, regionLabel } from './world.js';

const wrapFoe = (plain) => ({
  kind: plain.kind, x: plain.x, y: plain.y,
  hp: FOES[plain.kind].hp, maxHp: FOES[plain.kind].hp,
  pinned: 0, stunned: 0, intent: null, gone: false,
});

export class Game {
  constructor(seedText) {
    this.world = buildWorld(seedText);
    this.seed = seedText;
    this.rng = new Rng(`${seedText}:turns`);
    for (const region of this.world.regions) region.foes = region.foes.map(wrapFoe);
    const start = this.world.regions[this.world.startId];
    start.tiles[7][1] = 'exit';
    start.visited = true;
    this.home = { regionId: this.world.startId, x: 1, y: 7 };
    this.player = {
      regionId: this.world.startId, x: 3, y: 7,
      hp: 14, maxHp: 14, warmth: 16, maxWarmth: 20,
      pack: [], supplies: { piton: 1, herb: 1, stone: 1, salt: 0 },
      facing: { dx: 1, dy: 0 }, braced: false, opening: false,
    };
    this.turn = 0;
    this.phase = 'outbound'; // outbound -> return -> won | dead
    this.clueKnown = false;
    this.pendingSwap = null;
    this.stats = { struck: 0, shoved: 0, pinned: 0, baited: 0, braced: 0, foesDown: 0, regionsSeen: 1 };
    this.logLines = [
      `Seed ${seedText}. ${this.world.quest.title} — somewhere in region 9/9.`,
      'Find the clue cairn (?). Every foe declares its next turn; prices are exact.',
    ];
    this.declareIntents();
  }

  get region() { return this.world.regions[this.player.regionId]; }
  tileAt(x, y, region = this.region) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return 'rock';
    return region.tiles[y][x];
  }
  foeAt(x, y) { return this.region.foes.find((f) => !f.gone && f.x === x && f.y === y) || null; }
  hasGear(key) { return this.player.pack.includes(key); }
  log(line) { this.logLines.push(line); if (this.logLines.length > 40) this.logLines.shift(); }
  get over() { return this.phase === 'won' || this.phase === 'dead'; }

  /** The foe an encounter verb would act on: nearest, preferring adjacent. */
  targetFoe() {
    const foes = this.region.foes.filter((f) => !f.gone);
    if (!foes.length) return null;
    const dist = (f) => Math.abs(f.x - this.player.x) + Math.abs(f.y - this.player.y);
    return foes.sort((a, b) => dist(a) - dist(b))[0];
  }

  adjacentFoe() {
    const foe = this.targetFoe();
    if (!foe) return null;
    const d = Math.abs(foe.x - this.player.x) + Math.abs(foe.y - this.player.y);
    return d === 1 ? foe : null;
  }

  /** Every foe in the region declares its next turn, in the open. */
  declareIntents() {
    const p = this.player;
    for (const foe of this.region.foes) {
      foe.intent = null;
      if (foe.gone || foe.pinned > 0 || foe.stunned > 0) continue;
      const spec = FOES[foe.kind];
      const dx = Math.sign(p.x - foe.x);
      const dy = Math.sign(p.y - foe.y);
      const adx = Math.abs(p.x - foe.x);
      const ady = Math.abs(p.y - foe.y);
      const dist = adx + ady;
      const line = (steps) => {
        const tiles = [];
        for (let i = 1; i <= steps; i += 1) tiles.push({ x: foe.x + dx * i, y: foe.y + dy * i });
        return tiles;
      };
      if (spec.intent === 'lunge' && ((adx === 0 && ady <= 3) || (ady === 0 && adx <= 3))) {
        foe.intent = { kind: 'lunge', dx, dy, dmg: spec.dmg, tiles: line(Math.max(adx, ady)),
          text: `${spec.name} will LUNGE ${dx > 0 ? 'east' : dx < 0 ? 'west' : dy > 0 ? 'south' : 'north'} for ${spec.dmg}` };
      } else if (spec.intent === 'shot' && ((adx === 0 && ady <= 5) || (ady === 0 && adx <= 5))) {
        foe.intent = { kind: 'shot', dx, dy, dmg: spec.dmg, tiles: line(5),
          text: `${spec.name} will SHOOT along the line for ${spec.dmg}` };
      } else if (spec.intent === 'steal' && dist <= 2) {
        const loot = ['piton', 'herb', 'stone', 'salt'].find((k) => p.supplies[k] > 0);
        foe.intent = { kind: 'steal', dmg: 0, tiles: [{ x: p.x, y: p.y }],
          text: loot ? `${spec.name} will STEAL your ${loot} and bolt` : `${spec.name} will rifle your pack and bolt` };
      } else if (spec.intent === 'chill' && dist <= 3) {
        foe.intent = { kind: 'chill', dmg: 1, tiles: [{ x: p.x, y: p.y }],
          text: `${spec.name} will CHILL you: -6 warmth${p.warmth <= 6 ? ', -1 HP (already cold)' : ''}` };
      } else if (spec.intent === 'shove' && dist === 1) {
        foe.intent = { kind: 'shove', dx: -dx, dy: -dy, dmg: spec.dmg, tiles: [{ x: p.x, y: p.y }],
          text: `${spec.name} will SHOVE you ${-dx > 0 ? 'east' : -dx < 0 ? 'west' : -dy > 0 ? 'south' : 'north'} two tiles` };
      }
    }
  }

  strikeDamage() {
    let dmg = this.hasGear('axe') ? 3 : 2;
    if (this.player.opening) dmg += 2;
    return dmg;
  }

  /** What each verb costs against the nearest foe, priced before you commit. */
  pricedChoices() {
    const foe = this.adjacentFoe();
    const p = this.player;
    if (!foe) {
      const near = this.targetFoe();
      if (near && near.intent) {
        return [{ key: 'step', label: 'STEP aside', available: true,
          price: 'one turn', outcome: `leave the red line and ${FOES[near.kind].name}'s intent misses` }];
      }
      return [];
    }
    const spec = FOES[foe.kind];
    const intentDmg = foe.intent && foe.intent.dmg ? foe.intent.dmg : 0;
    const strike = this.strikeDamage();
    const kills = strike >= foe.hp;
    const behindX = foe.x + Math.sign(foe.x - p.x);
    const behindY = foe.y + Math.sign(foe.y - p.y);
    const behind = this.tileAt(behindX, behindY);
    const behindFoe = this.foeAt(behindX, behindY);
    let shoveOutcome;
    if (behind === 'chasm') shoveOutcome = `${spec.name} falls into the chasm and dies — but its loot falls too${this.hasGear('rope') ? '; your rope lashes the span safe' : ''}`;
    else if (behind === 'water') shoveOutcome = `${spec.name} goes into the meltwater and is swept off — loot lost`;
    else if (TERRAIN[behind].solid || behindFoe) shoveOutcome = `${spec.name} slams into ${behindFoe ? 'another foe' : TERRAIN[behind].name}: stunned 2 turns, intent cancelled, you take 0`;
    else if (behind === 'ice') shoveOutcome = `${spec.name} skids across the ice, intent cancelled${this.hasGear('crampons') ? '; your crampons hold you firm' : '; you slide a tile after it'}`;
    else shoveOutcome = `${spec.name} is pushed back, intent cancelled — it will declare again next turn`;
    const choices = [
      { key: 'f', label: 'STRIKE', available: true, price: 'one turn',
        outcome: `deal ${strike}${kills ? ` and kill the ${spec.name} before it acts` : ` (foe ${foe.hp}→${foe.hp - strike} HP), then its intent lands: you take ${intentDmg}`}` },
      { key: 'x', label: 'SHOVE', available: true, price: 'one turn', outcome: shoveOutcome },
      { key: 'p', label: 'PIN', available: p.supplies.piton > 0,
        price: p.supplies.piton > 0 ? `1 piton (${p.supplies.piton} left)` : 'no pitons left',
        outcome: `pin the ${spec.name} for 2 turns; intent cancelled, you take 0` },
      { key: 'b', label: 'BAIT', available: p.supplies.herb > 0 || p.supplies.stone > 0,
        price: p.supplies.herb > 0 ? `1 herb (${p.supplies.herb} left)` : p.supplies.stone > 0 ? `1 stone (${p.supplies.stone} left)` : 'nothing to bait with',
        outcome: `the ${spec.name} turns aside after the bait; intent cancelled, you take 0` },
      { key: '.', label: 'BRACE', available: true, price: 'one turn, take the hit halved',
        outcome: `intent damage ${intentDmg}→${Math.ceil(intentDmg / 2)}, and your next strike deals +2 (opening)` },
      { key: 'step', label: 'STEP away', available: true, price: 'one turn',
        outcome: foe.intent ? 'leave its line; the intent resolves on empty ground' : 'break off; it must close again to declare' },
    ];
    if (this.hasGear('bell') && (foe.kind === 'beast' || foe.kind === 'wisp')) {
      choices.splice(4, 0, { key: 'r', label: 'RING BELL', available: true, price: 'one turn',
        outcome: `the shrine bell startles the ${spec.name}: stunned 2 turns, intent cancelled` });
    }
    if (foe.kind === 'wisp' && p.supplies.salt > 0) {
      choices.splice(4, 0, { key: 'c', label: 'CAST SALT', available: true,
        price: `1 salt (${p.supplies.salt} left)`, outcome: 'the frost wisp is driven off the pass for good' });
    }
    return choices;
  }

  hurt(amount, why) {
    if (amount <= 0) return;
    this.player.hp -= amount;
    this.log(`${why}: -${amount} HP (${Math.max(0, this.player.hp)}/${this.player.maxHp}).`);
    if (this.player.hp <= 0 && !this.over) {
      this.phase = 'dead';
      this.log('Death ends the run. The mountain keeps the pass.');
    }
  }

  killFoe(foe, how, lootLost = false) {
    foe.gone = true;
    foe.intent = null;
    this.stats.foesDown += 1;
    this.log(`The ${FOES[foe.kind].name} ${how}.`);
    if (!lootLost && foe.kind !== 'beast') {
      const drop = this.rng.pick(['piton', 'herb', 'stone']);
      this.player.supplies[drop] += 1;
      this.log(`It drops a ${drop} (+1, now ${this.player.supplies[drop]}).`);
    }
    if (foe.kind === 'beast' && this.world.quest.key === 'beast') this.completeQuest();
  }

  completeQuest() {
    if (this.world.quest.done) return;
    this.world.quest.done = true;
    this.phase = 'return';
    transformPass(this.world);
    for (const region of this.world.regions) {
      region.foes = region.foes.map((f) => (f.hp === undefined ? wrapFoe(f) : f));
    }
    this.log(this.world.quest.done && 'Quest settled. Storm rises: ice melts, fires die, wardens take the trail.');
    this.log('Return to the trailhead exit (>) — the pass is changed, and so are its prices.');
  }

  /** One player action, then every declared intent resolves, then foes move. */
  act(action) {
    if (this.over) return;
    if (this.pendingSwap && action.type !== 'drop' && action.type !== 'leave') {
      this.log('Your pack is full: press 1-4 to drop a piece for it, or L to leave it.');
      return;
    }
    let spent = true;
    switch (action.type) {
      case 'move': spent = this.move(action.dx, action.dy); break;
      case 'strike': spent = this.verbStrike(); break;
      case 'shove': spent = this.verbShove(); break;
      case 'pin': spent = this.verbPin(); break;
      case 'bait': spent = this.verbBait(); break;
      case 'brace': spent = this.verbBrace(); break;
      case 'ring': spent = this.verbRing(); break;
      case 'salt': spent = this.verbSalt(); break;
      case 'eat': spent = this.eatHerb(); break;
      case 'throw': spent = this.throwStone(); break;
      case 'interact': spent = this.interact(); break;
      case 'drop': spent = this.dropForSwap(action.index); break;
      case 'leave': this.pendingSwap = null; this.log('You leave it where it lies.'); spent = false; break;
      default: spent = false;
    }
    if (!spent || this.over) { this.declareIntents(); return; }
    this.turn += 1;
    this.resolveIntents();
    if (!this.over) {
      this.moveFoes();
      this.tickWarmth();
    }
    this.declareIntents();
  }

  move(dx, dy) {
    const p = this.player;
    p.facing = { dx, dy };
    const nx = p.x + dx;
    const ny = p.y + dy;
    const foe = this.foeAt(nx, ny);
    if (foe) return this.verbStrike(foe);
    const tile = this.tileAt(nx, ny);
    if (tile === 'chasm') { this.log('Chasm. Only the plank span (=) crosses — or a shove sends a foe over.'); return false; }
    if (TERRAIN[tile].solid) { this.log(`${TERRAIN[tile].name} blocks the way.`); return false; }
    p.x = nx; p.y = ny;
    p.braced = false;
    this.onEnterTile(tile);
    return true;
  }

  onEnterTile(tile) {
    const p = this.player;
    const region = this.region;
    if (tile === 'exit') {
      const doorName = Object.keys(region.doors).find((name) => {
        const d = region.doors[name];
        return d.x === p.x && d.y === p.y;
      });
      if (doorName) { this.crossDoor(doorName); return; }
      if (this.phase === 'return' && p.regionId === this.home.regionId && p.x === this.home.x && p.y === this.home.y) {
        this.phase = 'won';
        this.log('You step off the pass alive. The mountain lets you go — this time.');
        return;
      }
      if (this.phase === 'outbound' && p.regionId === this.home.regionId) {
        this.log('The trail home. Not yet: the quest is still up the pass.');
      }
    }
    if (tile === 'ice' && !this.hasGear('crampons')) {
      const sx = p.x + p.facing.dx;
      const sy = p.y + p.facing.dy;
      if (!TERRAIN[this.tileAt(sx, sy)].solid && this.tileAt(sx, sy) !== 'chasm' && !this.foeAt(sx, sy)) {
        p.x = sx; p.y = sy;
        this.log('Ice! Without crampons you slide a tile further.');
      } else this.log('Ice underfoot — crampons would hold you firm.');
    }
    if (tile === 'water') {
      p.warmth = Math.max(0, p.warmth - 3);
      this.log('Meltwater soaks your boots: -3 warmth.');
    }
    if (tile === 'wind' && !this.hasGear('anchor')) {
      const push = region.windTurned ? -1 : 1;
      const nx = p.x + push;
      if (!TERRAIN[this.tileAt(nx, p.y)].solid && this.tileAt(nx, p.y) !== 'chasm' && !this.foeAt(nx, p.y)) {
        p.x = nx;
        this.log(`The wind lane shoves you ${push > 0 ? 'east' : 'west'} — a gale anchor would hold.`);
      }
    }
    if (tile === 'bridge' && region.sagging && !this.hasGear('rope')) {
      p.warmth = Math.max(0, p.warmth - 2);
      this.log('The storm-sagged span groans; you cross slow and cold (-2 warmth). A rope would lash it.');
    }
    if (tile === 'fire') {
      p.warmth = p.maxWarmth;
      if (this.hasGear('kettle') && !region.kettleUsed) {
        region.kettleUsed = true;
        p.hp = Math.min(p.maxHp, p.hp + 4);
        this.log('Campfire and kettle: warmth full, +4 HP.');
      } else this.log('Campfire: warmth restored.');
    }
    const itemIndex = region.items.findIndex((i) => i.x === p.x && i.y === p.y);
    if (itemIndex >= 0) {
      const item = region.items[itemIndex];
      if (item.kind === 'consumable') {
        p.supplies[item.key] += 1;
        region.items.splice(itemIndex, 1);
        this.log(`Picked up ${CONSUMABLES[item.key].name} (now ${p.supplies[item.key]}).`);
      } else if (p.pack.length < PACK_SLOTS) {
        p.pack.push(item.key);
        region.items.splice(itemIndex, 1);
        this.log(`Gear: ${GEAR[item.key].name} — ${GEAR[item.key].blurb}.`);
      } else {
        this.pendingSwap = { item, regionId: region.id };
        this.log(`Pack full (${PACK_SLOTS}). ${GEAR[item.key].name} would ${GEAR[item.key].blurb}. Drop which? [1-4, L leave]`);
      }
    }
  }

  crossDoor(doorName) {
    const from = this.region;
    const door = from.doors[doorName];
    const target = this.world.regions[door.to];
    const opposite = { north: 'south', south: 'north', west: 'east', east: 'west' }[doorName];
    const entry = target.doors[opposite];
    this.player.regionId = target.id;
    this.player.x = Math.min(MAP_W - 2, Math.max(1, entry.x));
    this.player.y = Math.min(MAP_H - 2, Math.max(1, entry.y));
    if (!target.visited) {
      target.visited = true;
      this.stats.regionsSeen += 1;
    }
    this.log(`${regionLabel(target)}${this.world.storm ? ' — storm-changed' : ''}.`);
    if (target.gate && !this.hasGear(target.gate)) {
      this.log(`Danger here answers to ${GEAR[target.gate].name}, which you do not carry.`);
    }
    if (target.dark && !this.hasGear('lantern')) this.log('Dark. Without a lantern you see only a few tiles.');
  }

  dropForSwap(index) {
    if (!this.pendingSwap) return false;
    const p = this.player;
    const dropped = p.pack[index];
    if (!dropped) return false;
    const region = this.world.regions[this.pendingSwap.regionId];
    const item = this.pendingSwap.item;
    region.items = region.items.filter((i) => i !== item);
    region.items.push({ kind: 'gear', key: dropped, x: p.x, y: p.y });
    p.pack[index] = item.key;
    this.pendingSwap = null;
    this.log(`Dropped ${GEAR[dropped].name}, took ${GEAR[item.key].name}. The pack is a choice, not a warehouse.`);
    return true;
  }

  verbStrike(foe = this.adjacentFoe()) {
    if (!foe) { this.log('Nothing in reach to strike.'); return false; }
    const dmg = this.strikeDamage();
    this.player.opening = false;
    this.stats.struck += 1;
    foe.hp -= dmg;
    this.log(`Strike the ${FOES[foe.kind].name} for ${dmg} (${Math.max(0, foe.hp)}/${foe.maxHp} HP).`);
    if (foe.hp <= 0) this.killFoe(foe, 'falls');
    return true;
  }

  verbShove() {
    const foe = this.adjacentFoe();
    if (!foe) { this.log('Nothing adjacent to shove.'); return false; }
    const p = this.player;
    const dx = Math.sign(foe.x - p.x);
    const dy = Math.sign(foe.y - p.y);
    const bx = foe.x + dx;
    const by = foe.y + dy;
    const behind = this.tileAt(bx, by);
    this.stats.shoved += 1;
    foe.intent = null;
    if (behind === 'chasm') { this.killFoe(foe, 'falls into the chasm, loot and all', true); return true; }
    if (behind === 'water') { this.killFoe(foe, 'is swept away by the meltwater, loot and all', true); return true; }
    if (TERRAIN[behind].solid || this.foeAt(bx, by)) {
      foe.stunned = 2;
      foe.hp -= 1;
      this.log(`Shove! The ${FOES[foe.kind].name} slams home: stunned 2 turns, -1 HP.`);
      if (foe.hp <= 0) this.killFoe(foe, 'crumples');
      return true;
    }
    foe.x = bx; foe.y = by;
    if (behind === 'ice') {
      const sx = bx + dx;
      const sy = by + dy;
      if (!TERRAIN[this.tileAt(sx, sy)].solid && this.tileAt(sx, sy) !== 'chasm' && !this.foeAt(sx, sy)) {
        foe.x = sx; foe.y = sy;
      }
      if (!this.hasGear('crampons') && this.tileAt(p.x, p.y) === 'ice') {
        this.log('It skids away — and so do you, a tile after it. Crampons would hold.');
      } else this.log(`Shove! The ${FOES[foe.kind].name} skids across the ice.`);
    } else this.log(`Shove! The ${FOES[foe.kind].name} staggers back, its intent wasted.`);
    return true;
  }

  verbPin() {
    const foe = this.adjacentFoe();
    if (!foe) { this.log('Nothing adjacent to pin.'); return false; }
    if (this.player.supplies.piton <= 0) { this.log('No pitons left. The price was named; the pack is empty.'); return false; }
    this.player.supplies.piton -= 1;
    foe.pinned = 2;
    foe.intent = null;
    this.stats.pinned += 1;
    this.log(`Piton driven through the ${FOES[foe.kind].name}'s shadow: pinned 2 turns (${this.player.supplies.piton} pitons left).`);
    return true;
  }

  verbBait() {
    const foe = this.adjacentFoe();
    if (!foe) { this.log('Nothing adjacent to bait.'); return false; }
    const p = this.player;
    const spend = p.supplies.herb > 0 ? 'herb' : p.supplies.stone > 0 ? 'stone' : null;
    if (!spend) { this.log('Nothing to bait with — no herb, no stone.'); return false; }
    p.supplies[spend] -= 1;
    foe.intent = null;
    foe.stunned = Math.max(foe.stunned, 1);
    const awayX = foe.x + Math.sign(foe.x - p.x) * 2;
    const awayY = foe.y + Math.sign(foe.y - p.y) * 2;
    if (!TERRAIN[this.tileAt(awayX, awayY)].solid && this.tileAt(awayX, awayY) !== 'chasm' && !this.foeAt(awayX, awayY)) {
      foe.x = awayX; foe.y = awayY;
    }
    this.stats.baited += 1;
    this.log(`Bait (${spend} spent): the ${FOES[foe.kind].name} turns aside after it.`);
    return true;
  }

  verbBrace() {
    this.player.braced = true;
    this.player.opening = true;
    this.stats.braced += 1;
    this.log('Brace: the next hit is halved, and your next strike deals +2.');
    return true;
  }

  verbRing() {
    const foe = this.adjacentFoe();
    if (!this.hasGear('bell') || !foe || (foe.kind !== 'beast' && foe.kind !== 'wisp')) {
      this.log('The bell needs a beast or wisp in reach.'); return false;
    }
    foe.stunned = 2;
    foe.intent = null;
    this.log(`The shrine bell rings out; the ${FOES[foe.kind].name} recoils, stunned 2 turns.`);
    return true;
  }

  verbSalt() {
    const foe = this.adjacentFoe();
    if (!foe || foe.kind !== 'wisp' || this.player.supplies.salt <= 0) {
      this.log('Salt is for wisps, and only if you carry it.'); return false;
    }
    this.player.supplies.salt -= 1;
    this.killFoe(foe, 'dissolves in purifying salt', true);
    return true;
  }

  eatHerb() {
    if (this.player.supplies.herb <= 0) { this.log('No herbs left.'); return false; }
    this.player.supplies.herb -= 1;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 3);
    this.log(`Trail herb eaten: +3 HP (${this.player.hp}/${this.player.maxHp}).`);
    return true;
  }

  throwStone() {
    if (this.player.supplies.stone <= 0) { this.log('No stones left.'); return false; }
    const foe = this.targetFoe();
    const dist = foe ? Math.abs(foe.x - this.player.x) + Math.abs(foe.y - this.player.y) : 99;
    if (!foe || dist > 4) { this.log('No foe within throwing range (4).'); return false; }
    this.player.supplies.stone -= 1;
    foe.hp -= 1;
    this.log(`Stone thrown: the ${FOES[foe.kind].name} takes 1 (${Math.max(0, foe.hp)}/${foe.maxHp}).`);
    if (foe.hp <= 0) this.killFoe(foe, 'drops to a thrown stone');
    return true;
  }

  interact() {
    const p = this.player;
    const spots = [{ x: p.x, y: p.y }, { x: p.x + p.facing.dx, y: p.y + p.facing.dy },
      { x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }];
    for (const spot of spots) {
      const tile = this.tileAt(spot.x, spot.y);
      if (tile === 'cairn') {
        this.clueKnown = true;
        this.log(this.world.clue.text);
        return true;
      }
      if (tile === 'relic' && this.world.quest.key === 'relic') {
        if (!this.hasGear('rope')) { this.log('The relic hangs below the ledge. You need climbing rope to descend.'); return false; }
        this.region.tiles[spot.y][spot.x] = 'floor';
        this.log('You descend on your rope and take the relic.');
        this.completeQuest();
        return true;
      }
      if (tile === 'shrine' && this.world.quest.key === 'curse' && this.region.id === this.world.summitId) {
        if (p.supplies.salt <= 0) { this.log('The curse stone drinks the cold. Purifying salt would break it.'); return false; }
        p.supplies.salt -= 1;
        this.region.tiles[spot.y][spot.x] = 'floor';
        this.log('Salt cast over the shrine stone; the curse breaks.');
        this.completeQuest();
        return true;
      }
      if (tile === 'shrine') {
        p.warmth = p.maxWarmth;
        this.log('A wayshrine. You rest a moment; warmth restored.');
        return true;
      }
      if (tile === 'den') {
        this.log(this.world.quest.key === 'beast'
          ? 'The beast den. Drive the beast out — strike, shove, pin, bait, bell: every price is shown.'
          : 'An old den, empty. Whatever lived here is gone.');
        return true;
      }
    }
    this.log('Nothing here to use. Cairns (?), shrines (Ω), the relic (♦) answer to E.');
    return false;
  }

  resolveIntents() {
    const p = this.player;
    for (const foe of this.region.foes) {
      if (foe.gone || this.over) continue;
      if (foe.pinned > 0) { foe.pinned -= 1; continue; }
      if (foe.stunned > 0) { foe.stunned -= 1; continue; }
      const intent = foe.intent;
      if (!intent) continue;
      const spec = FOES[foe.kind];
      const hitsPlayer = intent.tiles.some((t) => t.x === p.x && t.y === p.y);
      if (intent.kind === 'lunge') {
        const steps = intent.tiles.length;
        for (let i = 1; i < steps; i += 1) {
          const nx = foe.x + intent.dx;
          const ny = foe.y + intent.dy;
          if (TERRAIN[this.tileAt(nx, ny)].solid || this.foeAt(nx, ny) || (nx === p.x && ny === p.y)) break;
          foe.x = nx; foe.y = ny;
        }
        if (hitsPlayer) this.hurt(p.braced ? Math.ceil(intent.dmg / 2) : intent.dmg, `The ${spec.name} lunges as declared`);
        else this.log(`The ${spec.name} lunges along its line — and finds empty ground.`);
      } else if (intent.kind === 'shot') {
        if (hitsPlayer) this.hurt(p.braced ? Math.ceil(intent.dmg / 2) : intent.dmg, `The ${spec.name}'s shot lands as declared`);
        else this.log(`The ${spec.name} shoots down its line; you are not on it.`);
      } else if (intent.kind === 'steal') {
        const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
        if (dist <= 1) {
          const loot = ['piton', 'herb', 'stone', 'salt'].find((k) => p.supplies[k] > 0);
          if (loot) { p.supplies[loot] -= 1; this.log(`The marmot steals your ${loot} and bolts, as declared.`); }
          else this.log('The marmot rifles an empty pack and bolts.');
          foe.gone = true;
        }
      } else if (intent.kind === 'chill') {
        const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
        if (dist <= 3 && !(this.hasGear('lantern') && dist > 1)) {
          p.warmth = Math.max(0, p.warmth - 6);
          this.log(`Frost wisp chill: -6 warmth (${p.warmth}/${p.maxWarmth}).`);
          if (p.warmth <= 0) this.hurt(1, 'The cold bites through');
        } else this.log('The wisp chills empty air; your lantern holds it off.');
      } else if (intent.kind === 'shove') {
        const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
        if (dist === 1) {
          let push = this.hasGear('anchor') || p.braced ? 1 : 2;
          if (this.hasGear('anchor') && p.braced) push = 0;
          let landed = 'floor';
          for (let i = 0; i < push; i += 1) {
            const nx = p.x + intent.dx;
            const ny = p.y + intent.dy;
            const tile = this.tileAt(nx, ny);
            if (TERRAIN[tile].solid || this.foeAt(nx, ny)) { this.hurt(1, 'Slammed into the crag'); break; }
            if (tile === 'chasm') { this.hurt(4, 'Shoved toward the chasm, you catch the edge'); break; }
            p.x = nx; p.y = ny; landed = tile;
          }
          this.log(`The goat shoves you ${push} tile${push === 1 ? '' : 's'}${landed === 'water' ? ' into meltwater' : ''}, as declared.`);
          if (landed === 'water') p.warmth = Math.max(0, p.warmth - 3);
        }
      }
      foe.intent = null;
    }
    p.braced = false;
  }

  moveFoes() {
    const p = this.player;
    for (const foe of this.region.foes) {
      if (foe.gone || foe.pinned > 0 || foe.stunned > 0) continue;
      const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
      if (dist <= 1 || dist > 8) continue;
      const options = [
        { dx: Math.sign(p.x - foe.x), dy: 0 },
        { dx: 0, dy: Math.sign(p.y - foe.y) },
      ].filter((o) => o.dx !== 0 || o.dy !== 0);
      for (const option of options) {
        const nx = foe.x + option.dx;
        const ny = foe.y + option.dy;
        const tile = this.tileAt(nx, ny);
        if (TERRAIN[tile].solid || tile === 'chasm' || tile === 'water') continue;
        if (this.foeAt(nx, ny) || (nx === p.x && ny === p.y)) continue;
        foe.x = nx; foe.y = ny;
        break;
      }
    }
  }

  tickWarmth() {
    const p = this.player;
    const cold = this.region.cold * (this.hasGear('cloak') ? 0.5 : 1);
    this.coldDebt = (this.coldDebt || 0) + cold / 10;
    while (this.coldDebt >= 1) {
      this.coldDebt -= 1;
      p.warmth = Math.max(0, p.warmth - 1);
    }
    if (p.warmth <= 0 && this.turn % 3 === 0) this.hurt(1, 'Freezing on the pass');
  }

  /** The run's outcome, for the end screen and the dossier screenshots. */
  outcome() {
    const quest = this.world.quest;
    return {
      phase: this.phase,
      seed: this.seed,
      quest: quest.title,
      questDone: quest.done,
      turns: this.turn,
      regionsSeen: this.stats.regionsSeen,
      foesDown: this.stats.foesDown,
      verbs: { ...this.stats },
      hp: Math.max(0, this.player.hp),
      pack: this.player.pack.map((k) => GEAR[k].name),
    };
  }
}
