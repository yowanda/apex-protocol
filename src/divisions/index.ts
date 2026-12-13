import { DivisionId } from '../types/core';
import { DivisionModule, MatchTacticId, PlayerEntity } from '../types/division';
import { avgTeamMetric, clamp } from './helpers';

function computeRosterPower(
  roster: readonly PlayerEntity[],
  weights: { mechanics: number; macro: number; composure: number; synergy: number }
): number {
  if (roster.length === 0) return 40;
  const mech = avgTeamMetric(roster, (p) => p.stats.mechanics);
  const macro = avgTeamMetric(roster, (p) => p.stats.macro);
  const comp = avgTeamMetric(roster, (p) => p.stats.composure);
  const syn = avgTeamMetric(roster, (p) => p.stats.synergy);
  const staminaFactor = 0.72 + (avgTeamMetric(roster, (p) => p.stamina) / 100) * 0.28;
  const moraleFactor = 0.85 + (avgTeamMetric(roster, (p) => p.morale) / 100) * 0.15;

  const raw =
    mech * weights.mechanics +
    macro * weights.macro +
    comp * weights.composure +
    syn * weights.synergy;

  return raw * staminaFactor * moraleFactor;
}

function getTacticCounterBonus(
  tactics: readonly MatchTacticId[],
  mine: MatchTacticId,
  theirs: MatchTacticId
): number {
  const i = tactics.indexOf(mine);
  const j = tactics.indexOf(theirs);
  if (i === -1 || j === -1 || i === j) return 1.0;
  // Rock-paper-scissors ringan: taktik i mengungguli (i + 1) % length
  if ((i + 1) % tactics.length === j) return 1.07;
  if ((j + 1) % tactics.length === i) return 0.94;
  return 1.0;
}

function createStandardDivision(config: {
  id: DivisionId;
  displayName: string;
  rosterSize: number;
  roles: readonly string[];
  tactics: readonly MatchTacticId[];
  phases: readonly string[];
  phaseWeights: readonly { mechanics: number; macro: number; composure: number; synergy: number }[];
}): DivisionModule {
  return {
    id: config.id,
    displayName: config.displayName,
    rosterSize: config.rosterSize,
    roles: config.roles,
    tactics: config.tactics,
    phases: config.phases,
    evaluatePhase({
      phaseIndex,
      homeRoster,
      awayRoster,
      homeTactic,
      awayTactic,
      meta,
      momentum,
      rollNoise,
    }) {
      const weights = config.phaseWeights[phaseIndex] ?? config.phaseWeights[0];
      const phaseName = config.phases[phaseIndex] ?? `Fase ${phaseIndex + 1}`;

      const homeMeta = meta.metaModifiers[homeTactic] ?? 1.0;
      const awayMeta = meta.metaModifiers[awayTactic] ?? 1.0;
      const counterHome = getTacticCounterBonus(config.tactics, homeTactic, awayTactic);
      const counterAway = getTacticCounterBonus(config.tactics, awayTactic, homeTactic);

      const momBoostHome = 1 + clamp(momentum, -100, 100) * 0.0012;
      const momBoostAway = 1 - clamp(momentum, -100, 100) * 0.0012;

      // Fair-Randomness Bell Curve (simetris Home & Away, berpusat tepat di 1.00):
      // Tim konsisten bermain stabil (±6%), tim volatile punya peluang clutch/upset lebih lebar (±12%).
      const homeConsistency =
        homeRoster.length > 0 ? avgTeamMetric(homeRoster, (p) => p.stats.consistency) : 60;
      const awayConsistency =
        awayRoster.length > 0 ? avgTeamMetric(awayRoster, (p) => p.stats.consistency) : 60;

      const homeSpread = 0.06 + ((100 - clamp(homeConsistency, 1, 100)) / 100) * 0.06;
      const awaySpread = 0.06 + ((100 - clamp(awayConsistency, 1, 100)) / 100) * 0.06;

      const homeBellNoise = 1 + (rollNoise() + rollNoise() - 1) * homeSpread;
      const awayBellNoise = 1 + (rollNoise() + rollNoise() - 1) * awaySpread;

      const homePower = Number(
        (
          computeRosterPower(homeRoster, weights) *
          homeMeta *
          counterHome *
          momBoostHome *
          homeBellNoise
        ).toFixed(1)
      );

      const awayPower = Number(
        (
          computeRosterPower(awayRoster, weights) *
          awayMeta *
          counterAway *
          momBoostAway *
          awayBellNoise
        ).toFixed(1)
      );

      const diff = homePower - awayPower;
      const homeWonPhase = diff >= 0;
      const homeScoreDelta = homeWonPhase ? 1 : 0;
      const awayScoreDelta = homeWonPhase ? 0 : 1;
      const momentumDelta = Math.round(clamp(diff * 1.4, -28, 28));

      const commentary = homeWonPhase
        ? `[${phaseName}] Eksekusi ${homeTactic} unggul (${homePower} vs ${awayPower}) dan menguasai tempo.`
        : `[${phaseName}] Lawan dengan ${awayTactic} menekan balik (${awayPower} vs ${homePower}) dan mencuri objektif.`;

      const bestTactic = [...config.tactics].sort(
        (a, b) => (meta.metaModifiers[b] ?? 1) - (meta.metaModifiers[a] ?? 1)
      )[0];

      const miaHint = homeWonPhase
        ? `MIA: Momentum positif (+${Math.max(1, momentumDelta)}). Pertahankan disiplin atau rotasi ke ${bestTactic} untuk mengunci laga.`
        : `MIA: Tekanan lawan kuat dengan ${awayTactic}. Pertimbangkan ubah taktik ke ${bestTactic} di fase berikutnya.`;

      return {
        phaseName,
        homePower,
        awayPower,
        homeScoreDelta,
        awayScoreDelta,
        momentumDelta,
        commentary,
        miaHint,
      };
    },
  };
}

export const DIVISION_REGISTRY: Record<DivisionId, DivisionModule> = {
  moba: createStandardDivision({
    id: 'moba',
    displayName: 'MOBA 5v5',
    rosterSize: 5,
    roles: ['Top', 'Jungle', 'Mid', 'Carry', 'Support'],
    tactics: ['Early Aggro', 'Split Push', 'Late Scaling'],
    phases: ['Draft & Laning', 'Mid-Game Objectives', 'Late Teamfight'],
    phaseWeights: [
      { mechanics: 0.45, macro: 0.2, composure: 0.15, synergy: 0.2 },
      { mechanics: 0.25, macro: 0.4, composure: 0.15, synergy: 0.2 },
      { mechanics: 0.2, macro: 0.25, composure: 0.3, synergy: 0.25 },
    ],
  }),
  fps: createStandardDivision({
    id: 'fps',
    displayName: 'Tactical FPS 5v5',
    rosterSize: 5,
    roles: ['Entry', 'IGL', 'AWPer', 'Controller', 'Sentinel'],
    tactics: ['Fast Execute', 'Default Control', 'Anti-Strat'],
    phases: ['Pistol & Early Rounds', 'Mid-Half Economy', 'Clutch & Overtime'],
    phaseWeights: [
      { mechanics: 0.5, macro: 0.15, composure: 0.2, synergy: 0.15 },
      { mechanics: 0.3, macro: 0.35, composure: 0.15, synergy: 0.2 },
      { mechanics: 0.25, macro: 0.2, composure: 0.35, synergy: 0.2 },
    ],
  }),
  battle_royale: createStandardDivision({
    id: 'battle_royale',
    displayName: 'Battle Royale Squad',
    rosterSize: 4,
    roles: ['IGL', 'Fragger', 'Scout', 'Support'],
    tactics: ['Hot Drop', 'Edge Play', 'Zone Priority'],
    phases: ['Drop & Early Loot', 'Mid-Zone Rotation', 'Final Circle'],
    phaseWeights: [
      { mechanics: 0.45, macro: 0.2, composure: 0.15, synergy: 0.2 },
      { mechanics: 0.2, macro: 0.45, composure: 0.15, synergy: 0.2 },
      { mechanics: 0.25, macro: 0.2, composure: 0.3, synergy: 0.25 },
    ],
  }),
};
