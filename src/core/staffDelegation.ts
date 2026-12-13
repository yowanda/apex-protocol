// APEX PROTOCOL — asisten manajer & delegasi tugas
import type {
  DelegationAssignee, DelegationReport, DivisionDelegationConfig, DivisionId,
  OrganizationEntity, StaffEntity, StaffId, WorldState,
} from '../types';
import { DIVISIONS } from '../divisions';
import { Prng } from './prng';

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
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

export function hireStaff(state: WorldState, staffId: StaffId, division: DivisionId): string {
  const org = controlledOrg(state);
  const staff = state.staff[staffId];
  if (!org) return 'Tidak ada organisasi yang kamu kendalikan.';
  if (!staff) return 'Staf tidak ditemukan.';
  if (staff.orgId !== null) return `${staff.name} sudah bekerja di organisasi lain.`;
  if (!org.activeDivisions.includes(division)) {
    return `Organisasimu belum punya divisi ${DIVISIONS[division].displayName}.`;
  }
  if (org.budget < staff.weeklySalary) {
    return `Budget tidak cukup untuk gaji ${staff.name} (${fmt(staff.weeklySalary)}/minggu).`;
  }
  staff.orgId = org.id;
  staff.assignedDivision = division;
  if (staff.contractWeeksLeft <= 0) staff.contractWeeksLeft = 28;
  org.staffIds = [...org.staffIds, staff.id];
  return `${staff.name} direkrut sebagai asisten manajer divisi ${DIVISIONS[division].displayName} (gaji ${fmt(staff.weeklySalary)}/minggu).`;
}

export function fireStaff(state: WorldState, staffId: StaffId): string {
  const org = controlledOrg(state);
  const staff = state.staff[staffId];
  if (!org) return 'Tidak ada organisasi yang kamu kendalikan.';
  if (!staff) return 'Staf tidak ditemukan.';
  if (staff.orgId !== org.id) return `${staff.name} bukan stafmu.`;
  org.staffIds = org.staffIds.filter((id) => id !== staffId);
  for (const division of org.activeDivisions) {
    const config = org.delegation[division];
    if (!config) continue;
    (Object.keys(config) as (keyof DivisionDelegationConfig)[]).forEach((task) => {
      if (config[task] === staffId) config[task] = 'PLAYER';
    });
  }
  staff.orgId = null;
  staff.assignedDivision = null;
  staff.contractWeeksLeft = 0;
  return `${staff.name} diberhentikan. Semua tugas delegasinya kembali ke tanganmu.`;
}

export function setDelegation(
  state: WorldState,
  division: DivisionId,
  task: keyof DivisionDelegationConfig,
  assignee: DelegationAssignee,
): void {
  const org = controlledOrg(state);
  if (!org) return;
  if (!org.delegation[division]) org.delegation[division] = defaultDelegation();
  const config = org.delegation[division] as DivisionDelegationConfig;
  config[task] = assignee;
}

const TASK_STAT: Record<keyof DivisionDelegationConfig, keyof StaffEntity['stats']> = {
  trainingSchedule: 'manManagement',
  scrimBooking: 'tacticalExecution',
  mediaResponses: 'administration',
  minorContracts: 'administration',
  matchControl: 'tacticalExecution',
};

const TRAIT_BONUS: Partial<Record<keyof DivisionDelegationConfig, StaffEntity['traits'][number]>> = {
  trainingSchedule: 'DISCIPLINARIAN',
  scrimBooking: 'CALM_UNDER_PRESSURE',
  mediaResponses: 'MEDIA_SAVVY',
  minorContracts: 'BUDGET_HAWK',
  matchControl: 'CALM_UNDER_PRESSURE',
};

export function runDelegation(state: WorldState, prng: Prng): DelegationReport[] {
  const reports: DelegationReport[] = [];
  const org = controlledOrg(state);
  if (!org) return reports;

  for (const division of org.activeDivisions) {
    const config = org.delegation[division];
    if (!config) continue;
    const rosterIds = org.rosters[division] ?? [];
    const roster = rosterIds
      .map((id) => state.players[id])
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    for (const task of Object.keys(config) as (keyof DivisionDelegationConfig)[]) {
      const assignee = config[task];
      if (assignee === 'PLAYER') continue;
      const staff = state.staff[assignee];
      if (!staff || staff.orgId !== org.id) continue;

      const stat = staff.stats[TASK_STAT[task]];
      let effectiveness = stat / 20;
      if (staff.specialty === division) effectiveness += 0.15;
      else if (staff.specialty === 'GENERALIST') effectiveness += 0.05;
      const trait = TRAIT_BONUS[task];
      if (trait && staff.traits.includes(trait)) effectiveness += 0.05;
      if (task === 'trainingSchedule' && staff.traits.includes('YOUTH_DEVELOPER')) effectiveness += 0.05;
      effectiveness = clamp(effectiveness, 0.05, 1.2);

      // Staf lemah bisa blunder.
      const mistakeChance = stat < 10 ? (10 - stat) * 0.03 : 0;
      const mistake = prng.chance(mistakeChance);
      const divName = DIVISIONS[division].displayName;
      let summary = '';
      const impact: DelegationReport['impact'] = {};

      switch (task) {
        case 'trainingSchedule': {
          if (mistake) {
            roster.forEach((p) => { p.stamina = clamp(p.stamina - 6, 0, 100); p.morale = clamp(p.morale - 4, 0, 100); });
            impact.staminaDelta = -6; impact.moraleDelta = -4;
            summary = `${staff.name} menyusun jadwal latihan ${divName} terlalu padat — roster kelelahan.`;
          } else {
            const staminaGain = Math.round(2 + effectiveness * 4);
            const moraleGain = Math.round(1 + effectiveness * 3);
            roster.forEach((p) => {
              p.stamina = clamp(p.stamina + staminaGain, 0, 100);
              p.morale = clamp(p.morale + moraleGain, 0, 100);
            });
            impact.staminaDelta = staminaGain; impact.moraleDelta = moraleGain;
            summary = `${staff.name} mengatur latihan & istirahat ${divName}: stamina +${staminaGain}, morale +${moraleGain}.`;
          }
          break;
        }
        case 'scrimBooking': {
          if (mistake) {
            roster.forEach((p) => { p.morale = clamp(p.morale - 5, 0, 100); });
            impact.moraleDelta = -5;
            summary = `${staff.name} salah booking scrim ${divName} — lawan membatalkan sepihak, morale turun.`;
          } else {
            const moraleGain = Math.round(1 + effectiveness * 3);
            roster.forEach((p) => { p.morale = clamp(p.morale + moraleGain, 0, 100); });
            impact.moraleDelta = moraleGain;
            summary = `${staff.name} mengamankan scrim berkualitas untuk ${divName}: morale +${moraleGain}.`;
            if (prng.chance(0.3 + effectiveness * 0.4)) {
              const bonus = Math.round(200 + effectiveness * 800);
              org.budget += bonus;
              impact.budgetDelta = bonus;
              summary += ` Partner scrim membayar fee ${fmt(bonus)}.`;
            }
          }
          break;
        }
        case 'mediaResponses': {
          if (mistake) {
            org.brandReputation = clamp(org.brandReputation - 2, 0, 100);
            summary = `${staff.name} salah bicara di konferensi pers ${divName} — reputasi brand -2.`;
          } else {
            const repGain = Math.max(1, Math.round(effectiveness * 3));
            org.brandReputation = clamp(org.brandReputation + repGain, 0, 100);
            summary = `${staff.name} menangani media ${divName} dengan rapi: reputasi brand +${repGain}.`;
            if (prng.chance(0.25 + effectiveness * 0.35)) {
              const bonus = Math.round(300 + effectiveness * 900);
              org.budget += bonus;
              impact.budgetDelta = bonus;
              summary += ` Konten sponsor masuk ${fmt(bonus)}.`;
            }
          }
          break;
        }
        case 'minorContracts': {
          const expiring = roster.filter((p) => p.contractWeeksLeft <= 4);
          if (mistake && expiring.length > 0) {
            summary = `${staff.name} lupa mengurus perpanjangan kontrak ${divName} — ${expiring.length} pemain hampir habis kontraknya!`;
          } else if (expiring.length === 0) {
            summary = `${staff.name} memeriksa kontrak ${divName}: semua aman, tidak ada yang perlu diperpanjang.`;
          } else {
            expiring.forEach((p) => { p.contractWeeksLeft += 14; });
            summary = `${staff.name} memperpanjang kontrak ${expiring.length} pemain ${divName} (+14 minggu): ${expiring.map((p) => p.name).join(', ')}.`;
          }
          break;
        }
        case 'matchControl': {
          summary = `${staff.name} siap mengendalikan match ${divName} minggu ini (eksekusi taktik saat pertandingan).`;
          break;
        }
      }

      reports.push({ week: state.date.week, staffId: staff.id, division, task, summary, impact });
    }
  }
  return reports;
}
