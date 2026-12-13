import { BoardConfidenceState } from './board';
import {
  DivisionId,
  GameDate,
  GameMode,
  LeagueId,
  OrgId,
  PlayerId,
  ProgressionTier,
  StaffId,
} from './core';
import { DivisionMetaState, LeagueEntity, PlayerEntity } from './division';
import { HydratedEventInstance } from './event';
import { GachaAndDlcState } from './gachaDlc';
import { CareerHistoryState } from './history';
import { MiaState } from './mia';
import { PlayerCareerState } from './playerCareer';
import { DelegationReport, DivisionDelegationConfig, StaffEntity } from './staff';

export const CURRENT_SCHEMA_VERSION = 2;

export interface SaveMetadata {
  saveId: string;
  saveName: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PrngState {
  seed: number;
  state: number;
  callCount: number;
}

export interface SponsorContract {
  id: string;
  name: string;
  weeklyPayout: number;
  weeksRemaining: number;
  minReputationRequired: number;
}

export interface OrgFacilities {
  gamingHouseLevel: number;
  analystLabLevel: number;
  psychologistLevel: number;
  mediaStudioLevel: number;
}

export interface OrganizationEntity {
  id: OrgId;
  name: string;
  shortCode: string;
  tier: ProgressionTier;
  budget: number;
  brandReputation: number;
  activeDivisions: DivisionId[];
  rosters: Partial<Record<DivisionId, PlayerId[]>>;
  staffIds: StaffId[];
  delegation: Partial<Record<DivisionId, DivisionDelegationConfig>>;
  facilities: OrgFacilities;
  sponsors: SponsorContract[];
  rivalRelations: Record<OrgId, number>;
  lastManualTrainingAbsWeek?: Partial<Record<DivisionId, number>>;
}

export interface WorldState {
  schemaVersion: number;
  saveMeta: SaveMetadata;
  prng: PrngState;
  date: GameDate;
  activeMode: GameMode;
  controlledPlayerId: PlayerId | null;
  controlledOrgId: OrgId | null;
  organizations: Record<OrgId, OrganizationEntity>;
  players: Record<PlayerId, PlayerEntity>;
  staff: Record<StaffId, StaffEntity>;
  leagues: Record<LeagueId, LeagueEntity>;
  divisionMeta: Record<DivisionId, DivisionMetaState>;
  board: BoardConfidenceState;
  playerCareer: PlayerCareerState;
  careerHistory: CareerHistoryState;
  mia: MiaState;
  pendingEvent: HydratedEventInstance | null;
  weeklyDelegationLogs: DelegationReport[];
  gachaDlc?: GachaAndDlcState;
}
