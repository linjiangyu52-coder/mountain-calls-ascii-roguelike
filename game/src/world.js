// Building the pass. A seed lays nine connected regions on a 3x3 grid —
// trailhead bottom-left, summit top-right, the other seven shuffled between —
// carves a trail through each, sets exactly one quest in the summit, hides
// the gate gear earlier on the trail than the danger it answers, and plants
// one true clue cairn near the start. transformPass() is the storm that
// rewrites the same map for the walk home.
import { Rng } from './rng.js';
import { MAP_W, MAP_H, REGION_KINDS, GEAR, QUESTS } from './data.js';

export const DIRS = {
  north: { dx: 0, dy: -1, opposite: 'south' },
  south: { dx: 0, dy: 1, opposite: 'north' },
  west: { dx: -1, dy: 0, opposite: 'east' },
  east: { dx: 1, dy: 0, opposite: 'west' },
};

const colOf = (id) => id % 3;
const rowOf = (id) => Math.floor(id / 3);
/** Display numbers snake from the trailhead (1) to the summit (9). */
export const DISPLAY_NO = { 6: 1, 7: 2, 8: 3, 5: 4, 4: 5, 3: 6, 0: 7, 1: 8, 2: 9 };
export const regionLabel = (region) => `Region ${DISPLAY_NO[region.id]}/9 · ${region.name}`;

function blankRegion(id, kind, rng) {
  const tiles = [];
  for (let y = 0; y < MAP_H; y += 1) {
    const row = [];
    for (let x = 0; x < MAP_W; x += 1) {
      const border = x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1;
      row.push(border ? 'rock' : kind.fill);
    }
    tiles.push(row);
  }
  return {
    id, kind: kind.key, name: rng.pick(kind.names), cold: kind.cold,
    dark: Boolean(kind.dark), gate: kind.gate || null,
    tiles, doors: {}, foes: [], items: [], visited: false, fireOut: false,
  };
}

/** Scatter solid scenery, keeping the carved trail (marked later) clear. */
function scatter(region, kind, rng) {
  for (let y = 2; y < MAP_H - 2; y += 1) {
    for (let x = 2; x < MAP_W - 2; x += 1) {
      if (rng.chance(0.09)) region.tiles[y][x] = kind.scatter;
      else if (rng.chance(0.05)) region.tiles[y][x] = 'grass';
    }
  }
}

/** Carve an L-shaped trail between two points so every door stays reachable. */
function carve(region, x0, y0, x1, y1, rng) {
  let x = x0;
  let y = y0;
  const horizontalFirst = rng.chance(0.5);
  const stepX = () => { x += Math.sign(x1 - x); region.tiles[y][x] = 'floor'; };
  const stepY = () => { y += Math.sign(y1 - y); region.tiles[y][x] = 'floor'; };
  region.tiles[y][x] = 'floor';
  if (horizontalFirst) {
    while (x !== x1) stepX();
    while (y !== y1) stepY();
  } else {
    while (y !== y1) stepY();
    while (x !== x1) stepX();
  }
}

function paintHazards(region, kind, rng) {
  const put = (terrain, count, area) => {
    for (let i = 0; i < count; i += 1) {
      const x = rng.int(area.x0, area.x1);
      const y = rng.int(area.y0, area.y1);
      if (!['rock', 'pine', 'exit'].includes(region.tiles[y][x])) region.tiles[y][x] = terrain;
    }
  };
  const inner = { x0: 2, x1: MAP_W - 3, y0: 2, y1: MAP_H - 3 };
  if (kind.ice) put('ice', 90, inner);
  if (kind.water) put('water', 34, { x0: 9, x1: 20, y0: 4, y1: 10 });
  if (kind.wind) {
    for (const y of [4, 7, 10]) {
      for (let x = 2; x < MAP_W - 2; x += 1) {
        if (region.tiles[y][x] !== 'floor' && rng.chance(0.8)) region.tiles[y][x] = 'wind';
      }
    }
  }
  if (kind.chasm) {
    const bandX = rng.int(12, 17);
    const bridgeY = rng.int(5, 9);
    region.bridgeY = bridgeY;
    region.bandX = bandX;
    for (let y = 1; y < MAP_H - 1; y += 1) {
      for (let x = bandX; x < bandX + 3; x += 1) region.tiles[y][x] = 'chasm';
    }
    for (let x = bandX - 1; x < bandX + 4; x += 1) region.tiles[bridgeY][x] = 'bridge';
    carve(region, 2, bridgeY, MAP_W - 3, bridgeY, rng);
    for (let x = bandX; x < bandX + 3; x += 1) region.tiles[bridgeY][x] = 'bridge';
  }
}

function freeTile(region, rng, taken) {
  for (let tries = 0; tries < 300; tries += 1) {
    const x = rng.int(2, MAP_W - 3);
    const y = rng.int(2, MAP_H - 3);
    const tile = region.tiles[y][x];
    const key = `${x},${y}`;
    if (taken.has(key)) continue;
    if (['rock', 'pine', 'chasm', 'water', 'bridge'].includes(tile)) continue;
    taken.add(key);
    return { x, y };
  }
  return { x: 2, y: 2 };
}

/** BFS distance over the 3x3 grid from the trailhead. */
function trailDistances(startId) {
  const dist = new Array(9).fill(99);
  dist[startId] = 0;
  const queue = [startId];
  while (queue.length) {
    const id = queue.shift();
    for (const dir of Object.values(DIRS)) {
      const nx = colOf(id) + dir.dx;
      const ny = rowOf(id) + dir.dy;
      if (nx < 0 || ny < 0 || nx > 2 || ny > 2) continue;
      const nid = ny * 3 + nx;
      if (dist[nid] > dist[id] + 1) {
        dist[nid] = dist[id] + 1;
        queue.push(nid);
      }
    }
  }
  return dist;
}

/** Build the whole pass for one seed. Pure: same seed, same mountain. */
export function buildWorld(seedText) {
  const rng = new Rng(seedText);
  const startId = 6; // bottom-left
  const summitId = 2; // top-right
  const middle = REGION_KINDS.filter((k) => k.key !== 'trailhead' && k.key !== 'summit');
  const shuffled = rng.shuffle(middle);
  const kinds = new Array(9);
  kinds[startId] = REGION_KINDS[0];
  kinds[summitId] = REGION_KINDS[REGION_KINDS.length - 1];
  let next = 0;
  for (let id = 0; id < 9; id += 1) {
    if (!kinds[id]) { kinds[id] = shuffled[next]; next += 1; }
  }

  const regions = kinds.map((kind, id) => blankRegion(id, kind, rng.fork(`region-${id}`)));
  const dist = trailDistances(startId);

  // Doors on shared edges; a trail carved door-to-door through each region.
  for (const region of regions) {
    const local = rng.fork(`doors-${region.id}`);
    for (const [name, dir] of Object.entries(DIRS)) {
      const nx = colOf(region.id) + dir.dx;
      const ny = rowOf(region.id) + dir.dy;
      if (nx < 0 || ny < 0 || nx > 2 || ny > 2) continue;
      const along = name === 'north' || name === 'south'
        ? { x: 6 + ((region.id * 7 + (name === 'north' ? 3 : 11)) % 18), y: name === 'north' ? 0 : MAP_H - 1 }
        : { x: name === 'west' ? 0 : MAP_W - 1, y: 3 + ((region.id * 5 + (name === 'west' ? 2 : 6)) % 9) };
      region.doors[name] = { ...along, to: ny * 3 + nx };
      region.tiles[along.y][along.x] = 'exit';
      void local;
    }
    scatter(region, kinds[region.id], rng.fork(`scatter-${region.id}`));
    const centre = { x: Math.floor(MAP_W / 2), y: Math.floor(MAP_H / 2) };
    for (const door of Object.values(region.doors)) {
      const inside = {
        x: Math.min(MAP_W - 2, Math.max(1, door.x)),
        y: Math.min(MAP_H - 2, Math.max(1, door.y)),
      };
      carve(region, inside.x, inside.y, centre.x, centre.y, rng.fork(`carve-${region.id}-${door.to}`));
    }
    // Hazards paint after the trail is carved, so ice, water and wind lanes
    // sit on the road itself — that is what makes the gate gear matter.
    paintHazards(region, kinds[region.id], rng.fork(`hazard-${region.id}`));
    if (kinds[region.id].chasm) {
      for (let x = region.bandX; x < region.bandX + 3; x += 1) {
        region.tiles[region.bridgeY][x] = 'bridge';
        for (let y = 1; y < MAP_H - 1; y += 1) {
          if (y !== region.bridgeY) region.tiles[y][x] = 'chasm';
        }
      }
    }
  }

  const questKey = rng.pick(Object.keys(QUESTS));
  const quest = { key: questKey, ...QUESTS[questKey], regionId: summitId, done: false };
  const summit = regions[summitId];
  const takenByRegion = regions.map(() => new Set());

  // The quest target waits in the summit bowl.
  const targetSpot = freeTile(summit, rng.fork('target'), takenByRegion[summitId]);
  if (questKey === 'relic') summit.tiles[targetSpot.y][targetSpot.x] = 'relic';
  if (questKey === 'curse') summit.tiles[targetSpot.y][targetSpot.x] = 'shrine';
  if (questKey === 'beast') {
    summit.tiles[targetSpot.y][targetSpot.x] = 'den';
    summit.foes.push({ kind: 'beast', x: targetSpot.x, y: Math.max(2, targetSpot.y - 1) });
  }
  const shrineRegion = regions.find((r) => r.kind === 'shrine');
  if (shrineRegion && questKey !== 'curse') {
    const spot = freeTile(shrineRegion, rng.fork('shrine'), takenByRegion[shrineRegion.id]);
    shrineRegion.tiles[spot.y][spot.x] = 'shrine';
  }

  // Gear placement: gate gear and quest gear always lie earlier on the trail
  // than the danger they answer, so the pass is fair before it is hard.
  const placedIn = {};
  const placeGear = (gearKey, maxDist, preferKind) => {
    const candidates = regions
      .filter((r) => dist[r.id] <= maxDist && r.id !== summitId)
      .sort((a, b) => (b.kind === preferKind) - (a.kind === preferKind));
    const region = candidates[rng.int(0, Math.min(2, candidates.length - 1))] || regions[startId];
    const spot = freeTile(region, rng.fork(`gear-${gearKey}`), takenByRegion[region.id]);
    region.items.push({ kind: 'gear', key: gearKey, ...spot });
    placedIn[gearKey] = region;
  };
  for (const region of regions) {
    if (region.gate) placeGear(region.gate, Math.max(1, dist[region.id] - 1));
  }
  if (!placedIn[quest.need] && GEAR[quest.need]) placeGear(quest.need, 3, 'shrine');
  for (const gearKey of ['axe', 'cloak', 'kettle', 'bell']) {
    if (!placedIn[gearKey] && rng.chance(0.85)) placeGear(gearKey, 3, gearKey === 'bell' ? 'shrine' : null);
  }

  // Consumables, campfires and the one true clue cairn.
  const consumableKeys = ['piton', 'piton', 'herb', 'herb', 'stone', 'stone', 'salt', 'piton', 'herb'];
  for (const key of consumableKeys) {
    const region = regions[rng.int(0, 8)];
    if (region.id === summitId) continue;
    const spot = freeTile(region, rng.fork(`item-${key}-${region.items.length}`), takenByRegion[region.id]);
    region.items.push({ kind: 'consumable', key, ...spot });
  }
  if (quest.need === 'salt' && !regions.some((r) => r.items.some((i) => i.key === 'salt' && dist[r.id] <= 2))) {
    const region = regions.find((r) => dist[r.id] === 2) || regions[startId];
    const spot = freeTile(region, rng.fork('salt-early'), takenByRegion[region.id]);
    region.items.push({ kind: 'consumable', key: 'salt', ...spot });
    placedIn.salt = region;
  }
  const fireRegions = rng.shuffle(regions.filter((r) => r.id !== summitId)).slice(0, 4);
  for (const region of fireRegions) {
    const spot = freeTile(region, rng.fork(`fire-${region.id}`), takenByRegion[region.id]);
    region.tiles[spot.y][spot.x] = 'fire';
  }
  const cairnRegion = regions.filter((r) => dist[r.id] === 1)[rng.int(0, 1)] || regions[startId];
  const cairnSpot = freeTile(cairnRegion, rng.fork('cairn'), takenByRegion[cairnRegion.id]);
  cairnRegion.tiles[cairnSpot.y][cairnSpot.x] = 'cairn';

  // Foes: the mix follows the region, so each biome teaches one intent.
  const foeMix = {
    trailhead: ['marmot'], scree: ['goat', 'marmot'], tarn: ['crow', 'wisp'],
    cave: ['wisp', 'hookjaw'], chasm: ['crow', 'hookjaw'], icefall: ['wisp', 'goat'],
    windridge: ['goat', 'crow'], shrine: ['hookjaw', 'marmot'], summit: ['hookjaw', 'wisp'],
  };
  for (const region of regions) {
    const count = region.id === startId ? 1 : rng.int(1, 3);
    for (let i = 0; i < count; i += 1) {
      const spot = freeTile(region, rng.fork(`foe-${region.id}-${i}`), takenByRegion[region.id]);
      region.foes.push({ kind: rng.pick(foeMix[region.kind]), ...spot });
    }
  }

  const needName = GEAR[quest.need]?.name || quest.need;
  const needRegion = placedIn[quest.need];
  const clue = {
    regionId: cairnRegion.id,
    text: `True clue: ${quest.title.toLowerCase()} in ${summit.name} (region 9/9). ` +
      `Bring ${needName}${needRegion ? ` — it lies in ${needRegion.name}` : ''}. ` +
      'Gear answers gates; every foe declares its next turn.',
  };

  return {
    seed: seedText, regions, startId, summitId, quest, clue,
    placedIn: Object.fromEntries(Object.entries(placedIn).map(([k, r]) => [k, r.id])),
    storm: false,
  };
}

/**
 * The changed pass: once the quest is settled the storm rewrites the way
 * home — ice melts to water, half the campfires die, the wind turns, a span
 * drops its planks, and storm wardens take the trail. Same map, new prices.
 */
export function transformPass(world) {
  const rng = new Rng(`${world.seed}:storm`);
  world.storm = true;
  for (const region of world.regions) {
    for (let y = 1; y < MAP_H - 1; y += 1) {
      for (let x = 1; x < MAP_W - 1; x += 1) {
        const tile = region.tiles[y][x];
        if (tile === 'ice' && rng.chance(0.55)) region.tiles[y][x] = 'water';
        if (tile === 'fire' && rng.chance(0.5)) { region.tiles[y][x] = 'floor'; region.fireOut = true; }
        if (tile === 'grass' && rng.chance(0.3)) region.tiles[y][x] = 'scree';
      }
    }
    if (region.kind === 'chasm' && region.bridgeY !== undefined) {
      // One plank span sags: crossing costs a turn balanced, or a rope lash.
      region.tiles[region.bridgeY][region.bandX + 1] = 'bridge';
      region.sagging = true;
    }
    if (region.kind === 'windridge') region.windTurned = true;
    if (region.id !== world.startId && region.id !== world.summitId && rng.chance(0.75)) {
      const taken = new Set(region.foes.map((f) => `${f.x},${f.y}`));
      const spot = freeTile(region, rng.fork(`warden-${region.id}`), taken);
      region.foes.push({ kind: 'warden', ...spot, fresh: true });
    }
  }
  return world;
}
