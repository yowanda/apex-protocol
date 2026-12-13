import { DivisionId, GameMode, OrgId, ProgressionTier } from './core';

export type PlayoffFinish = 'CHAMPION' | 'RUNNER_UP' | 'SEMIFINALIST' | 'GROUP_STAGE';

export interface TrophyRecord {
  id: string;
  season: number;
  division: DivisionId;
  tier: ProgressionTier;
  leagueName: string;
  orgId: OrgId;
  orgName: string;
  mode: GameMode;
  prizeMoney: number;
}

export interface SeasonDivisionSnapshot {
  division: DivisionId;
  tier: ProgressionTier;
  leagueName: string;
  rank: number;
  totalTeams: number;
  wins: number;
  losses: number;
  points: number;
  playoffFinish: PlayoffFinish;
}

export interface SeasonHistoryEntry {
  season: number;
  mode: GameMode;
  orgId: OrgId;
  orgName: string;
  tierAtEnd: ProgressionTier;
  divisionSnapshots: SeasonDivisionSnapshot[];
  totalPrizeMoney: number;
  notableEvents: string[];
}

export interface CareerMilestone {
  id: string;
  title: string;
  description: string;
  category: 'TROPHY' | 'TIER' | 'DYNASTY' | 'CAREER';
  unlockedAtSeason: number;
  unlockedAtWeek: number;
}

export interface CareerHistoryState {
  trophies: TrophyRecord[];
  seasons: SeasonHistoryEntry[];
  milestones: CareerMilestone[];
  totalWins: number;
  totalLosses: number;
  totalPrizeEarned: number;
}
