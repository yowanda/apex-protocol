import { DivisionId, LeagueId, OrgId, PlayerId, ProgressionTier } from './core';

export type MatchTacticId = string;

export interface PlayerStats {
  mechanics: number;
  macro: number;
  composure: number;
  synergy: number;
  consistency: number;
}

export interface PlayerEntity {
  id: PlayerId;
  name: string;
  nationality?: string;
  age: number;
  peakAgeRange: [number, number];
  division: DivisionId;
  role: string;
  orgId: OrgId | null;
  weeklySalary: number;
  contractWeeksLeft: number;
  stats: PlayerStats;
  potential: number;
  xp?: number; // 0 - 100 progress toward next potential-driven attribute upgrade
  careerMatches?: number;
  lastStatGains?: Partial<PlayerStats>;
  stamina: number;
  morale: number;
  reputation: number;
  isRetired: boolean;
  traits: string[];
}

export interface DivisionMetaState {
  divisionId: DivisionId;
  activePatch: string;
  metaModifiers: Record<MatchTacticId, number>;
  activeLeagues: LeagueId[];
  lastPatchSeason: number;
}

export type FixtureStage = 'REGULAR' | 'PLAYOFF_SEMI' | 'PLAYOFF_FINAL';

export interface LeagueFixture {
  fixtureId: string;
  leagueId: LeagueId;
  division: DivisionId;
  season: number;
  week: number;
  stage?: FixtureStage;
  homeOrgId: OrgId;
  awayOrgId: OrgId;
  status: 'SCHEDULED' | 'COMPLETED';
  homeScore?: number;
  awayScore?: number;
  winnerOrgId?: OrgId;
}

export interface LeagueEntity {
  id: LeagueId;
  name: string;
  division: DivisionId;
  tier: ProgressionTier;
  participatingOrgs: OrgId[];
  standings: Record<OrgId, { wins: number; losses: number; points: number }>;
  schedule: LeagueFixture[];
  championOrgId?: OrgId;
}

export interface PhaseEvaluationResult {
  phaseName: string;
  homePower: number;
  awayPower: number;
  homeScoreDelta: number;
  awayScoreDelta: number;
  momentumDelta: number;
  commentary: string;
  miaHint: string;
}

export interface DivisionModule {
  id: DivisionId;
  displayName: string;
  rosterSize: number;
  roles: readonly string[];
  tactics: readonly MatchTacticId[];
  phases: readonly string[];
  evaluatePhase: (params: {
    phaseIndex: number;
    homeRoster: readonly PlayerEntity[];
    awayRoster: readonly PlayerEntity[];
    homeTactic: MatchTacticId;
    awayTactic: MatchTacticId;
    meta: DivisionMetaState;
    momentum: number;
    rollNoise: () => number;
  }) => PhaseEvaluationResult;
}
