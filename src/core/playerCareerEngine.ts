import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { getAbsoluteWeek } from '../mia/eventDirector';
import { DivisionId, OrgId, ProgressionTier } from '../types/core';
import {
  PlayerCareerState,
  PlayerWeeklyActionType,
  RetireToManagerOptions,
} from '../types/playerCareer';
import { OrganizationEntity, WorldState } from '../types/worldState';
import { createInitialBoardState } from './boardEngine';
import { getPlayerAverageStat } from './orgOperations';
import { applyPotentialDrivenGrowth, generateProceduralPlayer } from './playerGenerator';
import { getEquippedTrainerBonuses } from './gachaDlcEngine';
import { SeededRng } from './prng';

export interface PlayerTransferOffer {
  orgId: OrgId;
  orgName: string;
  shortCode: string;
  tier: ProgressionTier;
  offeredSalary: number;
  signingBonus: number;
  eligible: boolean;
  requirementNote: string;
}

export function createInitialPlayerCareerState(): PlayerCareerState {
  return {
    maxWeeklyEnergy: 3,
    remainingEnergy: 3,
    personalWealth: 4500,
    weeklyActionLogs: [],
    retiredFromPlayerId: null,
  };
}

export function processWeeklyPlayerCareerReset(state: WorldState): void {
  if (state.activeMode !== 'PLAYER_CAREER' || !state.controlledPlayerId) return;

  const player = state.players[state.controlledPlayerId];
  if (player && !player.isRetired) {
    state.playerCareer.personalWealth += player.weeklySalary;
  }

  state.playerCareer.remainingEnergy = state.playerCareer.maxWeeklyEnergy;
  state.playerCareer.weeklyActionLogs = [];
}

export function performPlayerWeeklyAction(
  state: WorldState,
  action: PlayerWeeklyActionType,
  rng: SeededRng
): string {
  if (state.activeMode !== 'PLAYER_CAREER' || !state.controlledPlayerId) {
    throw new Error('Aksi ini hanya tersedia di mode Player Career.');
  }

  const player = state.players[state.controlledPlayerId];
  if (!player || player.isRetired) {
    throw new Error('Karakter pemain tidak ditemukan atau sudah pensiun.');
  }

  if (state.playerCareer.remainingEnergy <= 0) {
    throw new Error('Energi mingguan habis. Tekan Continue untuk masuk pekan berikutnya.');
  }

  if (action !== 'REST' && player.stamina < 15) {
    throw new Error('Stamina terlalu rendah (<15%). Ambil aksi Istirahat terlebih dahulu.');
  }

  state.playerCareer.remainingEnergy -= 1;
  const prof = state.mia.playerProfile;
  const trnBonus = getEquippedTrainerBonuses(state);
  player.lastStatGains = {};
  let summary = '';

  switch (action) {
    case 'TRAIN_MECHANICS': {
      const gains = applyPotentialDrivenGrowth(
        player,
        ['mechanics', 'consistency', 'composure'],
        Math.round(75 * trnBonus.xpMultiplier),
        rng
      );
      player.stamina = clamp(player.stamina - 14, 0, 100);
      prof.discipline = clamp(prof.discipline + 0.02, 0, 1);

      const gainText = Object.entries(gains)
        .map(([k, v]) => `${k.toUpperCase()} +${v}`)
        .join(', ');

      summary = gainText
        ? `Latihan Mekanik menembus potensi! ${gainText} (XP ${player.xp ?? 0}%, Stamina -14).`
        : `Latihan Mekanik menambah XP potensi (${player.xp ?? 0}/100, Stamina -14).`;
      break;
    }

    case 'REVIEW_VOD': {
      const gains = applyPotentialDrivenGrowth(
        player,
        ['macro', 'composure', 'synergy'],
        Math.round(78 * trnBonus.xpMultiplier),
        rng
      );
      player.stamina = clamp(player.stamina - 9, 0, 100);
      prof.discipline = clamp(prof.discipline + 0.03, 0, 1);

      const gainText = Object.entries(gains)
        .map(([k, v]) => `${k.toUpperCase()} +${v}`)
        .join(', ');

      summary = gainText
        ? `Review VOD & Analisis MIA sukses! ${gainText} (XP ${player.xp ?? 0}%, Stamina -9).`
        : `Review VOD memperdalam pemahaman makro (XP ${player.xp ?? 0}/100, Stamina -9).`;
      break;
    }

    case 'STREAMING': {
      const payout = Math.round(450 + player.reputation * 22 + rng.nextInt(50, 350));
      const repGain = rng.nextInt(2, 4);

      state.playerCareer.personalWealth += payout;
      player.reputation = clamp(player.reputation + repGain, 0, 100);
      player.stamina = clamp(player.stamina - 11, 0, 100);
      player.morale = clamp(player.morale + 3, 0, 100);
      applyPotentialDrivenGrowth(player, ['composure', 'synergy'], 22, rng);
      prof.commercialFocus = clamp(prof.commercialFocus + 0.04, 0, 1);

      summary = `Sesi Live Streaming: +$${payout.toLocaleString('en-US')}, Reputasi +${repGain}, Moral +3 (Stamina -11).`;
      break;
    }

    case 'REST': {
      const staminaGain = rng.nextInt(22, 30) + trnBonus.recoveryBonus;
      const moraleGain = rng.nextInt(6, 10) + trnBonus.moraleBonus;

      player.stamina = clamp(player.stamina + staminaGain, 0, 100);
      player.morale = clamp(player.morale + moraleGain, 0, 100);
      prof.riskAppetite = clamp(prof.riskAppetite - 0.01, 0, 1);

      summary = `Istirahat & Pemulihan Total: Stamina +${staminaGain}, Moral +${moraleGain}.`;
      break;
    }
  }

  state.playerCareer.weeklyActionLogs.unshift({
    week: state.date.week,
    action,
    summary,
  });

  return summary;
}

export function getAvailablePlayerTransferOffers(state: WorldState): PlayerTransferOffer[] {
  if (state.activeMode !== 'PLAYER_CAREER' || !state.controlledPlayerId) return [];
  const player = state.players[state.controlledPlayerId];
  if (!player || player.isRetired) return [];

  const ovr = getPlayerAverageStat(player);

  return Object.values(state.organizations)
    .filter((o) => o.id !== player.orgId && o.activeDivisions.includes(player.division))
    .map((org) => {
      const minOvr = org.tier === 1 || org.tier === 4 ? 72 : org.tier === 2 ? 60 : 45;
      const minRep = org.tier === 1 || org.tier === 4 ? 50 : org.tier === 2 ? 25 : 0;
      const eligible = ovr >= minOvr && player.reputation >= minRep;

      const offeredSalary =
        org.tier === 1 || org.tier === 4
          ? Math.max(2600, Math.round(ovr * 42))
          : org.tier === 2
            ? Math.max(1400, Math.round(ovr * 26))
            : Math.max(650, Math.round(ovr * 14));

      return {
        orgId: org.id,
        orgName: org.name,
        shortCode: org.shortCode,
        tier: org.tier,
        offeredSalary,
        signingBonus: offeredSalary * 2,
        eligible,
        requirementNote: eligible
          ? 'Memenuhi syarat rekrutmen'
          : `Butuh OVR >= ${minOvr} & Reputasi >= ${minRep}`,
      };
    })
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.offeredSalary - a.offeredSalary);
}

export function transferPlayerToOrg(state: WorldState, targetOrgId: OrgId): void {
  if (state.activeMode !== 'PLAYER_CAREER' || !state.controlledPlayerId) {
    throw new Error('Hanya tersedia di mode Player Career.');
  }
  const player = state.players[state.controlledPlayerId];
  if (!player || player.isRetired) throw new Error('Atlet tidak aktif.');

  const currentAbs = getAbsoluteWeek(state.date);
  const lastAbs = state.playerCareer.lastTransferAbsWeek ?? -999;
  const weeksLeftCd = 14 - (currentAbs - lastAbs);
  if (weeksLeftCd > 0) {
    throw new Error(
      `Cooldown transfer aktif: tunggu ${weeksLeftCd} minggu lagi sebelum pindah tim.`
    );
  }

  const offer = getAvailablePlayerTransferOffers(state).find((o) => o.orgId === targetOrgId);
  if (!offer || !offer.eligible) {
    throw new Error('Belum memenuhi syarat kontrak dari organisasi ini.');
  }

  if (player.orgId && state.organizations[player.orgId]) {
    const oldOrg = state.organizations[player.orgId];
    const oldRoster = oldOrg.rosters[player.division];
    if (oldRoster) {
      oldOrg.rosters[player.division] = oldRoster.filter((id) => id !== player.id);
    }
  }

  const targetOrg = state.organizations[targetOrgId];
  const targetRoster = targetOrg.rosters[player.division] ?? [];
  targetOrg.rosters[player.division] = [...targetRoster, player.id];

  player.orgId = targetOrgId;
  player.weeklySalary = offer.offeredSalary;
  player.contractWeeksLeft = 28;
  player.morale = clamp(player.morale + 10, 0, 100);
  const bonusPaid = Math.min(offer.signingBonus, Math.max(0, Math.round(targetOrg.budget * 0.25)));
  targetOrg.budget -= bonusPaid;
  state.playerCareer.personalWealth += bonusPaid;
  state.playerCareer.lastTransferAbsWeek = currentAbs;
  state.controlledOrgId = targetOrgId;
}

export function retirePlayerToManager(
  state: WorldState,
  options: RetireToManagerOptions,
  rng: SeededRng
): void {
  if (state.activeMode !== 'PLAYER_CAREER' || !state.controlledPlayerId) {
    throw new Error('Transisi pensiun hanya bisa dilakukan dari mode Player Career.');
  }

  const player = state.players[state.controlledPlayerId];
  if (!player) throw new Error('Data atlet tidak ditemukan.');

  const formerOrgId = player.orgId;
  const formerDiv = player.division;

  player.isRetired = true;
  player.orgId = null;
  player.contractWeeksLeft = 0;

  if (formerOrgId && state.organizations[formerOrgId]) {
    const oldOrg = state.organizations[formerOrgId];
    const divRoster = oldOrg.rosters[formerDiv];
    if (divRoster) {
      oldOrg.rosters[formerDiv] = divRoster.filter((id) => id !== player.id);
    }
  }

  let targetOrgId: OrgId;

  if (options.path === 'TAKEOVER_CURRENT_ORG' && formerOrgId && state.organizations[formerOrgId]) {
    targetOrgId = formerOrgId;
  } else {
    const divId: DivisionId = options.startingDivision ?? formerDiv;
    const mod = DIVISION_REGISTRY[divId];
    const newOrgId: OrgId = `org_legacy_${state.date.season}_${rng.nextInt(100, 999)}`;
    const seedCapital = Math.max(30000, state.playerCareer.personalWealth + 20000);

    const starterIds: string[] = [];
    mod.roles.forEach((role, idx) => {
      const pId = `plr_leg_${newOrgId}_${idx}`;
      state.players[pId] = generateProceduralPlayer({
        id: pId,
        division: divId,
        role,
        orgId: newOrgId,
        tier: 3,
        rng,
      });
      starterIds.push(pId);
    });

    const newOrg: OrganizationEntity = {
      id: newOrgId,
      name: options.newOrgName?.trim() || `${player.name.split(' ')[0]} Dynasty`,
      shortCode: (options.newOrgCode?.trim() || 'DYN').toUpperCase().slice(0, 4),
      tier: 3,
      budget: seedCapital,
      brandReputation: clamp(Math.round(player.reputation * 0.7) + 15, 20, 85),
      activeDivisions: [divId],
      rosters: { [divId]: starterIds },
      staffIds: [],
      delegation: {
        [divId]: {
          trainingSchedule: 'PLAYER',
          scrimBooking: 'PLAYER',
          mediaResponses: 'PLAYER',
          minorContracts: 'PLAYER',
          matchControl: 'PLAYER',
        },
      },
      facilities: {
        gamingHouseLevel: 1,
        analystLabLevel: 1,
        psychologistLevel: 0,
        mediaStudioLevel: 1,
      },
      sponsors: [
        {
          id: `sp_${newOrgId}_1`,
          name: 'Legacy Alumni Sponsor',
          weeklyPayout: 3600,
          weeksRemaining: 14,
          minReputationRequired: 15,
        },
      ],
      rivalRelations: {},
    };

    state.organizations[newOrgId] = newOrg;

    const leagueId = `lg_${divId}_t3`;
    const league = state.leagues[leagueId];
    if (league && !league.participatingOrgs.includes(newOrgId)) {
      league.participatingOrgs.push(newOrgId);
      league.standings[newOrgId] = { wins: 0, losses: 0, points: 0 };
    }

    targetOrgId = newOrgId;
  }

  const targetOrg = state.organizations[targetOrgId];
  const absWeek = getAbsoluteWeek(state.date);

  state.activeMode = 'MANAGER_CAREER';
  state.controlledPlayerId = null;
  state.controlledOrgId = targetOrgId;
  state.playerCareer.retiredFromPlayerId = player.id;
  state.playerCareer.weeklyActionLogs = [];

  state.board = createInitialBoardState(targetOrg.tier, absWeek);
  state.board.managerReputation = clamp(Math.round(player.reputation * 0.85) + 15, 35, 95);
  state.board.ceoTrust = 75;
}
