import React, { useState } from 'react';
import { DIVISION_REGISTRY } from '../../divisions';
import { DivisionId, OrgId, ProgressionTier } from '../../types/core';
import { LeagueFixture } from '../../types/division';
import { WorldState } from '../../types/worldState';

interface LeagueStandingsViewProps {
  state: WorldState;
  onPlayFixture?: (divisionId: DivisionId, opponentOrgId: OrgId) => void;
}

export const LeagueStandingsView: React.FC<LeagueStandingsViewProps> = ({
  state,
  onPlayFixture,
}) => {
  const userOrg = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const [selectedDiv, setSelectedDiv] = useState<DivisionId>(
    userOrg?.activeDivisions[0] ?? 'moba'
  );
  const [selectedTier, setSelectedTier] = useState<ProgressionTier>(
    userOrg ? (userOrg.tier === 4 ? 1 : userOrg.tier) : 3
  );

  const allDivisions = Object.keys(DIVISION_REGISTRY) as DivisionId[];
  const leagueId = `lg_${selectedDiv}_t${selectedTier}`;
  const league = state.leagues[leagueId];

  const sortedStandings = league
    ? [...league.participatingOrgs]
        .map((orgId) => {
          const rec = league.standings[orgId] ?? { wins: 0, losses: 0, points: 0 };
          const org = state.organizations[orgId];
          return {
            orgId,
            name: org?.name ?? orgId,
            shortCode: org?.shortCode ?? 'ORG',
            wins: rec.wins,
            losses: rec.losses,
            points: rec.points,
            played: rec.wins + rec.losses,
          };
        })
        .sort((a, b) => b.points - a.points || b.wins - a.wins || a.losses - b.losses)
    : [];

  const currentSeasonFixtures = league
    ? league.schedule.filter((fx) => fx.season === state.date.season)
    : [];

  const playoffSemis = currentSeasonFixtures.filter((fx) => fx.stage === 'PLAYOFF_SEMI');
  const playoffFinal = currentSeasonFixtures.find((fx) => fx.stage === 'PLAYOFF_FINAL');
  const showPlayoffBracket =
    state.date.week >= 11 || playoffSemis.length > 0 || Boolean(playoffFinal);

  const currentWeekFixtures = currentSeasonFixtures.filter(
    (fx) => fx.week === state.date.week
  );

  const recentCompleted = currentSeasonFixtures
    .filter((fx) => fx.status === 'COMPLETED')
    .slice(-6)
    .reverse();

  const renderBracketCard = (fx: LeagueFixture, label: string) => {
    const home = state.organizations[fx.homeOrgId];
    const away = state.organizations[fx.awayOrgId];
    const isUserMatch =
      state.controlledOrgId !== null &&
      (fx.homeOrgId === state.controlledOrgId || fx.awayOrgId === state.controlledOrgId);
    const opponentId =
      fx.homeOrgId === state.controlledOrgId ? fx.awayOrgId : fx.homeOrgId;

    return (
      <div
        key={fx.fixtureId}
        className={`rounded-xl border p-3.5 text-xs ${
          isUserMatch
            ? 'border-cyan-500/60 bg-cyan-950/25'
            : 'border-slate-800 bg-slate-950/80'
        }`}
      >
        <div className="mb-2 flex items-center justify-between text-[10px] font-bold tracking-wider uppercase">
          <span className="text-amber-400">{label}</span>
          <span className="text-slate-400">
            {fx.status === 'COMPLETED' ? 'FINAL' : `Week ${fx.week}`}
          </span>
        </div>

        <div className="space-y-1.5">
          {[
            { orgId: fx.homeOrgId, org: home, score: fx.homeScore },
            { orgId: fx.awayOrgId, org: away, score: fx.awayScore },
          ].map((side) => {
            const isWinner = fx.status === 'COMPLETED' && fx.winnerOrgId === side.orgId;
            return (
              <div
                key={side.orgId}
                className={`flex items-center justify-between rounded px-2 py-1.5 ${
                  isWinner
                    ? 'bg-emerald-500/15 font-bold text-emerald-300'
                    : 'bg-slate-900/90 text-slate-300'
                }`}
              >
                <span className="truncate">
                  <span className="mr-1.5 font-mono text-[10px] text-cyan-400">
                    {side.org?.shortCode ?? 'ORG'}
                  </span>
                  {side.org?.name ?? side.orgId}
                </span>
                <span className="font-mono text-sm">
                  {fx.status === 'COMPLETED' ? side.score : '-'}
                </span>
              </div>
            );
          })}
        </div>

        {isUserMatch && fx.status === 'SCHEDULED' && onPlayFixture && (
          <button
            type="button"
            onClick={() => onPlayFixture(fx.division, opponentId)}
            className="mt-3 w-full rounded-lg bg-amber-400 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
          >
            Mainkan Laga Playoff →
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex flex-wrap gap-2">
          {allDivisions.map((div) => (
            <button
              key={div}
              type="button"
              onClick={() => setSelectedDiv(div)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase transition ${
                selectedDiv === div
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {DIVISION_REGISTRY[div].displayName}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5">
          {([3, 2, 1] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setSelectedTier(tier)}
              className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                selectedTier === tier
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              Tier {tier}
            </button>
          ))}
        </div>
      </div>

      {!league || league.participatingOrgs.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center text-xs text-slate-400">
          Belum ada organisasi yang terdaftar di divisi dan tier ini.
        </div>
      ) : (
        <>
          {showPlayoffBracket && (
            <section className="rounded-xl border border-amber-500/40 bg-slate-900 p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-amber-400">
                    Playoff Bracket — {league.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Semifinal (Week 11) → Grand Final (Week 12) · Juara berhak promosi/gelar.
                  </p>
                </div>
                {league.championOrgId && (
                  <div className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300">
                    Juara Season {state.date.season}:{' '}
                    {state.organizations[league.championOrgId]?.name ?? league.championOrgId}
                  </div>
                )}
              </div>

              <div className="grid items-center gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-3">
                  <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Semifinal (Week 11)
                  </div>
                  {playoffSemis.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 p-4 text-xs text-slate-500">
                      Liga dengan 2 peserta langsung melaju ke Grand Final di Week 12.
                    </div>
                  ) : (
                    playoffSemis.map((fx, idx) => renderBracketCard(fx, `Semifinal ${idx + 1}`))
                  )}
                </div>

                <div className="flex flex-col gap-3">
                  <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Grand Final (Week 12)
                  </div>
                  {playoffFinal ? (
                    renderBracketCard(playoffFinal, 'Grand Final')
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                      Menunggu hasil Semifinal Week 11 untuk menentukan finalis.
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          <div className="grid gap-5 lg:grid-cols-12">
            <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white">{league.name}</h2>
                  <p className="text-xs text-slate-400">
                    Season {state.date.season} · Patch{' '}
                    <span className="font-mono text-cyan-400">
                      {state.divisionMeta[selectedDiv]?.activePatch}
                    </span>
                  </p>
                </div>
                <span className="rounded bg-slate-800 px-2.5 py-1 text-[11px] font-mono text-slate-300">
                  W{state.date.week} ({state.date.phase})
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400 uppercase">
                    <tr>
                      <th className="pb-2">#</th>
                      <th className="pb-2">Organisasi</th>
                      <th className="pb-2 text-center">Main</th>
                      <th className="pb-2 text-center">M - K</th>
                      <th className="pb-2 text-right">Poin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {sortedStandings.map((row, idx) => {
                      const isUser = row.orgId === state.controlledOrgId;
                      const isTopSeed = idx === 0;
                      const isRelegationZone =
                        selectedTier < 3 &&
                        sortedStandings.length >= 2 &&
                        idx === sortedStandings.length - 1;

                      return (
                        <tr
                          key={row.orgId}
                          className={
                            isUser
                              ? 'bg-cyan-950/30 font-semibold text-cyan-200'
                              : 'hover:bg-slate-800/30'
                          }
                        >
                          <td className="py-2.5 font-mono">
                            <span
                              className={
                                isTopSeed
                                  ? 'font-bold text-emerald-400'
                                  : isRelegationZone
                                    ? 'font-bold text-rose-400'
                                    : 'text-slate-400'
                              }
                            >
                              {idx + 1}
                            </span>
                          </td>
                          <td className="py-2.5">
                            <span className="mr-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                              {row.shortCode}
                            </span>
                            <span className={isUser ? 'text-cyan-300' : 'text-white'}>
                              {row.name}
                            </span>
                            {isRelegationZone && (
                              <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] text-rose-300 uppercase">
                                Degradasi
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 text-center font-mono text-slate-300">
                            {row.played}
                          </td>
                          <td className="py-2.5 text-center font-mono">
                            <span className="text-emerald-400">{row.wins}</span>
                            <span className="text-slate-500"> - </span>
                            <span className="text-rose-400">{row.losses}</span>
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold text-white">
                            {row.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5 lg:col-span-5">
              <div>
                <h3 className="mb-3 text-sm font-bold text-white">
                  Jadwal Pekan {state.date.week}
                </h3>
                {currentWeekFixtures.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Tidak ada pertandingan terjadwal pada pekan ini ({state.date.phase}).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {currentWeekFixtures.map((fx) => {
                      const home = state.organizations[fx.homeOrgId];
                      const away = state.organizations[fx.awayOrgId];
                      const isUserMatch =
                        state.controlledOrgId !== null &&
                        (fx.homeOrgId === state.controlledOrgId ||
                          fx.awayOrgId === state.controlledOrgId);
                      const opponentId =
                        fx.homeOrgId === state.controlledOrgId ? fx.awayOrgId : fx.homeOrgId;

                      return (
                        <div
                          key={fx.fixtureId}
                          className={`rounded-lg border p-3 text-xs ${
                            isUserMatch
                              ? 'border-cyan-500/50 bg-cyan-950/20'
                              : 'border-slate-800 bg-slate-950/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {fx.stage && fx.stage !== 'REGULAR' && (
                                <span className="mr-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] text-amber-300">
                                  {fx.stage === 'PLAYOFF_FINAL' ? 'FINAL' : 'SEMI'}
                                </span>
                              )}
                              {home?.shortCode ?? 'HM'} vs {away?.shortCode ?? 'AW'}
                            </span>
                            {fx.status === 'COMPLETED' ? (
                              <span className="font-mono font-bold text-emerald-400">
                                {fx.homeScore} - {fx.awayScore}
                              </span>
                            ) : (
                              <span className="text-[10px] uppercase text-slate-400">Terjadwal</span>
                            )}
                          </div>

                          {isUserMatch && fx.status === 'SCHEDULED' && onPlayFixture && (
                            <button
                              type="button"
                              onClick={() => onPlayFixture(fx.division, opponentId)}
                              className="mt-2 w-full rounded bg-emerald-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                            >
                              Mainkan di Match Center →
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border-t border-slate-800 pt-4">
                <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  Hasil Terakhir
                </h3>
                {recentCompleted.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada pertandingan selesai.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {recentCompleted.map((fx) => {
                      const home = state.organizations[fx.homeOrgId]?.shortCode ?? 'HM';
                      const away = state.organizations[fx.awayOrgId]?.shortCode ?? 'AW';
                      return (
                        <li
                          key={fx.fixtureId}
                          className="flex items-center justify-between rounded bg-slate-950/70 px-2.5 py-1.5 font-mono"
                        >
                          <span className="text-slate-400">
                            {fx.stage === 'PLAYOFF_FINAL'
                              ? 'FIN'
                              : fx.stage === 'PLAYOFF_SEMI'
                                ? 'SF'
                                : `W${fx.week}`}
                          </span>
                          <span className="text-slate-200">
                            {home} {fx.homeScore} - {fx.awayScore} {away}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
