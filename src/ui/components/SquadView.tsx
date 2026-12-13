import React, { useState } from 'react';
import { getPlayerAverageStat } from '../../core/orgOperations';
import { DIVISION_REGISTRY } from '../../divisions';
import { DivisionId } from '../../types/core';
import { PlayerEntity } from '../../types/division';
import { OrganizationEntity, WorldState } from '../../types/worldState';
import { getPlayerRarity, getStatGrade } from '../assets/arcadeGrades';
import { PlayerAvatar } from './PlayerAvatar';

interface SquadViewProps {
  state: WorldState;
  org: OrganizationEntity;
  onSelectPlayer: (player: PlayerEntity) => void;
}

export const SquadView: React.FC<SquadViewProps> = ({ state, org, onSelectPlayer }) => {
  const [selectedDiv, setSelectedDiv] = useState<DivisionId | 'ALL'>('ALL');
  const [viewMode, setViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');

  const rosterIds =
    selectedDiv === 'ALL'
      ? Object.values(org.rosters).flat().filter((id): id is string => Boolean(id))
      : org.rosters[selectedDiv] ?? [];

  const roster = rosterIds
    .map((id) => state.players[id])
    .filter((p): p is PlayerEntity => Boolean(p) && !p.isRetired);

  return (
    <div className="flex flex-col gap-5">
      {/* Arcade Filter Bar */}
      <div className="bs-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDiv('ALL')}
            className={`-skew-x-6 rounded-xl px-3.5 py-1.5 text-xs font-black uppercase transition ${
              selectedDiv === 'ALL'
                ? 'bs-btn-gold'
                : 'border border-blue-400/35 bg-blue-950/80 text-blue-200 hover:text-white'
            }`}
          >
            Semua ({Object.values(org.rosters).flat().length})
          </button>
          {org.activeDivisions.map((div) => (
            <button
              key={div}
              type="button"
              onClick={() => setSelectedDiv(div)}
              className={`-skew-x-6 rounded-xl px-3.5 py-1.5 text-xs font-black uppercase transition ${
                selectedDiv === div
                  ? 'bs-btn-gold'
                  : 'border border-blue-400/35 bg-blue-950/80 text-blue-200 hover:text-white'
              }`}
            >
              {DIVISION_REGISTRY[div].displayName}
            </button>
          ))}
        </div>

        <div className="flex gap-1 rounded-xl border border-blue-400/40 bg-blue-950/90 p-1 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('CARDS')}
            className={`rounded-lg px-3 py-1 font-black uppercase ${
              viewMode === 'CARDS' ? 'bg-sky-400 text-slate-950' : 'text-blue-300'
            }`}
          >
            Superstar Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('TABLE')}
            className={`rounded-lg px-3 py-1 font-black uppercase ${
              viewMode === 'TABLE' ? 'bg-sky-400 text-slate-950' : 'text-blue-300'
            }`}
          >
            Stat Table
          </button>
        </div>
      </div>

      {/* Baseball Superstars Collector Cards */}
      {viewMode === 'CARDS' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {roster.map((p) => {
            const ovr = getPlayerAverageStat(p);
            const rarity = getPlayerRarity(ovr, p.potential);
            const gMek = getStatGrade(p.stats.mechanics);
            const gMak = getStatGrade(p.stats.macro);
            const gCmp = getStatGrade(p.stats.composure);
            const gSyn = getStatGrade(p.stats.synergy);

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPlayer(p)}
                className={`group bs-speedlines relative flex flex-col gap-3 overflow-hidden rounded-2xl border-2 bg-gradient-to-b from-blue-900/95 via-indigo-950/95 to-slate-950 p-4 text-left transition hover:-translate-y-1 ${rarity.cardBorderClass}`}
              >
                <div className="flex items-center gap-3.5">
                  <PlayerAvatar player={p} size={66} showOvrBadge showFlag showRarity />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="-skew-x-6 rounded bg-sky-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 uppercase">
                        {p.division}
                      </span>
                      <span className="text-[10px] font-extrabold text-yellow-300 uppercase">
                        {p.role}
                      </span>
                    </div>
                    <h3 className="mt-1 truncate text-base font-black tracking-tight text-white group-hover:text-yellow-300">
                      {p.name}
                    </h3>
                    <div className="mt-0.5 text-[11px] font-semibold text-blue-200/80">
                      Age {p.age} · PA <span className="font-mono font-black text-yellow-300">{p.potential}</span> ·{' '}
                      <span className="font-mono text-emerald-300">${p.weeklySalary.toLocaleString('en-US')}/w</span>
                    </div>
                  </div>
                </div>

                {/* Iconic Baseball Superstars Stat Letter Grades */}
                <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-blue-400/30 bg-slate-950/75 p-2 text-center">
                  {[
                    ['MEK', p.stats.mechanics, gMek],
                    ['MAK', p.stats.macro, gMak],
                    ['CMP', p.stats.composure, gCmp],
                    ['SYN', p.stats.synergy, gSyn],
                  ].map(([lbl, val, gInfo]) => {
                    const info = gInfo as ReturnType<typeof getStatGrade>;
                    return (
                      <div key={String(lbl)} className="flex flex-col items-center">
                        <span className="text-[9px] font-bold text-blue-300">{String(lbl)}</span>
                        <span
                          className={`mt-0.5 -skew-x-6 rounded border px-1.5 py-0.2 font-mono text-[10px] font-black ${info.pillClass}`}
                        >
                          {info.grade}
                        </span>
                        <span className="mt-0.5 font-mono text-[10px] font-bold text-white">
                          {Number(val)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Chunky Stamina & Morale Gauges */}
                <div className="grid grid-cols-2 gap-2.5 text-[10px] font-bold">
                  <div>
                    <div className="mb-1 flex justify-between text-blue-200">
                      <span>⚡ STAMINA</span>
                      <span className={p.stamina < 45 ? 'text-rose-400' : 'text-emerald-300'}>
                        {p.stamina}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full border border-slate-900 bg-slate-950">
                      <div
                        className={`h-full rounded-full ${
                          p.stamina < 45
                            ? 'bg-gradient-to-r from-rose-500 to-orange-500'
                            : 'bg-gradient-to-r from-emerald-400 to-lime-300'
                        }`}
                        style={{ width: `${p.stamina}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-blue-200">
                      <span>★ MORALE</span>
                      <span className="text-yellow-300">{p.morale}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full border border-slate-900 bg-slate-950">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300"
                        style={{ width: `${p.morale}%` }}
                      />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <section className="bs-panel rounded-2xl p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b-2 border-blue-500/40 text-yellow-300 uppercase">
                <tr>
                  <th className="pb-2">Superstar</th>
                  <th className="pb-2">Div / Role</th>
                  <th className="pb-2 text-center">Rank</th>
                  <th className="pb-2 text-center">MEK</th>
                  <th className="pb-2 text-center">MAK</th>
                  <th className="pb-2 text-center">Stamina</th>
                  <th className="pb-2 text-right">Kontrak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-500/20">
                {roster.map((p) => {
                  const ovr = getPlayerAverageStat(p);
                  const rar = getPlayerRarity(ovr, p.potential);
                  const gMek = getStatGrade(p.stats.mechanics);
                  const gMak = getStatGrade(p.stats.macro);
                  return (
                    <tr
                      key={p.id}
                      onClick={() => onSelectPlayer(p)}
                      className="cursor-pointer hover:bg-blue-800/35"
                    >
                      <td className="py-2.5">
                        <div className="flex items-center gap-2.5">
                          <PlayerAvatar player={p} size={36} showOvrBadge={false} animated={false} />
                          <div>
                            <div className="font-black text-white">{p.name}</div>
                            <div className="text-[10px] text-blue-300">Age {p.age} · PA {p.potential}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 font-semibold text-blue-200">
                        {p.division.toUpperCase()} · {p.role}
                      </td>
                      <td className="py-2.5 text-center">
                        <span className={`-skew-x-6 inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-black ${rar.badgeClass}`}>
                          {rar.tier} {ovr}
                        </span>
                      </td>
                      <td className={`py-2.5 text-center font-mono font-black ${gMek.textClass}`}>
                        {gMek.grade} ({p.stats.mechanics})
                      </td>
                      <td className={`py-2.5 text-center font-mono font-black ${gMak.textClass}`}>
                        {gMak.grade} ({p.stats.macro})
                      </td>
                      <td className="py-2.5 text-center font-mono font-bold">
                        <span className={p.stamina < 45 ? 'text-rose-400' : 'text-emerald-300'}>
                          {p.stamina}%
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono text-blue-200">
                        {p.contractWeeksLeft} mg
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
