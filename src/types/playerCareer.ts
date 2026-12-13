import { DivisionId } from './core';

export type PlayerWeeklyActionType =
  | 'TRAIN_MECHANICS'
  | 'REVIEW_VOD'
  | 'STREAMING'
  | 'REST';

export interface PlayerActionLogEntry {
  week: number;
  action: PlayerWeeklyActionType;
  summary: string;
}

export interface PlayerCareerState {
  maxWeeklyEnergy: number;
  remainingEnergy: number;
  personalWealth: number;
  weeklyActionLogs: PlayerActionLogEntry[];
  retiredFromPlayerId: string | null;
  lastTransferAbsWeek?: number;
}

export interface RetireToManagerOptions {
  path: 'FOUND_NEW_ORG' | 'TAKEOVER_CURRENT_ORG';
  newOrgName?: string;
  newOrgCode?: string;
  startingDivision?: DivisionId;
}
