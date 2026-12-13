import { clamp } from '../divisions/helpers';
import { DelegationReport } from '../types/staff';
import { WorldState } from '../types/worldState';
import { SeededRng } from './prng';

export function runWeeklyStaffDelegations(
  state: WorldState,
  rng: SeededRng
): DelegationReport[] {
  const reports: DelegationReport[] = [];
  if (state.activeMode !== 'MANAGER_CAREER' || !state.controlledOrgId) {
    state.weeklyDelegationLogs = reports;
    return reports;
  }

  const org = state.organizations[state.controlledOrgId];
  if (!org) {
    state.weeklyDelegationLogs = reports;
    return reports;
  }

  for (const divId of org.activeDivisions) {
    const cfg = org.delegation[divId];
    if (!cfg) continue;

    const roster = (org.rosters[divId] ?? [])
      .map((id) => state.players[id])
      .filter((p) => Boolean(p) && !p.isRetired);

    if (cfg.trainingSchedule !== 'PLAYER') {
      const staff = state.staff[cfg.trainingSchedule];
      if (staff && roster.length > 0) {
        const eff = staff.stats.administration / 20;
        for (const p of roster) {
          if (p.stamina < 45) {
            p.stamina = clamp(p.stamina + 10, 0, 100);
          } else if (rng.next() < 0.35 + eff * 0.4 && p.stats.mechanics < p.potential) {
            p.stats.mechanics = clamp(p.stats.mechanics + 1, 1, p.potential);
            p.stamina = clamp(p.stamina - 4, 0, 100);
          }
        }
        reports.push({
          staffId: staff.id,
          staffName: staff.name,
          division: divId,
          task: 'trainingSchedule',
          summary: `${staff.name} mengatur jadwal latihan & rotasi istirahat skuad ${divId.toUpperCase()}.`,
        });
      }
    }

    if (cfg.scrimBooking !== 'PLAYER') {
      const staff = state.staff[cfg.scrimBooking];
      if (staff && roster.length > 0) {
        const chance = 0.3 + (staff.stats.tacticalExecution / 20) * 0.45;
        for (const p of roster) {
          if (rng.next() < chance && p.stats.synergy < p.potential) {
            p.stats.synergy = clamp(p.stats.synergy + 1, 1, p.potential);
          }
        }
        reports.push({
          staffId: staff.id,
          staffName: staff.name,
          division: divId,
          task: 'scrimBooking',
          summary: `${staff.name} menjadwalkan scrim mingguan & menjaga sinergi tim.`,
        });
      }
    }

    if (cfg.mediaResponses !== 'PLAYER') {
      const staff = state.staff[cfg.mediaResponses];
      if (staff) {
        const repGain = staff.traits.includes('MEDIA_SAVVY') ? 2 : 1;
        org.brandReputation = clamp(org.brandReputation + repGain, 0, 100);
        reports.push({
          staffId: staff.id,
          staffName: staff.name,
          division: divId,
          task: 'mediaResponses',
          summary: `${staff.name} menangani sesi pers (Brand Reputation +${repGain}).`,
        });
      }
    }

    if (cfg.minorContracts !== 'PLAYER') {
      const staff = state.staff[cfg.minorContracts];
      if (staff) {
        let renewed = 0;
        for (const p of roster) {
          if (p.contractWeeksLeft <= 3 && p.weeklySalary <= 1200) {
            p.contractWeeksLeft += 14;
            renewed += 1;
          }
        }
        if (renewed > 0) {
          reports.push({
            staffId: staff.id,
            staffName: staff.name,
            division: divId,
            task: 'minorContracts',
            summary: `${staff.name} memperpanjang kontrak ${renewed} pemain minor (+14 minggu).`,
          });
        }
      }
    }
  }

  state.weeklyDelegationLogs = reports;
  return reports;
}
