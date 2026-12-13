import { PrngState } from '../types/worldState';

export function createInitialPrngState(seed?: number): PrngState {
  const s = (seed ?? Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  return { seed: s, state: s, callCount: 0 };
}

export class SeededRng {
  private prng: PrngState;

  constructor(prngState: PrngState) {
    this.prng = prngState;
  }

  /** Mulberry32 deterministic float in [0, 1) */
  public next(): number {
    this.prng.state = (this.prng.state + 0x6d2b79f5) >>> 0;
    let t = this.prng.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    this.prng.callCount += 1;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public nextInt(min: number, max: number): number {
    if (max <= min) return min;
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  public pick<T>(items: readonly T[]): T | undefined {
    if (items.length === 0) return undefined;
    return items[Math.floor(this.next() * items.length)];
  }
}
