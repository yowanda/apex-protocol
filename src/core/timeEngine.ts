import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { getAbsoluteWeek, rollWeeklyEvent } from '../mia/eventDirector';
import {
  evaluateProgressDirectives,
  generateSeasonalPatches,
  PatchNoteSummary,
} from '../mia/progressDirector';
import { evaluateMiaBriefing } from '../mia/utilityAI';
import { DivisionId } from '../types/core';
import { HydratedEventInstance, RandomEventTemplate } from '../types/event';
import { MiaAdviceItem } from '../types/mia';
import { DelegationReport, StaffEntity, StaffTrait } from '../types/staff';
import { WorldState } from '../types/worldState';
import { BoardEvaluationResult, evaluateWeeklyBoardConfidence } from './boardEngine';
import {
  archiveSeasonToCareerHistory,
  distributeSeasonPrizes,
  generatePlayoffFinals,
  generatePlayoffSemifinals,
  PrizePayoutRecord,
  processPromotionAndRelegation,
  resetAndGenerateSeasonSchedules,
  simulateWeeklyLeagueMatches,
  TierMovementRecord,
  WeeklyMatchDigest,
} from './leagueEngine';
import { processWeeklyPlayerCareerReset } from './playerCareerEngine';
import { SeededRng } from './prng';
import { runWeeklyStaffDelegations } from './staffDelegation';

const WEEKS_PER_SEASON = 14;
const REGEN_FIRST_NAMES = ['Aiden', 'Ryu', 'Kael', 'Sora', 'Bima', 'Vex', 'Lukas', 'Nadia', 'Zaki', 'Hana'];
const REGEN_TAGS = ['Nova', 'Pulse', 'Kuro', 'Apex', 'Volt', 'Drift', 'Echo', 'Zero', 'Flux', 'Rift'];
const STAFF_TRAITS: readonly StaffTrait[] = [
  'CALM_UNDER_PRESSURE',
  'DISCIPLINARIAN',
  'MEDIA_SAVVY',
  'YOUTH_DEVELOPER',
  'BUDGET_HAWK',
];

export interface WeeklyTickResult {
  blockedByEvent: boolean;
  newEvent: HydratedEventInstance | null;
  delegationReports: DelegationReport[];
  weeklyMatchResults: WeeklyMatchDigest[];
  boardEvaluation: BoardEvaluationResult;
  miaBriefing: MiaAdviceItem[];
  seasonPrizes: PrizePayoutRecord[];
  tierMovements: TierMovementRecord[];
  seasonalPatches: PatchNoteSummary[];
  retiredPlayerNames: string[];
  newRegenCount: number;
}

function pruneExpiredFlags(state: WorldState): void {
  const currentAbs = getAbsoluteWeek(state.date);
  state.mia.activeFlags = state.mia.activeFlags.filter((f) => {
    const expAbs = (f.expiresAtSeason - 1) * WEEKS_PER_SEASON + f.expiresAtWeek;
    return expAbs > currentAbs;
  });
}

function processWeeklyEconomyAndRecovery(state: WorldState): void {
  const isOffSeason = state.date.phase === 'OFF_SEASON';

  for (const org of Object.values(state.organizations)) {
    // AI Auto-Sponsor Renewal agar ekonomi AI tidak runtuh setelah Musim 1
    const isUserOrg = org.id === state.controlledOrgId;

    if (!isUserOrg && org.sponsors.length === 0) {
      const payoutByTier =
        org.tier === 1 || org.tier === 4 ? 34000 : org.tier === 2 ? 18500 : 8200;
      org.sponsors.push({
        id: `sp_ai_${org.id}_s${state.date.season}w${state.date.week}`,
        name: `${org.shortCode} Global Partner`,
        weeklyPayout: payoutByTier + Math.round(org.brandReputation * 20),
        weeksRemaining: 14,
        minReputationRequired: 10,
      });
    }

    // Deduplikasi & bersihkan pemain hantu/pensiun sebelum hitung gaji
    const uniqueActiveRosterIds = Array.from(
      new Set(
        Object.values(org.rosters)
          .flat()
          .filter((id): id is string => {
            if (!id) return false;
            const p = state.players[id];
            return Boolean(p) && !p.isRetired && p.orgId === org.id;
          })
      )
    );

    const sponsorIncome = org.sponsors.reduce((sum, sp) => sum + sp.weeklyPayout, 0);
    const mediaIncome =
      org.facilities.mediaStudioLevel * 450 + Math.round(org.brandReputation * 15);
    const wageMultiplier = isOffSeason ? 0.5 : 1.0;

    const playerWages = Math.round(
      uniqueActiveRosterIds.reduce(
        (sum, id) => sum + (state.players[id]?.weeklySalary ?? 0),
        0
      ) * wageMultiplier
    );
    const staffWages = Math.round(
      org.staffIds.reduce((sum, id) => sum + (state.staff[id]?.weeklySalary ?? 0), 0) *
        wageMultiplier
    );

    org.budget += sponsorIncome + mediaIncome - playerWages - staffWages;

    // Lantai restrukturisasi AI murni (tidak berlaku untuk org user / avatar)
    if (!isUserOrg && org.budget < -25000) {
      org.budget = 10000;
    }
    // Konsekuensi hutang berat untuk user di Manager Career
    if (isUserOrg && state.activeMode === 'MANAGER_CAREER' && org.budget < -25000) {
      state.board.ceoTrust = clamp(state.board.ceoTrust - 6, 0, 100);
    }

    org.sponsors = org.sponsors
      .map((sp) => ({ ...sp, weeksRemaining: sp.weeksRemaining - 1 }))
      .filter((sp) => sp.weeksRemaining > 0);

    const staminaRecovery = (isOffSeason ? 12 : 4) + org.facilities.gamingHouseLevel * 2;
    const mentalStability = org.facilities.psychologistLevel;

    for (const playerId of uniqueActiveRosterIds) {
      const p = state.players[playerId];
      if (!p || p.isRetired) continue;

      p.stamina = clamp(p.stamina + staminaRecovery, 0, 100);
      if (p.morale < 60 && mentalStability > 0) {
        p.morale = clamp(p.morale + mentalStability, 0, 100);
      }

      p.contractWeeksLeft = Math.max(0, p.contractWeeksLeft - 1);
      if (p.contractWeeksLeft === 0 && p.id !== state.controlledPlayerId) {
        p.orgId = null;
        const divRoster = org.rosters[p.division];
        if (divRoster) {
          org.rosters[p.division] = divRoster.filter((id) => id !== p.id);
        }
      }
    }

    // Kedaluwarsa kontrak staf (KRITIS #11)
    const expiredStaffIds: string[] = [];
    for (const staffId of org.staffIds) {
      const s = state.staff[staffId];
      if (!s) continue;
      s.contractWeeksLeft = Math.max(0, s.contractWeeksLeft - 1);
      if (s.contractWeeksLeft === 0) {
        expiredStaffIds.push(staffId);
        s.orgId = null;
        s.assignedDivision = null;
      }
    }
    if (expiredStaffIds.length > 0) {
      const expSet = new Set(expiredStaffIds);
      org.staffIds = org.staffIds.filter((id) => !expSet.has(id));
      for (const divId of org.activeDivisions) {
        const cfg = org.delegation[divId];
        if (!cfg) continue;
        if (expSet.has(cfg.trainingSchedule)) cfg.trainingSchedule = 'PLAYER';
        if (expSet.has(cfg.scrimBooking)) cfg.scrimBooking = 'PLAYER';
        if (expSet.has(cfg.mediaResponses)) cfg.mediaResponses = 'PLAYER';
        if (expSet.has(cfg.minorContracts)) cfg.minorContracts = 'PLAYER';
        if (expSet.has(cfg.matchControl)) cfg.matchControl = 'PLAYER';
      }
    }
  }
}

function runOffSeasonAgingAndRegen(
  state: WorldState,
  rng: SeededRng
): { retiredNames: string[]; regenCount: number } {
  const retiredNames: string[] = [];
  let regenCount = 0;

  for (const player of Object.values(state.players)) {
    if (player.isRetired) continue;

    player.age += 1;
    const [peakMin, peakMax] = player.peakAgeRange;

    if (player.age < peakMin) {
      player.stats.mechanics = clamp(
        player.stats.mechanics + rng.nextInt(1, 3),
        1,
        player.potential
      );
      player.stats.macro = clamp(player.stats.macro + rng.nextInt(1, 2), 1, player.potential);
    } else if (player.age > peakMax) {
      player.stats.mechanics = clamp(player.stats.mechanics - rng.nextInt(1, 3), 25, 100);
      player.stats.macro = clamp(player.stats.macro + rng.nextInt(0, 1), 1, 100);
    }

    const retireChance = player.age >= 31 ? 0.65 : player.age >= 28 ? 0.25 : 0;
    if (player.id !== state.controlledPlayerId && rng.next() < retireChance) {
      player.isRetired = true;
      retiredNames.push(player.name);

      if (player.orgId && state.organizations[player.orgId]) {
        const org = state.organizations[player.orgId];
        const divRoster = org.rosters[player.division];
        if (divRoster) {
          org.rosters[player.division] = divRoster.filter((id) => id !== player.id);
        }
      }
      player.orgId = null;

      if (rng.next() < 0.5) {
        const staffId = `stf_former_${player.id}`;
        const newStaff: StaffEntity = {
          id: staffId,
          name: player.name,
          age: player.age,
          role: 'ASSISTANT_MANAGER',
          orgId: null,
          assignedDivision: null,
          specialty: player.division,
          weeklySalary: Math.max(700, Math.round(player.reputation * 18)),
          contractWeeksLeft: 0,
          stats: {
            administration: clamp(
              Math.round(player.stats.consistency / 6) + rng.nextInt(1, 3),
              6,
              18
            ),
            manManagement: clamp(Math.round(player.stats.composure / 5), 6, 19),
            tacticalExecution: clamp(Math.round(player.stats.macro / 5), 7, 20),
          },
          traits: [rng.pick(STAFF_TRAITS) ?? 'CALM_UNDER_PRESSURE'],
          formerPlayerId: player.id,
        };
        state.staff[staffId] = newStaff;
      }
    }
  }

  for (const divId of Object.keys(DIVISION_REGISTRY) as DivisionId[]) {
    const mod = DIVISION_REGISTRY[divId];
    for (let i = 0; i < 2; i += 1) {
      const id = `plr_s${state.date.season}_${divId}_${rng.nextInt(1000, 9999)}`;
      const potential = rng.nextInt(72, 96);
      const baseStat = rng.nextInt(48, 66);

      state.players[id] = {
        id,
        name: `${rng.pick(REGEN_FIRST_NAMES)} "${rng.pick(REGEN_TAGS)}"`,
        age: rng.nextInt(16, 18),
        peakAgeRange: divId === 'fps' ? [18, 23] : [20, 26],
        division: divId,
        role: rng.pick(mod.roles) ?? mod.roles[0],
        orgId: null,
        weeklySalary: rng.nextInt(400, 850),
        contractWeeksLeft: 0,
        stats: {
          mechanics: baseStat + rng.nextInt(0, 8),
          macro: baseStat - rng.nextInt(0, 6),
          composure: baseStat,
          synergy: baseStat,
          consistency: baseStat,
        },
        potential,
        stamina: 100,
        morale: 75,
        reputation: rng.nextInt(10, 30),
        isRetired: false,
        traits: ['ROOKIE_PRODIGY'],
      };
      regenCount += 1;
    }
  }

  return { retiredNames, regenCount };
}

function refillAiRostersFromFreeAgents(state: WorldState, rng: SeededRng): void {
  const freeAgents = Object.values(state.players).filter(
    (p) => !p.isRetired && p.orgId === null && p.id !== state.controlledPlayerId
  );

  for (const org of Object.values(state.organizations)) {
    if (state.activeMode === 'MANAGER_CAREER' && org.id === state.controlledOrgId) continue;

    for (const divId of org.activeDivisions) {
      const mod = DIVISION_REGISTRY[divId];
      const currentRoster = org.rosters[divId] ?? [];
      const needed = mod.rosterSize - currentRoster.length;
      if (needed <= 0) continue;

      const candidates = freeAgents
        .filter((p) => p.division === divId && p.orgId === null)
        .sort((a, b) => b.stats.mechanics - a.stats.mechanics);

      for (let i = 0; i < needed && i < candidates.length; i += 1) {
        const picked = candidates[i];
        picked.orgId = org.id;
        picked.contractWeeksLeft = rng.nextInt(14, 28);
        currentRoster.push(picked.id);
      }
      org.rosters[divId] = currentRoster;
    }
  }
}

function advanceCalendar(state: WorldState): boolean {
  let enteredOffSeason = false;
  state.date.week += 1;

  if (state.date.week > WEEKS_PER_SEASON) {
    state.date.season += 1;
    state.date.week = 1;
    state.date.phase = 'REGULAR';
  } else if (state.date.week >= 13) {
    if (state.date.phase !== 'OFF_SEASON') enteredOffSeason = true;
    state.date.phase = 'OFF_SEASON';
  } else if (state.date.week >= 11) {
    state.date.phase = 'PLAYOFFS';
  } else {
    state.date.phase = 'REGULAR';
  }

  return enteredOffSeason;
}

export function advanceWeek(
  state: WorldState,
  eventTemplates: readonly RandomEventTemplate[]
): WeeklyTickResult {
  const emptyBoard: BoardEvaluationResult = {
    trustDelta: 0,
    ultimatumIssued: null,
    ultimatumPassed: false,
    wasFired: false,
  };

  if (state.pendingEvent) {
    return {
      blockedByEvent: true,
      newEvent: state.pendingEvent,
      delegationReports: state.weeklyDelegationLogs,
      weeklyMatchResults: [],
      boardEvaluation: emptyBoard,
      miaBriefing: state.mia.currentBriefing,
      seasonPrizes: [],
      tierMovements: [],
      seasonalPatches: [],
      retiredPlayerNames: [],
      newRegenCount: 0,
    };
  }

  const rng = new SeededRng(state.prng);
  const prevSeason = state.date.season;

  pruneExpiredFlags(state);
  const delegationReports = runWeeklyStaffDelegations(state, rng);
  const weeklyMatchResults = simulateWeeklyLeagueMatches(state, rng);
  processWeeklyEconomyAndRecovery(state);
  const boardEvaluation = state.date.phase === 'OFF_SEASON' ? emptyBoard : evaluateWeeklyBoardConfidence(state, rng);

  const enteredOffSeason = advanceCalendar(state);
  processWeeklyPlayerCareerReset(state);

  let seasonPrizes: PrizePayoutRecord[] = [];
  let tierMovements: TierMovementRecord[] = [];
  let seasonalPatches: PatchNoteSummary[] = [];
  let retiredPlayerNames: string[] = [];
  let newRegenCount = 0;

  if (state.date.week === 11) {
    generatePlayoffSemifinals(state);
  } else if (state.date.week === 12) {
    generatePlayoffFinals(state);
  }

  if (enteredOffSeason) {
    seasonPrizes = distributeSeasonPrizes(state);

    // Arsipkan trofi & peringkat SEBELUM tim dipindah antar liga
    archiveSeasonToCareerHistory(state, seasonPrizes, []);

    tierMovements = processPromotionAndRelegation(state);

    // Tempelkan catatan promosi/degradasi & tier terbaru ke arsip musim ini
    const latestSeasonEntry = state.careerHistory.seasons[0];
    if (
      latestSeasonEntry &&
      latestSeasonEntry.season === state.date.season &&
      state.controlledOrgId
    ) {
      const userOrg = state.organizations[state.controlledOrgId];
      if (userOrg) latestSeasonEntry.tierAtEnd = userOrg.tier;

      for (const mv of tierMovements.filter((m) => m.orgId === state.controlledOrgId)) {
        latestSeasonEntry.notableEvents.push(
          mv.type === 'LEGACY_CROWNED'
            ? `Mencapai Legacy Tier di ${mv.division.toUpperCase()}`
            : `${mv.type === 'PROMOTION' ? 'Promosi' : 'Degradasi'} ${mv.division.toUpperCase()} (Tier ${mv.fromTier} -> Tier ${mv.toTier})`
        );
      }
    }

    evaluateProgressDirectives(state);
    seasonalPatches = generateSeasonalPatches(state, rng);
    const agingResult = runOffSeasonAgingAndRegen(state, rng);
    refillAiRostersFromFreeAgents(state, rng);
    retiredPlayerNames = agingResult.retiredNames;
    newRegenCount = agingResult.regenCount;
  }

  if (state.date.season > prevSeason) {
    resetAndGenerateSeasonSchedules(state);
  }

  const newEvent = boardEvaluation.wasFired
    ? null
    : rollWeeklyEvent(state, eventTemplates, rng);
  const miaBriefing = evaluateMiaBriefing(state);
  state.saveMeta.updatedAtIso = new Date().toISOString();

  return {
    blockedByEvent: false,
    newEvent,
    delegationReports,
    weeklyMatchResults,
    boardEvaluation,
    miaBriefing,
    seasonPrizes,
    tierMovements,
    seasonalPatches,
    retiredPlayerNames,
    newRegenCount,
  };
}
