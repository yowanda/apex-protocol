import { DivisionId, OrgId, PlayerId, StaffId } from './core';

export type StaffRole = 'ASSISTANT_MANAGER';
export type StaffTrait =
  | 'CALM_UNDER_PRESSURE'
  | 'DISCIPLINARIAN'
  | 'MEDIA_SAVVY'
  | 'YOUTH_DEVELOPER'
  | 'BUDGET_HAWK';

export interface StaffStats {
  administration: number;     // 1-20
  manManagement: number;      // 1-20
  tacticalExecution: number;  // 1-20
}

export interface StaffEntity {
  id: StaffId;
  name: string;
  age: number;
  role: StaffRole;
  orgId: OrgId | null;
  assignedDivision: DivisionId | null;
  specialty: DivisionId | 'GENERALIST';
  weeklySalary: number;
  contractWeeksLeft: number;
  stats: StaffStats;
  traits: StaffTrait[];
  formerPlayerId?: PlayerId;
}

export type DelegationTaskKey =
  | 'trainingSchedule'
  | 'scrimBooking'
  | 'mediaResponses'
  | 'minorContracts'
  | 'matchControl';

export interface DivisionDelegationConfig {
  trainingSchedule: 'PLAYER' | StaffId;
  scrimBooking: 'PLAYER' | StaffId;
  mediaResponses: 'PLAYER' | StaffId;
  minorContracts: 'PLAYER' | StaffId;
  matchControl: 'PLAYER' | StaffId;
}

export interface DelegationReport {
  staffId: StaffId;
  staffName: string;
  division: DivisionId;
  task: DelegationTaskKey;
  summary: string;
}
