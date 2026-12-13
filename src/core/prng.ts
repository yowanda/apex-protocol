// APEX PROTOCOL — Seeded PRNG (Mulberry32 counter-based, deterministik)
import type { PrngState } from '../types/index';

export class Prng {
  readonly state: PrngState;

  constructor(state: PrngState) {
    this.state = state;
  }

  /** Angka acak berikutnya di [0, 1). Deterministik dari worldSeed + callCount. */
  next(): number {
    this.state.callCount += 1;
    let t = (this.state.worldSeed + Math.imul(this.state.callCount, 0x6d2b79f5)) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer acak inklusif di [min, max]. */
  nextInt(min: number, max: number): number {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    if (hi <= lo) return lo;
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  pick<T>(arr: readonly T[]): T {
    if (arr.length === 0) throw new Error('Prng.pick: array kosong');
    return arr[Math.floor(this.next() * arr.length)] as T;
  }

  weightedPick<T>(items: readonly T[], weights: readonly number[]): T {
    if (items.length === 0) throw new Error('Prng.weightedPick: items kosong');
    let total = 0;
    for (let i = 0; i < items.length; i++) total += Math.max(0, weights[i] ?? 0);
    if (total <= 0) return this.pick(items);
    let roll = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      roll -= Math.max(0, weights[i] ?? 0);
      if (roll < 0) return items[i] as T;
    }
    return items[items.length - 1] as T;
  }

  chance(p: number): boolean {
    return this.next() < p;
  }
}
