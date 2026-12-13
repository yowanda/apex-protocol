// APEX PROTOCOL — Match Engine berbasis fase
import type { DivisionId, MatchTacticId, OrgId, PlayerEntity, WorldState } from '../types/index';
import { DIVISIONS, tacticLabel } from '../divisions/index';
import type { Prng } from './prng';

export interface MatchSession {
  division: DivisionId;
  homeOrgId: OrgId;
  awayOrgId: OrgId;
  phaseIndex: number;
  homeScore: number;
  awayScore: number;
  momentum: number;
  log: string[];
  finished: boolean;
  winnerOrgId: OrgId | null;
}

const finalizedSessions = new WeakSet<MatchSession>();

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function rosterOf(state: WorldState, orgId: OrgId, division: DivisionId): PlayerEntity[] {
  const org = state.organizations[orgId];
  if (!org) return [];
  const ids = org.rosters[division] ?? [];
  const roster: PlayerEntity[] = [];
  for (const id of ids) {
    const p = state.players[id];
    if (p && !p.isRetired) roster.push(p);
  }
  return roster;
}

function orgName(state: WorldState, orgId: OrgId): string {
  return state.organizations[orgId]?.name ?? orgId;
}

export function createMatchSession(
  state: WorldState,
  division: DivisionId,
  homeOrgId: OrgId,
  awayOrgId: OrgId,
): MatchSession {
  return {
    division,
    homeOrgId,
    awayOrgId,
    phaseIndex: 0,
    homeScore: 0,
    awayScore: 0,
    momentum: 0,
    log: [`${DIVISIONS[division].displayName}: ${orgName(state, homeOrgId)} vs ${orgName(state, awayOrgId)} dimulai.`],
    finished: false,
    winnerOrgId: null,
  };
}

/** Taktik AI lawan: menyesuaikan skor — tertinggal cenderung counter, unggul cenderung bertahan. */
function pickAwayTactic(session: MatchSession, homeTactic: MatchTacticId, prng: Prng): MatchTacticId {
  const tactics = DIVISIONS[session.division].tactics;
  const homeIdx = tactics.indexOf(homeTactic);
  // Taktik yang meng-counter homeTactic: index-1 (karena taktik[i] mengalahkan taktik[i+1]).
  const counter = homeIdx >= 0 ? tactics[(homeIdx + tactics.length - 1) % tactics.length] as MatchTacticId : tactics[0] as MatchTacticId;
  const awayTrailing = session.awayScore < session.homeScore;
  const awayLeading = session.awayScore > session.homeScore;
  const roll = prng.next();
  if (awayTrailing && roll < 0.65) return counter;
  if (awayLeading && roll < 0.4) return counter;
  if (roll < 0.75) return prng.pick(tactics);
  return counter;
}

export function advanceMatchPhase(
  state: WorldState,
  session: MatchSession,
  homeTactic: MatchTacticId,
  prng: Prng,
): MatchSession {
  if (session.finished) return session;
  const mod = DIVISIONS[session.division];
  const phaseName = mod.phases[session.phaseIndex] ?? `Fase ${session.phaseIndex + 1}`;
  const awayTactic = pickAwayTactic(session, homeTactic, prng);
  const result = mod.evaluatePhase(
    {
      phaseIndex: session.phaseIndex,
      phaseName,
      homeScore: session.homeScore,
      awayScore: session.awayScore,
      momentum: session.momentum,
      activeTactics: { home: homeTactic, away: awayTactic },
    },
    rosterOf(state, session.homeOrgId, session.division),
    rosterOf(state, session.awayOrgId, session.division),
    state.divisionMeta[session.division],
    prng.next(),
  );
  session.homeScore += result.scoreDeltaHome;
  session.awayScore += result.scoreDeltaAway;
  session.momentum = clamp(session.momentum + result.momentumDelta, -50, 50);
  session.log.push(result.commentaryLog);
  session.log.push(
    `Skor sementara: ${orgName(state, session.homeOrgId)} ${session.homeScore} - ${session.awayScore} ${orgName(state, session.awayOrgId)} (taktik: ${tacticLabel(homeTactic)} vs ${tacticLabel(awayTactic)}).`,
  );
  if (result.miaTacticalHint) session.log.push(result.miaTacticalHint);
  session.phaseIndex += 1;
  if (session.phaseIndex >= mod.phases.length) session.finished = true;
  return session;
}

function rosterAvgStats(roster: PlayerEntity[]): number {
  if (roster.length === 0) return 0;
  let sum = 0;
  for (const p of roster) {
    sum += (p.stats.mechanics + p.stats.macro + p.stats.composure + p.stats.synergy + p.stats.consistency) / 5;
  }
  return sum / roster.length;
}

export function finalizeMatch(
  state: WorldState,
  session: MatchSession,
): { winnerOrgId: OrgId; homeScore: number; awayScore: number } {
  session.finished = true;
  let winnerOrgId: OrgId;
  if (session.homeScore > session.awayScore) winnerOrgId = session.homeOrgId;
  else if (session.awayScore > session.homeScore) winnerOrgId = session.awayOrgId;
  else {
    // Tie-breaker deterministik: rata-rata atribut roster, lalu momentum, lalu tuan rumah.
    const homeAvg = rosterAvgStats(rosterOf(state, session.homeOrgId, session.division));
    const awayAvg = rosterAvgStats(rosterOf(state, session.awayOrgId, session.division));
    if (homeAvg !== awayAvg) winnerOrgId = homeAvg > awayAvg ? session.homeOrgId : session.awayOrgId;
    else winnerOrgId = session.momentum >= 0 ? session.homeOrgId : session.awayOrgId;
    session.log.push(`Skor imbang ${session.homeScore}-${session.awayScore}; tie-breaker dimenangkan ${orgName(state, winnerOrgId)}.`);
  }
  session.winnerOrgId = winnerOrgId;

  if (!finalizedSessions.has(session)) {
    finalizedSessions.add(session);
    const loserOrgId = winnerOrgId === session.homeOrgId ? session.awayOrgId : session.homeOrgId;
    for (const p of rosterOf(state, winnerOrgId, session.division)) {
      p.stamina = clamp(p.stamina - 12, 0, 100);
      p.morale = clamp(p.morale + 6, 0, 100);
    }
    for (const p of rosterOf(state, loserOrgId, session.division)) {
      p.stamina = clamp(p.stamina - 12, 0, 100);
      p.morale = clamp(p.morale - 7, 0, 100);
    }
    session.log.push(
      `Hasil akhir: ${orgName(state, session.homeOrgId)} ${session.homeScore} - ${session.awayScore} ${orgName(state, session.awayOrgId)}. Pemenang: ${orgName(state, winnerOrgId)}.`,
    );
  }
  return { winnerOrgId, homeScore: session.homeScore, awayScore: session.awayScore };
}

export function simulateFullMatch(
  state: WorldState,
  division: DivisionId,
  homeOrgId: OrgId,
  awayOrgId: OrgId,
  prng: Prng,
): { winnerOrgId: OrgId; homeScore: number; awayScore: number; log: string[] } {
  const session = createMatchSession(state, division, homeOrgId, awayOrgId);
  const tactics = DIVISIONS[division].tactics;
  while (!session.finished) {
    advanceMatchPhase(state, session, prng.pick(tactics), prng);
  }
  const result = finalizeMatch(state, session);
  return { ...result, log: session.log };
}
