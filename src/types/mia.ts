import { DivisionId, EventId, OrgId, PlayerId } from './core';
import { MatchTacticId } from './division';

export type MiaMood = 'CRISIS' | 'WARNING' | 'STRATEGIC' | 'ANALYTICAL' | 'CONFIDENT';
export type MiaAdviceCategory = 'ROSTER' | 'FINANCE' | 'TACTICS' | 'CAREER' | 'STAFF';

export interface MiaAdviceItem {
  id: string;
  utilityScore: number; // 0.0 - 1.0
  mood: MiaMood;
  category: MiaAdviceCategory;
  title: string;
  message: string;
  suggestedActionRoute?: string;
}

export interface PlayerBehaviorProfile {
  riskAppetite: number;       // 0.0 - 1.0
  commercialFocus: number;    // 0.0 - 1.0
  discipline: number;         // 0.0 - 1.0
  delegationTrust: number;    // 0.0 - 1.0
  preferredStyleByDiv: Partial<Record<DivisionId, MatchTacticId>>;
  burnoutIncidents: number;
  recentWinRateByDiv: Partial<Record<DivisionId, number>>;
}

export type MiaDirectiveType =
  | 'COUNTER_META'
  | 'SPAWN_NEMESIS'
  | 'DYNAMIC_MILESTONE'
  | 'BUDGET_PRESSURE';

export interface MiaDirective {
  id: string;
  type: MiaDirectiveType;
  targetDivision?: DivisionId;
  reason: string;
  status: 'ARMED' | 'EXECUTED' | 'CANCELLED';
  triggerSeason: number;
  triggerWeek: number;
}

export type FairDifficultyTier = 'BALANCED' | 'COMPETITIVE' | 'CHALLENGING' | 'APEX_ELITE';

export interface MiaFairDifficultyState {
  leagueParityIndex: number; // 0.90 .. 1.25 (drives fair AI club development, NEVER hidden match cheats)
  tierLabel: FairDifficultyTier;
  lastAuditSummary: string;
}

export interface ActiveNarrativeFlag {
  flag: string;
  expiresAtSeason: number;
  expiresAtWeek: number;
}

export interface MiaState {
  playerProfile: PlayerBehaviorProfile;
  tensionScore: number; // 0 - 100
  weeksSinceLastEvent: number;
  activeDirectives: MiaDirective[];
  currentBriefing: MiaAdviceItem[];
  nemesisOrgs: OrgId[];
  nemesisPlayers: PlayerId[];
  eventCooldowns: Record<EventId, number>;
  completedUniqueEvents: EventId[];
  activeFlags: ActiveNarrativeFlag[];
  fairDifficulty?: MiaFairDifficultyState;
}
