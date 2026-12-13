// APEX PROTOCOL — League Engine: round-robin, playoff, promosi/degradasi, hadiah
import type {
  Fixture, LeagueEntity, OrgId, ProgressionTier, SeasonRecord, WorldState,
} from '../types/index';
import { DIVISIONS } from '../divisions/index';
import { simulateFullMatch } from './matchEngine';
import type { Prng } from './prng';

function orgName(state: WorldState, orgId: OrgId): string {
  return state.organizations[orgId]?.name ?? orgId;
}

function ensureStanding(league: LeagueEntity, orgId: OrgId): void {
  if (!league.standings[orgId]) league.standings[orgId] = { wins: 0, losses: 0, points: 0 };
}

/** Klasemen terurut: poin, lalu kemenangan. */
export function sortedStandings(league: LeagueEntity): OrgId[] {
  return [...league.participatingOrgs].sort((a, b) => {
    const sa = league.standings[a] ?? { wins: 0, losses: 0, points: 0 };
    const sb = league.standings[b] ?? { wins: 0, losses: 0, points: 0 };
    if (sb.points !== sa.points) return sb.points - sa.points;
    if (sb.wins !== sa.wins) return sb.wins - sa.wins;
    return a < b ? -1 : 1;
  });
}

/** Round-robin minggu 1-10 (circle method; putaran diulang bila org sedikit, bye bila ganjil). */
export function generateFixtures(league: LeagueEntity): void {
  league.fixtures = [];
  league.standings = {};
  league.championOrgId = null;
  for (const orgId of league.participatingOrgs) ensureStanding(league, orgId);

  const orgs: (OrgId | null)[] = [...league.participatingOrgs];
  if (orgs.length < 2) return;
  if (orgs.length % 2 === 1) orgs.push(null); // bye
  const n = orgs.length;
  const roundsPerCycle = n - 1;
  let fixtureSeq = 0;

  for (let week = 1; week <= 10; week++) {
    const round = (week - 1) % roundsPerCycle;
    const cycle = Math.floor((week - 1) / roundsPerCycle);
    // Rotasi circle method: elemen pertama tetap, sisanya berputar.
    const rotated: (OrgId | null)[] = [orgs[0] as OrgId | null];
    for (let i = 1; i < n; i++) {
      rotated.push(orgs[1 + ((i - 1 + round) % (n - 1))] as OrgId | null);
    }
    for (let i = 0; i < n / 2; i++) {
      let home = rotated[i] as OrgId | null;
      let away = rotated[n - 1 - i] as OrgId | null;
      if (!home || !away) continue;
      if (cycle % 2 === 1) [home, away] = [away, home]; // putaran kedua: tukar kandang
      fixtureSeq += 1;
      league.fixtures.push({
        id: `${league.id}-w${week}-${fixtureSeq}`,
        week,
        homeOrgId: home,
        awayOrgId: away,
        played: false,
        homeScore: 0,
        awayScore: 0,
        winnerOrgId: null,
        stage: 'REGULAR',
      });
    }
  }
}

export function recordMatchResult(
  league: LeagueEntity,
  fixture: Fixture,
  homeScore: number,
  awayScore: number,
): void {
  if (fixture.played) return;
  fixture.played = true;
  fixture.homeScore = homeScore;
  fixture.awayScore = awayScore;
  ensureStanding(league, fixture.homeOrgId);
  ensureStanding(league, fixture.awayOrgId);
  const home = league.standings[fixture.homeOrgId] as { wins: number; losses: number; points: number };
  const away = league.standings[fixture.awayOrgId] as { wins: number; losses: number; points: number };
  if (homeScore > awayScore) {
    fixture.winnerOrgId = fixture.homeOrgId;
    home.wins += 1; home.points += 3; away.losses += 1;
  } else if (awayScore > homeScore) {
    fixture.winnerOrgId = fixture.awayOrgId;
    away.wins += 1; away.points += 3; home.losses += 1;
  } else {
    fixture.winnerOrgId = null;
    home.points += 1; away.points += 1;
  }
}

/** Simulasikan fixture reguler minggu ini yang tidak melibatkan org user. */
export function simAiMatchesForWeek(state: WorldState, prng: Prng): string[] {
  const log: string[] = [];
  for (const league of Object.values(state.leagues)) {
    for (const fixture of league.fixtures) {
      if (fixture.played || fixture.week !== state.date.week || fixture.stage !== 'REGULAR') continue;
      if (fixture.homeOrgId === state.controlledOrgId || fixture.awayOrgId === state.controlledOrgId) continue;
      const result = simulateFullMatch(state, league.division, fixture.homeOrgId, fixture.awayOrgId, prng);
      recordMatchResult(league, fixture, result.homeScore, result.awayScore);
      log.push(
        `${DIVISIONS[league.division].displayName} Tier ${league.tier}: ${orgName(state, fixture.homeOrgId)} ${result.homeScore}-${result.awayScore} ${orgName(state, fixture.awayOrgId)}.`,
      );
    }
  }
  return log;
}

/** Semifinal minggu 11: peringkat 1 vs 4, 2 vs 3. Final dibuat settlePlayoffWeek. */
export function buildPlayoffs(state: WorldState, league: LeagueEntity): void {
  void state;
  if (league.fixtures.some((f) => f.stage === 'SEMIFINAL')) return;
  const top = sortedStandings(league).slice(0, 4);
  if (top.length < 2) return;
  const pairs: [OrgId, OrgId][] = top.length >= 4
    ? [[top[0] as OrgId, top[3] as OrgId], [top[1] as OrgId, top[2] as OrgId]]
    : [[top[0] as OrgId, top[1] as OrgId]];
  pairs.forEach(([home, away], i) => {
    league.fixtures.push({
      id: `${league.id}-sf${i + 1}`,
      week: 11,
      homeOrgId: home,
      awayOrgId: away,
      played: false,
      homeScore: 0,
      awayScore: 0,
      winnerOrgId: null,
      stage: 'SEMIFINAL',
    });
  });
}

/**
 * Simulasikan fixture playoff minggu ini yang tidak melibatkan user.
 * Bila semua semifinal selesai dan final belum ada, buat final minggu 12.
 */
export function settlePlayoffWeek(state: WorldState, prng: Prng): string[] {
  const log: string[] = [];
  for (const league of Object.values(state.leagues)) {
    for (const fixture of league.fixtures) {
      if (fixture.played || fixture.week !== state.date.week || fixture.stage === 'REGULAR') continue;
      if (fixture.homeOrgId === state.controlledOrgId || fixture.awayOrgId === state.controlledOrgId) continue;
      const result = simulateFullMatch(state, league.division, fixture.homeOrgId, fixture.awayOrgId, prng);
      recordMatchResult(league, fixture, result.homeScore, result.awayScore);
      log.push(
        `${fixture.stage === 'FINAL' ? 'Final' : 'Semifinal'} ${DIVISIONS[league.division].displayName} Tier ${league.tier}: ${orgName(state, fixture.homeOrgId)} ${result.homeScore}-${result.awayScore} ${orgName(state, fixture.awayOrgId)} — ${orgName(state, result.winnerOrgId)} menang.`,
      );
    }
    const semis = league.fixtures.filter((f) => f.stage === 'SEMIFINAL');
    const hasFinal = league.fixtures.some((f) => f.stage === 'FINAL');
    if (!hasFinal && semis.length > 0 && semis.every((f) => f.played && f.winnerOrgId)) {
      const winners = semis.map((f) => f.winnerOrgId as OrgId);
      if (winners.length >= 2) {
        league.fixtures.push({
          id: `${league.id}-final`,
          week: 12,
          homeOrgId: winners[0] as OrgId,
          awayOrgId: winners[1] as OrgId,
          played: false,
          homeScore: 0,
          awayScore: 0,
          winnerOrgId: null,
          stage: 'FINAL',
        });
        log.push(
          `Final ${DIVISIONS[league.division].displayName} Tier ${league.tier}: ${orgName(state, winners[0] as OrgId)} vs ${orgName(state, winners[1] as OrgId)} (minggu 12).`,
        );
      } else if (winners.length === 1) {
        league.championOrgId = winners[0] as OrgId;
      }
    }
  }
  return log;
}

const CHAMPION_PRIZE: Record<ProgressionTier, number> = {
  1: 500000, 2: 200000, 3: 80000, 4: 500000,
};

function leagueChampion(league: LeagueEntity): { champion: OrgId | null; runnerUp: OrgId | null } {
  const final = league.fixtures.find((f) => f.stage === 'FINAL' && f.played && f.winnerOrgId);
  if (final) {
    const runnerUp = final.winnerOrgId === final.homeOrgId ? final.awayOrgId : final.homeOrgId;
    return { champion: final.winnerOrgId, runnerUp };
  }
  if (league.championOrgId) return { champion: league.championOrgId, runnerUp: null };
  const sorted = sortedStandings(league);
  return { champion: sorted[0] ?? null, runnerUp: sorted[1] ?? null };
}

/**
 * Tutup musim semua liga: juara, hadiah, reputasi, promosi/degradasi.
 * Liga musim depan dibangun ulang oleh timeEngine berdasarkan org.tier terbaru.
 */
export function settleSeason(state: WorldState, prng: Prng): SeasonRecord[] {
  void prng; // deterministik; parameter disiapkan untuk kebutuhan acak masa depan
  const records: SeasonRecord[] = [];
  const tierChanges = new Map<OrgId, ProgressionTier>();
  const leagues = Object.values(state.leagues);

  // Tentukan promosi/degradasi dulu agar tidak berjenjang dalam satu musim.
  for (const league of leagues) {
    const { champion } = leagueChampion(league);
    const sorted = sortedStandings(league);
    const bottom = sorted[sorted.length - 1];
    if (champion && league.tier === 3) tierChanges.set(champion, 2);
    if (champion && league.tier === 2) tierChanges.set(champion, 1);
    if (bottom && sorted.length > 1 && league.tier === 2) tierChanges.set(bottom, 3);
    if (bottom && sorted.length > 1 && league.tier === 1) tierChanges.set(bottom, 2);
  }

  for (const league of leagues) {
    const { champion, runnerUp } = leagueChampion(league);
    league.championOrgId = champion;
    const championPrize = CHAMPION_PRIZE[league.tier];
    const runnerUpPrize = Math.round(championPrize * 0.4);

    if (champion && state.organizations[champion]) {
      const org = state.organizations[champion] as NonNullable<WorldState['organizations'][OrgId]>;
      org.budget += championPrize;
      org.brandReputation = Math.min(100, org.brandReputation + 5);
    }
    if (runnerUp && state.organizations[runnerUp]) {
      const org = state.organizations[runnerUp] as NonNullable<WorldState['organizations'][OrgId]>;
      org.budget += runnerUpPrize;
      org.brandReputation = Math.min(100, org.brandReputation + 2);
    }

    const me = state.controlledOrgId;
    const inLeague = me !== null && league.participatingOrgs.includes(me);
    let ourPlacement = 'Tidak ikut';
    let prizeMoney = 0;
    if (inLeague && me) {
      const rank = sortedStandings(league).indexOf(me) + 1;
      if (me === champion) { ourPlacement = 'Juara'; prizeMoney = championPrize; }
      else if (me === runnerUp) { ourPlacement = 'Runner-up'; prizeMoney = runnerUpPrize; }
      else if (league.fixtures.some((f) => f.stage === 'SEMIFINAL' && (f.homeOrgId === me || f.awayOrgId === me))) {
        ourPlacement = 'Semifinal';
      } else ourPlacement = `Peringkat ${rank}`;
    }

    const record: SeasonRecord = {
      season: state.date.season,
      division: league.division,
      tier: league.tier,
      championOrgId: champion,
      championName: champion ? orgName(state, champion) : '-',
      ourPlacement,
      prizeMoney,
      promoted: inLeague && me !== null && (tierChanges.get(me) ?? league.tier) < league.tier,
      relegated: inLeague && me !== null && (tierChanges.get(me) ?? league.tier) > league.tier,
    };
    records.push(record);

    if (inLeague) {
      state.history.seasons.push(record);
      state.history.totalPrizeMoney += prizeMoney;
      if (me && me === champion) {
        state.history.trophies.push(
          `Musim ${state.date.season} — Juara ${DIVISIONS[league.division].displayName} Tier ${league.tier}`,
        );
      }
    }
    state.log.push(
      `Musim ${state.date.season} ${DIVISIONS[league.division].displayName} Tier ${league.tier} selesai. Juara: ${record.championName} (hadiah ${championPrize}).`,
    );
  }

  // Terapkan perubahan tier setelah semua liga dinilai.
  for (const [orgId, newTier] of tierChanges) {
    const org = state.organizations[orgId];
    if (!org || org.tier === newTier) continue;
    const direction = newTier < org.tier ? 'promosi' : 'degradasi';
    state.log.push(`${org.name} ${direction} ke Tier ${newTier} musim depan.`);
    org.tier = newTier;
  }

  return records;
}
