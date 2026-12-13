import { MatchLiveModifiers, MatchOutcomeSummary, MatchSessionState } from '../core/matchEngine';
import { NewGameOptions } from '../core/newGameFactory';
import { FacilityKey, ManualTrainingFocus } from '../core/orgOperations';
import { WeeklyTickResult } from '../core/timeEngine';
import { SandboxEditPayload } from '../core/gachaDlcEngine';
import { MatchDraftState } from '../data/heroPools';
import { DlcPackId, GachaAndDlcState, GachaBannerId, GachaPullResultItem, StadiumThemeId } from '../types/gachaDlc';
import { DivisionId, OrgId, PlayerId, StaffId } from '../types/core';
import { MatchTacticId, PhaseEvaluationResult } from '../types/division';
import { PlayerWeeklyActionType, RetireToManagerOptions } from '../types/playerCareer';
import { DivisionDelegationConfig } from '../types/staff';
import { SaveMetadata, WorldState } from '../types/worldState';

export type WorkerCommand =
  | { type: 'LIST_SAVES' }
  | { type: 'NEW_GAME'; payload: NewGameOptions }
  | { type: 'LOAD_SAVE'; payload: { saveId: string } }
  | { type: 'DELETE_SAVE'; payload: { saveId: string } }
  | { type: 'EXPORT_SAVE'; payload: { saveId: string } }
  | { type: 'IMPORT_SAVE'; payload: { jsonString: string; loadImmediately?: boolean } }
  | { type: 'GET_STATE' }
  | { type: 'ADVANCE_WEEK' }
  | { type: 'RESOLVE_EVENT'; payload: { choiceId: string } }
  | { type: 'HIRE_STAFF'; payload: { staffId: StaffId; assignDivision: DivisionId | null } }
  | { type: 'FIRE_STAFF'; payload: { staffId: StaffId } }
  | { type: 'ABANDON_MATCH' }
  | {
      type: 'UPDATE_DELEGATION';
      payload: { divisionId: DivisionId; patch: Partial<DivisionDelegationConfig> };
    }
  | { type: 'SIGN_PLAYER'; payload: { playerId: PlayerId } }
  | { type: 'RELEASE_PLAYER'; payload: { playerId: PlayerId } }
  | { type: 'RENEW_CONTRACT'; payload: { playerId: PlayerId } }
  | { type: 'SIGN_SPONSOR'; payload: { templateId: string } }
  | { type: 'EXPAND_DIVISION'; payload: { divisionId: DivisionId } }
  | { type: 'UPGRADE_FACILITY'; payload: { facility: FacilityKey } }
  | { type: 'MANUAL_TRAINING'; payload: { divisionId: DivisionId; focus: ManualTrainingFocus } }
  | { type: 'PLAYER_WEEKLY_ACTION'; payload: { action: PlayerWeeklyActionType } }
  | { type: 'PLAYER_TRANSFER_ORG'; payload: { targetOrgId: OrgId } }
  | { type: 'RETIRE_TO_MANAGER'; payload: RetireToManagerOptions }
  | {
      type: 'START_MATCH';
      payload: { divisionId: DivisionId; awayOrgId: OrgId; homeTactic?: MatchTacticId; draft?: MatchDraftState };
    }
  | { type: 'ADVANCE_MATCH_PHASE'; payload: { overrideHomeTactic?: MatchTacticId; liveModifiers?: MatchLiveModifiers } }
  | { type: 'ACCEPT_JOB_OFFER'; payload: { offerId: string } }
  | { type: 'GACHA_PULL'; payload: { banner: GachaBannerId; count: 1 | 10 } }
  | { type: 'TOGGLE_EQUIP_TRAINER'; payload: { trainerId: string } }
  | { type: 'UNLOCK_DLC_PACK'; payload: { packId: DlcPackId } }
  | { type: 'SET_STADIUM_THEME'; payload: { themeId: StadiumThemeId } }
  | { type: 'SANDBOX_EDIT'; payload: SandboxEditPayload }
  | { type: 'GET_ACCOUNT_DLC' };

export interface WorkerRequestEnvelope {
  requestId: string;
  command: WorkerCommand;
}

export type WorkerPayloadMap = {
  LIST_SAVES: SaveMetadata[];
  NEW_GAME: WorldState;
  LOAD_SAVE: WorldState | null;
  DELETE_SAVE: SaveMetadata[];
  EXPORT_SAVE: { fileName: string; json: string };
  IMPORT_SAVE: { importedState: WorldState; saves: SaveMetadata[] };
  GET_STATE: WorldState | null;
  ADVANCE_WEEK: { state: WorldState; tick: WeeklyTickResult };
  RESOLVE_EVENT: WorldState;
  HIRE_STAFF: WorldState;
  FIRE_STAFF: WorldState;
  ABANDON_MATCH: { cleared: boolean };
  UPDATE_DELEGATION: WorldState;
  SIGN_PLAYER: WorldState;
  RELEASE_PLAYER: WorldState;
  RENEW_CONTRACT: WorldState;
  SIGN_SPONSOR: WorldState;
  EXPAND_DIVISION: WorldState;
  UPGRADE_FACILITY: WorldState;
  MANUAL_TRAINING: { state: WorldState; summary: string };
  PLAYER_WEEKLY_ACTION: { state: WorldState; summary: string };
  PLAYER_TRANSFER_ORG: WorldState;
  RETIRE_TO_MANAGER: WorldState;
  START_MATCH: MatchSessionState;
  ADVANCE_MATCH_PHASE: {
    session: MatchSessionState;
    phaseResult: PhaseEvaluationResult | null;
    outcome: MatchOutcomeSummary | null;
    state: WorldState;
  };
  ACCEPT_JOB_OFFER: { accepted: boolean; state: WorldState };
  GACHA_PULL: { state: WorldState; results: GachaPullResultItem[] };
  TOGGLE_EQUIP_TRAINER: WorldState;
  UNLOCK_DLC_PACK: { state: WorldState; message: string };
  SET_STADIUM_THEME: WorldState;
  SANDBOX_EDIT: { state: WorldState; message: string };
  GET_ACCOUNT_DLC: GachaAndDlcState;
};

export type WorkerResponseEnvelope =
  | { requestId: string; ok: true; data: unknown }
  | { requestId: string; ok: false; error: string };
