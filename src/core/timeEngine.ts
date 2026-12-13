// Orkestrasi loop mingguan APEX PROTOCOL — urutan deterministik satu pintu.
import type { DivisionId, WorldState } from '../types/index';
import { Prng } from './prng';
import { DIVISIONS } from '../divisions/index';
import { simulateFullMatch } from './matchEngine';
import {
  generateFixtures, recordMatchResult, buildPlayoffs, settlePlayoffWeek, settleSeason,
} from './leagueEngine';
import { runDelegation } from './staffDelegation';
import { evaluateBoard } from './boardEngine';
import { applyWeeklyAllocation } from './playerCareerEngine';
import { rollWeeklyEvent } from '../mia/eventDirector';
import { buildBriefing } from '../mia/utilityAI';
import { applyOffSeasonPatch } from '../mia/progressDirector';

const FIRST_NAMES = ['Raka','Dimas','Fajar','Galih','Hendra','Ilham','Joko','Krisna','Lukman','Made','Nanda','Oscar','Putra','Rizky','Satria','Teguh','Umar','Vino','Wahyu','Yoga','Zaki','Arief','Bimo','Candra','Dedi','Eko','Fikri','Gilang','Hadi','Irfan'];
const LAST_NAMES = ['Pratama','Saputra','Wijaya','Nugroho','Hidayat','Ramadhan','Kurniawan','Firmansyah','Anggara','Pramudya','Setiawan','Utama','Mahesa','Aditya','Bagaskara','Cahyono','Darmawan','Effendi','Fauzi','Gunawan'];

function userOrg(state: WorldState) {
  return state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
}

/** Match user minggu ini yang belum dimainkan (untuk Match Center manual). */
export function pendingUserFixtures(state: WorldState) {
  const org = userOrg(state);
  if (!org) return [];
  const out: { leagueId: string; fixtureId: string; division: DivisionId; homeOrgId: string; awayOrgId: string }[] = [];
  for (const league of Object.values(state.leagues)) {
    if (!org.activeDivisions.includes(league.division)) continue;
    for (const f of league.fixtures) {
      if (f.week === state.date.week && !f.played && (f.homeOrgId === org.id || f.awayOrgId === org.id)) {
        out.push({ leagueId: league.id, fixtureId: f.id, division: league.division, homeOrgId: f.homeOrgId, awayOrgId: f.awayOrgId });
      }
    }
  }
  return out;
}

/** Selesaikan fixture user setelah match manual dimainkan di UI. */
export function completeUserFixture(
  state: WorldState, leagueId: string, fixtureId: string,
  homeScore: number, awayScore: number,
): string[] {
  const league = state.leagues[leagueId];
  const fixture = league?.fixtures.find((f) => f.id === fixtureId);
  if (!league || !fixture || fixture.played) return [];
  recordMatchResult(league, fixture, homeScore, awayScore);
  const org = userOrg(state);
  const won = fixture.winnerOrgId === org?.id;
  if (state.activeMode === 'MANAGER_CAREER') {
    state.board.seasonMatches += 1;
    if (won) state.board.seasonWins += 1;
    if (state.board.ultimatum) {
      state.board.ultimatum.matchesLeft -= 1;
      if (won) state.board.ultimatum.winsSoFar += 1;
    }
  }
  const div = league.division;
  const prev = state.mia.playerProfile.recentWinRateByDiv[div] ?? 0.5;
  state.mia.playerProfile.recentWinRateByDiv[div] = prev * 0.8 + (won ? 0.2 : 0);
  return [`${DIVISIONS[div].displayName}: ${state.organizations[fixture.homeOrgId]?.name} ${homeScore}-${awayScore} ${state.organizations[fixture.awayOrgId]?.name}${won ? ' — MENANG!' : ''}`];
}

function weeklyEconomy(state: WorldState, log: string[]) {
  for (const org of Object.values(state.organizations)) {
    let salaries = 0;
    for (const roster of Object.values(org.rosters)) {
      for (const pid of roster ?? []) {
        const p = state.players[pid];
        if (p) { salaries += p.weeklySalary; p.contractWeeksLeft = Math.max(0, p.contractWeeksLeft - 1); }
      }
    }
    for (const sid of org.staffIds) {
      const s = state.staff[sid];
      if (s) { salaries += s.weeklySalary; s.contractWeeksLeft = Math.max(0, s.contractWeeksLeft - 1); }
    }
    let sponsorIncome = 0;
    org.sponsors = org.sponsors.filter((sp) => {
      if (sp.weeksRemaining <= 0) return false;
      sponsorIncome += sp.weeklyPayout;
      sp.weeksRemaining -= 1;
      return sp.weeksRemaining > 0;
    });
    const mediaIncome = org.facilities.mediaStudioLevel * 400;
    const tierIncome: Record<number, number> = { 1: 20000, 2: 8000, 3: 3500, 4: 35000 };
    const matchdayIncome = Math.round(
      (tierIncome[org.tier] ?? 3500) * org.activeDivisions.length * (0.7 + org.brandReputation / 100),
    );
    org.budget += sponsorIncome + mediaIncome + matchdayIncome - salaries;
    if (org.id === state.controlledOrgId) {
      log.push(`Keuangan: matchday +${matchdayIncome}, sponsor +${sponsorIncome}, media +${mediaIncome}, gaji -${salaries} → budget ${org.budget}.`);
      if (org.budget < 0) log.push('PERINGATAN: budget negatif! CEO tidak senang.');
    }
  }
}

function weeklyRecovery(state: WorldState) {
  for (const org of Object.values(state.organizations)) {
    const recovery = 14 + org.facilities.gamingHouseLevel * 4;
    const moraleDrift = org.facilities.psychologistLevel * 1.5;
    for (const roster of Object.values(org.rosters)) {
      for (const pid of roster ?? []) {
        const p = state.players[pid];
        if (!p || p.isRetired) continue;
        p.stamina = Math.min(100, p.stamina + recovery);
        p.morale = Math.max(0, Math.min(100, p.morale + (p.morale < 55 ? moraleDrift : -1)));
      }
    }
  }
}

function agingAndRegen(state: WorldState, prng: Prng): { retired: string[]; rookies: string[] } {
  const retired: string[] = [];
  const rookies: string[] = [];
  for (const p of Object.values(state.players)) {
    if (p.isRetired) continue;
    p.age += 1;
    const [, peakEnd] = p.peakAgeRange;
    if (p.age > peakEnd) {
      const decline = prng.nextInt(1, 4);
      p.stats.mechanics = Math.max(30, p.stats.mechanics - decline);
      p.stats.consistency = Math.max(30, p.stats.consistency - Math.max(0, decline - 1));
    } else if (p.age < p.peakAgeRange[0]) {
      const grow = prng.nextInt(1, 3);
      const avg = (p.stats.mechanics + p.stats.macro + p.stats.composure + p.stats.synergy + p.stats.consistency) / 5;
      if (avg < p.potential) {
        p.stats.mechanics = Math.min(99, p.stats.mechanics + grow);
        p.stats.macro = Math.min(99, p.stats.macro + grow);
      }
    }
    const retireAge = p.division === 'fps' ? 31 : 30;
    if (p.age >= retireAge && prng.chance(0.65)) {
      p.isRetired = true;
      retired.push(p.name);
      if (p.orgId) {
        const org = state.organizations[p.orgId];
        const roster = org?.rosters[p.division];
        if (roster) org.rosters[p.division] = roster.filter((id) => id !== p.id);
      }
      if (prng.chance(0.5)) {
        const sid = `staff_ex_${p.id}`;
        state.staff[sid] = {
          id: sid, name: p.name, age: p.age, role: 'ASSISTANT_MANAGER',
          orgId: null, assignedDivision: null, specialty: p.division,
          weeklySalary: 600, contractWeeksLeft: 0,
          stats: {
            administration: prng.nextInt(8, 15),
            manManagement: prng.nextInt(8, 16),
            tacticalExecution: prng.nextInt(10, 17),
          },
          traits: [], formerPlayerId: p.id,
        };
      }
      p.orgId = null;
    }
  }
  // Regen: 2 rookie per divisi per musim sebagai free agent
  for (const division of Object.keys(DIVISIONS) as DivisionId[]) {
    for (let i = 0; i < 2; i++) {
      const id = `player_rookie_${state.date.season}_${division}_${i}_${prng.nextInt(1000, 9999)}`;
      const base = prng.nextInt(48, 62);
      const name = `${prng.pick(FIRST_NAMES)} ${prng.pick(LAST_NAMES)}`;
      state.players[id] = {
        id, name, age: prng.nextInt(16, 19), peakAgeRange: [21, 27],
        division, role: prng.pick(DIVISIONS[division].roles), orgId: null,
        weeklySalary: 350, contractWeeksLeft: 0,
        stats: {
          mechanics: base + prng.nextInt(-5, 8), macro: base + prng.nextInt(-8, 5),
          composure: base + prng.nextInt(-5, 5), synergy: base + prng.nextInt(-5, 5),
          consistency: base + prng.nextInt(-5, 5),
        },
        potential: prng.nextInt(75, 95), stamina: 90, morale: 70,
        reputation: prng.nextInt(10, 30), isRetired: false, traits: ['ROOKIE'],
      };
      rookies.push(name);
    }
  }
  return { retired, rookies };
}

function rebuildLeagues(state: WorldState) {
  // Bangun ulang liga musim baru berdasarkan tier org saat ini
  const divisions = Object.keys(DIVISIONS) as DivisionId[];
  for (const division of divisions) {
    for (const tier of [1, 2, 3] as const) {
      const orgs = Object.values(state.organizations)
        .filter((o) => o.tier === tier && o.activeDivisions.includes(division))
        .map((o) => o.id);
      const leagueId = `league-${division}-t${tier}`;
      if (orgs.length < 2) { delete state.leagues[leagueId]; continue; }
      state.leagues[leagueId] = {
        id: leagueId,
        name: `${DIVISIONS[division].displayName} ${tier === 1 ? 'Global' : tier === 2 ? 'Regional' : 'Amateur'} League`,
        division, tier, participatingOrgs: orgs,
        standings: Object.fromEntries(orgs.map((id) => [id, { wins: 0, losses: 0, points: 0 }])),
        fixtures: [], championOrgId: null,
      };
      generateFixtures(state.leagues[leagueId]);
    }
  }
}

/**
 * Maju satu minggu. Mengembalikan log kejadian minggu ini.
 * Terblokir bila pendingEvent belum dipilih atau match user belum dimainkan
 * (kecuali matchControl didelegasikan ke asisten = auto-manage).
 */
export function advanceWeek(state: WorldState): string[] {
  const log: string[] = [];
  if (state.pendingEvent) return ['Selesaikan dulu event yang menunggu keputusanmu.'];
  if (state.board.fired) return ['Kamu sedang menganggur. Pilih tawaran kerja dulu.'];

  const prng = new Prng(state.prng);
  const org = userOrg(state);
  const week = state.date.week;

  // 1. Match user yang belum dimainkan: auto-manage bila didelegasikan, selain itu blokir
  const pending = pendingUserFixtures(state);
  for (const pf of pending) {
    const assignee = org?.delegation[pf.division]?.matchControl;
    if (assignee && assignee !== 'PLAYER') {
      const res = simulateFullMatch(state, pf.division, pf.homeOrgId, pf.awayOrgId, prng);
      log.push(...completeUserFixture(state, pf.leagueId, pf.fixtureId, res.homeScore, res.awayScore));
      log.push(`(Auto-manage oleh asisten ${state.staff[assignee]?.name ?? ''})`);
    }
  }
  if (pendingUserFixtures(state).length > 0) {
    state.prng = prng.state;
    return ['Ada match minggu ini yang belum dimainkan. Mainkan di Match Center, atau delegasikan matchControl ke asisten manajer.'];
  }

  // 2. Delegasi asisten manajer
  state.weeklyDelegationLogs = runDelegation(state, prng);
  for (const r of state.weeklyDelegationLogs) log.push(`Delegasi ${DIVISIONS[r.division].displayName}: ${r.summary}`);

  // 3. Player Career mingguan
  if (state.activeMode === 'PLAYER_CAREER') log.push(...applyWeeklyAllocation(state));

  // 4. Ekonomi + pemulihan
  weeklyEconomy(state, log);
  weeklyRecovery(state);

  // 5. Simulasi match AI minggu ini + playoff
  if (week <= 10) log.push(...simAiWeek(state, prng));
  if (week === 10) {
    for (const league of Object.values(state.leagues)) buildPlayoffs(state, league);
    log.push('Regular season selesai! Playoff dimulai minggu depan.');
  }
  if (week === 11 || week === 12) log.push(...settlePlayoffWeek(state, prng));

  // 6. Evaluasi CEO
  if (state.activeMode === 'MANAGER_CAREER') log.push(...evaluateBoard(state, null));

  // 7. Majukan kalender
  state.date.week += 1;
  if (state.date.week > 14) {
    // Akhir musim: settle + patch + aging/regen + liga baru
    const allRecords = settleSeason(state, prng);
    // settleSeason sudah mengarsipkan history/trofi/hadiah untuk liga user.
    const records = allRecords.filter((r) => r.ourPlacement !== 'Tidak ikut');
    const patchNotes = applyOffSeasonPatch(state, prng);
    const { retired, rookies } = agingAndRegen(state, prng);
    state.lastSeasonSummary = {
      season: state.date.season, records, patchNotes,
      retiredNames: retired, rookieNames: rookies,
    };
    state.date.season += 1;
    state.date.week = 1;
    state.board.seasonWins = 0;
    state.board.seasonMatches = 0;
    rebuildLeagues(state);
    log.push(`Musim ${state.date.season - 1} selesai. Ringkasan akhir musim tersedia.`);
  }
  state.date.phase = state.date.week <= 10 ? 'REGULAR' : state.date.week <= 12 ? 'PLAYOFFS' : 'OFF_SEASON';

  // 8. Event acak + briefing MIA
  const ev = rollWeeklyEvent(state, prng);
  if (ev) log.push(`Event baru: ${ev.title}`);
  state.mia.currentBriefing = buildBriefing(state);

  state.prng = prng.state;
  state.log = [...log, ...state.log].slice(0, 120);
  return log;
}

function simAiWeek(state: WorldState, prng: Prng): string[] {
  const log: string[] = [];
  for (const league of Object.values(state.leagues)) {
    for (const f of league.fixtures) {
      if (f.week !== state.date.week || f.played) continue;
      if (f.homeOrgId === state.controlledOrgId || f.awayOrgId === state.controlledOrgId) continue;
      const res = simulateFullMatch(state, league.division, f.homeOrgId, f.awayOrgId, prng);
      recordMatchResult(league, f, res.homeScore, res.awayScore);
    }
  }
  return log;
}
