// APEX PROTOCOL — bursa transfer, ekspansi divisi, upgrade fasilitas
import type {
  DivisionDelegationConfig, DivisionId, OrgFacilities, OrganizationEntity,
  PlayerEntity, PlayerId, WorldState,
} from '../types';
import { DIVISIONS } from '../divisions';

export const DIVISION_EXPANSION_COST = 60000;
export const FACILITY_UPGRADE_COST = (level: number): number => 8000 * level;

const fmt = (n: number): string => n.toLocaleString('id-ID');

function controlledOrg(state: WorldState): OrganizationEntity | null {
  if (!state.controlledOrgId) return null;
  return state.organizations[state.controlledOrgId] ?? null;
}

function defaultDelegation(): DivisionDelegationConfig {
  return {
    trainingSchedule: 'PLAYER',
    scrimBooking: 'PLAYER',
    mediaResponses: 'PLAYER',
    minorContracts: 'PLAYER',
    matchControl: 'PLAYER',
  };
}

function rosterOf(org: OrganizationEntity, division: DivisionId): PlayerId[] {
  return org.rosters[division] ?? [];
}

function removeFromRoster(org: OrganizationEntity, player: PlayerEntity): void {
  const roster = org.rosters[player.division];
  if (roster) org.rosters[player.division] = roster.filter((id) => id !== player.id);
}

export function playerValue(state: WorldState, player: PlayerEntity): number {
  void state;
  const s = player.stats;
  const avg = (s.mechanics + s.macro + s.composure + s.synergy + s.consistency) / 5;
  const base = Math.pow(Math.max(avg - 35, 1), 2) * 8;
  const potentialFactor = 1 + Math.max(player.potential - avg, 0) / 100;
  const ageFactor = player.age <= 23 ? 1.2 : player.age <= 27 ? 1 : player.age <= 30 ? 0.75 : 0.5;
  const contractFactor = player.orgId === null
    ? 1
    : Math.min(1.2, 0.6 + (player.contractWeeksLeft / 28) * 0.6);
  return Math.max(300, Math.round(base * potentialFactor * ageFactor * contractFactor));
}

export function signFreeAgent(state: WorldState, playerId: PlayerId): string {
  const org = controlledOrg(state);
  const player = state.players[playerId];
  if (!org) return 'Tidak ada organisasi yang kamu kendalikan.';
  if (!player) return 'Pemain tidak ditemukan.';
  if (player.isRetired) return `${player.name} sudah pensiun.`;
  if (player.orgId !== null) return `${player.name} bukan free agent.`;
  if (!org.activeDivisions.includes(player.division)) {
    return `Organisasimu belum punya divisi ${DIVISIONS[player.division].displayName}. Ekspansi dulu.`;
  }
  const roster = rosterOf(org, player.division);
  if (roster.length >= DIVISIONS[player.division].rosterSize) {
    return `Roster ${DIVISIONS[player.division].displayName} sudah penuh (${roster.length}/${DIVISIONS[player.division].rosterSize}).`;
  }
  if (org.budget < player.weeklySalary) {
    return `Budget tidak cukup untuk gaji ${player.name} (${fmt(player.weeklySalary)}/minggu).`;
  }
  player.orgId = org.id;
  player.contractWeeksLeft = 28;
  org.rosters[player.division] = [...roster, player.id];
  return `${player.name} resmi bergabung dengan ${org.name} (kontrak 28 minggu, gaji ${fmt(player.weeklySalary)}/minggu).`;
}

export function buyPlayer(state: WorldState, playerId: PlayerId): string {
  const org = controlledOrg(state);
  const player = state.players[playerId];
  if (!org) return 'Tidak ada organisasi yang kamu kendalikan.';
  if (!player) return 'Pemain tidak ditemukan.';
  if (player.isRetired) return `${player.name} sudah pensiun.`;
  if (player.orgId === null) return `${player.name} free agent — rekrut saja tanpa biaya transfer.`;
  if (player.orgId === org.id) return `${player.name} sudah pemainmu.`;
  const seller = state.organizations[player.orgId];
  if (!seller) return 'Organisasi pemilik pemain tidak ditemukan.';
  if (!org.activeDivisions.includes(player.division)) {
    return `Organisasimu belum punya divisi ${DIVISIONS[player.division].displayName}. Ekspansi dulu.`;
  }
  const roster = rosterOf(org, player.division);
  if (roster.length >= DIVISIONS[player.division].rosterSize) {
    return `Roster ${DIVISIONS[player.division].displayName} sudah penuh (${roster.length}/${DIVISIONS[player.division].rosterSize}).`;
  }
  const fee = playerValue(state, player);
  if (org.budget < fee) {
    return `Budget tidak cukup. ${seller.name} meminta ${fmt(fee)} untuk ${player.name}, budgetmu ${fmt(org.budget)}.`;
  }
  org.budget -= fee;
  seller.budget += fee;
  removeFromRoster(seller, player);
  player.orgId = org.id;
  player.contractWeeksLeft = Math.max(player.contractWeeksLeft, 28);
  player.morale = Math.min(100, player.morale + 5);
  org.rosters[player.division] = [...roster, player.id];
  return `${player.name} dibeli dari ${seller.name} seharga ${fmt(fee)}. Selamat datang di ${org.name}!`;
}

export function sellPlayer(state: WorldState, playerId: PlayerId): string {
  const org = controlledOrg(state);
  const player = state.players[playerId];
  if (!org) return 'Tidak ada organisasi yang kamu kendalikan.';
  if (!player) return 'Pemain tidak ditemukan.';
  if (player.orgId !== org.id) return `${player.name} bukan pemainmu.`;
  const price = Math.round(playerValue(state, player) * 0.8);
  const buyers = Object.values(state.organizations).filter(
    (o) =>
      o.id !== org.id &&
      o.activeDivisions.includes(player.division) &&
      rosterOf(o, player.division).length < DIVISIONS[player.division].rosterSize &&
      o.budget >= price,
  );
  if (buyers.length === 0) return `Tidak ada organisasi yang berminat membeli ${player.name} saat ini.`;
  const buyer = buyers[Math.floor(Math.random() * buyers.length)] as OrganizationEntity;
  removeFromRoster(org, player);
  buyer.budget -= price;
  org.budget += price;
  player.orgId = buyer.id;
  player.contractWeeksLeft = Math.max(player.contractWeeksLeft, 28);
  buyer.rosters[player.division] = [...rosterOf(buyer, player.division), player.id];
  return `${player.name} dijual ke ${buyer.name} seharga ${fmt(price)}.`;
}

export function releasePlayer(state: WorldState, playerId: PlayerId): string {
  const org = controlledOrg(state);
  const player = state.players[playerId];
  if (!org) return 'Tidak ada organisasi yang kamu kendalikan.';
  if (!player) return 'Pemain tidak ditemukan.';
  if (player.orgId !== org.id) return `${player.name} bukan pemainmu.`;
  const severance = player.weeklySalary * 2;
  if (org.budget < severance) {
    return `Budget tidak cukup untuk pesangon ${player.name} (${fmt(severance)}).`;
  }
  org.budget -= severance;
  removeFromRoster(org, player);
  player.orgId = null;
  player.contractWeeksLeft = 0;
  player.morale = Math.max(0, player.morale - 10);
  return `${player.name} dilepas dengan pesangon ${fmt(severance)}. Ia kini free agent.`;
}

export function expandDivision(state: WorldState, division: DivisionId): string {
  const org = controlledOrg(state);
  if (!org) return 'Tidak ada organisasi yang kamu kendalikan.';
  if (org.activeDivisions.includes(division)) {
    return `Divisi ${DIVISIONS[division].displayName} sudah aktif.`;
  }
  if (org.budget < DIVISION_EXPANSION_COST) {
    return `Budget tidak cukup untuk ekspansi (butuh ${fmt(DIVISION_EXPANSION_COST)}, budgetmu ${fmt(org.budget)}).`;
  }
  org.budget -= DIVISION_EXPANSION_COST;
  org.activeDivisions = [...org.activeDivisions, division];
  org.rosters[division] = [];
  org.delegation[division] = defaultDelegation();
  return `Divisi ${DIVISIONS[division].displayName} resmi dibuka! Rekrut pemain untuk mengisi roster.`;
}

const FACILITY_NAMES: Record<keyof OrgFacilities, string> = {
  gamingHouseLevel: 'Gaming House',
  analystLabLevel: 'Lab Analis',
  psychologistLevel: 'Psikolog Olahraga',
  mediaStudioLevel: 'Studio Media',
};

export function upgradeFacility(state: WorldState, key: keyof OrgFacilities): string {
  const org = controlledOrg(state);
  if (!org) return 'Tidak ada organisasi yang kamu kendalikan.';
  const level = org.facilities[key];
  if (level >= 5) return `${FACILITY_NAMES[key]} sudah level maksimum (5).`;
  const cost = FACILITY_UPGRADE_COST(level);
  if (org.budget < cost) {
    return `Budget tidak cukup untuk upgrade ${FACILITY_NAMES[key]} (butuh ${fmt(cost)}, budgetmu ${fmt(org.budget)}).`;
  }
  org.budget -= cost;
  org.facilities[key] = level + 1;
  return `${FACILITY_NAMES[key]} naik ke level ${level + 1} (biaya ${fmt(cost)}).`;
}
