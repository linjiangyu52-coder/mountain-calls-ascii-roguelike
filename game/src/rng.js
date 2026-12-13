// Seeded randomness. One seed string decides the whole pass: the nine regions,
// which of the three quests the seed sets, where the true clue waits, which
// gear gates which danger, and how the storm rewrites the way home. The same
// seed always builds the same mountain, so a run can be shared and retried.

/** FNV-1a hash of a seed string, as an unsigned 32-bit integer. */
export function hashSeed(text) {
  let hash = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A small deterministic random source (mulberry32) with game-shaped helpers. */
export class Rng {
  constructor(seedText) {
    this.state = hashSeed(seedText) || 1;
  }

  /** Next float in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [low, high], both ends included. */
  int(low, high) {
    return low + Math.floor(this.next() * (high - low + 1));
  }

  /** True with the given probability. */
  chance(probability) {
    return this.next() < probability;
  }

  /** One element of a non-empty list. */
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  /** A shuffled copy; the input list is left alone. */
  shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.next() * (i + 1));
      const held = copy[i];
      copy[i] = copy[j];
      copy[j] = held;
    }
    return copy;
  }

  /** A child stream named by a label, so regions do not share one sequence. */
  fork(label) {
    return new Rng(`${this.state}:${label}`);
  }
}

/** A short pronounceable seed for a fresh run, e.g. "kestrel-482". */
export function freshSeed(random = Math.random) {
  const words = ['kestrel', 'marmot', 'cairn', 'scree', 'tarn', 'larch', 'gale', 'frost', 'ember', 'ridge'];
  const word = words[Math.floor(random() * words.length)];
  return `${word}-${100 + Math.floor(random() * 900)}`;
}
