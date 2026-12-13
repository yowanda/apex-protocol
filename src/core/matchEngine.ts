import {
  evaluateDraftMatchup,
  HERO_BY_ID,
  MatchDraftState,
} from '../data/heroPools';
import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { DivisionId, OrgId } from '../types/core';
import {
  DivisionMetaState,
  MatchTacticId,
  PhaseEvaluationResult,
  PlayerEntity,
} from '../types/division';
import { LiveInstruction, TeamMentality } from './livePlayEvents';
import { PrngState } from '../types/worldState';
import { SeededRng } from './prng';

export interface MatchLiveModifiers {
  homeMomentumShift?: number; // Net momentum shift from Live Play Events, Shouts & Timeout
  homeZoneBonus?: number;     // -0.06 to +0.06 multiplier from net Tactical Zone control
  homeMentality?: TeamMentality;
  homeInstruction?: LiveInstruction;
}

export interface MatchSessionState {
  matchId: string;
  divisionId: DivisionId;
  homeOrgId: OrgId;
  awayOrgId: OrgId;
  currentPhaseIndex: number;
  totalPhases: number;
  homeScore: number;
  awayScore: number;
  momentum: number; // -100 to 100
  activeTactics: { home: MatchTacticId; away: MatchTacticId };
  draft?: MatchDraftState;
  matchPrng?: PrngState;
  aiTimeoutUsed: boolean;
  staminaCostOverride?: number;
  logs: string[];
  latestMiaHint: string | null;
  isFinished: boolean;
}

export interface MatchOutcomeSummary {
  matchId: string;
  divisionId: DivisionId;
  homeOrgId: OrgId;
  awayOrgId: OrgId;
  homeScore: number;
  awayScore: number;
  winnerOrgId: OrgId;
  loserOrgId: OrgId;
  staminaCost: number;
  moraleDeltaWinner: number;
  moraleDeltaLoser: number;
}

export function createMatchSession(
  matchId: string,
  divisionId: DivisionId,
  homeOrgId: OrgId,
  awayOrgId: OrgId,
  homeTactic?: MatchTacticId,
  awayTactic?: MatchTacticId,
  draft?: MatchDraftState,
  matchPrng?: PrngState
): MatchSessionState {
  const mod = DIVISION_REGISTRY[divisionId];
  const initLogs = [`Pertandingan ${mod.displayName} dimulai!`];
  if (draft) {
    const homeHeroNames = Object.values(draft.homePicks)
      .map((id) => HERO_BY_ID[id]?.name ?? id)
      .join(', ');
    const awayHeroNames = Object.values(draft.awayPicks)
      .map((id) => HERO_BY_ID[id]?.name ?? id)
      .join(', ');
    initLogs.push(`[DRAFT LOCKED] Home: ${homeHeroNames} | Away: ${awayHeroNames}`);
  }

  return {
    matchId,
    divisionId,
    homeOrgId,
    awayOrgId,
    currentPhaseIndex: 0,
    totalPhases: mod.phases.length,
    homeScore: 0,
    awayScore: 0,
    momentum: 0,
    activeTactics: {
      home: homeTactic ?? mod.tactics[0],
      away: awayTactic ?? mod.tactics[0],
    },
    draft,
    matchPrng: matchPrng ? structuredClone(matchPrng) : undefined,
    aiTimeoutUsed: false,
    logs: initLogs,
    latestMiaHint: null,
    isFinished: false,
  };
}

function adaptAwayAiTactic(
  session: MatchSessionState,
  meta: DivisionMetaState,
  rng: SeededRng
): void {
  const mod = DIVISION_REGISTRY[session.divisionId];
  if (session.currentPhaseIndex === 0) return;

  if (!session.aiTimeoutUsed && session.momentum >= 22) {
    session.aiTimeoutUsed = true;
    session.momentum = clamp(session.momentum - 12, -100, 100);
    session.logs.push(
      '[AI TIMEOUT] Pelatih lawan memanggil Tactical Timeout untuk memutus momentum timmu (-12 Momentum).'
    );
  }

  const homeIdx = mod.tactics.indexOf(session.activeTactics.home);
  if (homeIdx !== -1 && rng.next() < 0.55) {
    const counterIdx = (homeIdx + mod.tactics.length - 1) % mod.tactics.length;
    const nextAway = mod.tactics[counterIdx];
    if (nextAway !== session.activeTactics.away) {
      session.activeTactics.away = nextAway;
      session.logs.push(`[AI ADAPT] Lawan mengubah taktik ke ${nextAway} untuk meredam strategimu.`);
    }
  } else {
    const bestMeta = [...mod.tactics].sort(
      (a, b) => (meta.metaModifiers[b] ?? 1) - (meta.metaModifiers[a] ?? 1)
    )[0];
    session.activeTactics.away = bestMeta;
  }
}

export function advanceMatchPhase(
  session: MatchSessionState,
  homeRoster: readonly PlayerEntity[],
  awayRoster: readonly PlayerEntity[],
  meta: DivisionMetaState,
  rng: SeededRng,
  overrideHomeTactic?: MatchTacticId,
  overrideAwayTactic?: MatchTacticId,
  liveModifiers?: MatchLiveModifiers
): PhaseEvaluationResult | null {
  if (session.isFinished) return null;

  const mod = DIVISION_REGISTRY[session.divisionId];
  if (overrideHomeTactic) session.activeTactics.home = overrideHomeTactic;
  if (overrideAwayTactic) {
    session.activeTactics.away = overrideAwayTactic;
  } else if (liveModifiers) {
    adaptAwayAiTactic(session, meta, rng);
  }

  if (liveModifiers?.homeMomentumShift) {
    session.momentum = clamp(
      session.momentum + clamp(liveModifiers.homeMomentumShift, -30, 30),
      -100,
      100
    );
  }

  let instructionPowerMult = 1.0;
  let instructionStaminaDelta = 0;
  if (liveModifiers?.homeInstruction === 'HIGH_TEMPO') {
    instructionPowerMult = 1.02;
    instructionStaminaDelta = 2;
  } else if (liveModifiers?.homeInstruction === 'PLAY_SAFE') {
    instructionPowerMult = 0.985;
    instructionStaminaDelta = -2;
  } else if (liveModifiers?.homeInstruction === 'TARGET_CARRY') {
    instructionPowerMult = 1.015;
    instructionStaminaDelta = 1;
  }

  if (liveModifiers?.homeMentality || liveModifiers?.homeInstruction) {
    const baseSta =
      liveModifiers?.homeMentality === 'ALL_OUT'
        ? 15
        : liveModifiers?.homeMentality === 'ATTACKING'
          ? 13
          : liveModifiers?.homeMentality === 'DEFENSIVE'
            ? 9
            : 11;
    session.staminaCostOverride = clamp(baseSta + instructionStaminaDelta, 7, 18);
  }

  // 1. Base Power dari Stat Pemain + Stamina + Moral + Taktik + Meta Patch
  const baseResult = mod.evaluatePhase({
    phaseIndex: session.currentPhaseIndex,
    homeRoster,
    awayRoster,
    homeTactic: session.activeTactics.home,
    awayTactic: session.activeTactics.away,
    meta,
    momentum: session.momentum,
    rollNoise: () => rng.next(),
  });

  // 2. Fair Draft Matchup Multiplier (Mastery + Role Fit + Counters + Early/Mid/Late Power Curve + Synergy)
  const draftEval = evaluateDraftMatchup({
    draft: session.draft,
    homeRoster,
    awayRoster,
    phaseIndex: session.currentPhaseIndex,
  });

  // 3. Tactical Zone Control Multiplier (-6% .. +6%)
  const zoneMult = 1 + clamp(liveModifiers?.homeZoneBonus ?? 0, -0.06, 0.06);

  const adjustedHomePower = Number(
    (baseResult.homePower * draftEval.homeDraftMult * zoneMult * instructionPowerMult).toFixed(1)
  );
  const adjustedAwayPower = Number(
    (baseResult.awayPower * draftEval.awayDraftMult).toFixed(1)
  );

  const diff = adjustedHomePower - adjustedAwayPower;
  const homeWonPhase = diff >= 0;

  // Sisipkan highlight hero & skill ke commentary fase jika draft aktif
  let skillHighlight = '';
  if (session.draft) {
    const winningPicks = homeWonPhase ? session.draft.homePicks : session.draft.awayPicks;
    const winningRoster = homeWonPhase ? homeRoster : awayRoster;
    const mvp = winningRoster[session.currentPhaseIndex % Math.max(1, winningRoster.length)];
    const mvpHero = mvp ? HERO_BY_ID[winningPicks[mvp.id]] : undefined;
    if (mvp && mvpHero) {
      skillHighlight = ` ${mvp.name} (${mvpHero.name}) jadi pembeda lewat ${mvpHero.signatureSkill.name}!`;
    }
  }

  const result: PhaseEvaluationResult = {
    ...baseResult,
    homePower: adjustedHomePower,
    awayPower: adjustedAwayPower,
    homeScoreDelta: homeWonPhase ? 1 : 0,
    awayScoreDelta: homeWonPhase ? 0 : 1,
    momentumDelta: Math.round(clamp(diff * 1.35, -26, 26)),
    commentary: homeWonPhase
      ? `[${baseResult.phaseName}] ${session.activeTactics.home} unggul (${adjustedHomePower} vs ${adjustedAwayPower}, Draft ${draftEval.homeDraftRating} vs ${draftEval.awayDraftRating}).${skillHighlight}`
      : `[${baseResult.phaseName}] Lawan (${session.activeTactics.away}) mengungguli fase (${adjustedAwayPower} vs ${adjustedHomePower}, Draft ${draftEval.awayDraftRating} vs ${draftEval.homeDraftRating}).${skillHighlight}`,
  };

  session.homeScore += result.homeScoreDelta;
  session.awayScore += result.awayScoreDelta;
  session.momentum = clamp(session.momentum + result.momentumDelta, -100, 100);
  session.logs.push(result.commentary);
  session.latestMiaHint = result.miaHint;
  session.currentPhaseIndex += 1;

  if (session.currentPhaseIndex >= session.totalPhases) {
    if (session.homeScore === session.awayScore) {
      if (session.momentum >= 0) session.homeScore += 1;
      else session.awayScore += 1;
    }
    session.isFinished = true;
  }

  return result;
}

export function finalizeMatchOutcome(session: MatchSessionState): MatchOutcomeSummary {
  const homeWon = session.homeScore >= session.awayScore;
  return {
    matchId: session.matchId,
    divisionId: session.divisionId,
    homeOrgId: session.homeOrgId,
    awayOrgId: session.awayOrgId,
    homeScore: session.homeScore,
    awayScore: session.awayScore,
    winnerOrgId: homeWon ? session.homeOrgId : session.awayOrgId,
    loserOrgId: homeWon ? session.awayOrgId : session.homeOrgId,
    staminaCost: session.staminaCostOverride ?? 11,
    moraleDeltaWinner: 5,
    moraleDeltaLoser: -4,
  };
}

export function simulateFullMatch(
  matchId: string,
  divisionId: DivisionId,
  homeOrgId: OrgId,
  awayOrgId: OrgId,
  homeRoster: readonly PlayerEntity[],
  awayRoster: readonly PlayerEntity[],
  meta: DivisionMetaState,
  rng: SeededRng,
  homeTactic?: MatchTacticId,
  awayTactic?: MatchTacticId
): MatchOutcomeSummary {
  const session = createMatchSession(
    matchId,
    divisionId,
    homeOrgId,
    awayOrgId,
    homeTactic,
    awayTactic
  );
  while (!session.isFinished) {
    advanceMatchPhase(session, homeRoster, awayRoster, meta, rng);
  }
  return finalizeMatchOutcome(session);
}
