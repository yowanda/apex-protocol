// APEX PROTOCOL — plugin divisi: MOBA, Tactical FPS, Battle Royale
import type {
  DivisionId, DivisionMetaState, DivisionModule, MatchPhaseContext, MatchTacticId,
  PhaseEvaluationResult, PlayerCoreStats, PlayerEntity,
} from '../types/index';

const TACTIC_LABELS: Record<string, string> = {
  early_aggro: 'Agresi Awal',
  late_scaling: 'Scaling Late Game',
  split_push: 'Split Push',
  eco_rush: 'Eco Rush',
  default_slow: 'Default Lambat',
  utility_heavy: 'Utility Penuh',
  hot_drop: 'Hot Drop',
  edge_play: 'Main Pinggir Zona',
  center_hold: 'Tahan Tengah Zona',
};

export function tacticLabel(id: string): string {
  return TACTIC_LABELS[id] ?? id;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Kekuatan efektif tim: atribut berbobot, stamina, moral, meta, momentum, counter. */
function teamPower(
  roster: PlayerEntity[],
  weights: Record<keyof PlayerCoreStats, number>,
  tactic: MatchTacticId,
  opponentTactic: MatchTacticId,
  tactics: readonly MatchTacticId[],
  meta: DivisionMetaState,
  momentum: number,
): number {
  if (roster.length === 0) return 1;
  const keys = Object.keys(weights) as (keyof PlayerCoreStats)[];
  let weightSum = 0;
  for (const k of keys) weightSum += weights[k];
  let attr = 0;
  let stamina = 0;
  let morale = 0;
  for (const p of roster) {
    let s = 0;
    for (const k of keys) s += p.stats[k] * weights[k];
    attr += weightSum > 0 ? s / weightSum : 0;
    stamina += p.stamina;
    morale += p.morale;
  }
  attr /= roster.length;
  stamina /= roster.length;
  morale /= roster.length;

  let power = attr;
  power *= 0.7 + 0.3 * (clamp(stamina, 0, 100) / 100); // stamina 0 -> -30%
  power *= 0.85 + 0.3 * (clamp(morale, 0, 100) / 100); // moral 50 -> netral
  power *= meta.metaModifiers[tactic] ?? 1;
  power *= 1 + clamp(momentum, -50, 50) / 500; // momentum +/-50 -> +/-10%

  // Counter taktik rock-paper-scissors: taktik[i] mengalahkan taktik[i+1].
  const myIdx = tactics.indexOf(tactic);
  const oppIdx = tactics.indexOf(opponentTactic);
  if (myIdx >= 0 && oppIdx >= 0 && myIdx !== oppIdx) {
    if ((myIdx + 1) % tactics.length === oppIdx) power *= 1.08;
    else power *= 0.93;
  }
  return Math.max(1, power);
}

function avgConsistency(roster: PlayerEntity[]): number {
  if (roster.length === 0) return 50;
  let sum = 0;
  for (const p of roster) sum += p.stats.consistency;
  return sum / roster.length;
}

function makeEvaluate(tactics: readonly MatchTacticId[], weights: Record<keyof PlayerCoreStats, number>) {
  return (
    ctx: MatchPhaseContext,
    homeRoster: PlayerEntity[],
    awayRoster: PlayerEntity[],
    meta: DivisionMetaState,
    rngValue: number,
  ): PhaseEvaluationResult => {
    const homePower = teamPower(homeRoster, weights, ctx.activeTactics.home, ctx.activeTactics.away, tactics, meta, ctx.momentum);
    const awayPower = teamPower(awayRoster, weights, ctx.activeTactics.away, ctx.activeTactics.home, tactics, meta, -ctx.momentum);

    // Variance: consistency rendah = hasil lebih liar.
    const variance = 1 - (avgConsistency(homeRoster) + avgConsistency(awayRoster)) / 200; // 0..1
    const luck = (rngValue - 0.5) * 2 * (0.08 + variance * 0.22); // -0.3..0.3
    const diff = (homePower - awayPower) / Math.max(homePower, awayPower) + luck;

    let scoreDeltaHome = 0;
    let scoreDeltaAway = 0;
    if (diff > 0.02) scoreDeltaHome = diff > 0.22 ? 2 : 1;
    else if (diff < -0.02) scoreDeltaAway = diff < -0.22 ? 2 : 1;
    // |diff| <= 0.02: fase berimbang, tidak ada yang mencetak poin.

    const momentumDelta = Math.round(clamp(diff * 60, -15, 15));
    const homeLabel = tacticLabel(ctx.activeTactics.home);
    const awayLabel = tacticLabel(ctx.activeTactics.away);
    let commentaryLog: string;
    if (scoreDeltaHome > scoreDeltaAway) {
      commentaryLog = `Fase ${ctx.phaseName}: ${homeLabel} menekan ${awayLabel}, tuan rumah unggul fase ini (+${scoreDeltaHome}).`;
    } else if (scoreDeltaAway > scoreDeltaHome) {
      commentaryLog = `Fase ${ctx.phaseName}: ${awayLabel} membalikkan keadaan atas ${homeLabel}, tim tamu mengambil fase ini (+${scoreDeltaAway}).`;
    } else {
      commentaryLog = `Fase ${ctx.phaseName}: ${homeLabel} berimbang dengan ${awayLabel}, tidak ada yang lepas landas.`;
    }

    const result: PhaseEvaluationResult = { scoreDeltaHome, scoreDeltaAway, momentumDelta, commentaryLog };
    const newMomentum = ctx.momentum + momentumDelta;
    if (newMomentum <= -12) {
      result.miaTacticalHint = 'MIA: Momentum berbalik melawan kita. Pertimbangkan ganti taktik fase berikutnya untuk mematahkan pola lawan.';
    } else if (ctx.homeScore + scoreDeltaHome < ctx.awayScore + scoreDeltaAway && ctx.phaseIndex >= 2) {
      result.miaTacticalHint = 'MIA: Kita tertinggal di fase akhir. Taktik counter terhadap pola lawan bisa jadi penentu.';
    } else if (newMomentum >= 15) {
      result.miaTacticalHint = 'MIA: Momentum di pihak kita. Pertahankan taktik ini selagi lawan belum beradaptasi.';
    }
    return result;
  };
}

const MOBA_TACTICS: readonly MatchTacticId[] = ['early_aggro', 'late_scaling', 'split_push'];
const FPS_TACTICS: readonly MatchTacticId[] = ['eco_rush', 'default_slow', 'utility_heavy'];
const BR_TACTICS: readonly MatchTacticId[] = ['hot_drop', 'edge_play', 'center_hold'];

const MOBA_WEIGHTS: Record<keyof PlayerCoreStats, number> = {
  mechanics: 0.25, macro: 0.3, composure: 0.15, synergy: 0.2, consistency: 0.1,
};
const FPS_WEIGHTS: Record<keyof PlayerCoreStats, number> = {
  mechanics: 0.35, macro: 0.15, composure: 0.25, synergy: 0.15, consistency: 0.1,
};
const BR_WEIGHTS: Record<keyof PlayerCoreStats, number> = {
  mechanics: 0.25, macro: 0.25, composure: 0.2, synergy: 0.2, consistency: 0.1,
};

export const DIVISIONS: Record<DivisionId, DivisionModule> = {
  moba: {
    id: 'moba',
    displayName: 'MOBA 5v5',
    rosterSize: 5,
    roles: ['Top', 'Jungle', 'Mid', 'ADC', 'Support'],
    phases: ['Draft', 'Early Game', 'Mid Game', 'Late Game'],
    tactics: MOBA_TACTICS,
    attributeWeights: MOBA_WEIGHTS,
    evaluatePhase: makeEvaluate(MOBA_TACTICS, MOBA_WEIGHTS),
  },
  fps: {
    id: 'fps',
    displayName: 'Tactical FPS 5v5',
    rosterSize: 5,
    roles: ['Entry', 'AWPer', 'IGL', 'Support', 'Lurker'],
    phases: ['Pistol Round', 'First Half', 'Second Half', 'Clutch'],
    tactics: FPS_TACTICS,
    attributeWeights: FPS_WEIGHTS,
    evaluatePhase: makeEvaluate(FPS_TACTICS, FPS_WEIGHTS),
  },
  battle_royale: {
    id: 'battle_royale',
    displayName: 'Battle Royale',
    rosterSize: 4,
    roles: ['IGL', 'Fragger', 'Support', 'Scout'],
    phases: ['Drop', 'Rotasi', 'Mid Zone', 'Final Circle'],
    tactics: BR_TACTICS,
    attributeWeights: BR_WEIGHTS,
    evaluatePhase: makeEvaluate(BR_TACTICS, BR_WEIGHTS),
  },
};
