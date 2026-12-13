export type DivisionId = 'moba' | 'fps' | 'battle_royale';
export type GameMode = 'PLAYER_CAREER' | 'MANAGER_CAREER';
export type ProgressionTier = 1 | 2 | 3 | 4; // 3=Amateur, 2=Regional, 1=Global, 4=Legacy
export type CalendarPhase = 'REGULAR' | 'PLAYOFFS' | 'OFF_SEASON';

export type OrgId = string;
export type PlayerId = string;
export type StaffId = string;
export type LeagueId = string;
export type EventId = string;

export interface GameDate {
  season: number;
  week: number;
  phase: CalendarPhase;
}
