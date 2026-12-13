// APEX PROTOCOL: Esports Dynasty — kontrak tipe (dari rancangan Gemini, disatukan)
export type EntityId = string;
export type PlayerId = string;
export type OrgId = string;
export type StaffId = string;
export type LeagueId = string;
export type EventId = string;

export type GameMode = 'PLAYER_CAREER' | 'MANAGER_CAREER';
export type DivisionId = 'moba' | 'fps' | 'battle_royale';
export type ProgressionTier = 1 | 2 | 3 | 4; // 3 Amateur, 2 Regional, 1 Global, 4 Legacy

export interface GameDate {
  season: number;
  week: number; // 1-10 Regular, 11-12 Playoffs, 13-14 Off-season
  phase: 'REGULAR' | 'PLAYOFFS' | 'OFF_SEASON';
}

export interface PrngState { worldSeed: number; callCount: number; }

export type MatchTacticId = string;

export interface PlayerCoreStats {
  mechanics: number; macro: number; composure: number; synergy: number; consistency: number;
}

export interface PlayerEntity {
  id: PlayerId; name: string; age: number; peakAgeRange: [number, number];
  division: DivisionId; role: string; orgId: OrgId | null;
  weeklySalary: number; contractWeeksLeft: number;
  stats: PlayerCoreStats; potential: number;
  stamina: number; morale: number; reputation: number;
  isRetired: boolean; traits: string[];
}

export interface DivisionMetaState {
  divisionId: DivisionId; activePatch: string;
  metaModifiers: Record<MatchTacticId, number>;
  activeLeagues: LeagueId[]; lastPatchSeason: number;
}

export interface MatchPhaseContext {
  phaseIndex: number; phaseName: string;
  homeScore: number; awayScore: number; momentum: number;
  activeTactics: { home: MatchTacticId; away: MatchTacticId };
}

export interface PhaseEvaluationResult {
  scoreDeltaHome: number; scoreDeltaAway: number; momentumDelta: number;
  commentaryLog: string; miaTacticalHint?: string;
}

export interface DivisionModule {
  id: DivisionId; displayName: string; rosterSize: number;
  roles: readonly string[]; phases: readonly string[]; tactics: readonly MatchTacticId[];
  attributeWeights: Record<keyof PlayerCoreStats, number>;
  evaluatePhase: (ctx: MatchPhaseContext, homeRoster: PlayerEntity[], awayRoster: PlayerEntity[],
    meta: DivisionMetaState, rngValue: number) => PhaseEvaluationResult;
}

export interface Fixture {
  id: string; week: number; homeOrgId: OrgId; awayOrgId: OrgId;
  played: boolean; homeScore: number; awayScore: number; winnerOrgId: OrgId | null;
  stage: 'REGULAR' | 'SEMIFINAL' | 'FINAL';
}

export interface StandingRow { wins: number; losses: number; points: number; }

export interface LeagueEntity {
  id: LeagueId; name: string; division: DivisionId; tier: ProgressionTier;
  participatingOrgs: OrgId[];
  standings: Record<OrgId, StandingRow>;
  fixtures: Fixture[];
  championOrgId: OrgId | null;
}

export type StaffRole = 'ASSISTANT_MANAGER' | 'HEAD_COACH' | 'SPORTS_PSYCHOLOGIST';
export type StaffTrait = 'CALM_UNDER_PRESSURE' | 'DISCIPLINARIAN' | 'MEDIA_SAVVY' | 'YOUTH_DEVELOPER' | 'BUDGET_HAWK';

export interface StaffStats { administration: number; manManagement: number; tacticalExecution: number; }

export interface StaffEntity {
  id: StaffId; name: string; age: number; role: StaffRole;
  orgId: OrgId | null; assignedDivision: DivisionId | null;
  specialty: DivisionId | 'GENERALIST';
  weeklySalary: number; contractWeeksLeft: number;
  stats: StaffStats; traits: StaffTrait[]; formerPlayerId?: PlayerId;
}

export type DelegationAssignee = 'PLAYER' | StaffId;

export interface DivisionDelegationConfig {
  trainingSchedule: DelegationAssignee; scrimBooking: DelegationAssignee;
  mediaResponses: DelegationAssignee; minorContracts: DelegationAssignee;
  matchControl: DelegationAssignee;
}

export interface DelegationReport {
  week: number; staffId: StaffId; division: DivisionId;
  task: keyof DivisionDelegationConfig; summary: string;
  impact: { moraleDelta?: number; staminaDelta?: number; budgetDelta?: number };
}

export type MiaMood = 'ANALYTICAL' | 'WARNING' | 'STRATEGIC' | 'CRISIS' | 'CONFIDENT';
export type DirectiveType = 'COUNTER_META' | 'SPAWN_NEMESIS' | 'DYNAMIC_MILESTONE' | 'BUDGET_PRESSURE';

export interface PlayerBehaviorProfile {
  riskAppetite: number; commercialFocus: number; discipline: number; delegationTrust: number;
  preferredStyleByDiv: Partial<Record<DivisionId, MatchTacticId>>;
  burnoutIncidents: number;
  recentWinRateByDiv: Partial<Record<DivisionId, number>>;
}

export interface MiaDirective {
  id: string; type: DirectiveType; targetDivision?: DivisionId; reason: string;
  triggerSeason: number; triggerWeek: number; status: 'ARMED' | 'EXECUTED' | 'CANCELLED';
}

export interface MiaAdviceItem {
  id: string; utilityScore: number; mood: MiaMood;
  category: 'BURNOUT' | 'TACTICS' | 'FINANCE' | 'STAFF' | 'META' | 'CAREER';
  title: string; message: string; suggestedActionRoute?: string;
}

export interface ActiveEventFlag { flag: string; expiresAtWeek: number; expiresAtSeason: number; }

export interface MiaMemoryState {
  playerProfile: PlayerBehaviorProfile;
  tensionScore: number; weeksSinceLastEvent: number;
  activeDirectives: MiaDirective[]; currentBriefing: MiaAdviceItem[];
  nemesisOrgs: OrgId[]; nemesisPlayers: PlayerId[];
  eventCooldowns: Record<EventId, number>;
  completedUniqueEvents: EventId[]; activeFlags: ActiveEventFlag[];
  patchNotes: string[];
}

export type EventCategory = 'OPPORTUNITY' | 'FRICTION' | 'HEALTH_BURNOUT' | 'ECONOMY' | 'WILDCARD';
export type SlotResolverType =
  | 'RANDOM_STAR_PLAYER' | 'RANDOM_ROSTER_PLAYER' | 'RANDOM_RIVAL_ORG'
  | 'RANDOM_HIGHER_TIER_ORG' | 'ACTIVE_DIVISION' | 'CALC_BUDGET_15PCT' | 'CALC_SALARY_X2';

export interface EventConditions {
  minTier?: ProgressionTier; maxTier?: ProgressionTier;
  minDivisions?: number; minOrgReputation?: number;
  requiredFlags?: string[]; excludedFlags?: string[]; maxStaminaBelow?: number;
}

export interface DynamicWeightModifier {
  condition: 'BUDGET_LOW' | 'MORALE_LOW' | 'WIN_STREAK' | 'LOSS_STREAK' | 'HIGH_TENSION';
  multiplyWeight: number;
}

export interface EventChoiceEffect {
  budgetDelta?: number | string; reputationDelta?: number; moraleDelta?: number;
  staminaDelta?: number; rivalRelationDelta?: number; scrimEfficiencyDelta?: number;
}

export interface EventChoiceTemplate {
  id: string; label: string; description?: string;
  effects: EventChoiceEffect;
  profileShift?: Partial<Pick<PlayerBehaviorProfile, 'riskAppetite' | 'commercialFocus' | 'discipline'>>;
  spawnFlag?: { flagTemplate: string; durationWeeks: number };
}

export interface RandomEventTemplate {
  id: EventId; title: string; category: EventCategory; modes: GameMode[];
  isUnique?: boolean; cooldownWeeks: number; baseWeight: number;
  conditions: EventConditions; dynamicModifiers?: DynamicWeightModifier[];
  slots: Record<string, SlotResolverType>;
  textTemplate: Partial<Record<GameMode, string>>;
  choices: EventChoiceTemplate[];
}

export interface HydratedEventInstance {
  instanceId: string; templateId: EventId; category: EventCategory; title: string;
  resolvedText: string; resolvedSlots: Record<string, string | number>;
  choices: EventChoiceTemplate[]; triggeredAtSeason: number; triggeredAtWeek: number;
}

export const CURRENT_SCHEMA_VERSION = 1;

export interface OrgFacilities {
  gamingHouseLevel: number; analystLabLevel: number;
  psychologistLevel: number; mediaStudioLevel: number;
}

export interface SponsorContract {
  id: string; name: string; weeklyPayout: number;
  weeksRemaining: number; minReputationRequired: number;
}

export interface OrganizationEntity {
  id: OrgId; name: string; shortCode: string; tier: ProgressionTier;
  budget: number; brandReputation: number;
  activeDivisions: DivisionId[];
  rosters: Partial<Record<DivisionId, PlayerId[]>>;
  staffIds: StaffId[];
  delegation: Partial<Record<DivisionId, DivisionDelegationConfig>>;
  facilities: OrgFacilities; sponsors: SponsorContract[];
  rivalRelations: Record<OrgId, number>;
}

export interface SaveMetadata {
  saveId: string; saveName: string; createdAtIso: string; updatedAtIso: string;
}

// CEO / Board confidence
export interface BoardConfidenceState {
  ceoTrust: number; // 0-100
  graceWeeksLeft: number;
  ultimatum: { winsNeeded: number; matchesLeft: number; winsSoFar: number } | null;
  seasonWins: number; seasonMatches: number;
  fired: boolean;
}

export interface JobOffer {
  id: string; orgId: OrgId; orgName: string; tier: ProgressionTier;
  budget: number; message: string;
}

// Player Career
export interface PlayerCareerState {
  energySlots: number; // slot energi mingguan
  allocation: { mechanicsTraining: number; vodReview: number; streaming: number; rest: number };
  personalBrand: number; // 0-100
  weeklyIncome: number;
}

// Trophy room / history
export interface SeasonRecord {
  season: number; division: DivisionId; tier: ProgressionTier;
  championOrgId: OrgId | null; championName: string;
  ourPlacement: string; prizeMoney: number; promoted: boolean; relegated: boolean;
}

export interface CareerHistory {
  seasons: SeasonRecord[]; totalPrizeMoney: number; trophies: string[];
}

export interface SeasonSummary {
  season: number; records: SeasonRecord[]; patchNotes: string[];
  retiredNames: string[]; rookieNames: string[];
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
  mia: MiaMemoryState;
  pendingEvent: HydratedEventInstance | null;
  weeklyDelegationLogs: DelegationReport[];
  board: BoardConfidenceState;
  jobOffers: JobOffer[];
  playerCareer: PlayerCareerState;
  history: CareerHistory;
  lastSeasonSummary: SeasonSummary | null;
  log: string[];
}
