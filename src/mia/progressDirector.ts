import { SeededRng } from '../core/prng';
import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { DivisionId } from '../types/core';
import { WorldState } from '../types/worldState';

export interface PatchNoteSummary {
  divisionId: DivisionId;
  newPatchVersion: string;
  nerfedTactic: string;
  buffedTactic: string;
  reason: string;
}

export function evaluateProgressDirectives(state: WorldState): void {
  const { mia, date } = state;
  for (const [divKey, wr] of Object.entries(mia.playerProfile.recentWinRateByDiv)) {
    const divId = divKey as DivisionId;
    const hasPreferredStyle = Boolean(mia.playerProfile.preferredStyleByDiv[divId]);
    if (hasPreferredStyle && wr !== undefined && wr >= 0.75) {
      const alreadyArmed = mia.activeDirectives.some(
        (d) => d.type === 'COUNTER_META' && d.targetDivision === divId && d.status === 'ARMED'
      );
      if (!alreadyArmed) {
        mia.activeDirectives.push({
          id: `dir_meta_${divId}_s${date.season}`,
          type: 'COUNTER_META',
          targetDivision: divId,
          reason: `Dominasi win rate ${(wr * 100).toFixed(0)}% di ${divId.toUpperCase()} memicu penyesuaian patch.`,
          status: 'ARMED',
          triggerSeason: date.season,
          triggerWeek: 13,
        });
      }
    }
  }
}

export function generateSeasonalPatches(
  state: WorldState,
  rng: SeededRng
): PatchNoteSummary[] {
  const summaries: PatchNoteSummary[] = [];
  const nextVersion = `v${state.date.season + 1}.0`;

  for (const divId of Object.keys(DIVISION_REGISTRY) as DivisionId[]) {
    const mod = DIVISION_REGISTRY[divId];
    const meta = state.divisionMeta[divId];
    if (!meta) continue;

    const counterDir = state.mia.activeDirectives.find(
      (d) => d.type === 'COUNTER_META' && d.targetDivision === divId && d.status === 'ARMED'
    );

    const preferred = state.mia.playerProfile.preferredStyleByDiv[divId];
    const nerfedTactic =
      counterDir && preferred && mod.tactics.includes(preferred)
        ? preferred
        : rng.pick(mod.tactics) ?? mod.tactics[0];

    const otherTactics = mod.tactics.filter((t) => t !== nerfedTactic);
    const buffedTactic = rng.pick(otherTactics) ?? mod.tactics[0];

    for (const tactic of mod.tactics) {
      const prev = meta.metaModifiers[tactic] ?? 1.0;
      // Tarik sedikit ke normal 1.0 sebelum menerapkan buff/nerf baru
      let next = prev * 0.6 + 1.0 * 0.4;
      if (tactic === nerfedTactic) next -= 0.1;
      if (tactic === buffedTactic) next += 0.1;
      meta.metaModifiers[tactic] = Number(clamp(next, 0.82, 1.18).toFixed(2));
    }

    meta.activePatch = nextVersion;
    meta.lastPatchSeason = state.date.season;

    if (counterDir) {
      counterDir.status = 'EXECUTED';
    }

    summaries.push({
      divisionId: divId,
      newPatchVersion: nextVersion,
      nerfedTactic,
      buffedTactic,
      reason: counterDir
        ? `Respons adaptif MIA terhadap dominasi gaya ${nerfedTactic}.`
        : 'Rotasi keseimbangan meta musiman reguler.',
    });
  }

  return summaries;
}
