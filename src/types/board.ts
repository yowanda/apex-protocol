import { OrgId, ProgressionTier } from './core';

export interface BoardUltimatum {
  id: string;
  reason: string;
  matchesRemaining: number;
  weeksRemaining?: number;
  winsRequired: number;
  winsAchieved: number;
  issuedAtSeason: number;
  issuedAtWeek: number;
}

export interface ManagerJobOffer {
  offerId: string;
  orgId: OrgId;
  orgName: string;
  tier: ProgressionTier;
  weeklySalary: number;
  startingBudget: number;
  expectedWinRate: number;
  reason: string;
}

export interface BoardConfidenceState {
  ceoTrust: number;
  managerReputation: number;
  gracePeriodUntilAbsWeek: number;
  targetWinRate: number;
  bankruptcyStreakWeeks: number;
  activeUltimatum: BoardUltimatum | null;
  isUnemployed: boolean;
  availableJobOffers: ManagerJobOffer[];
  careerSackCount: number;
}
