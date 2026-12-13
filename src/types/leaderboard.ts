import { DivisionId, GameMode, ProgressionTier } from './core';

export type LeaderboardSortKey = 'rating' | 'trophies' | 'winRate' | 'prize';
export type LeaderboardModeFilter = 'ALL' | GameMode;

export interface LeaderboardEntry {
  entryId: string;
  playerHandle: string;
  orgName: string;
  orgShortCode: string;
  mode: GameMode;
  primaryDivision: DivisionId;
  tier: ProgressionTier;
  season: number;
  week: number;
  trophies: number;
  totalWins: number;
  totalLosses: number;
  winRate: number; // 0..100
  totalPrizeEarned: number;
  topStarName: string;
  topStarOvr: number;
  apexRating: number;
  updatedAtIso: string;
  isLocalOnly?: boolean;
}

export interface LeaderboardSubmitPayload {
  entryId: string;
  playerHandle: string;
  orgName: string;
  orgShortCode: string;
  mode: GameMode;
  primaryDivision: DivisionId;
  tier: ProgressionTier;
  season: number;
  week: number;
  trophies: number;
  totalWins: number;
  totalLosses: number;
  totalPrizeEarned: number;
  topStarName: string;
  topStarOvr: number;
}

export interface LeaderboardFetchResult {
  source: 'ONLINE' | 'OFFLINE_LOCAL';
  serverUrl: string;
  entries: LeaderboardEntry[];
  totalPlayers: number;
  error?: string;
}
