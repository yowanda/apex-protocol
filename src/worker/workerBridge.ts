import { MatchLiveModifiers } from '../core/matchEngine';
import { NewGameOptions } from '../core/newGameFactory';
import { FacilityKey, ManualTrainingFocus } from '../core/orgOperations';
import { MatchDraftState } from '../data/heroPools';
import { DivisionId, OrgId, PlayerId, StaffId } from '../types/core';
import { MatchTacticId } from '../types/division';
import { PlayerWeeklyActionType, RetireToManagerOptions } from '../types/playerCareer';
import { DivisionDelegationConfig } from '../types/staff';
import {
  WorkerCommand,
  WorkerPayloadMap,
  WorkerRequestEnvelope,
  WorkerResponseEnvelope,
} from './protocol';

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

export class SimWorkerBridge {
  private worker: Worker;
  private pending = new Map<string, PendingRequest>();
  private seq = 0;

  constructor() {
    this.worker = new Worker(new URL('./sim.worker.ts', import.meta.url), {
      type: 'module',
    });

    this.worker.onmessage = (event: MessageEvent<WorkerResponseEnvelope>) => {
      const msg = event.data;
      const entry = this.pending.get(msg.requestId);
      if (!entry) return;

      this.pending.delete(msg.requestId);
      if (msg.ok) {
        entry.resolve(msg.data);
      } else {
        entry.reject(new Error(msg.error));
      }
    };

    this.worker.onerror = (err) => {
      for (const entry of this.pending.values()) {
        entry.reject(new Error(`Worker crash: ${err.message}`));
      }
      this.pending.clear();
    };
  }

  private send<K extends WorkerCommand['type']>(
    command: Extract<WorkerCommand, { type: K }>
  ): Promise<WorkerPayloadMap[K]> {
    const requestId = `req_${++this.seq}`;
    const envelope: WorkerRequestEnvelope = { requestId, command };

    return new Promise((resolve, reject) => {
      this.pending.set(requestId, {
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      this.worker.postMessage(envelope);
    });
  }

  public listSaves() {
    return this.send({ type: 'LIST_SAVES' });
  }
  public newGame(options: NewGameOptions) {
    return this.send({ type: 'NEW_GAME', payload: options });
  }
  public loadSave(saveId: string) {
    return this.send({ type: 'LOAD_SAVE', payload: { saveId } });
  }
  public deleteSave(saveId: string) {
    return this.send({ type: 'DELETE_SAVE', payload: { saveId } });
  }
  public exportSave(saveId: string) {
    return this.send({ type: 'EXPORT_SAVE', payload: { saveId } });
  }
  public importSave(jsonString: string, loadImmediately = true) {
    return this.send({ type: 'IMPORT_SAVE', payload: { jsonString, loadImmediately } });
  }
  public getState() {
    return this.send({ type: 'GET_STATE' });
  }
  public advanceWeek() {
    return this.send({ type: 'ADVANCE_WEEK' });
  }
  public resolveEvent(choiceId: string) {
    return this.send({ type: 'RESOLVE_EVENT', payload: { choiceId } });
  }
  public hireStaff(staffId: StaffId, assignDivision: DivisionId | null) {
    return this.send({ type: 'HIRE_STAFF', payload: { staffId, assignDivision } });
  }
  public updateDelegation(divisionId: DivisionId, patch: Partial<DivisionDelegationConfig>) {
    return this.send({ type: 'UPDATE_DELEGATION', payload: { divisionId, patch } });
  }
  public signPlayer(playerId: PlayerId) {
    return this.send({ type: 'SIGN_PLAYER', payload: { playerId } });
  }
  public releasePlayer(playerId: PlayerId) {
    return this.send({ type: 'RELEASE_PLAYER', payload: { playerId } });
  }
  public renewContract(playerId: PlayerId) {
    return this.send({ type: 'RENEW_CONTRACT', payload: { playerId } });
  }
  public signSponsor(templateId: string) {
    return this.send({ type: 'SIGN_SPONSOR', payload: { templateId } });
  }
  public expandDivision(divisionId: DivisionId) {
    return this.send({ type: 'EXPAND_DIVISION', payload: { divisionId } });
  }
  public upgradeFacility(facility: FacilityKey) {
    return this.send({ type: 'UPGRADE_FACILITY', payload: { facility } });
  }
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
  public acceptJobOffer(offerId: string) {
    return this.send({ type: 'ACCEPT_JOB_OFFER', payload: { offerId } });
  }
  public dispose(): void {
    this.worker.terminate();
    this.pending.clear();
  }
}

export const simBridge = new SimWorkerBridge();
