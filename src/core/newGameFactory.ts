import { DIVISION_REGISTRY } from '../divisions';
import { evaluateMiaBriefing } from '../mia/utilityAI';
import { DivisionId, GameMode, LeagueId, OrgId, ProgressionTier } from '../types/core';
import { DivisionMetaState, LeagueEntity, PlayerEntity } from '../types/division';
import { DivisionDelegationConfig, StaffEntity, StaffTrait } from '../types/staff';
import { CURRENT_SCHEMA_VERSION, OrganizationEntity, WorldState } from '../types/worldState';
import { createInitialBoardState } from './boardEngine';
import { createInitialGachaDlcState } from './gachaDlcEngine';
import {
  createInitialCareerHistoryState,
  resetAndGenerateSeasonSchedules,
} from './leagueEngine';
import { createInitialPlayerCareerState } from './playerCareerEngine';
import { generateProceduralPlayer } from './playerGenerator';
import { createInitialPrngState, SeededRng } from './prng';

export interface NewGameOptions {
  saveName: string;
  mode: GameMode;
  startingDivision: DivisionId;
  customOrgName?: string;
  customOrgCode?: string;
  customPlayerName?: string;
  customPlayerRole?: string;
  scenarioId?: 'STANDARD' | 'DEBT_RESCUE' | 'WONDERKID_DYNASTY';
}

const AI_ORGS: readonly { name: string; code: string; tier: ProgressionTier; budget: number }[] = [
  // Tier 3 (3 AI + 1 User = 4 tim di Tier 3)
  { name: 'Valkyrie Gaming', code: 'VLK', tier: 3, budget: 36000 },
  { name: 'Kurogane Esports', code: 'KRG', tier: 3, budget: 34000 },
  { name: 'Obsidian Wolves', code: 'OBW', tier: 3, budget: 32000 },
  // Tier 2 (4 tim penuh)
  { name: 'Nova Syndicate', code: 'NVS', tier: 2, budget: 85000 },
  { name: 'Aether Dominion', code: 'ATH', tier: 2, budget: 88000 },
  { name: 'Crimson Horizon', code: 'CRH', tier: 2, budget: 80000 },
  { name: 'Solaris Vanguard', code: 'SLV', tier: 2, budget: 78000 },
  // Tier 1 (4 tim penuh)
  { name: 'Titan Protocol', code: 'TTN', tier: 1, budget: 190000 },
  { name: 'Zenith Imperium', code: 'ZNT', tier: 1, budget: 185000 },
  { name: 'Hyperion Prime', code: 'HYP', tier: 1, budget: 180000 },
  { name: 'Eclipse Dynasty', code: 'ECL', tier: 1, budget: 175000 },
];

const STAFF_NAMES = [
  'Budi Santoso',
  'Haruto Sato',
  'Elena Vance',
  'Marcus Chen',
  'Dimas Wijaya',
  'Claire Park',
];
const STAFF_TRAITS: readonly StaffTrait[] = [
  'CALM_UNDER_PRESSURE',
  'DISCIPLINARIAN',
  'MEDIA_SAVVY',
  'YOUTH_DEVELOPER',
  'BUDGET_HAWK',
];

function createDefaultDelegation(): DivisionDelegationConfig {
  return {
    trainingSchedule: 'PLAYER',
    scrimBooking: 'PLAYER',
    mediaResponses: 'PLAYER',
    minorContracts: 'PLAYER',
    matchControl: 'PLAYER',
  };
}

function generateDivisionMeta(): Record<DivisionId, DivisionMetaState> {
  const result = {} as Record<DivisionId, DivisionMetaState>;
  for (const divId of Object.keys(DIVISION_REGISTRY) as DivisionId[]) {
    const mod = DIVISION_REGISTRY[divId];
    const modifiers: Record<string, number> = {};
    for (const tactic of mod.tactics) {
      modifiers[tactic] = 1.0;
    }
    result[divId] = {
      divisionId: divId,
      activePatch: 'v1.0',
      metaModifiers: modifiers,
      activeLeagues: [`lg_${divId}_t3`, `lg_${divId}_t2`, `lg_${divId}_t1`],
      lastPatchSeason: 1,
    };
  }
  return result;
}

export function createNewGameWorldState(options: NewGameOptions): WorldState {
  const prngState = createInitialPrngState();
  const rng = new SeededRng(prngState);
  const nowIso = new Date().toISOString();
  const saveId = `save_${Date.now()}_${rng.nextInt(1000, 9999)}`;

  const organizations: Record<OrgId, OrganizationEntity> = {};
  const players: Record<string, PlayerEntity> = {};
  const staff: Record<string, StaffEntity> = {};
  const leagues: Record<LeagueId, LeagueEntity> = {};
  const divisionMeta = generateDivisionMeta();

  const userOrgId: OrgId = 'org_user';
  const isDebtScenario = options.scenarioId === 'DEBT_RESCUE';
  const isWonderkidScenario = options.scenarioId === 'WONDERKID_DYNASTY';
  const userOrg: OrganizationEntity = {
    id: userOrgId,
    name: options.customOrgName?.trim() || (isDebtScenario ? 'Phoenix Rescue' : isWonderkidScenario ? 'Nova Academy' : 'Apex Vanguard'),
    shortCode: (options.customOrgCode?.trim() || (isDebtScenario ? 'PHX' : isWonderkidScenario ? 'NVA' : 'APX')).toUpperCase().slice(0, 4),
    tier: isDebtScenario || isWonderkidScenario ? 2 : 3,
    budget: isDebtScenario ? -38000 : isWonderkidScenario ? 45000 : 35000,
    brandReputation: 25,
    activeDivisions: [options.startingDivision],
    rosters: { [options.startingDivision]: [] },
    staffIds: [],
    delegation: { [options.startingDivision]: createDefaultDelegation() },
    facilities: {
      gamingHouseLevel: 1,
      analystLabLevel: 1,
      psychologistLevel: 0,
      mediaStudioLevel: 0,
    },
    sponsors: [
      {
        id: 'sp_starter_01',
        name: 'Local Gear Co.',
        weeklyPayout: 3200,
        weeksRemaining: 14,
        minReputationRequired: 10,
      },
    ],
    rivalRelations: {},
  };
  organizations[userOrgId] = userOrg;

  const allDivs = Object.keys(DIVISION_REGISTRY) as DivisionId[];
  AI_ORGS.forEach((template, idx) => {
    const orgId: OrgId = `org_ai_${idx + 1}`;
    const activeDivs: DivisionId[] = allDivs;

    organizations[orgId] = {
      id: orgId,
      name: template.name,
      shortCode: template.code,
      tier: template.tier,
      budget: template.budget,
      brandReputation: template.tier === 1 ? 80 : template.tier === 2 ? 52 : 24,
      activeDivisions: activeDivs,
      rosters: {},
      staffIds: [],
      delegation: {},
      facilities: {
        gamingHouseLevel: template.tier === 1 ? 3 : template.tier === 2 ? 2 : 1,
        analystLabLevel: template.tier === 1 ? 3 : 1,
        psychologistLevel: template.tier === 1 ? 2 : 0,
        mediaStudioLevel: template.tier === 1 ? 2 : 1,
      },
      sponsors: [
        {
          id: `sp_${orgId}_1`,
          name: `${template.code} Main Partner`,
          weeklyPayout: template.tier === 1 ? 36000 : template.tier === 2 ? 19000 : 8500,
          weeksRemaining: 14,
          minReputationRequired: 10,
        },
      ],
      rivalRelations: {},
    };
  });

  // Generate procedural roster with unique names, nationalities, stats & potential for ALL orgs
  let controlledPlayerId: string | null = null;
  let playerCounter = 1;

  for (const org of Object.values(organizations)) {
    for (const divId of org.activeDivisions) {
      const mod = DIVISION_REGISTRY[divId];
      const rosterIds: string[] = [];

      mod.roles.forEach((role, roleIdx) => {
        const validCustomRole =
          options.customPlayerRole && mod.roles.includes(options.customPlayerRole)
            ? options.customPlayerRole
            : null;
        const isUserAvatar =
          options.mode === 'PLAYER_CAREER' &&
          org.id === userOrgId &&
          divId === options.startingDivision &&
          ((validCustomRole && role === validCustomRole) ||
            (!validCustomRole && roleIdx === 0));

        const pId = isUserAvatar ? 'plr_user_main' : `plr_${playerCounter++}`;
        const entity = generateProceduralPlayer({
          id: pId,
          division: divId,
          role,
          orgId: org.id,
          tier: org.tier,
          rng,
          overrideName: isUserAvatar ? options.customPlayerName : undefined,
          isUserWonderkid: isUserAvatar,
        });

        if (isWonderkidScenario && org.id === userOrgId) {
          entity.age = 17;
          entity.potential = Math.max(entity.potential, rng.nextInt(88, 95));
          entity.traits = ['WONDERKID_SCENARIO', 'ROOKIE_PRODIGY'];
        }
        if (isUserAvatar) {
          controlledPlayerId = pId;
        }

        players[pId] = entity;
        rosterIds.push(pId);
      });

      org.rosters[divId] = rosterIds;
    }
  }

  // Generate 15 procedural Free Agents (5 per division) so bursa transfer & scouting hidup sejak Week 1
  for (const divId of allDivs) {
    const mod = DIVISION_REGISTRY[divId];
    for (let i = 0; i < 5; i += 1) {
      const faId = `plr_fa_${divId}_${i + 1}`;
      const tier: ProgressionTier = i === 0 ? 2 : 3;
      players[faId] = generateProceduralPlayer({
        id: faId,
        division: divId,
        role: mod.roles[i % mod.roles.length],
        orgId: null,
        tier,
        rng,
      });
    }
  }

  // Bursa Asisten Manajer
  STAFF_NAMES.forEach((name, idx) => {
    const specialty: DivisionId | 'GENERALIST' =
      idx < allDivs.length ? allDivs[idx] : 'GENERALIST';
    const stfId = `stf_mkt_${idx + 1}`;

    staff[stfId] = {
      id: stfId,
      name,
      age: rng.nextInt(25, 38),
      role: 'ASSISTANT_MANAGER',
      orgId: null,
      assignedDivision: null,
      specialty,
      weeklySalary: rng.nextInt(750, 1650),
      contractWeeksLeft: 0,
      stats: {
        administration: rng.nextInt(9, 17),
        manManagement: rng.nextInt(9, 17),
        tacticalExecution: rng.nextInt(8, 16),
      },
      traits: [rng.pick(STAFF_TRAITS) ?? 'CALM_UNDER_PRESSURE'],
    };
  });

  // Bentuk Liga
  for (const divId of allDivs) {
    for (const tier of [3, 2, 1] as const) {
      const leagueId: LeagueId = `lg_${divId}_t${tier}`;
      const participants = Object.values(organizations)
        .filter((o) => o.tier === tier && o.activeDivisions.includes(divId))
        .map((o) => o.id);

      const standings: LeagueEntity['standings'] = {};
      for (const orgId of participants) {
        standings[orgId] = { wins: 0, losses: 0, points: 0 };
      }

      leagues[leagueId] = {
        id: leagueId,
        name: `${DIVISION_REGISTRY[divId].displayName} Tier ${tier} Circuit`,
        division: divId,
        tier,
        participatingOrgs: participants,
        standings,
        schedule: [],
      };
    }
  }

  const state: WorldState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    saveMeta: {
      saveId,
      saveName: options.saveName.trim() || `${userOrg.name} Save`,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    prng: prngState,
    date: {
      season: 1,
      week: 1,
      phase: 'REGULAR',
    },
    activeMode: options.mode,
    controlledPlayerId,
    controlledOrgId: userOrgId,
    organizations,
    players,
    staff,
    leagues,
    divisionMeta,
    board: createInitialBoardState(userOrg.tier, 1),
    playerCareer: createInitialPlayerCareerState(),
    careerHistory: createInitialCareerHistoryState(),
    mia: {
      playerProfile: {
        riskAppetite: 0.5,
        commercialFocus: 0.5,
        discipline: 0.5,
        delegationTrust: 0.5,
        preferredStyleByDiv: {},
        burnoutIncidents: 0,
        recentWinRateByDiv: {},
      },
      tensionScore: 20,
      weeksSinceLastEvent: 0,
      activeDirectives: [],
      currentBriefing: [],
      nemesisOrgs: [],
      nemesisPlayers: [],
      eventCooldowns: {},
      completedUniqueEvents: [],
      activeFlags: [],
    },
    pendingEvent: null,
    weeklyDelegationLogs: [],
    gachaDlc: createInitialGachaDlcState(),
  };

  resetAndGenerateSeasonSchedules(state);
  evaluateMiaBriefing(state);
  return state;
}
