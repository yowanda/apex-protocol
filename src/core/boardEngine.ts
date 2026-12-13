import { clamp } from '../divisions/helpers';
import { getAbsoluteWeek } from '../mia/eventDirector';
import { BoardConfidenceState, BoardUltimatum, ManagerJobOffer } from '../types/board';
import { OrgId, ProgressionTier } from '../types/core';
import { WorldState } from '../types/worldState';
import { SeededRng } from './prng';

export interface BoardEvaluationResult {
  trustDelta: number;
  ultimatumIssued: BoardUltimatum | null;
  ultimatumPassed: boolean;
  wasFired: boolean;
  summaryMessage?: string;
}

export function getExpectedWinRateByTier(tier: ProgressionTier): number {
  switch (tier) {
    case 3: return 0.35;
    case 2: return 0.45;
    case 1: return 0.55;
    case 4: return 0.65;
  }
}

export function createInitialBoardState(
  tier: ProgressionTier,
  currentAbsWeek = 1
): BoardConfidenceState {
  return {
    ceoTrust: 70,
    managerReputation: 40,
    gracePeriodUntilAbsWeek: currentAbsWeek + 8,
    targetWinRate: getExpectedWinRateByTier(tier),
    bankruptcyStreakWeeks: 0,
    activeUltimatum: null,
    isUnemployed: false,
    availableJobOffers: [],
    careerSackCount: 0,
  };
}

export function recordMatchForBoardUltimatum(state: WorldState, didWin: boolean): void {
  const ultimatum = state.board.activeUltimatum;
  if (!ultimatum || state.activeMode !== 'MANAGER_CAREER') return;

  ultimatum.matchesRemaining = Math.max(0, ultimatum.matchesRemaining - 1);
  if (didWin) {
    ultimatum.winsAchieved += 1;
  }
}

function generateRecoveryJobOffers(
  state: WorldState,
  formerOrgId: OrgId,
  rng: SeededRng
): ManagerJobOffer[] {
  const allOthers = Object.values(state.organizations).filter((o) => o.id !== formerOrgId);
  const solvent = allOthers.filter((o) => o.budget >= 10000);
  const candidates = solvent.length > 0 ? solvent : allOthers;
  const pool = [...candidates].sort(() => rng.next() - 0.5).slice(0, 3);

  return pool.map((org) => ({
    offerId: `job_${state.date.season}_${state.date.week}_${org.id}`,
    orgId: org.id,
    orgName: org.name,
    tier: org.tier,
    weeklySalary: Math.max(600, Math.round(state.board.managerReputation * 25)),
    startingBudget: org.budget,
    expectedWinRate: getExpectedWinRateByTier(org.tier),
    reason:
      org.tier === 3
        ? 'Mencari manajer berpengalaman untuk membangun fondasi dari Tier 3.'
        : 'Membutuhkan perombakan taktik segera setelah hasil kurang stabil.',
  }));
}

export function acceptManagerJobOffer(state: WorldState, offerId: string): boolean {
  const offer = state.board.availableJobOffers.find((o) => o.offerId === offerId);
  if (!offer) return false;

  const absWeek = getAbsoluteWeek(state.date);
  state.controlledOrgId = offer.orgId;
  const targetOrg = state.organizations[offer.orgId];
  if (targetOrg && targetOrg.budget < 0) {
    // Restrukturisasi utang minimal agar klub baru tidak langsung bangkrut di minggu 1
    targetOrg.budget = 5000;
  }
  state.board.isUnemployed = false;
  state.board.ceoTrust = 65;
  state.board.targetWinRate = offer.expectedWinRate;
  state.board.gracePeriodUntilAbsWeek = absWeek + 8;
  state.board.bankruptcyStreakWeeks = 0;
  state.board.activeUltimatum = null;
  state.board.availableJobOffers = [];
  return true;
}

export function evaluateWeeklyBoardConfidence(
  state: WorldState,
  rng: SeededRng
): BoardEvaluationResult {
  const emptyResult: BoardEvaluationResult = {
    trustDelta: 0,
    ultimatumIssued: null,
    ultimatumPassed: false,
    wasFired: false,
  };

  if (state.activeMode !== 'MANAGER_CAREER' || state.board.isUnemployed || !state.controlledOrgId) {
    return emptyResult;
  }

  const org = state.organizations[state.controlledOrgId];
  if (!org) return emptyResult;

  const board = state.board;
  const absWeek = getAbsoluteWeek(state.date);
  const inGracePeriod = absWeek < board.gracePeriodUntilAbsWeek;
  board.targetWinRate = getExpectedWinRateByTier(org.tier);

  let delta = 0;

  const winRates = org.activeDivisions
    .map((div) => state.mia.playerProfile.recentWinRateByDiv[div])
    .filter((v): v is number => v !== undefined);

  if (winRates.length > 0) {
    const avgWinRate = winRates.reduce((sum, v) => sum + v, 0) / winRates.length;
    const gap = avgWinRate - board.targetWinRate;

    if (gap >= 0.12) delta += 3;
    else if (gap >= 0) delta += 1;
    else if (gap <= -0.2) delta -= 5;
    else if (gap <= -0.1) delta -= 2;
  }

  if (org.budget < -10000) {
    board.bankruptcyStreakWeeks += 1;
    if (board.bankruptcyStreakWeeks >= 3) {
      delta -= 4;
    }
  } else {
    board.bankruptcyStreakWeeks = 0;
    if (org.budget > 25000) delta += 1;
  }

  const rosterIds = Object.values(org.rosters).flat().filter((id): id is string => Boolean(id));
  const roster = rosterIds.map((id) => state.players[id]).filter(Boolean);
  if (roster.length > 0) {
    const avgMorale = roster.reduce((sum, p) => sum + p.morale, 0) / roster.length;
    if (avgMorale < 35) delta -= 2;
  }

  const minTrustFloor = inGracePeriod ? 40 : 0;
  const nextTrust = clamp(board.ceoTrust + delta, minTrustFloor, 100);
  const actualDelta = nextTrust - board.ceoTrust;
  board.ceoTrust = nextTrust;

  if (board.activeUltimatum) {
    const ult = board.activeUltimatum;
    if (ult.weeksRemaining !== undefined) {
      ult.weeksRemaining = Math.max(0, ult.weeksRemaining - 1);
    }

    if (ult.winsAchieved >= ult.winsRequired) {
      board.activeUltimatum = null;
      board.ceoTrust = clamp(board.ceoTrust + 18, 0, 100);
      return {
        trustDelta: actualDelta + 18,
        ultimatumIssued: null,
        ultimatumPassed: true,
        wasFired: false,
        summaryMessage: 'CEO puas dengan responsmu! Ultimatum dicabut dan kepercayaan pulih.',
      };
    }

    if ((ult.matchesRemaining === 0 || ult.weeksRemaining === 0) && ult.winsAchieved < ult.winsRequired) {
      const formerOrgId = org.id;
      board.activeUltimatum = null;
      board.isUnemployed = true;
      board.careerSackCount += 1;
      board.managerReputation = clamp(board.managerReputation - 10, 5, 100);
      board.availableJobOffers = generateRecoveryJobOffers(state, formerOrgId, rng);
      state.controlledOrgId = null;

      return {
        trustDelta: actualDelta,
        ultimatumIssued: null,
        ultimatumPassed: false,
        wasFired: true,
        summaryMessage: `CEO ${org.name} resmi memutus kontrakmu setelah gagal memenuhi target ultimatum. ${board.availableJobOffers.length} tawaran kerja baru telah masuk.`,
      };
    }
  }

  if (!inGracePeriod && !board.activeUltimatum && board.ceoTrust <= 25) {
    const ultimatum: BoardUltimatum = {
      id: `ult_s${state.date.season}_w${state.date.week}`,
      reason:
        board.bankruptcyStreakWeeks >= 3
          ? 'Defisit kas berkepanjangan dan performa tim di bawah target.'
          : `Win rate tim jauh di bawah ekspektasi CEO (${Math.round(board.targetWinRate * 100)}%).`,
      matchesRemaining: 4,
      weeksRemaining: 6,
      winsRequired: 2,
      winsAchieved: 0,
      issuedAtSeason: state.date.season,
      issuedAtWeek: state.date.week,
    };
    board.activeUltimatum = ultimatum;

    return {
      trustDelta: actualDelta,
      ultimatumIssued: ultimatum,
      ultimatumPassed: false,
      wasFired: false,
      summaryMessage:
        'PERINGATAN CEO: Kamu masuk masa percobaan. Menangkan minimal 2 dari 4 pertandingan berikutnya.',
    };
  }

  return {
    trustDelta: actualDelta,
    ultimatumIssued: null,
    ultimatumPassed: false,
    wasFired: false,
  };
}
