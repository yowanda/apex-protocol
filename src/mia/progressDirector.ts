import { generateProceduralPlayer } from '../core/playerGenerator';
import { SeededRng } from '../core/prng';
import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { calculateFacilityUpgradeCost, calculateTransferFee, getPlayerAverageStat } from '../core/orgOperations';
import { DivisionId } from '../types/core';
import { FairDifficultyTier } from '../types/mia';
import { StaffTrait } from '../types/staff';
import { WorldState } from '../types/worldState';

export interface PatchNoteSummary {
  divisionId: DivisionId;
  newPatchVersion: string;
  nerfedTactic: string;
  buffedTactic: string;
  reason: string;
}

export interface MiaTalentReport {
  totalGenerated: number;
  wonderkidName: string | null;
  wonderkidDivision: DivisionId | null;
  wonderkidPotential: number | null;
  newStaffCount: number;
  summary: string;
}

const MIA_STAFF_FIRST = ['Kenzo', 'Tariq', 'Mei', 'Rizal', 'Hanna', 'Lucas', 'Sora', 'Bintang'];
const MIA_STAFF_LAST = ['Tanaka', 'Pratama', 'Kowalski', 'Vance', 'Sato', 'Wijaya', 'Park', 'Chen'];
const MIA_STAFF_TRAITS: readonly StaffTrait[] = [
  'CALM_UNDER_PRESSURE',
  'DISCIPLINARIAN',
  'MEDIA_SAVVY',
  'YOUTH_DEVELOPER',
  'BUDGET_HAWK',
];

export function evaluateProgressDirectives(state: WorldState): void {
  const { mia, date } = state;
  for (const [divKey, wr] of Object.entries(mia.playerProfile.recentWinRateByDiv)) {
    const divId = divKey as DivisionId;
    const hasPreferredStyle = Boolean(mia.playerProfile.preferredStyleByDiv[divId]);
    if (hasPreferredStyle && wr !== undefined && wr >= 0.75) {
      const alreadyArmed = mia.activeDirectives.some(
        (d) => d.type === 'COUNTER_META' && d.targetDivision === divId && d.status === 'ARMED'
      );
      if (!alreadyArmed) {
        mia.activeDirectives.push({
          id: `dir_meta_${divId}_s${date.season}`,
          type: 'COUNTER_META',
          targetDivision: divId,
          reason: `Dominasi win rate ${(wr * 100).toFixed(0)}% di ${divId.toUpperCase()} memicu penyesuaian patch.`,
          status: 'ARMED',
          triggerSeason: date.season,
          triggerWeek: 13,
        });
      }
    }
  }
}

export function generateSeasonalPatches(
  state: WorldState,
  rng: SeededRng
): PatchNoteSummary[] {
  const summaries: PatchNoteSummary[] = [];
  const nextVersion = `v${state.date.season + 1}.0`;

  for (const divId of Object.keys(DIVISION_REGISTRY) as DivisionId[]) {
    const mod = DIVISION_REGISTRY[divId];
    const meta = state.divisionMeta[divId];
    if (!meta) continue;

    const counterDir = state.mia.activeDirectives.find(
      (d) => d.type === 'COUNTER_META' && d.targetDivision === divId && d.status === 'ARMED'
    );

    const preferred = state.mia.playerProfile.preferredStyleByDiv[divId];
    const nerfedTactic =
      counterDir && preferred && mod.tactics.includes(preferred)
        ? preferred
        : rng.pick(mod.tactics) ?? mod.tactics[0];

    const otherTactics = mod.tactics.filter((t) => t !== nerfedTactic);
    const buffedTactic = rng.pick(otherTactics) ?? mod.tactics[0];

    for (const tactic of mod.tactics) {
      const prev = meta.metaModifiers[tactic] ?? 1.0;
      let next = prev * 0.6 + 1.0 * 0.4;
      if (tactic === nerfedTactic) next -= 0.1;
      if (tactic === buffedTactic) next += 0.1;
      meta.metaModifiers[tactic] = Number(clamp(next, 0.82, 1.18).toFixed(2));
    }

    meta.activePatch = nextVersion;
    meta.lastPatchSeason = state.date.season;

    if (counterDir) {
      counterDir.status = 'EXECUTED';
    }

    summaries.push({
      divisionId: divId,
      newPatchVersion: nextVersion,
      nerfedTactic,
      buffedTactic,
      reason: counterDir
        ? `Respons adaptif MIA terhadap dominasi gaya ${nerfedTactic}.`
        : 'Rotasi keseimbangan meta musiman reguler.',
    });
  }

  return summaries;
}

/**
 * MIA Endless Talent Pipeline:
 * Dipanggil setiap Off-Season agar ekosistem game selalu hidup & tidak pernah kehabisan pemain/staf.
 * - Menganalisis jumlah Free Agent tiap divisi & jumlah pemain pensiun.
 * - Memproduksi kelas rookie baru lewat procedural generator (nama, negara, role, potensi).
 * - Melahirkan 1 "MIA Generational Wonderkid" (PA 90-97) tiap musim untuk diburu semua tim.
 * - Menjaga bursa Asisten Manajer tetap memiliki kandidat segar.
 */
export function runMiaSeasonalTalentPipeline(
  state: WorldState,
  rng: SeededRng,
  retiredCount: number
): MiaTalentReport {
  const allDivs = Object.keys(DIVISION_REGISTRY) as DivisionId[];
  let totalGenerated = 0;

  const wonderkidDiv = rng.pick(allDivs) ?? 'moba';
  let wonderkidName: string | null = null;
  let wonderkidPotential: number | null = null;

  for (const divId of allDivs) {
    const mod = DIVISION_REGISTRY[divId];
    const currentFaCount = Object.values(state.players).filter(
      (p) => !p.isRetired && p.orgId === null && p.division === divId
    ).length;

    // Pastikan tiap divisi punya minimal 6 Free Agent + regenerasi rutin minimal 2-4 rookie per musim
    const deficit = Math.max(0, 6 - currentFaCount);
    const retiredRepl = Math.ceil(retiredCount / allDivs.length);
    const spawnCount = clamp(Math.max(2, deficit, retiredRepl), 2, 5);

    for (let i = 0; i < spawnCount; i += 1) {
      const isWonderkid = divId === wonderkidDiv && i === 0;
      const role = mod.roles[(state.date.season + i) % mod.roles.length];
      const uniqueId = `plr_mia_s${state.date.season}_${divId}_${i}_${rng.nextInt(1000, 9999)}`;

      const rookie = generateProceduralPlayer({
        id: uniqueId,
        division: divId,
        role,
        orgId: null,
        tier: isWonderkid ? 2 : 3,
        rng,
        isUserWonderkid: isWonderkid,
      });

      rookie.age = rng.nextInt(16, 18);
      if (isWonderkid) {
        rookie.potential = rng.nextInt(90, 97);
        rookie.traits = ['MIA_WONDERKID', 'ROOKIE_PRODIGY'];
        wonderkidName = rookie.name;
        wonderkidPotential = rookie.potential;
      } else if (!rookie.traits.includes('ROOKIE_PRODIGY')) {
        rookie.traits = [...rookie.traits, 'ROOKIE_PRODIGY'];
      }

      state.players[uniqueId] = rookie;
      totalGenerated += 1;
    }
  }

  // Jaga bursa staf tetap punya minimal 4 kandidat aktif
  const freeStaffCount = Object.values(state.staff).filter((s) => s.orgId === null).length;
  let newStaffCount = 0;
  if (freeStaffCount < 4) {
    const neededStaff = 4 - freeStaffCount;
    for (let i = 0; i < neededStaff; i += 1) {
      const stfId = `stf_mia_s${state.date.season}_${i}_${rng.nextInt(100, 999)}`;
      const specialty: DivisionId | 'GENERALIST' =
        i % 2 === 0 ? rng.pick(allDivs) ?? 'moba' : 'GENERALIST';
      state.staff[stfId] = {
        id: stfId,
        name: `${rng.pick(MIA_STAFF_FIRST) ?? 'Coach'} ${rng.pick(MIA_STAFF_LAST) ?? 'Apex'}`,
        age: rng.nextInt(25, 39),
        role: 'ASSISTANT_MANAGER',
        orgId: null,
        assignedDivision: null,
        specialty,
        weeklySalary: rng.nextInt(750, 1550),
        contractWeeksLeft: 0,
        stats: {
          administration: rng.nextInt(9, 18),
          manManagement: rng.nextInt(9, 18),
          tacticalExecution: rng.nextInt(9, 17),
        },
        traits: [rng.pick(MIA_STAFF_TRAITS) ?? 'YOUTH_DEVELOPER'],
      };
      newStaffCount += 1;
    }
  }

  const summary = wonderkidName
    ? `MIA Talent Pipeline meluncurkan ${totalGenerated} rookie baru ke bursa transfer! Sorotan utama: ${wonderkidName} (${wonderkidDiv.toUpperCase()}, PA ${wonderkidPotential}).`
    : `MIA Talent Pipeline meluncurkan ${totalGenerated} rookie baru untuk menjaga keseimbangan liga.`;

  return {
    totalGenerated,
    wonderkidName,
    wonderkidDivision: wonderkidName ? wonderkidDiv : null,
    wonderkidPotential,
    newStaffCount,
    summary,
  };
}


/**
 * MIA Fair Difficulty Brain (Weekly):
 * Menggerakkan latihan organik klub AI tiap pekan secara fair (dibatasi potential & umur pemain AI)
 * agar lawan tidak stagnan di stat Musim 1 sementara pemain terus melatih skuadnya.
 */
export function runMiaWeeklyAiDevelopment(state: WorldState, rng: SeededRng): void {
  const parity = state.mia.fairDifficulty?.leagueParityIndex ?? 1.0;
  // Peluang +1 stat per minggu per pemain muda/prime AI (sangat fair, ~12%-18%, selalu <= potential)
  const trainChance = clamp(0.11 * parity, 0.08, 0.2);

  for (const org of Object.values(state.organizations)) {
    if (org.id === state.controlledOrgId) continue;

    const labBonus = org.facilities.analystLabLevel * 0.015;
    for (const divId of org.activeDivisions) {
      const rosterIds = org.rosters[divId] ?? [];
      for (const pId of rosterIds) {
        const p = state.players[pId];
        if (!p || p.isRetired || p.age > p.peakAgeRange[1]) continue;

        if (rng.next() < trainChance + labBonus) {
          const statKeys: Array<keyof typeof p.stats> = [
            'mechanics',
            'macro',
            'composure',
            'synergy',
            'consistency',
          ];
          const pickedKey = rng.pick(statKeys) ?? 'mechanics';
          if (p.stats[pickedKey] < p.potential) {
            p.stats[pickedKey] = clamp(p.stats[pickedKey] + 1, 1, p.potential);
          }
        }
      }
    }
  }
}

/**
 * MIA Fair World Progression & Difficulty Calibration (Off-Season):
 * MIA bertindak sebagai otak utama yang adil:
 * 1. Menilai tingkat dominasi liga pemain untuk menentukan skala kompetisi (BALANCED -> APEX_ELITE).
 * 2. Tidak pernah memberi buff curang; sebaliknya, klub AI yang punya kas sehat secara sah
 *    berinvestasi meng-upgrade fasilitas dan merekrut Free Agent/Wonderkid terbaik memakai budget mereka sendiri.
 */
export function runMiaFairWorldProgression(state: WorldState, rng: SeededRng): void {
  const wrList = Object.values(state.mia.playerProfile.recentWinRateByDiv).filter(
    (v): v is number => v !== undefined
  );
  const avgWr = wrList.length > 0 ? wrList.reduce((s, v) => s + v, 0) / wrList.length : 0.5;
  const userOrg = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const userTrophies = state.careerHistory.trophies.length;

  const prevParity = state.mia.fairDifficulty?.leagueParityIndex ?? 1.0;
  let delta = 0;
  if (avgWr >= 0.72) delta = 0.08;
  else if (avgWr >= 0.6) delta = 0.04;
  else if (avgWr <= 0.35) delta = -0.06;
  else if (avgWr <= 0.45) delta = -0.03;

  // Tier tinggi & koleksi trofi juga menjaga kompetisi tetap menantang
  const tierFloor = userOrg?.tier === 4 ? 1.1 : userOrg?.tier === 1 ? 1.05 : 0.92;
  const nextParity = Number(clamp(prevParity + delta + (userTrophies >= 2 ? 0.02 : 0), tierFloor, 1.25).toFixed(2));

  const tierLabel: FairDifficultyTier =
    nextParity >= 1.18
      ? 'APEX_ELITE'
      : nextParity >= 1.1
        ? 'CHALLENGING'
        : nextParity >= 1.02
          ? 'COMPETITIVE'
          : 'BALANCED';

  let aiUpgrades = 0;
  let aiSignings = 0;

  // Klub AI dengan budget sehat secara sah berinvestasi fasilitas & scouting Free Agent
  const freeAgents = Object.values(state.players).filter(
    (p) => !p.isRetired && p.orgId === null && p.id !== state.controlledPlayerId
  );

  for (const org of Object.values(state.organizations)) {
    if (org.id === state.controlledOrgId) continue;

    // 1. Investasi fasilitas sah memakai kas sendiri (maks Lv 4)
    if (org.budget >= 48000 && rng.next() < 0.45 * nextParity) {
      const facKeys: Array<keyof typeof org.facilities> = [
        'gamingHouseLevel',
        'analystLabLevel',
        'psychologistLevel',
      ];
      const facKey = rng.pick(facKeys) ?? 'analystLabLevel';
      const curLv = org.facilities[facKey];
      const cost = calculateFacilityUpgradeCost(curLv);
      if (curLv < 4 && org.budget >= cost + 20000) {
        org.budget -= cost;
        org.facilities[facKey] = curLv + 1;
        aiUpgrades += 1;
      }
    }

    // 2. Scouting & upgrade 1 slot terlemah memakai kas sendiri (tidak curang)
    if (org.budget >= 35000 && rng.next() < 0.4 * nextParity) {
      const divId = rng.pick(org.activeDivisions) ?? 'moba';
      const rosterIds = org.rosters[divId] ?? [];
      const rosterPlayers = rosterIds
        .map((id) => state.players[id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p) && !p.isRetired);

      if (rosterPlayers.length > 0) {
        rosterPlayers.sort((a, b) => getPlayerAverageStat(a) - getPlayerAverageStat(b));
        const weakest = rosterPlayers[0];
        const weakestOvr = getPlayerAverageStat(weakest);

        const bestCandidate = freeAgents
          .filter(
            (fa) =>
              fa.orgId === null &&
              fa.division === divId &&
              (getPlayerAverageStat(fa) >= weakestOvr + 3 || fa.potential >= weakest.potential + 8)
          )
          .sort((a, b) => b.potential + getPlayerAverageStat(b) - (a.potential + getPlayerAverageStat(a)))[0];

        if (bestCandidate) {
          const fee = calculateTransferFee(bestCandidate);
          if (org.budget >= fee + 15000) {
            org.budget -= fee;
            // Lepas pemain terlemah ke Free Agent
            weakest.orgId = null;
            weakest.contractWeeksLeft = 0;
            // Rekrut kandidat baru
            bestCandidate.orgId = org.id;
            bestCandidate.contractWeeksLeft = 28;
            org.rosters[divId] = rosterIds
              .filter((id) => id !== weakest.id)
              .concat(bestCandidate.id);
            aiSignings += 1;
          }
        }
      }
    }
  }

  state.mia.fairDifficulty = {
    leagueParityIndex: nextParity,
    tierLabel,
    lastAuditSummary: `Liga berstatus ${tierLabel.replace('_', ' ')} (Parity ${nextParity.toFixed(2)}x). Klub rival melakukan ${aiSignings} rekrutmen & ${aiUpgrades} upgrade fasilitas sah dengan kas mereka sendiri.`,
  };
}
