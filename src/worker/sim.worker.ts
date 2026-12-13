/// <reference lib="webworker" />

import { acceptManagerJobOffer } from '../core/boardEngine';
import {
  applySandboxEdit,
  awardApexGems,
  pullGachaBanner,
  setActiveStadiumTheme,
  toggleEquipTrainer,
  unlockDlcPack,
} from '../core/gachaDlcEngine';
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
import { applyEventChoice } from '../mia/eventDirector';
import { evaluateMiaBriefing } from '../mia/utilityAI';
import {
  deleteSaveSlot,
  exportSaveToJson,
  importSaveFromJson,
  listSaveSlots,
  loadAccountGachaDlc,
  loadWorldState,
  mergeAccountGachaIntoState,
  saveAccountGachaDlc,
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

/**
 * Transactional mutation helper: clones state before mutating, saves to IndexedDB,
 * and only commits to `currentState` if save succeeds (zero desync on quota/storage errors).
 */
async function mutateAndPersist<T>(
  mutator: (draft: WorldState) => T
): Promise<{ nextState: WorldState; result: T }> {
  const base = requireState();
  const draft = structuredClone(base);
  const result = mutator(draft);
  await saveWorldState(draft);
  if (draft.gachaDlc) {
    await saveAccountGachaDlc(draft.gachaDlc);
  }
  currentState = draft;
  return { nextState: draft, result };
}

async function handleCommand(cmd: WorkerCommand): Promise<unknown> {
  switch (cmd.type) {
    case 'LIST_SAVES':
      return listSaveSlots();

    case 'GET_ACCOUNT_DLC': {
      return loadAccountGachaDlc();
    }

    case 'NEW_GAME': {
      const accountDlc = await loadAccountGachaDlc();
      if (
        cmd.payload.scenarioId === 'DEBT_RESCUE' &&
        !accountDlc.unlockedDlcIds.includes('dlc_scenario_bankrupt')
      ) {
        throw new Error('DLC Scenario Debt Rescue belum dibuka. Buka terlebih dahulu di Gacha & DLC Plaza.');
      }
      if (
        cmd.payload.scenarioId === 'WONDERKID_DYNASTY' &&
        !accountDlc.unlockedDlcIds.includes('dlc_scenario_rookie')
      ) {
        throw new Error('DLC Scenario Wonderkid Dynasty belum dibuka. Buka terlebih dahulu di Gacha & DLC Plaza.');
      }
      const next = createNewGameWorldState(cmd.payload);
      mergeAccountGachaIntoState(next, accountDlc);
      await saveWorldState(next);
      await saveAccountGachaDlc(next.gachaDlc!);
      currentState = next;
      activeMatch = null;
      return currentState;
    }

    case 'LOAD_SAVE': {
      const loaded = await loadWorldState(cmd.payload.saveId);
      if (!loaded) {
        throw new Error('Slot save tidak ditemukan di IndexedDB.');
      }
      const accountDlc = await loadAccountGachaDlc();
      mergeAccountGachaIntoState(loaded, accountDlc);
      currentState = loaded;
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
      // Selalu ekspor data tersimpan dari IndexedDB agar tidak pernah membocorkan state gagal simpan
      const target = await loadWorldState(cmd.payload.saveId);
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
      const { nextState, result: tick } = await mutateAndPersist((draft) =>
        advanceWeek(draft, EVENT_TEMPLATES_99)
      );
      activeMatch = null;
      return { state: nextState, tick };
    }

    case 'RESOLVE_EVENT': {
      const { nextState } = await mutateAndPersist((draft) => {
        applyEventChoice(draft, cmd.payload.choiceId, EVENT_TEMPLATES_99);
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'HIRE_STAFF': {
      const { nextState } = await mutateAndPersist((draft) => {
        if (draft.activeMode !== 'MANAGER_CAREER' || !draft.controlledOrgId) {
          throw new Error('Hanya tersedia di mode Manager Career.');
        }
        const org = draft.organizations[draft.controlledOrgId];
        const staff = draft.staff[cmd.payload.staffId];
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
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'FIRE_STAFF': {
      const { nextState } = await mutateAndPersist((draft) => {
        fireStaffFromOrg(draft, cmd.payload.staffId);
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'ABANDON_MATCH': {
      activeMatch = null;
      return { cleared: true };
    }

    case 'UPDATE_DELEGATION': {
      const { nextState } = await mutateAndPersist((draft) => {
        if (!draft.controlledOrgId) throw new Error('Tidak ada organisasi aktif.');
        const org = draft.organizations[draft.controlledOrgId];
        const current = org.delegation[cmd.payload.divisionId] ?? {
          trainingSchedule: 'PLAYER',
          scrimBooking: 'PLAYER',
          mediaResponses: 'PLAYER',
          minorContracts: 'PLAYER',
          matchControl: 'PLAYER',
        };
        org.delegation[cmd.payload.divisionId] = { ...current, ...cmd.payload.patch };
      });
      return nextState;
    }

    case 'SIGN_PLAYER': {
      const { nextState } = await mutateAndPersist((draft) => {
        signPlayerToOrg(draft, cmd.payload.playerId);
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'RELEASE_PLAYER': {
      const { nextState } = await mutateAndPersist((draft) => {
        releasePlayerFromOrg(draft, cmd.payload.playerId);
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'RENEW_CONTRACT': {
      const { nextState } = await mutateAndPersist((draft) => {
        renewPlayerContract(draft, cmd.payload.playerId);
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'SIGN_SPONSOR': {
      const { nextState } = await mutateAndPersist((draft) => {
        signSponsorContract(draft, cmd.payload.templateId);
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'EXPAND_DIVISION': {
      const { nextState } = await mutateAndPersist((draft) => {
        const rng = new SeededRng(draft.prng);
        expandOrganizationDivision(draft, cmd.payload.divisionId, rng);
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'UPGRADE_FACILITY': {
      const { nextState } = await mutateAndPersist((draft) => {
        upgradeOrgFacility(draft, cmd.payload.facility);
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'MANUAL_TRAINING': {
      const { nextState, result: summary } = await mutateAndPersist((draft) => {
        const rng = new SeededRng(draft.prng);
        const msg = runManualDivisionTraining(
          draft,
          cmd.payload.divisionId,
          cmd.payload.focus,
          rng
        );
        evaluateMiaBriefing(draft);
        return msg;
      });
      return { state: nextState, summary };
    }

    case 'PLAYER_WEEKLY_ACTION': {
      const { nextState, result: summary } = await mutateAndPersist((draft) => {
        const rng = new SeededRng(draft.prng);
        const msg = performPlayerWeeklyAction(draft, cmd.payload.action, rng);
        evaluateMiaBriefing(draft);
        return msg;
      });
      return { state: nextState, summary };
    }

    case 'PLAYER_TRANSFER_ORG': {
      const { nextState } = await mutateAndPersist((draft) => {
        transferPlayerToOrg(draft, cmd.payload.targetOrgId);
        evaluateMiaBriefing(draft);
      });
      return nextState;
    }

    case 'RETIRE_TO_MANAGER': {
      const { nextState } = await mutateAndPersist((draft) => {
        const rng = new SeededRng(draft.prng);
        retirePlayerToManager(draft, cmd.payload, rng);
        evaluateMiaBriefing(draft);
      });
      activeMatch = null;
      return nextState;
    }

    case 'START_MATCH': {
      const state = requireState();
      if (!state.controlledOrgId) throw new Error('Tidak ada organisasi aktif.');
      const matchId = `m_${state.date.season}_${state.date.week}_${cmd.payload.divisionId}_${cmd.payload.awayOrgId}`;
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
        cmd.payload.draft,
        state.prng
      );
      return activeMatch;
    }

    case 'ADVANCE_MATCH_PHASE': {
      const baseState = requireState();
      if (!activeMatch) throw new Error('Tidak ada sesi pertandingan aktif.');
      if (activeMatch.isFinished) {
        return {
          session: activeMatch,
          phaseResult: null,
          outcome: finalizeMatchOutcome(activeMatch),
          state: baseState,
        };
      }

      const matchDraft = structuredClone(activeMatch);
      const stateDraft = structuredClone(baseState);

      const homeOrg = stateDraft.organizations[matchDraft.homeOrgId];
      const awayOrg = stateDraft.organizations[matchDraft.awayOrgId];
      const divId = matchDraft.divisionId;

      const homeRoster = (homeOrg?.rosters[divId] ?? [])
        .map((id) => stateDraft.players[id])
        .filter((p) => Boolean(p) && !p.isRetired);
      const awayRoster = (awayOrg?.rosters[divId] ?? [])
        .map((id) => stateDraft.players[id])
        .filter((p) => Boolean(p) && !p.isRetired);

      if (!matchDraft.matchPrng) {
        matchDraft.matchPrng = structuredClone(stateDraft.prng);
      }
      const rng = new SeededRng(matchDraft.matchPrng);
      const phaseResult = advanceMatchPhase(
        matchDraft,
        homeRoster,
        awayRoster,
        stateDraft.divisionMeta[divId],
        rng,
        cmd.payload.overrideHomeTactic,
        undefined,
        cmd.payload.liveModifiers
      );

      let outcome = null;
      if (matchDraft.isFinished) {
        outcome = finalizeMatchOutcome(matchDraft);
        const homeWon = outcome.winnerOrgId === matchDraft.homeOrgId;

        const matchingFixture = Object.values(stateDraft.leagues)
          .filter((lg) => lg.division === divId)
          .flatMap((lg) => lg.schedule)
          .find(
            (fx) =>
              fx.season === stateDraft.date.season &&
              fx.week === stateDraft.date.week &&
              fx.status === 'SCHEDULED' &&
              ((fx.homeOrgId === matchDraft.homeOrgId &&
                fx.awayOrgId === matchDraft.awayOrgId) ||
                (fx.homeOrgId === matchDraft.awayOrgId &&
                  fx.awayOrgId === matchDraft.homeOrgId))
          );

        if (matchingFixture) {
          // Hanya laga resmi liga/playoff yang mencatat klasemen, ultimatum CEO, dan XP potensi (anti-farming rematch!)
          const isFlipped = matchingFixture.homeOrgId !== matchDraft.homeOrgId;
          const alignedOutcome = isFlipped
            ? { ...outcome, homeScore: outcome.awayScore, awayScore: outcome.homeScore }
            : outcome;
          recordLeagueFixtureResult(stateDraft, matchingFixture, alignedOutcome);
          if (homeWon) awardApexGems(stateDraft, 120);

          for (const p of homeRoster) {
            p.careerMatches = (p.careerMatches ?? 0) + 1;
            const xpReward = homeWon ? 42 : 24;
            applyPotentialDrivenGrowth(
              p,
              ['mechanics', 'macro', 'composure', 'synergy', 'consistency'],
              p.id === stateDraft.controlledPlayerId ? xpReward + 18 : xpReward,
              rng
            );
          }
        } else {
          // Laga persahabatan / scrim non-jadwal: tidak bisa dipakai farming XP, win rate, atau ultimatum
          matchDraft.logs.push(
            '[EXHIBITION] Laga di luar jadwal resmi liga (tidak memengaruhi klasemen, XP, atau Ultimatum CEO).'
          );
        }

        if (matchDraft.matchPrng) {
          stateDraft.prng = structuredClone(matchDraft.matchPrng);
        }
        stateDraft.mia.playerProfile.preferredStyleByDiv[divId] = matchDraft.activeTactics.home;
        evaluateMiaBriefing(stateDraft);

        // Simpan dulu sebelum commit; jika save gagal, activeMatch & currentState tetap rollback utuh
        await saveWorldState(stateDraft);
        if (stateDraft.gachaDlc) {
          await saveAccountGachaDlc(stateDraft.gachaDlc);
        }
        currentState = stateDraft;
      }

      activeMatch = matchDraft;
      return { session: activeMatch, phaseResult, outcome, state: currentState ?? baseState };
    }

    case 'ACCEPT_JOB_OFFER': {
      const { nextState, result: accepted } = await mutateAndPersist((draft) => {
        const ok = acceptManagerJobOffer(draft, cmd.payload.offerId);
        if (ok) evaluateMiaBriefing(draft);
        return ok;
      });
      if (accepted) activeMatch = null;
      return { accepted, state: nextState };
    }

    case 'GACHA_PULL': {
      const { nextState, result: results } = await mutateAndPersist((draft) => {
        const rng = new SeededRng(draft.prng);
        const pulled = pullGachaBanner(draft, cmd.payload.banner, cmd.payload.count, rng);
        evaluateMiaBriefing(draft);
        return pulled;
      });
      return { state: nextState, results };
    }

    case 'TOGGLE_EQUIP_TRAINER': {
      const { nextState } = await mutateAndPersist((draft) => {
        toggleEquipTrainer(draft, cmd.payload.trainerId);
      });
      return nextState;
    }

    case 'UNLOCK_DLC_PACK': {
      const { nextState, result: message } = await mutateAndPersist((draft) =>
        unlockDlcPack(draft, cmd.payload.packId)
      );
      return { state: nextState, message };
    }

    case 'SET_STADIUM_THEME': {
      const { nextState } = await mutateAndPersist((draft) => {
        setActiveStadiumTheme(draft, cmd.payload.themeId);
      });
      return nextState;
    }

    case 'SANDBOX_EDIT': {
      const { nextState, result: message } = await mutateAndPersist((draft) =>
        applySandboxEdit(draft, cmd.payload)
      );
      return { state: nextState, message };
    }

    default: {
      const unknownType = (cmd as { type?: string }).type ?? 'UNKNOWN';
      throw new Error(`Perintah worker tidak dikenal: ${unknownType}`);
    }
  }
}

let commandQueue: Promise<void> = Promise.resolve();

const workerSelf = self as unknown as {
  onmessage: ((ev: MessageEvent<WorkerRequestEnvelope>) => void) | null;
  postMessage: (msg: WorkerResponseEnvelope) => void;
};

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
