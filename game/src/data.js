// The catalogues the pass is built from: nine region kinds, the gear that
// gates danger, the foes whose declared intents price every ordinary
// encounter, and the three quests a seed can set. Everything here is data;
// world.js lays it out and state.js runs the turns.

export const MAP_W = 30;
export const MAP_H = 15;
export const PACK_SLOTS = 4;

/** Terrain glyphs. `solid` blocks movement; `hazard` names what hurts you. */
export const TERRAIN = {
  floor: { glyph: '.', name: 'trail', color: '#cbbd93' },
  grass: { glyph: ',', name: 'alpine grass', color: '#8fb464' },
  pine: { glyph: 'T', name: 'pine', color: '#4c9a5f', solid: true },
  rock: { glyph: '^', name: 'crag', color: '#9aa3ad', solid: true },
  scree: { glyph: ':', name: 'scree', color: '#b0a58c' },
  ice: { glyph: '%', name: 'icefall', color: '#a8d8ea', hazard: 'ice' },
  water: { glyph: '~', name: 'meltwater', color: '#4a90c4', hazard: 'water' },
  chasm: { glyph: ' ', name: 'chasm', color: '#05070c', hazard: 'chasm' },
  bridge: { glyph: '=', name: 'plank span', color: '#c49a5c' },
  wind: { glyph: '»', name: 'wind lane', color: '#cfd8dc', hazard: 'wind' },
  shrine: { glyph: 'Ω', name: 'shrine stone', color: '#d4af37' },
  relic: { glyph: '♦', name: 'the relic', color: '#ffd75e' },
  cairn: { glyph: '?', name: 'clue cairn', color: '#e8dcc0' },
  fire: { glyph: '*', name: 'campfire', color: '#ff9a3c' },
  exit: { glyph: '>', name: 'pass exit', color: '#ffffff' },
  den: { glyph: 'O', name: 'beast den', color: '#c96f4a' },
  dark: { glyph: '·', name: 'cave floor', color: '#5a6270' },
};

/**
 * The nine regions, laid out 3x3. `gate` names the gear that makes the
 * region's danger fair; the gear itself is always placed earlier on the
 * trail, and the clue cairn says where. `cold` drains warmth per 10 turns.
 */
export const REGION_KINDS = [
  { key: 'trailhead', names: ['Trailhead Pines', 'The First Pines'], fill: 'grass', scatter: 'pine', cold: 0 },
  { key: 'scree', names: ['Scree Slope', 'The Loose Stair'], fill: 'scree', scatter: 'rock', cold: 1 },
  { key: 'tarn', names: ['Mirror Tarn', 'The Cold Tarn'], fill: 'grass', scatter: 'rock', cold: 1, water: true },
  { key: 'cave', names: ['Lantern Cave', 'The Throat'], fill: 'dark', scatter: 'rock', cold: 1, dark: true, gate: 'lantern' },
  { key: 'chasm', names: ['The Plank Chasm', 'Gorge of Bells'], fill: 'scree', scatter: 'rock', cold: 1, chasm: true, gate: 'rope' },
  { key: 'icefall', names: ['The Icefall', 'Glass Stair'], fill: 'floor', scatter: 'rock', cold: 2, ice: true, gate: 'crampons' },
  { key: 'windridge', names: ['Wind Ridge', 'The Gale Comb'], fill: 'scree', scatter: 'rock', cold: 2, wind: true, gate: 'anchor' },
  { key: 'shrine', names: ['Shrine Shelf', 'The Bell Shelf'], fill: 'floor', scatter: 'pine', cold: 2 },
  { key: 'summit', names: ['The Summit Bowl', 'Crown of the Pass'], fill: 'scree', scatter: 'rock', cold: 3 },
];

/** Gear is verbs: each piece changes what an encounter or a hazard costs. */
export const GEAR = {
  crampons: { glyph: 'c', name: 'crampons', blurb: 'ice never slides you; shoves on ice hold firm' },
  rope: { glyph: 'r', name: 'climbing rope', blurb: 'lash a span so a shove cannot drop it; descend to the relic' },
  lantern: { glyph: 'l', name: 'storm lantern', blurb: 'see the cave whole; wisps keep their distance' },
  anchor: { glyph: 'a', name: 'gale anchor', blurb: 'wind lanes cannot push you; brace holds against goats' },
  axe: { glyph: 'x', name: 'ice axe', blurb: 'strike deals 3 instead of 2; a braced strike deals 5' },
  cloak: { glyph: 'k', name: 'wool cloak', blurb: 'warmth drains half as fast' },
  kettle: { glyph: 't', name: 'tin kettle', blurb: 'campfires also mend 4 HP' },
  bell: { glyph: 'b', name: 'shrine bell', blurb: 'ring it to break a curse, or to startle a beast' },
};

/** Consumables are priced choices you can spend: a pin, a bait, a cleansing. */
export const CONSUMABLES = {
  piton: { glyph: '!', name: 'piton', blurb: 'pin a foe for 2 turns, cancelling its intent' },
  herb: { glyph: 'h', name: 'trail herb', blurb: 'bait a foe aside, or eat for 3 HP (key 1)' },
  stone: { glyph: 'o', name: 'throwing stone', blurb: 'bait with a clatter, or throw for 1 damage (key 2)' },
  salt: { glyph: 's', name: 'purifying salt', blurb: 'break a curse; drive off a wisp' },
};

/**
 * Foes declare their next turn before you move. The declaration is the game:
 * a lunge paints its line, a crow paints its shot, a marmot names what it
 * will steal. Ordinary encounters are priced, never guessed.
 */
export const FOES = {
  hookjaw: { glyph: 'H', name: 'hookjaw', hp: 6, dmg: 3, intent: 'lunge', color: '#e06c5a',
    tell: 'will LUNGE along the red line' },
  crow: { glyph: 'C', name: 'crag crow', hp: 3, dmg: 2, intent: 'shot', color: '#b8c4ce',
    tell: 'will SHOOT along the red line' },
  marmot: { glyph: 'M', name: 'thief marmot', hp: 4, dmg: 1, intent: 'steal', color: '#d9a441',
    tell: 'will STEAL a consumable and bolt' },
  wisp: { glyph: 'W', name: 'frost wisp', hp: 4, dmg: 2, intent: 'chill', color: '#9fd8e8',
    tell: 'will CHILL you: -6 warmth, -1 HP if already cold' },
  goat: { glyph: 'G', name: 'ridge goat', hp: 7, dmg: 2, intent: 'shove', color: '#e8e3d5',
    tell: 'will SHOVE you two tiles the way it faces' },
  warden: { glyph: 'V', name: 'storm warden', hp: 8, dmg: 3, intent: 'lunge', color: '#c792ea',
    tell: 'will LUNGE along the red line, storm-fed' },
  beast: { glyph: 'B', name: 'the pass beast', hp: 14, dmg: 4, intent: 'lunge', color: '#ff5252',
    tell: 'will LUNGE along the red line' },
};

/** Exactly one quest per seed. Each needs one named thing found on the trail. */
export const QUESTS = {
  relic: {
    title: 'Recover the relic',
    need: 'rope',
    verb: 'descend on your rope and take it',
    done: 'The relic is in your pack. Now the pass changes behind you.',
  },
  curse: {
    title: 'Break the curse',
    need: 'salt',
    verb: 'cast the purifying salt over the shrine stone',
    done: 'The curse breaks like ice on the tarn. Now the pass changes behind you.',
  },
  beast: {
    title: 'Drive out the beast',
    need: 'axe',
    verb: 'face it with the ice axe (a bell or bait can open the fight)',
    done: 'The beast is driven from the pass. Now the pass changes behind you.',
  },
};
