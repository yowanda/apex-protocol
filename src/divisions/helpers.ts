import { PlayerEntity } from '../types/division';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function avgTeamMetric(
  roster: readonly PlayerEntity[],
  selector: (p: PlayerEntity) => number
): number {
  if (roster.length === 0) return 45;
  const total = roster.reduce((sum, p) => sum + selector(p), 0);
  return total / roster.length;
}
