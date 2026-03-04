const FALLBACK_SEED = 0x6d2b79f5;

export function normalizeSeed(seed: number): number {
  const normalized = seed >>> 0;
  return normalized === 0 ? FALLBACK_SEED : normalized;
}

export function createSeed(): number {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return normalizeSeed(values[0] ?? Date.now());
  }

  return normalizeSeed((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
}

export class SeededRandom {
  state: number;

  constructor(seed: number) {
    this.state = normalizeSeed(seed);
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  int(min: number, maxExclusive: number): number {
    return Math.floor(this.range(min, maxExclusive));
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error("Cannot pick from an empty list.");
    }

    const item = items[this.int(0, items.length)];

    if (item === undefined) {
      throw new Error("Random pick was out of bounds.");
    }

    return item;
  }

  weighted<T>(items: ReadonlyArray<{ item: T; weight: number }>): T {
    const total = items.reduce((sum, entry) => sum + Math.max(0, entry.weight), 0);

    if (total <= 0) {
      throw new Error("Cannot pick from zero-weight entries.");
    }

    let cursor = this.range(0, total);

    for (const entry of items) {
      cursor -= Math.max(0, entry.weight);

      if (cursor <= 0) {
        return entry.item;
      }
    }

    return items[items.length - 1]!.item;
  }
}
