import { SandboxEditPayload } from '../core/gachaDlcEngine';
import { MatchLiveModifiers } from '../core/matchEngine';
import { DlcPackId, GachaBannerId, StadiumThemeId } from '../types/gachaDlc';
import { NewGameOptions } from '../core/newGameFactory';
import { FacilityKey, ManualTrainingFocus } from '../core/orgOperations';
import { MatchDraftState } from '../data/heroPools';
import { DivisionId, OrgId, PlayerId, StaffId } from '../types/core';
import { MatchTacticId } from '../types/division';
import { PlayerWeeklyActionType, RetireToManagerOptions } from '../types/playerCareer';
import { DivisionDelegationConfig } from '../types/staff';
import { WorldState } from '../types/worldState';
import {
  WorkerCommand,
  WorkerPayloadMap,
  WorkerRequestEnvelope,
  WorkerResponseEnvelope,
} from './protocol';

interface ActiveRequest {
  requestId: string;
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: number;
}

const WORKER_TIMEOUT_MS = 18000;

export class SimWorkerBridge {
  private worker: Worker | null = null;
  private active: ActiveRequest | null = null;
  private queue: Promise<void> = Promise.resolve();
  private seq = 0;
  private disposed = false;
  private lastKnownSaveId: string | null = null;
  private needsRehydrate = false;

  constructor() {
    this.spawnWorker();
  }

  private spawnWorker(): void {
    if (this.disposed) return;
    try {
      const w = new Worker(new URL('./sim.worker.ts', import.meta.url), {
        type: 'module',
      });

      w.onmessage = (event: MessageEvent<WorkerResponseEnvelope>) => {
        const msg = event.data;
        if (!this.active || this.active.requestId !== msg.requestId) return;

        const req = this.active;
        this.active = null;
        window.clearTimeout(req.timer);

        if (msg.ok) {
          req.resolve(msg.data);
        } else {
          req.reject(new Error(msg.error));
        }
      };

      w.onmessageerror = () => {
        this.recoverFromCrash('Gagal membaca pesan dari Simulation Worker.');
      };

      w.onerror = (err) => {
        this.recoverFromCrash(`Simulation Worker error: ${err.message || 'unknown'}`);
      };

      this.worker = w;
    } catch (err) {
      this.worker = null;
      console.error('[SimWorkerBridge] Failed to spawn worker:', err);
    }
  }

  private recoverFromCrash(reason: string): void {
    if (this.active) {
      const req = this.active;
      this.active = null;
      window.clearTimeout(req.timer);
      req.reject(new Error(reason));
    }
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
    }
    this.needsRehydrate = Boolean(this.lastKnownSaveId);
    this.spawnWorker();
  }

  private dispatchDirect<K extends WorkerCommand['type']>(
    command: Extract<WorkerCommand, { type: K }>
  ): Promise<WorkerPayloadMap[K]> {
    if (this.disposed) {
      return Promise.reject(new Error('SimWorkerBridge sudah dihentikan.'));
    }
    if (!this.worker) {
      this.spawnWorker();
    }
    if (!this.worker) {
      return Promise.reject(new Error('Simulation Worker tidak dapat dijalankan di browser ini.'));
    }

    const requestId = `req_${++this.seq}`;
    const envelope: WorkerRequestEnvelope = { requestId, command };

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (!this.active || this.active.requestId !== requestId) return;
        this.recoverFromCrash(
          `Timeout (${WORKER_TIMEOUT_MS / 1000}s) saat memproses ${command.type}. Worker telah di-restart.`
        );
      }, WORKER_TIMEOUT_MS);

      this.active = {
        requestId,
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      };

      try {
        this.worker!.postMessage(envelope);
      } catch (err) {
        // postMessage error (e.g. non-cloneable) should reject ONLY this request without killing healthy worker
        if (this.active?.requestId === requestId) {
          this.active = null;
          window.clearTimeout(timer);
        }
        reject(
          new Error(
            err instanceof Error ? `Gagal mengirim perintah: ${err.message}` : 'Gagal mengirim perintah.'
          )
        );
      }
    });
  }

  /**
   * Serializes commands on the bridge side so timeout ONLY starts when a command actually executes,
   * and auto-rehydrates the last active save if the worker was respawned after a crash.
   */
  private send<K extends WorkerCommand['type']>(
    command: Extract<WorkerCommand, { type: K }>
  ): Promise<WorkerPayloadMap[K]> {
    if (this.disposed) {
      return Promise.reject(new Error('SimWorkerBridge sudah dihentikan.'));
    }

    const task = this.queue.then(async () => {
      const skipRehydrateTypes: WorkerCommand['type'][] = [
        'NEW_GAME',
        'LOAD_SAVE',
        'IMPORT_SAVE',
        'LIST_SAVES',
        'DELETE_SAVE',
        'GET_ACCOUNT_DLC',
      ];
      if (
        this.needsRehydrate &&
        this.lastKnownSaveId &&
        !skipRehydrateTypes.includes(command.type)
      ) {
        try {
          await this.dispatchDirect({
            type: 'LOAD_SAVE',
            payload: { saveId: this.lastKnownSaveId },
          });
          this.needsRehydrate = false;
        } catch (err) {
          throw new Error(
            `Gagal memulihkan sesi save setelah Worker restart: ${
              err instanceof Error ? err.message : 'unknown error'
            }`
          );
        }
      }

      const result = await this.dispatchDirect(command);

      // Track active saveId for post-crash rehydration
      if (command.type === 'NEW_GAME' || command.type === 'LOAD_SAVE') {
        const st = result as WorldState | null;
        if (st?.saveMeta?.saveId) {
          this.lastKnownSaveId = st.saveMeta.saveId;
          this.needsRehydrate = false;
        }
      } else if (command.type === 'IMPORT_SAVE') {
        const imp = result as { importedState: WorldState };
        if (imp?.importedState?.saveMeta?.saveId) {
          this.lastKnownSaveId = imp.importedState.saveMeta.saveId;
          this.needsRehydrate = false;
        }
      } else if (command.type === 'DELETE_SAVE' && (command as { payload: { saveId: string } }).payload.saveId === this.lastKnownSaveId) {
        this.lastKnownSaveId = null;
        this.needsRehydrate = false;
      }

      return result;
    });

    // Keep queue alive regardless of rejection
    this.queue = task.then(
      () => undefined,
      () => undefined
    );

    return task;
  }

  public listSaves() { return this.send({ type: 'LIST_SAVES' }); }
  public newGame(options: NewGameOptions) { return this.send({ type: 'NEW_GAME', payload: options }); }
  public loadSave(saveId: string) { return this.send({ type: 'LOAD_SAVE', payload: { saveId } }); }
  public deleteSave(saveId: string) { return this.send({ type: 'DELETE_SAVE', payload: { saveId } }); }
  public exportSave(saveId: string) { return this.send({ type: 'EXPORT_SAVE', payload: { saveId } }); }
  public importSave(jsonString: string, loadImmediately = true) {
    return this.send({ type: 'IMPORT_SAVE', payload: { jsonString, loadImmediately } });
  }
  public getState() { return this.send({ type: 'GET_STATE' }); }
  public advanceWeek() { return this.send({ type: 'ADVANCE_WEEK' }); }
  public resolveEvent(choiceId: string) { return this.send({ type: 'RESOLVE_EVENT', payload: { choiceId } }); }
  public hireStaff(staffId: StaffId, assignDivision: DivisionId | null) {
    return this.send({ type: 'HIRE_STAFF', payload: { staffId, assignDivision } });
  }
  public fireStaff(staffId: StaffId) {
    return this.send({ type: 'FIRE_STAFF', payload: { staffId } });
  }
  public abandonMatch() {
    return this.send({ type: 'ABANDON_MATCH' });
  }
  public updateDelegation(divisionId: DivisionId, patch: Partial<DivisionDelegationConfig>) {
    return this.send({ type: 'UPDATE_DELEGATION', payload: { divisionId, patch } });
  }
  public signPlayer(playerId: PlayerId) { return this.send({ type: 'SIGN_PLAYER', payload: { playerId } }); }
  public releasePlayer(playerId: PlayerId) { return this.send({ type: 'RELEASE_PLAYER', payload: { playerId } }); }
  public renewContract(playerId: PlayerId) { return this.send({ type: 'RENEW_CONTRACT', payload: { playerId } }); }
  public signSponsor(templateId: string) { return this.send({ type: 'SIGN_SPONSOR', payload: { templateId } }); }
  public expandDivision(divisionId: DivisionId) { return this.send({ type: 'EXPAND_DIVISION', payload: { divisionId } }); }
  public upgradeFacility(facility: FacilityKey) { return this.send({ type: 'UPGRADE_FACILITY', payload: { facility } }); }
  public runManualTraining(divisionId: DivisionId, focus: ManualTrainingFocus) {
    return this.send({ type: 'MANUAL_TRAINING', payload: { divisionId, focus } });
  }
  public performPlayerAction(action: PlayerWeeklyActionType) {
    return this.send({ type: 'PLAYER_WEEKLY_ACTION', payload: { action } });
  }
  public playerTransferOrg(targetOrgId: OrgId) {
    return this.send({ type: 'PLAYER_TRANSFER_ORG', payload: { targetOrgId } });
  }
  public retireToManager(options: RetireToManagerOptions) {
    return this.send({ type: 'RETIRE_TO_MANAGER', payload: options });
  }
  public startMatch(divisionId: DivisionId, awayOrgId: OrgId, homeTactic?: MatchTacticId, draft?: MatchDraftState) {
    return this.send({ type: 'START_MATCH', payload: { divisionId, awayOrgId, homeTactic, draft } });
  }
  public advanceMatchPhase(overrideHomeTactic?: MatchTacticId, liveModifiers?: MatchLiveModifiers) {
    return this.send({ type: 'ADVANCE_MATCH_PHASE', payload: { overrideHomeTactic, liveModifiers } });
  }
  public acceptJobOffer(offerId: string) { return this.send({ type: 'ACCEPT_JOB_OFFER', payload: { offerId } }); }
  public pullGacha(banner: GachaBannerId, count: 1 | 10) {
    return this.send({ type: 'GACHA_PULL', payload: { banner, count } });
  }
  public toggleEquipTrainer(trainerId: string) {
    return this.send({ type: 'TOGGLE_EQUIP_TRAINER', payload: { trainerId } });
  }
  public unlockDlcPack(packId: DlcPackId) {
    return this.send({ type: 'UNLOCK_DLC_PACK', payload: { packId } });
  }
  public setStadiumTheme(themeId: StadiumThemeId) {
    return this.send({ type: 'SET_STADIUM_THEME', payload: { themeId } });
  }
  public sandboxEdit(payload: SandboxEditPayload) {
    return this.send({ type: 'SANDBOX_EDIT', payload });
  }
  public getAccountDlc() {
    return this.send({ type: 'GET_ACCOUNT_DLC' });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.active) {
      window.clearTimeout(this.active.timer);
      this.active.reject(new Error('SimWorkerBridge disposed.'));
      this.active = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

export const simBridge = new SimWorkerBridge();
