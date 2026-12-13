import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { DivisionId, LeagueId, OrgId, ProgressionTier } from '../types/core';
import { LeagueEntity, LeagueFixture } from '../types/division';
import {
  CareerHistoryState,
  CareerMilestone,
  PlayoffFinish,
  SeasonDivisionSnapshot,
  SeasonHistoryEntry,
  TrophyRecord,
} from '../types/history';
import { WorldState } from '../types/worldState';
import { recordMatchForBoardUltimatum } from './boardEngine';
import { MatchOutcomeSummary, simulateFullMatch } from './matchEngine';
import { SeededRng } from './prng';

const REGULAR_SEASON_WEEKS = 10;
const BYE_TOKEN = '__BYE__';

export interface WeeklyMatchDigest {
  fixtureId: string;
  leagueId: LeagueId;
  division: DivisionId;
  homeOrgId: OrgId;
  awayOrgId: OrgId;
  homeScore: number;
  awayScore: number;
  winnerOrgId: OrgId;
  simulatedBy: 'AI_VS_AI' | 'ASSISTANT_AUTO' | 'QUICK_SIM';
}

export interface PrizePayoutRecord {
  leagueId: LeagueId;
  division: DivisionId;
  tier: ProgressionTier;
  orgId: OrgId;
  placement: 'CHAMPION' | 'RUNNER_UP' | 'SEMIFINALIST';
  prizeMoney: number;
  reputationGain: number;
}

export interface TierMovementRecord {
  division: DivisionId;
  orgId: OrgId;
  fromTier: ProgressionTier;
  toTier: ProgressionTier;
  type: 'PROMOTION' | 'RELEGATION' | 'LEGACY_CROWNED';
}

const PRIZE_POOL_BY_TIER: Record<
  1 | 2 | 3,
  { champion: number; runnerUp: number; semi: number }
> = {
  3: { champion: 12000, runnerUp: 5000, semi: 2000 },
  2: { champion: 35000, runnerUp: 15000, semi: 6000 },
  1: { champion: 100000, runnerUp: 45000, semi: 18000 },
};

export function createInitialCareerHistoryState(): CareerHistoryState {
  return {
    trophies: [],
    seasons: [],
    milestones: [],
    totalWins: 0,
    totalLosses: 0,
    totalPrizeEarned: 0,
  };
}

export function getSortedStandings(league: LeagueEntity): OrgId[] {
  return [...league.participatingOrgs].sort((a, b) => {
    const recA = league.standings[a] ?? { wins: 0, losses: 0, points: 0 };
    const recB = league.standings[b] ?? { wins: 0, losses: 0, points: 0 };
    return recB.points - recA.points || recB.wins - recA.wins || recA.losses - recB.losses;
  });
}

export function generateRoundRobinSchedule(
  league: LeagueEntity,
  season: number
): LeagueFixture[] {
  const teams = [...league.participatingOrgs];
  if (teams.length < 2) return [];

  const pool = teams.length % 2 === 1 ? [...teams, BYE_TOKEN] : [...teams];
  const n = pool.length;
  const roundsPerCycle = n - 1;
  const half = n / 2;

  const fixtures: LeagueFixture[] = [];
  const rotation = pool.slice(1);
  const fixedTeam = pool[0];

  for (let week = 1; week <= REGULAR_SEASON_WEEKS; week += 1) {
    const cycleIndex = Math.floor((week - 1) / roundsPerCycle);
    const flipHomeAway = cycleIndex % 2 === 1;
    const roundOrder = [fixedTeam, ...rotation];

    for (let i = 0; i < half; i += 1) {
      const teamA = roundOrder[i];
      const teamB = roundOrder[n - 1 - i];
      if (teamA === BYE_TOKEN || teamB === BYE_TOKEN) continue;

      const homeOrgId = flipHomeAway ? teamB : teamA;
      const awayOrgId = flipHomeAway ? teamA : teamB;

      fixtures.push({
        fixtureId: `fx_${league.id}_s${season}_w${week}_${i}`,
        leagueId: league.id,
        division: league.division,
        season,
        week,
        stage: 'REGULAR',
        homeOrgId,
        awayOrgId,
        status: 'SCHEDULED',
      });
    }

    const last = rotation.pop();
    if (last !== undefined) {
      rotation.unshift(last);
    }
  }

  return fixtures;
}

export function resetAndGenerateSeasonSchedules(state: WorldState): void {
  for (const league of Object.values(state.leagues)) {
    league.championOrgId = undefined;
    league.standings = {};
    for (const orgId of league.participatingOrgs) {
      league.standings[orgId] = { wins: 0, losses: 0, points: 0 };
    }
    league.schedule = generateRoundRobinSchedule(league, state.date.season);
  }
}

export function generatePlayoffSemifinals(state: WorldState): void {
  for (const league of Object.values(state.leagues)) {
    const ranked = getSortedStandings(league);
    if (ranked.length < 3) continue;

    const alreadyHasSemi = league.schedule.some(
      (fx) => fx.season === state.date.season && fx.stage === 'PLAYOFF_SEMI'
    );
    if (alreadyHasSemi) continue;

    if (ranked.length >= 4) {
      league.schedule.push(
        {
          fixtureId: `po_sf1_${league.id}_s${state.date.season}`,
          leagueId: league.id,
          division: league.division,
          season: state.date.season,
          week: 11,
          stage: 'PLAYOFF_SEMI',
          homeOrgId: ranked[0],
          awayOrgId: ranked[3],
          status: 'SCHEDULED',
        },
        {
          fixtureId: `po_sf2_${league.id}_s${state.date.season}`,
          leagueId: league.id,
          division: league.division,
          season: state.date.season,
          week: 11,
          stage: 'PLAYOFF_SEMI',
          homeOrgId: ranked[1],
          awayOrgId: ranked[2],
          status: 'SCHEDULED',
        }
      );
    } else if (ranked.length === 3) {
      league.schedule.push({
        fixtureId: `po_sf1_${league.id}_s${state.date.season}`,
        leagueId: league.id,
        division: league.division,
        season: state.date.season,
        week: 11,
        stage: 'PLAYOFF_SEMI',
        homeOrgId: ranked[1],
        awayOrgId: ranked[2],
        status: 'SCHEDULED',
      });
    }
  }
}

export function generatePlayoffFinals(state: WorldState): void {
  for (const league of Object.values(state.leagues)) {
    const ranked = getSortedStandings(league);
    if (ranked.length < 2) continue;

    const alreadyHasFinal = league.schedule.some(
      (fx) => fx.season === state.date.season && fx.stage === 'PLAYOFF_FINAL'
    );
    if (alreadyHasFinal) continue;

    const allSemis = league.schedule.filter(
      (fx) => fx.season === state.date.season && fx.stage === 'PLAYOFF_SEMI'
    );
    // Jangan bentuk Final sebelum semua Semifinal yang dijadwalkan selesai
    if (allSemis.length > 0 && allSemis.some((fx) => fx.status !== 'COMPLETED')) {
      continue;
    }
    const semis = allSemis.filter((fx) => Boolean(fx.winnerOrgId));

    let finalistHome: OrgId | undefined;
    let finalistAway: OrgId | undefined;

    if (semis.length >= 2) {
      finalistHome = semis[0].winnerOrgId;
      finalistAway = semis[1].winnerOrgId;
    } else if (semis.length === 1) {
      finalistHome = ranked[0];
      finalistAway = semis[0].winnerOrgId;
    } else {
      finalistHome = ranked[0];
      finalistAway = ranked[1];
    }

    if (finalistHome && finalistAway && finalistHome !== finalistAway) {
      league.schedule.push({
        fixtureId: `po_final_${league.id}_s${state.date.season}`,
        leagueId: league.id,
        division: league.division,
        season: state.date.season,
        week: 12,
        stage: 'PLAYOFF_FINAL',
        homeOrgId: finalistHome,
        awayOrgId: finalistAway,
        status: 'SCHEDULED',
      });
    }
  }
}

export function recordLeagueFixtureResult(
  state: WorldState,
  fixture: LeagueFixture,
  outcome: MatchOutcomeSummary
): void {
  fixture.status = 'COMPLETED';
  fixture.homeScore = outcome.homeScore;
  fixture.awayScore = outcome.awayScore;
  fixture.winnerOrgId = outcome.winnerOrgId;

  const league = state.leagues[fixture.leagueId];
  const isPlayoff = fixture.stage === 'PLAYOFF_SEMI' || fixture.stage === 'PLAYOFF_FINAL';

  if (league && !isPlayoff) {
    const winEntry = league.standings[outcome.winnerOrgId] ?? { wins: 0, losses: 0, points: 0 };
    const loseEntry = league.standings[outcome.loserOrgId] ?? { wins: 0, losses: 0, points: 0 };

    winEntry.wins += 1;
    winEntry.points += 3;
    loseEntry.losses += 1;

    league.standings[outcome.winnerOrgId] = winEntry;
    league.standings[outcome.loserOrgId] = loseEntry;
  }

  if (league && fixture.stage === 'PLAYOFF_FINAL') {
    league.championOrgId = outcome.winnerOrgId;
  }

  for (const orgId of [fixture.homeOrgId, fixture.awayOrgId]) {
    const org = state.organizations[orgId];
    if (!org) continue;
    const won = orgId === outcome.winnerOrgId;
    const rosterIds = org.rosters[fixture.division] ?? [];

    for (const pId of rosterIds) {
      const player = state.players[pId];
      if (!player || player.isRetired) continue;
      player.stamina = clamp(player.stamina - outcome.staminaCost, 0, 100);
      player.morale = clamp(
        player.morale + (won ? outcome.moraleDeltaWinner : outcome.moraleDeltaLoser),
        0,
        100
      );
    }
  }

  if (
    state.controlledOrgId &&
    (fixture.homeOrgId === state.controlledOrgId || fixture.awayOrgId === state.controlledOrgId)
  ) {
    const userWon = outcome.winnerOrgId === state.controlledOrgId;
    if (userWon) state.careerHistory.totalWins += 1;
    else state.careerHistory.totalLosses += 1;

    const prevWr = state.mia.playerProfile.recentWinRateByDiv[fixture.division] ?? 0.5;
    state.mia.playerProfile.recentWinRateByDiv[fixture.division] = Number(
      (prevWr * 0.8 + (userWon ? 1 : 0) * 0.2).toFixed(2)
    );
    recordMatchForBoardUltimatum(state, userWon);
  }
}

function pickBestMetaTactic(
  state: WorldState,
  division: DivisionId,
  rng: SeededRng,
  tacticalSkill = 10
): string {
  const mod = DIVISION_REGISTRY[division];
  const modifiers = state.divisionMeta[division]?.metaModifiers ?? {};

  const smartPickChance = clamp(0.35 + (tacticalSkill / 20) * 0.55, 0.35, 0.9);
  if (rng.next() < smartPickChance) {
    const sorted = [...mod.tactics].sort((a, b) => (modifiers[b] ?? 1) - (modifiers[a] ?? 1));
    return sorted[0];
  }
  return rng.pick(mod.tactics) ?? mod.tactics[0];
}

export function simulateWeeklyLeagueMatches(
  state: WorldState,
  rng: SeededRng
): WeeklyMatchDigest[] {
  const digests: WeeklyMatchDigest[] = [];
  if (state.date.phase !== 'REGULAR' && state.date.phase !== 'PLAYOFFS') return digests;

  for (const league of Object.values(state.leagues)) {
    const dueFixtures = league.schedule.filter(
      (fx) =>
        fx.season === state.date.season &&
        fx.week === state.date.week &&
        fx.status === 'SCHEDULED'
    );

    for (const fx of dueFixtures) {
      const homeOrg = state.organizations[fx.homeOrgId];
      const awayOrg = state.organizations[fx.awayOrgId];
      if (!homeOrg || !awayOrg) continue;

      const homeRoster = (homeOrg.rosters[fx.division] ?? [])
        .map((id) => state.players[id])
        .filter((p) => Boolean(p) && !p.isRetired);
      const awayRoster = (awayOrg.rosters[fx.division] ?? [])
        .map((id) => state.players[id])
        .filter((p) => Boolean(p) && !p.isRetired);

      const involvesUser =
        state.controlledOrgId !== null &&
        (fx.homeOrgId === state.controlledOrgId || fx.awayOrgId === state.controlledOrgId);

      let simulatedBy: WeeklyMatchDigest['simulatedBy'] = 'AI_VS_AI';
      let userTacticalSkill = 10;

      if (involvesUser && state.controlledOrgId) {
        const userOrg = state.organizations[state.controlledOrgId];
        const assignee = userOrg?.delegation[fx.division]?.matchControl ?? 'PLAYER';
        if (assignee !== 'PLAYER' && state.staff[assignee]) {
          simulatedBy = 'ASSISTANT_AUTO';
          userTacticalSkill = state.staff[assignee].stats.tacticalExecution;
        } else {
          simulatedBy = 'QUICK_SIM';
        }
      }

      const homeTactic = pickBestMetaTactic(
        state,
        fx.division,
        rng,
        fx.homeOrgId === state.controlledOrgId ? userTacticalSkill : 11
      );
      const awayTactic = pickBestMetaTactic(
        state,
        fx.division,
        rng,
        fx.awayOrgId === state.controlledOrgId ? userTacticalSkill : 11
      );

      const outcome = simulateFullMatch(
        fx.fixtureId,
        fx.division,
        fx.homeOrgId,
        fx.awayOrgId,
        homeRoster,
        awayRoster,
        state.divisionMeta[fx.division],
        rng,
        homeTactic,
        awayTactic
      );

      recordLeagueFixtureResult(state, fx, outcome);

      digests.push({
        fixtureId: fx.fixtureId,
        leagueId: fx.leagueId,
        division: fx.division,
        homeOrgId: fx.homeOrgId,
        awayOrgId: fx.awayOrgId,
        homeScore: outcome.homeScore,
        awayScore: outcome.awayScore,
        winnerOrgId: outcome.winnerOrgId,
        simulatedBy,
      });
    }
  }

  return digests;
}

export function distributeSeasonPrizes(state: WorldState): PrizePayoutRecord[] {
  const payouts: PrizePayoutRecord[] = [];

  for (const league of Object.values(state.leagues)) {
    const tierKey: 1 | 2 | 3 = league.tier === 4 ? 1 : league.tier;
    const pool = PRIZE_POOL_BY_TIER[tierKey];

    const finalFx = league.schedule.find(
      (fx) =>
        fx.season === state.date.season &&
        fx.stage === 'PLAYOFF_FINAL' &&
        fx.status === 'COMPLETED' &&
        Boolean(fx.winnerOrgId)
    );
    if (!finalFx || !finalFx.winnerOrgId) continue;

    const championId = finalFx.winnerOrgId;
    const runnerUpId =
      finalFx.homeOrgId === championId ? finalFx.awayOrgId : finalFx.homeOrgId;

    const awardOrg = (
      orgId: OrgId,
      placement: PrizePayoutRecord['placement'],
      money: number,
      repGain: number,
      trustGain: number
    ) => {
      const org = state.organizations[orgId];
      if (!org) return;

      org.budget += money;
      org.brandReputation = clamp(org.brandReputation + repGain, 0, 100);

      if (orgId === state.controlledOrgId && state.activeMode === 'MANAGER_CAREER') {
        state.board.ceoTrust = clamp(state.board.ceoTrust + trustGain, 0, 100);
        if (placement === 'CHAMPION') {
          state.board.managerReputation = clamp(state.board.managerReputation + 6, 0, 100);
        }
      }

      payouts.push({
        leagueId: league.id,
        division: league.division,
        tier: league.tier,
        orgId,
        placement,
        prizeMoney: money,
        reputationGain: repGain,
      });
    };

    awardOrg(championId, 'CHAMPION', pool.champion, 8, 12);
    awardOrg(runnerUpId, 'RUNNER_UP', pool.runnerUp, 4, 5);

    const semiLosers = league.schedule
      .filter(
        (fx) =>
          fx.season === state.date.season &&
          fx.stage === 'PLAYOFF_SEMI' &&
          fx.status === 'COMPLETED' &&
          Boolean(fx.winnerOrgId)
      )
      .map((fx) => (fx.homeOrgId === fx.winnerOrgId ? fx.awayOrgId : fx.homeOrgId));

    for (const loserId of semiLosers) {
      if (loserId !== championId && loserId !== runnerUpId) {
        awardOrg(loserId, 'SEMIFINALIST', pool.semi, 2, 2);
      }
    }
  }

  return payouts;
}

export function processPromotionAndRelegation(state: WorldState): TierMovementRecord[] {
  const movements: TierMovementRecord[] = [];
  const allDivisions = Object.keys(DIVISION_REGISTRY) as DivisionId[];

  for (const divId of allDivisions) {
    const lgT3 = state.leagues[`lg_${divId}_t3`];
    const lgT2 = state.leagues[`lg_${divId}_t2`];
    const lgT1 = state.leagues[`lg_${divId}_t1`];

    const pendingMoves: {
      orgId: OrgId;
      fromLeague: LeagueEntity;
      toLeague: LeagueEntity;
      type: 'PROMOTION' | 'RELEGATION';
    }[] = [];

    if (lgT3 && lgT2 && lgT3.championOrgId) {
      pendingMoves.push({
        orgId: lgT3.championOrgId,
        fromLeague: lgT3,
        toLeague: lgT2,
        type: 'PROMOTION',
      });

      if (lgT2.participatingOrgs.length >= 2) {
        const rankedT2 = getSortedStandings(lgT2);
        const bottomT2 = rankedT2[rankedT2.length - 1];
        if (bottomT2 && bottomT2 !== lgT2.championOrgId) {
          pendingMoves.push({
            orgId: bottomT2,
            fromLeague: lgT2,
            toLeague: lgT3,
            type: 'RELEGATION',
          });
        }
      }
    }

    if (lgT2 && lgT1 && lgT2.championOrgId) {
      pendingMoves.push({
        orgId: lgT2.championOrgId,
        fromLeague: lgT2,
        toLeague: lgT1,
        type: 'PROMOTION',
      });

      if (lgT1.participatingOrgs.length >= 2) {
        const rankedT1 = getSortedStandings(lgT1);
        const bottomT1 = rankedT1[rankedT1.length - 1];
        if (bottomT1 && bottomT1 !== lgT1.championOrgId) {
          pendingMoves.push({
            orgId: bottomT1,
            fromLeague: lgT1,
            toLeague: lgT2,
            type: 'RELEGATION',
          });
        }
      }
    }

    if (lgT1?.championOrgId) {
      const champOrg = state.organizations[lgT1.championOrgId];
      if (champOrg && champOrg.tier !== 4) {
        champOrg.tier = 4;
        movements.push({
          division: divId,
          orgId: champOrg.id,
          fromTier: 1,
          toTier: 4,
          type: 'LEGACY_CROWNED',
        });
      }
    }

    for (const move of pendingMoves) {
      move.fromLeague.participatingOrgs = move.fromLeague.participatingOrgs.filter(
        (id) => id !== move.orgId
      );
      if (!move.toLeague.participatingOrgs.includes(move.orgId)) {
        move.toLeague.participatingOrgs.push(move.orgId);
      }

      movements.push({
        division: divId,
        orgId: move.orgId,
        fromTier: move.fromLeague.tier,
        toTier: move.toLeague.tier,
        type: move.type,
      });
    }
  }

  for (const org of Object.values(state.organizations)) {
    if (org.tier === 4) continue;

    let bestTier: ProgressionTier = 3;
    for (const league of Object.values(state.leagues)) {
      if (league.participatingOrgs.includes(org.id) && league.tier < bestTier) {
        bestTier = league.tier;
      }
    }
    org.tier = bestTier;
  }

  return movements;
}

function unlockMilestone(history: CareerHistoryState, milestone: CareerMilestone): void {
  if (history.milestones.some((m) => m.id === milestone.id)) return;
  history.milestones.push(milestone);
}

export function archiveSeasonToCareerHistory(
  state: WorldState,
  seasonPrizes: readonly PrizePayoutRecord[],
  tierMovements: readonly TierMovementRecord[]
): void {
  const userOrgId = state.controlledOrgId;
  if (!userOrgId) return;

  const userOrg = state.organizations[userOrgId];
  if (!userOrg) return;

  const history = state.careerHistory;
  const season = state.date.season;
  if (history.seasons.some((s) => s.season === season)) return;

  const divisionSnapshots: SeasonDivisionSnapshot[] = [];
  const notableEvents: string[] = [];
  let seasonPrizeTotal = 0;

  for (const league of Object.values(state.leagues)) {
    if (!league.participatingOrgs.includes(userOrgId)) continue;

    const ranked = getSortedStandings(league);
    const rankIndex = ranked.indexOf(userOrgId);
    const rec = league.standings[userOrgId] ?? { wins: 0, losses: 0, points: 0 };

    const payout = seasonPrizes.find(
      (p) => p.leagueId === league.id && p.orgId === userOrgId
    );
    const playoffFinish: PlayoffFinish = payout ? payout.placement : 'GROUP_STAGE';

    divisionSnapshots.push({
      division: league.division,
      tier: league.tier,
      leagueName: league.name,
      rank: rankIndex >= 0 ? rankIndex + 1 : ranked.length,
      totalTeams: ranked.length,
      wins: rec.wins,
      losses: rec.losses,
      points: rec.points,
      playoffFinish,
    });

    if (payout) {
      seasonPrizeTotal += payout.prizeMoney;

      if (payout.placement === 'CHAMPION') {
        const trophy: TrophyRecord = {
          id: `trp_s${season}_${league.id}`,
          season,
          division: league.division,
          tier: league.tier,
          leagueName: league.name,
          orgId: userOrgId,
          orgName: userOrg.name,
          mode: state.activeMode,
          prizeMoney: payout.prizeMoney,
        };
        history.trophies.push(trophy);
        notableEvents.push(`Juara ${league.name}`);
      }
    }
  }

  for (const mv of tierMovements.filter((m) => m.orgId === userOrgId)) {
    if (mv.type === 'LEGACY_CROWNED') {
      notableEvents.push(`Mencapai Legacy Tier di ${mv.division.toUpperCase()}`);
    } else if (mv.type === 'PROMOTION') {
      notableEvents.push(
        `Promosi ${mv.division.toUpperCase()} (Tier ${mv.fromTier} -> Tier ${mv.toTier})`
      );
    } else {
      notableEvents.push(
        `Degradasi ${mv.division.toUpperCase()} (Tier ${mv.fromTier} -> Tier ${mv.toTier})`
      );
    }
  }

  history.totalPrizeEarned += seasonPrizeTotal;

  const entry: SeasonHistoryEntry = {
    season,
    mode: state.activeMode,
    orgId: userOrgId,
    orgName: userOrg.name,
    tierAtEnd: userOrg.tier,
    divisionSnapshots,
    totalPrizeMoney: seasonPrizeTotal,
    notableEvents,
  };
  history.seasons.unshift(entry);

  const week = state.date.week;
  if (history.trophies.length >= 1) {
    unlockMilestone(history, {
      id: 'ms_first_trophy',
      title: 'First Silverware',
      description: 'Memenangkan gelar juara liga pertama dalam karier.',
      category: 'TROPHY',
      unlockedAtSeason: season,
      unlockedAtWeek: week,
    });
  }
  if (history.trophies.length >= 3) {
    unlockMilestone(history, {
      id: 'ms_dynasty_builder',
      title: 'Esports Dynasty',
      description: 'Mengoleksi minimal 3 trofi liga sepanjang karier.',
      category: 'DYNASTY',
      unlockedAtSeason: season,
      unlockedAtWeek: week,
    });
  }
  if (new Set(history.trophies.map((t) => t.division)).size >= 2) {
    unlockMilestone(history, {
      id: 'ms_multi_div_champ',
      title: 'Multi-Division Conqueror',
      description: 'Memenangkan gelar juara di 2 cabang divisi e-sports berbeda.',
      category: 'DYNASTY',
      unlockedAtSeason: season,
      unlockedAtWeek: week,
    });
  }
  if (userOrg.tier === 1 || userOrg.tier === 4) {
    unlockMilestone(history, {
      id: 'ms_tier1_arrival',
      title: 'Global Circuit Contender',
      description: 'Membawa organisasi menembus sirkuit tertinggi Tier 1.',
      category: 'TIER',
      unlockedAtSeason: season,
      unlockedAtWeek: week,
    });
  }
  if (userOrg.tier === 4) {
    unlockMilestone(history, {
      id: 'ms_legacy_tier',
      title: 'Apex Legend',
      description: 'Menjuarai Tier 1 dan membuka status Legacy Tier (Endless).',
      category: 'TIER',
      unlockedAtSeason: season,
      unlockedAtWeek: week,
    });
  }
  if (state.playerCareer.retiredFromPlayerId) {
    unlockMilestone(history, {
      id: 'ms_player_to_manager',
      title: 'Second Act: From Pro to Boss',
      description: 'Pensiun dari karier atlet dan melanjutkan perjalanan sebagai Manajer.',
      category: 'CAREER',
      unlockedAtSeason: season,
      unlockedAtWeek: week,
    });
  }
}
