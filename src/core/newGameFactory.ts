// APEX PROTOCOL — pembuatan dunia baru (org, roster, liga, staf, MIA)
import {
  CURRENT_SCHEMA_VERSION,
  type DivisionDelegationConfig, type DivisionId, type GameMode, type LeagueEntity,
  type OrganizationEntity, type PlayerEntity, type ProgressionTier, type StaffEntity,
  type StaffTrait, type WorldState,
} from '../types';
import { DIVISIONS } from '../divisions';
import { Prng } from './prng';
import { generateFixtures } from './leagueEngine';

const FIRST_NAMES = [
  'Andika', 'Bima', 'Cahya', 'Dimas', 'Eko', 'Fajar', 'Galih', 'Hendra', 'Ilham', 'Joko',
  'Krisna', 'Lukman', 'Maulana', 'Nanda', 'Oka', 'Putra', 'Raka', 'Satria', 'Taufik', 'Umar',
  'Vino', 'Wahyu', 'Yoga', 'Zaki', 'Arif', 'Bagas', 'Candra', 'Dedi', 'Erwin', 'Fikri',
  'Gilang', 'Hafiz', 'Irfan', 'Jaya', 'Kevin', 'Luthfi', 'Mario', 'Novan', 'Oscar', 'Pandu',
];
const LAST_NAMES = [
  'Pratama', 'Saputra', 'Wijaya', 'Nugroho', 'Hidayat', 'Firmansyah', 'Ramadhan', 'Setiawan',
  'Kurniawan', 'Anggara', 'Permana', 'Syahputra', 'Mahardika', 'Utama', 'Prabowo', 'Santoso',
  'Hartono', 'Gunawan', 'Salim', 'Halim', 'Wibowo', 'Susanto', 'Hakim', 'Maulana', 'Rahman',
  'Fauzi', 'Akbar', 'Nugraha', 'Pramudya', 'Saputro', 'Yulianto', 'Andrianto', 'Budiman',
  'Cahyono', 'Darmawan', 'Effendi', 'Fitrianto', 'Gunadi', 'Handoko', 'Irawan',
];

const AI_ORG_DEFS: { name: string; tier: ProgressionTier }[] = [
  { name: 'Valkyrie', tier: 1 },
  { name: 'Kurogane', tier: 1 },
  { name: 'Nova Prime', tier: 1 },
  { name: 'Aether', tier: 1 },
  { name: 'Titan', tier: 2 },
  { name: 'Garuda X', tier: 2 },
  { name: 'Ronin', tier: 2 },
  { name: 'Vortex', tier: 2 },
  { name: 'Solaris', tier: 3 },
  { name: 'Kraken', tier: 3 },
  { name: 'Phantom', tier: 3 },
];
const EXTRA_ORG_NAMES = ['Nebula', 'Onyx', 'Zenith', 'Sakura', 'Falcon', 'Hydra', 'Quantum', 'Echo', 'Monsoon', 'Sable'];
const ALL_DIVISIONS: DivisionId[] = ['moba', 'fps', 'battle_royale'];
const TIER_NAMES: Record<number, string> = { 1: 'Global', 2: 'Regional', 3: 'Amateur', 4: 'Legacy' };
const STAT_RANGE: Record<number, [number, number]> = { 1: [75, 92], 2: [60, 78], 3: [45, 65], 4: [85, 97] };
const AI_BUDGET: Record<number, number> = { 1: 180000, 2: 80000, 3: 30000 };
const STAFF_TRAITS: StaffTrait[] = [
  'CALM_UNDER_PRESSURE', 'DISCIPLINARIAN', 'MEDIA_SAVVY', 'YOUTH_DEVELOPER', 'BUDGET_HAWK',
];

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

function defaultDelegation(): DivisionDelegationConfig {
  return {
    trainingSchedule: 'PLAYER',
    scrimBooking: 'PLAYER',
    mediaResponses: 'PLAYER',
    minorContracts: 'PLAYER',
    matchControl: 'PLAYER',
  };
}

export function createNewGame(mode: GameMode, orgName: string, division: DivisionId): WorldState {
  const seedArray = new Uint32Array(1);
  crypto.getRandomValues(seedArray);
  const worldSeed = (seedArray[0] ?? 1) >>> 0;
  const prngState = { worldSeed, callCount: 0 };
  const prng = new Prng(prngState);

  const usedNames = new Set<string>();
  const randomName = (): string => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const name = `${prng.pick(FIRST_NAMES)} ${prng.pick(LAST_NAMES)}`;
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return name;
      }
    }
    const name = `${prng.pick(FIRST_NAMES)} ${prng.pick(LAST_NAMES)} ${prng.nextInt(2, 99)}`;
    usedNames.add(name);
    return name;
  };

  let playerSeq = 0;
  const players: Record<string, PlayerEntity> = {};
  const createPlayer = (div: DivisionId, role: string, tier: ProgressionTier, orgId: string): PlayerEntity => {
    const [lo, hi] = STAT_RANGE[tier] ?? [45, 65];
    const stat = (): number => prng.nextInt(lo, hi);
    const stats = {
      mechanics: stat(), macro: stat(), composure: stat(), synergy: stat(), consistency: stat(),
    };
    const avg = (stats.mechanics + stats.macro + stats.composure + stats.synergy + stats.consistency) / 5;
    playerSeq += 1;
    const player: PlayerEntity = {
      id: `player-${playerSeq}`,
      name: randomName(),
      age: prng.nextInt(17, 30),
      peakAgeRange: [prng.nextInt(21, 24), prng.nextInt(26, 30)],
      division: div,
      role,
      orgId,
      weeklySalary: clamp(Math.round((avg - 35) * 45), 300, 3000),
      contractWeeksLeft: prng.nextInt(14, 56),
      stats,
      potential: clamp(Math.round(avg + prng.nextInt(0, 15)), Math.ceil(avg), 99),
      stamina: prng.nextInt(80, 100),
      morale: prng.nextInt(60, 85),
      reputation: clamp(Math.round(avg + prng.nextInt(-10, 10)), 1, 100),
      isRetired: false,
      traits: [],
    };
    players[player.id] = player;
    return player;
  };

  let orgSeq = 0;
  const organizations: Record<string, OrganizationEntity> = {};
  const createOrg = (
    name: string, tier: ProgressionTier, divisions: DivisionId[], budget: number, isUser: boolean,
  ): OrganizationEntity => {
    orgSeq += 1;
    const id = isUser ? 'org-user' : `org-ai-${orgSeq}`;
    const org: OrganizationEntity = {
      id,
      name,
      shortCode: name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'ORG',
      tier,
      budget,
      brandReputation: isUser ? 30 : tier === 1 ? prng.nextInt(70, 90) : tier === 2 ? prng.nextInt(45, 65) : prng.nextInt(20, 40),
      activeDivisions: [...divisions],
      rosters: {},
      staffIds: [],
      delegation: {},
      facilities: {
        gamingHouseLevel: isUser ? 1 : clamp(4 - tier, 1, 3),
        analystLabLevel: isUser ? 1 : clamp(4 - tier, 1, 3),
        psychologistLevel: isUser ? 1 : clamp(4 - tier, 1, 3),
        mediaStudioLevel: isUser ? 1 : clamp(4 - tier, 1, 3),
      },
      sponsors: isUser
        ? [{ id: 'sponsor-awal', name: 'Kopi Nusantara', weeklyPayout: 2500, weeksRemaining: 14, minReputationRequired: 0 }]
        : [{
            id: `sponsor-${id}`,
            name: prng.pick(['Bank Artha', 'TelkoNusa', 'EnergiVolt', 'MieSedaap Esports', 'GadgetHub']),
            weeklyPayout: tier === 1 ? 6000 : tier === 2 ? 2500 : 700,
            weeksRemaining: prng.nextInt(10, 28),
            minReputationRequired: 0,
          }],
      rivalRelations: {},
    };
    for (const div of divisions) {
      org.rosters[div] = DIVISIONS[div].roles.map((role) => createPlayer(div, role, tier, id).id);
      org.delegation[div] = defaultDelegation();
    }
    organizations[id] = org;
    return org;
  };

  // Organisasi user: Tier 3 Amateur, budget 35000, satu divisi pilihan.
  const userOrg = createOrg(orgName.trim() || 'Garuda Muda', 3, [division], 35000, true);

  // 11 organisasi AI tersebar tier 1-3, masing-masing 1-3 divisi.
  for (const def of AI_ORG_DEFS) {
    const shuffled = [...ALL_DIVISIONS].sort(() => prng.next() - 0.5);
    const count = prng.nextInt(1, 3);
    createOrg(def.name, def.tier, shuffled.slice(0, count), AI_BUDGET[def.tier] ?? 30000, false);
  }

  // Genapkan tiap kombinasi (divisi, tier): minimal 4 organisasi dan jumlahnya genap.
  let extraIdx = 0;
  const orgsInCombo = (div: DivisionId, tier: ProgressionTier): OrganizationEntity[] =>
    Object.values(organizations).filter((o) => o.tier === tier && o.activeDivisions.includes(div));
  for (const tier of [1, 2, 3] as ProgressionTier[]) {
    for (const div of ALL_DIVISIONS) {
      let combo = orgsInCombo(div, tier);
      while (combo.length < 4 || combo.length % 2 !== 0) {
        const name = EXTRA_ORG_NAMES[extraIdx % EXTRA_ORG_NAMES.length] as string;
        extraIdx += 1;
        createOrg(`${name} ${extraIdx > EXTRA_ORG_NAMES.length ? extraIdx : ''}`.trim(), tier, [div], AI_BUDGET[tier] ?? 30000, false);
        combo = orgsInCombo(div, tier);
      }
    }
  }

  // 6 asisten manajer free agent.
  const staff: Record<string, StaffEntity> = {};
  for (let i = 1; i <= 6; i++) {
    const traits: StaffTrait[] = [];
    const traitCount = prng.nextInt(0, 2);
    for (let t = 0; t < traitCount; t++) {
      const trait = prng.pick(STAFF_TRAITS);
      if (!traits.includes(trait)) traits.push(trait);
    }
    const member: StaffEntity = {
      id: `staff-${i}`,
      name: randomName(),
      age: prng.nextInt(26, 45),
      role: 'ASSISTANT_MANAGER',
      orgId: null,
      assignedDivision: null,
      specialty: prng.pick([...ALL_DIVISIONS, 'GENERALIST'] as const),
      weeklySalary: prng.nextInt(300, 900),
      contractWeeksLeft: 0,
      stats: {
        administration: prng.nextInt(6, 16),
        manManagement: prng.nextInt(6, 16),
        tacticalExecution: prng.nextInt(6, 16),
      },
      traits,
    };
    staff[member.id] = member;
  }

  // Liga untuk tiap kombinasi divisi x tier 1..3.
  const leagues: Record<string, LeagueEntity> = {};
  for (const tier of [1, 2, 3] as ProgressionTier[]) {
    for (const div of ALL_DIVISIONS) {
      const participants = orgsInCombo(div, tier).map((o) => o.id);
      const league: LeagueEntity = {
        id: `league-${div}-t${tier}`,
        name: `Liga ${DIVISIONS[div].displayName} ${TIER_NAMES[tier]}`,
        division: div,
        tier,
        participatingOrgs: participants,
        standings: Object.fromEntries(participants.map((id) => [id, { wins: 0, losses: 0, points: 0 }])),
        fixtures: [],
        championOrgId: null,
      };
      generateFixtures(league);
      leagues[league.id] = league;
    }
  }

  const divisionMeta = Object.fromEntries(
    ALL_DIVISIONS.map((div) => [
      div,
      {
        divisionId: div,
        activePatch: 'Patch 1.0',
        metaModifiers: Object.fromEntries(DIVISIONS[div].tactics.map((t) => [t, 1])),
        activeLeagues: Object.values(leagues).filter((l) => l.division === div).map((l) => l.id),
        lastPatchSeason: 1,
      },
    ]),
  ) as WorldState['divisionMeta'];

  // Player Career: pemain bintang roster user jadi karaktermu.
  let controlledPlayerId: string | null = null;
  if (mode === 'PLAYER_CAREER') {
    const rosterIds = userOrg.rosters[division] ?? [];
    let best: PlayerEntity | null = null;
    let bestAvg = -1;
    for (const id of rosterIds) {
      const p = players[id];
      if (!p) continue;
      const avg = (p.stats.mechanics + p.stats.macro + p.stats.composure + p.stats.synergy + p.stats.consistency) / 5;
      if (avg > bestAvg) { bestAvg = avg; best = p; }
    }
    if (best) {
      best.potential = clamp(best.potential + 10, Math.ceil(bestAvg), 99);
      controlledPlayerId = best.id;
    }
  }

  const nowIso = new Date().toISOString();
  const state: WorldState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    saveMeta: {
      saveId: `save-${worldSeed}`,
      saveName: `${userOrg.name} — Musim 1`,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    prng: prngState,
    date: { season: 1, week: 1, phase: 'REGULAR' },
    activeMode: mode,
    controlledPlayerId,
    controlledOrgId: userOrg.id,
    organizations,
    players,
    staff,
    leagues,
    divisionMeta,
    mia: {
      playerProfile: {
        riskAppetite: 50,
        commercialFocus: 50,
        discipline: 50,
        delegationTrust: 50,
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
      patchNotes: ['Patch 1.0: meta awal seimbang, semua taktik setara.'],
    },
    pendingEvent: null,
    weeklyDelegationLogs: [],
    board: { ceoTrust: 70, graceWeeksLeft: 8, ultimatum: null, seasonWins: 0, seasonMatches: 0, fired: false },
    jobOffers: [],
    playerCareer: {
      energySlots: 5,
      allocation: { mechanicsTraining: 2, vodReview: 1, streaming: 1, rest: 1 },
      personalBrand: 10,
      weeklyIncome: 0,
    },
    history: { seasons: [], totalPrizeMoney: 0, trophies: [] },
    lastSeasonSummary: null,
    log: [
      mode === 'PLAYER_CAREER'
        ? `Karier dimulai di ${userOrg.name} (Tier 3 Amateur, divisi ${DIVISIONS[division].displayName}). MIA aktif memantau progresmu.`
        : `Kamu resmi menjadi manajer ${userOrg.name} (Tier 3 Amateur, divisi ${DIVISIONS[division].displayName}). CEO memberi masa tenggang 8 minggu. MIA aktif sebagai analis pribadimu.`,
    ],
  };
  return state;
}
