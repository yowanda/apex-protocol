/// <reference lib="webworker" />

import { acceptManagerJobOffer, recordMatchForBoardUltimatum } from '../core/boardEngine';
import { recordLeagueFixtureResult } from '../core/leagueEngine';
import {
  advanceMatchPhase,
  createMatchSession,
  finalizeMatchOutcome,
  MatchSessionState,
} from '../core/matchEngine';
import { createNewGameWorldState } from '../core/newGameFactory';
import {
  expandOrganizationDivision,
  fireStaffFromOrg,
  releasePlayerFromOrg,
  renewPlayerContract,
  runManualDivisionTraining,
  signPlayerToOrg,
  signSponsorContract,
  upgradeOrgFacility,
} from '../core/orgOperations';
import {
  performPlayerWeeklyAction,
  retirePlayerToManager,
  transferPlayerToOrg,
} from '../core/playerCareerEngine';
import { applyPotentialDrivenGrowth } from '../core/playerGenerator';
import { SeededRng } from '../core/prng';
import { advanceWeek } from '../core/timeEngine';
import { EVENT_TEMPLATES_99 } from '../data/events/eventPack99';
import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { applyEventChoice } from '../mia/eventDirector';
import { evaluateMiaBriefing } from '../mia/utilityAI';
import {
  deleteSaveSlot,
  exportSaveToJson,
  importSaveFromJson,
  listSaveSlots,
  loadWorldState,
  saveWorldState,
} from '../storage/saveDatabase';
import { WorldState } from '../types/worldState';
import { WorkerCommand, WorkerRequestEnvelope, WorkerResponseEnvelope } from './protocol';

let currentState: WorldState | null = null;
let activeMatch: MatchSessionState | null = null;

function requireState(): WorldState {
  if (!currentState) {
    throw new Error('WorldState belum dimuat. Panggil NEW_GAME atau LOAD_SAVE terlebih dahulu.');
  }
  return currentState;
}

async function handleCommand(cmd: WorkerCommand): Promise<unknown> {
  switch (cmd.type) {
    case 'LIST_SAVES':
      return listSaveSlots();

    case 'NEW_GAME': {
      currentState = createNewGameWorldState(cmd.payload);
      activeMatch = null;
      await saveWorldState(currentState);
      return currentState;
    }

    case 'LOAD_SAVE': {
      currentState = await loadWorldState(cmd.payload.saveId);
      activeMatch = null;
      return currentState;
    }

    case 'DELETE_SAVE': {
      await deleteSaveSlot(cmd.payload.saveId);
      if (currentState?.saveMeta.saveId === cmd.payload.saveId) {
        currentState = null;
        activeMatch = null;
      }
      return listSaveSlots();
    }

    case 'EXPORT_SAVE': {
      const target =
        currentState?.saveMeta.saveId === cmd.payload.saveId
          ? currentState
          : await loadWorldState(cmd.payload.saveId);
      if (!target) throw new Error('Slot save tidak ditemukan untuk diekspor.');

      const safeSlug = target.saveMeta.saveName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const fileName = `${safeSlug || target.saveMeta.saveId}-s${target.date.season}w${target.date.week}.json`;
      return { fileName, json: exportSaveToJson(target) };
    }

    case 'IMPORT_SAVE': {
      const importedState = await importSaveFromJson(cmd.payload.jsonString);
      if (cmd.payload.loadImmediately) {
        currentState = importedState;
        activeMatch = null;
      }
      const saves = await listSaveSlots();
      return { importedState, saves };
    }

    case 'GET_STATE':
      return currentState;

    case 'ADVANCE_WEEK': {
      const state = requireState();
      const tick = advanceWeek(state, EVENT_TEMPLATES_99);
      await saveWorldState(state);
      return { state, tick };
    }

    case 'RESOLVE_EVENT': {
      const state = requireState();
      applyEventChoice(state, cmd.payload.choiceId, EVENT_TEMPLATES_99);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'HIRE_STAFF': {
      const state = requireState();
      if (state.activeMode !== 'MANAGER_CAREER' || !state.controlledOrgId) {
        throw new Error('Hanya tersedia di mode Manager Career.');
      }
      const org = state.organizations[state.controlledOrgId];
      const staff = state.staff[cmd.payload.staffId];
      if (!org || !staff || staff.orgId !== null) {
        throw new Error('Staf tidak tersedia untuk direkrut.');
      }

      const signingBonus = staff.weeklySalary * 2;
      if (org.budget < signingBonus) {
        throw new Error('Kas organisasi tidak cukup untuk biaya kontrak awal staf.');
      }

      org.budget -= signingBonus;
      staff.orgId = org.id;
      staff.assignedDivision = cmd.payload.assignDivision;
      staff.contractWeeksLeft = 28;
      org.staffIds.push(staff.id);

      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'FIRE_STAFF': {
      const state = requireState();
      fireStaffFromOrg(state, cmd.payload.staffId);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'ABANDON_MATCH': {
      activeMatch = null;
      return { cleared: true };
    }

    case 'UPDATE_DELEGATION': {
      const state = requireState();
      if (!state.controlledOrgId) throw new Error('Tidak ada organisasi aktif.');
      const org = state.organizations[state.controlledOrgId];
      const current = org.delegation[cmd.payload.divisionId] ?? {
        trainingSchedule: 'PLAYER',
        scrimBooking: 'PLAYER',
        mediaResponses: 'PLAYER',
        minorContracts: 'PLAYER',
        matchControl: 'PLAYER',
      };
      org.delegation[cmd.payload.divisionId] = { ...current, ...cmd.payload.patch };
      await saveWorldState(state);
      return state;
    }

    case 'SIGN_PLAYER': {
      const state = requireState();
      signPlayerToOrg(state, cmd.payload.playerId);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'RELEASE_PLAYER': {
      const state = requireState();
      releasePlayerFromOrg(state, cmd.payload.playerId);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'RENEW_CONTRACT': {
      const state = requireState();
      renewPlayerContract(state, cmd.payload.playerId);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'SIGN_SPONSOR': {
      const state = requireState();
      signSponsorContract(state, cmd.payload.templateId);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'EXPAND_DIVISION': {
      const state = requireState();
      const rng = new SeededRng(state.prng);
      expandOrganizationDivision(state, cmd.payload.divisionId, rng);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'UPGRADE_FACILITY': {
      const state = requireState();
      upgradeOrgFacility(state, cmd.payload.facility);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'MANUAL_TRAINING': {
      const state = requireState();
      const rng = new SeededRng(state.prng);
      const summary = runManualDivisionTraining(
        state,
        cmd.payload.divisionId,
        cmd.payload.focus,
        rng
      );
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return { state, summary };
    }

    case 'PLAYER_WEEKLY_ACTION': {
      const state = requireState();
      const rng = new SeededRng(state.prng);
      const summary = performPlayerWeeklyAction(state, cmd.payload.action, rng);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return { state, summary };
    }

    case 'PLAYER_TRANSFER_ORG': {
      const state = requireState();
      transferPlayerToOrg(state, cmd.payload.targetOrgId);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'RETIRE_TO_MANAGER': {
      const state = requireState();
      const rng = new SeededRng(state.prng);
      retirePlayerToManager(state, cmd.payload, rng);
      evaluateMiaBriefing(state);
      await saveWorldState(state);
      return state;
    }

    case 'START_MATCH': {
      const state = requireState();
      if (!state.controlledOrgId) throw new Error('Tidak ada organisasi aktif.');
      const matchId = `m_${state.date.season}_${state.date.week}_${Date.now()}`;
      const divMod = DIVISION_REGISTRY[cmd.payload.divisionId];
      const metaMods = state.divisionMeta[cmd.payload.divisionId]?.metaModifiers ?? {};
      const smartAwayTactic = [...divMod.tactics].sort(
        (a, b) => (metaMods[b] ?? 1) - (metaMods[a] ?? 1)
      )[0];
      activeMatch = createMatchSession(
        matchId,
        cmd.payload.divisionId,
        state.controlledOrgId,
        cmd.payload.awayOrgId,
        cmd.payload.homeTactic,
        smartAwayTactic,
        cmd.payload.draft
      );
      return activeMatch;
    }

    case 'ADVANCE_MATCH_PHASE': {
      const state = requireState();
      if (!activeMatch) throw new Error('Tidak ada sesi pertandingan aktif.');
      if (activeMatch.isFinished) {
        return {
          session: activeMatch,
          phaseResult: null,
          outcome: finalizeMatchOutcome(activeMatch),
          state,
        };
      }

      const homeOrg = state.organizations[activeMatch.homeOrgId];
      const awayOrg = state.organizations[activeMatch.awayOrgId];
      const divId = activeMatch.divisionId;

      const homeRoster = (homeOrg?.rosters[divId] ?? [])
        .map((id) => state.players[id])
        .filter((p) => Boolean(p) && !p.isRetired);
      const awayRoster = (awayOrg?.rosters[divId] ?? [])
        .map((id) => state.players[id])
        .filter((p) => Boolean(p) && !p.isRetired);

      const rng = new SeededRng(state.prng);
      const phaseResult = advanceMatchPhase(
        activeMatch,
        homeRoster,
        awayRoster,
        state.divisionMeta[divId],
        rng,
        cmd.payload.overrideHomeTactic,
        undefined,
        cmd.payload.liveModifiers
      );

      let outcome = null;
      if (activeMatch.isFinished) {
        outcome = finalizeMatchOutcome(activeMatch);
        const homeWon = outcome.winnerOrgId === activeMatch.homeOrgId;

        const matchingFixture = Object.values(state.leagues)
          .filter((lg) => lg.division === divId)
          .flatMap((lg) => lg.schedule)
          .find(
            (fx) =>
              fx.season === state.date.season &&
              fx.week === state.date.week &&
              fx.status === 'SCHEDULED' &&
              ((fx.homeOrgId === activeMatch!.homeOrgId &&
                fx.awayOrgId === activeMatch!.awayOrgId) ||
                (fx.homeOrgId === activeMatch!.awayOrgId &&
                  fx.awayOrgId === activeMatch!.homeOrgId))
          );

        if (matchingFixture) {
          const isFlipped = matchingFixture.homeOrgId !== activeMatch.homeOrgId;
          const alignedOutcome = isFlipped
            ? { ...outcome, homeScore: outcome.awayScore, awayScore: outcome.homeScore }
            : outcome;
          recordLeagueFixtureResult(state, matchingFixture, alignedOutcome);
        } else {
          for (const p of homeRoster) {
            p.stamina = clamp(p.stamina - outcome.staminaCost, 0, 100);
            p.morale = clamp(
              p.morale + (homeWon ? outcome.moraleDeltaWinner : outcome.moraleDeltaLoser),
              0,
              100
            );
          }
          const prevWr = state.mia.playerProfile.recentWinRateByDiv[divId] ?? 0.5;
          state.mia.playerProfile.recentWinRateByDiv[divId] = Number(
            (prevWr * 0.8 + (homeWon ? 1 : 0) * 0.2).toFixed(2)
          );
          recordMatchForBoardUltimatum(state, homeWon);
        }

        state.mia.playerProfile.preferredStyleByDiv[divId] = activeMatch.activeTactics.home;

        // Kembangkan XP potensi pemain setelah bertanding live
        for (const p of homeRoster) {
          p.careerMatches = (p.careerMatches ?? 0) + 1;
          const xpReward = homeWon ? 42 : 24;
          applyPotentialDrivenGrowth(
            p,
            ['mechanics', 'macro', 'composure', 'synergy', 'consistency'],
            p.id === state.controlledPlayerId ? xpReward + 18 : xpReward,
            rng
          );
        }
        evaluateMiaBriefing(state);
        await saveWorldState(state);
      }

      return { session: activeMatch, phaseResult, outcome, state };
    }

    case 'ACCEPT_JOB_OFFER': {
      const state = requireState();
      const accepted = acceptManagerJobOffer(state, cmd.payload.offerId);
      if (accepted) {
        evaluateMiaBriefing(state);
        await saveWorldState(state);
      }
      return { accepted, state };
    }
  }
}

let commandQueue: Promise<void> = Promise.resolve();

const workerSelf = self as unknown as { onmessage: ((ev: MessageEvent<WorkerRequestEnvelope>) => void) | null; postMessage: (msg: WorkerResponseEnvelope) => void };

workerSelf.onmessage = (event: MessageEvent<WorkerRequestEnvelope>) => {
  const { requestId, command } = event.data;
  commandQueue = commandQueue
    .then(async () => {
      try {
        const data = await handleCommand(command);
        const response: WorkerResponseEnvelope = { requestId, ok: true, data };
        workerSelf.postMessage(response);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Terjadi kesalahan pada Simulation Worker.';
        const response: WorkerResponseEnvelope = { requestId, ok: false, error: message };
        workerSelf.postMessage(response);
      }
    })
    .catch(() => {
      // Keep queue alive
    });
};
