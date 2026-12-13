import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { getAbsoluteWeek } from '../mia/eventDirector';
import { DivisionId, PlayerId } from '../types/core';
import { PlayerEntity } from '../types/division';
import {
  OrgFacilities,
  OrganizationEntity,
  SponsorContract,
  WorldState,
} from '../types/worldState';
import { getEquippedTrainerBonuses } from './gachaDlcEngine';
import { SeededRng } from './prng';

export type FacilityKey = keyof OrgFacilities;
export type ManualTrainingFocus = 'MECHANICS' | 'MACRO' | 'SYNERGY' | 'RECOVERY';
export const MAX_FACILITY_LEVEL = 5;
export const MAX_ACTIVE_SPONSORS = 3;

export interface SponsorOfferTemplate {
  id: string;
  name: string;
  weeklyPayout: number;
  durationWeeks: number;
  minReputationRequired: number;
}

export const SPONSOR_CATALOG: readonly SponsorOfferTemplate[] = [
  { id: 'sp_local_gear', name: 'Local Gear Co.', weeklyPayout: 3200, durationWeeks: 14, minReputationRequired: 10 },
  { id: 'sp_energy_pulse', name: 'Pulse Energy Drink', weeklyPayout: 5500, durationWeeks: 14, minReputationRequired: 30 },
  { id: 'sp_fiber_net', name: 'HyperFiber ISP', weeklyPayout: 8800, durationWeeks: 18, minReputationRequired: 50 },
  { id: 'sp_titan_gpu', name: 'Titan Silicon Hardware', weeklyPayout: 14500, durationWeeks: 20, minReputationRequired: 70 },
  { id: 'sp_global_air', name: 'AeroGlobal Airlines', weeklyPayout: 22000, durationWeeks: 24, minReputationRequired: 85 },
];

const EXPANSION_FIRST_NAMES = ['Dion', 'Haru', 'Kev', 'Mika', 'Reno', 'Tama', 'Vio', 'Yuna'];
const EXPANSION_TAGS = ['Spark', 'Hex', 'Kite', 'Loom', 'Nyx', 'Pyro', 'Rune', 'Vibe'];

export function getPlayerAverageStat(player: PlayerEntity): number {
  const s = player.stats;
  return Math.round((s.mechanics + s.macro + s.composure + s.synergy + s.consistency) / 5);
}

export function calculateTransferFee(player: PlayerEntity): number {
  if (player.orgId === null) {
    return player.weeklySalary * 3;
  }
  const avgStat = getPlayerAverageStat(player);
  const contractCompensation =
    player.weeklySalary * Math.max(4, Math.min(20, player.contractWeeksLeft));
  return contractCompensation + avgStat * 140;
}

export function calculateExpansionCost(org: OrganizationEntity): number {
  return org.activeDivisions.length * 25000;
}

export function calculateFacilityUpgradeCost(currentLevel: number): number {
  return (currentLevel + 1) * 12000;
}

function requireManagedOrg(state: WorldState): OrganizationEntity {
  if (state.activeMode !== 'MANAGER_CAREER' || !state.controlledOrgId) {
    throw new Error('Operasi ini hanya tersedia di mode Manager Career.');
  }
  const org = state.organizations[state.controlledOrgId];
  if (!org) throw new Error('Organisasi aktif tidak ditemukan.');
  return org;
}

export function signPlayerToOrg(state: WorldState, playerId: PlayerId): void {
  const org = requireManagedOrg(state);
  const player = state.players[playerId];

  if (!player || player.isRetired) throw new Error('Pemain tidak tersedia.');
  if (player.orgId === org.id) throw new Error('Pemain sudah berada di roster organisasimu.');
  if (!org.activeDivisions.includes(player.division)) {
    throw new Error(`Buka divisi ${player.division.toUpperCase()} terlebih dahulu.`);
  }

  const divMod = DIVISION_REGISTRY[player.division];
  const maxRosterCap = divMod.rosterSize + 2;
  if ((org.rosters[player.division]?.length ?? 0) >= maxRosterCap) {
    throw new Error(
      `Roster ${divMod.displayName} penuh (maks ${maxRosterCap} pemain). Lepas cadangan terlebih dahulu.`
    );
  }

  if (player.orgId && state.organizations[player.orgId]) {
    const seller = state.organizations[player.orgId];
    const sellerCount = seller.rosters[player.division]?.length ?? 0;
    if (sellerCount <= divMod.rosterSize) {
      throw new Error(
        `${seller.name} menolak menjual ${player.name} karena tidak memiliki pemain pengganti di ${divMod.displayName}.`
      );
    }
  }

  const fee = calculateTransferFee(player);
  if (org.budget < fee) {
    throw new Error(`Kas tidak cukup. Butuh $${fee.toLocaleString('en-US')}.`);
  }

  if (player.orgId && state.organizations[player.orgId]) {
    const seller = state.organizations[player.orgId];
    seller.budget += fee;
    const sellerRoster = seller.rosters[player.division];
    if (sellerRoster) {
      seller.rosters[player.division] = sellerRoster.filter((id) => id !== player.id);
    }
  }

  org.budget -= fee;
  player.orgId = org.id;
  player.contractWeeksLeft = 28;
  player.morale = clamp(player.morale + 8, 0, 100);

  const currentRoster = org.rosters[player.division] ?? [];
  org.rosters[player.division] = [...currentRoster, player.id];
}

export function releasePlayerFromOrg(state: WorldState, playerId: PlayerId): void {
  const org = requireManagedOrg(state);
  const player = state.players[playerId];

  if (!player || player.orgId !== org.id) {
    throw new Error('Pemain tidak terdaftar di organisasimu.');
  }

  const mod = DIVISION_REGISTRY[player.division];
  const divRoster = org.rosters[player.division] ?? [];
  if (divRoster.length <= mod.rosterSize) {
    throw new Error(
      `Minimal harus menyisakan ${mod.rosterSize} pemain inti di divisi ${mod.displayName}.`
    );
  }

  const severance = player.contractWeeksLeft > 4 ? player.weeklySalary * 2 : 0;
  org.budget -= severance;

  org.rosters[player.division] = divRoster.filter((id) => id !== player.id);
  player.orgId = null;
  player.contractWeeksLeft = 0;
  player.morale = clamp(player.morale - 10, 0, 100);
}

export function getRenewContractCost(player: PlayerEntity): {
  nextSalary: number;
  signingBonus: number;
  canRenew: boolean;
} {
  const avg = getPlayerAverageStat(player);
  const nextSalary = avg >= 72 ? Math.round(player.weeklySalary * 1.08) : player.weeklySalary;
  return {
    nextSalary,
    signingBonus: nextSalary,
    canRenew: player.contractWeeksLeft <= 14,
  };
}

export function renewPlayerContract(state: WorldState, playerId: PlayerId): void {
  const org = requireManagedOrg(state);
  const player = state.players[playerId];
  if (!player || player.orgId !== org.id || player.isRetired) {
    throw new Error('Pemain tidak terdaftar di organisasimu.');
  }

  const { nextSalary, signingBonus, canRenew } = getRenewContractCost(player);
  if (!canRenew) {
    throw new Error(
      `Kontrak ${player.name} masih panjang (${player.contractWeeksLeft} mg). Perpanjangan dibuka saat sisa <= 14 minggu.`
    );
  }

  if (org.budget < signingBonus) {
    throw new Error(
      `Kas tidak cukup untuk bonus tanda tangan ($${signingBonus.toLocaleString('en-US')}).`
    );
  }

  org.budget -= signingBonus;
  player.weeklySalary = nextSalary;
  player.contractWeeksLeft = Math.min(42, player.contractWeeksLeft + 28);
  player.morale = clamp(player.morale + 7, 0, 100);
}

export function fireStaffFromOrg(state: WorldState, staffId: string): void {
  const org = requireManagedOrg(state);
  const staff = state.staff[staffId];
  if (!staff || staff.orgId !== org.id) {
    throw new Error('Staf tidak terdaftar di organisasimu.');
  }

  org.staffIds = org.staffIds.filter((id) => id !== staffId);
  staff.orgId = null;
  staff.assignedDivision = null;
  staff.contractWeeksLeft = 0;

  // Reset semua delegasi yang sebelumnya dipegang staf ini kembali ke PLAYER
  for (const divId of org.activeDivisions) {
    const cfg = org.delegation[divId];
    if (!cfg) continue;
    if (cfg.trainingSchedule === staffId) cfg.trainingSchedule = 'PLAYER';
    if (cfg.scrimBooking === staffId) cfg.scrimBooking = 'PLAYER';
    if (cfg.mediaResponses === staffId) cfg.mediaResponses = 'PLAYER';
    if (cfg.minorContracts === staffId) cfg.minorContracts = 'PLAYER';
    if (cfg.matchControl === staffId) cfg.matchControl = 'PLAYER';
  }
}

export function signSponsorContract(state: WorldState, templateId: string): void {
  const org = requireManagedOrg(state);
  const tpl = SPONSOR_CATALOG.find((s) => s.id === templateId);
  if (!tpl) throw new Error('Sponsor tidak ditemukan.');

  if (org.sponsors.length >= MAX_ACTIVE_SPONSORS) {
    throw new Error(`Maksimal ${MAX_ACTIVE_SPONSORS} sponsor aktif secara bersamaan.`);
  }
  if (org.sponsors.some((s) => s.name === tpl.name)) {
    throw new Error(`Kontrak dengan ${tpl.name} masih aktif.`);
  }
  if (org.brandReputation < tpl.minReputationRequired) {
    throw new Error(
      `Butuh minimal ${tpl.minReputationRequired} Brand Reputation untuk sponsor ini.`
    );
  }

  const newContract: SponsorContract = {
    id: `${tpl.id}_s${state.date.season}w${state.date.week}`,
    name: tpl.name,
    weeklyPayout: tpl.weeklyPayout,
    weeksRemaining: tpl.durationWeeks,
    minReputationRequired: tpl.minReputationRequired,
  };
  org.sponsors.push(newContract);
}

export function expandOrganizationDivision(
  state: WorldState,
  divisionId: DivisionId,
  rng: SeededRng
): void {
  const org = requireManagedOrg(state);
  if (org.activeDivisions.includes(divisionId)) {
    throw new Error(`Divisi ${divisionId.toUpperCase()} sudah aktif.`);
  }

  const cost = calculateExpansionCost(org);
  if (org.budget < cost) {
    throw new Error(`Kas tidak cukup untuk ekspansi ($${cost.toLocaleString('en-US')}).`);
  }

  const mod = DIVISION_REGISTRY[divisionId];
  org.budget -= cost;
  org.activeDivisions.push(divisionId);
  org.brandReputation = clamp(org.brandReputation + 5, 0, 100);
  org.delegation[divisionId] = {
    trainingSchedule: 'PLAYER',
    scrimBooking: 'PLAYER',
    mediaResponses: 'PLAYER',
    minorContracts: 'PLAYER',
    matchControl: 'PLAYER',
  };

  const starterIds: PlayerId[] = [];
  mod.roles.forEach((role, idx) => {
    const id = `plr_exp_${divisionId}_s${state.date.season}_${idx}_${rng.nextInt(100, 999)}`;
    const roll = () => rng.nextInt(46, 62);
    const rookie: PlayerEntity = {
      id,
      name: `${rng.pick(EXPANSION_FIRST_NAMES)} "${rng.pick(EXPANSION_TAGS)}"`,
      age: rng.nextInt(17, 21),
      peakAgeRange: divisionId === 'fps' ? [18, 23] : [20, 26],
      division: divisionId,
      role,
      orgId: org.id,
      weeklySalary: rng.nextInt(450, 750),
      contractWeeksLeft: 28,
      stats: {
        mechanics: roll(),
        macro: roll(),
        composure: roll(),
        synergy: roll(),
        consistency: roll(),
      },
      potential: rng.nextInt(70, 88),
      stamina: 95,
      morale: 75,
      reputation: rng.nextInt(12, 26),
      isRetired: false,
      traits: [],
    };
    state.players[id] = rookie;
    starterIds.push(id);
  });

  org.rosters[divisionId] = starterIds;

  const targetTier = org.tier === 4 ? 1 : org.tier;
  const leagueId = `lg_${divisionId}_t${targetTier}`;
  const league = state.leagues[leagueId];
  if (league && !league.participatingOrgs.includes(org.id)) {
    league.participatingOrgs.push(org.id);
    league.standings[org.id] = { wins: 0, losses: 0, points: 0 };
  }

  if (!state.mia.playerProfile.preferredStyleByDiv[divisionId]) {
    state.mia.playerProfile.preferredStyleByDiv[divisionId] = mod.tactics[0];
  }
}

export function upgradeOrgFacility(state: WorldState, facility: FacilityKey): void {
  const org = requireManagedOrg(state);
  const currentLevel = org.facilities[facility];

  if (currentLevel >= MAX_FACILITY_LEVEL) {
    throw new Error('Fasilitas sudah mencapai level maksimal.');
  }

  const cost = calculateFacilityUpgradeCost(currentLevel);
  if (org.budget < cost) {
    throw new Error(`Kas tidak cukup untuk upgrade ($${cost.toLocaleString('en-US')}).`);
  }

  org.budget -= cost;
  org.facilities[facility] = currentLevel + 1;
  org.brandReputation = clamp(org.brandReputation + 2, 0, 100);
}

export function runManualDivisionTraining(
  state: WorldState,
  divisionId: DivisionId,
  focus: ManualTrainingFocus,
  rng: SeededRng
): string {
  const org = requireManagedOrg(state);
  if (!org.activeDivisions.includes(divisionId)) {
    throw new Error(`Divisi ${divisionId.toUpperCase()} belum aktif.`);
  }

  const absWeek = getAbsoluteWeek(state.date);
  org.lastManualTrainingAbsWeek = org.lastManualTrainingAbsWeek ?? {};
  if (org.lastManualTrainingAbsWeek[divisionId] === absWeek) {
    throw new Error(`Sesi latihan manual ${divisionId.toUpperCase()} minggu ini sudah dijalankan.`);
  }

  const roster = (org.rosters[divisionId] ?? [])
    .map((id) => state.players[id])
    .filter((p): p is PlayerEntity => Boolean(p) && !p.isRetired);

  if (roster.length === 0) throw new Error('Tidak ada pemain aktif di divisi ini.');

  org.lastManualTrainingAbsWeek[divisionId] = absWeek;
  const trainerBonus = getEquippedTrainerBonuses(state);
  const labBonus = 0.05 * org.facilities.analystLabLevel + trainerBonus.trainingSuccessBonus;

  for (const p of roster) {
    if (focus === 'RECOVERY') {
      p.stamina = clamp(p.stamina + 18 + trainerBonus.recoveryBonus, 0, 100);
      p.morale = clamp(p.morale + 5 + trainerBonus.moraleBonus, 0, 100);
    } else if (focus === 'MECHANICS') {
      if (p.stats.mechanics < p.potential && rng.next() < 0.7 + labBonus) {
        p.stats.mechanics = clamp(p.stats.mechanics + 1, 1, p.potential);
      }
      p.stamina = clamp(p.stamina - 9, 0, 100);
    } else if (focus === 'MACRO') {
      if (p.stats.macro < p.potential && rng.next() < 0.7 + labBonus) {
        p.stats.macro = clamp(p.stats.macro + 1, 1, p.potential);
      }
      p.stamina = clamp(p.stamina - 7, 0, 100);
    } else if (focus === 'SYNERGY') {
      if (p.stats.synergy < p.potential && rng.next() < 0.75 + labBonus) {
        p.stats.synergy = clamp(p.stats.synergy + 1, 1, p.potential);
      }
      p.morale = clamp(p.morale + 2, 0, 100);
      p.stamina = clamp(p.stamina - 6, 0, 100);
    }
  }

  return `Latihan manual ${divisionId.toUpperCase()} (${focus}) selesai dilaksanakan.`;
}
