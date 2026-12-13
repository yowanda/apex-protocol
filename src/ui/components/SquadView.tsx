import React, { useState } from 'react';
import { getPlayerAverageStat } from '../../core/orgOperations';
import { DIVISION_REGISTRY } from '../../divisions';
import { DivisionId } from '../../types/core';
import { PlayerEntity } from '../../types/division';
import { OrganizationEntity, WorldState } from '../../types/worldState';
import { PlayerAvatar } from './PlayerAvatar';

interface SquadViewProps {
  state: WorldState;
  org: OrganizationEntity;
  onSelectPlayer: (player: PlayerEntity) => void;
}

function pillClass(val: number): string {
  if (val >= 80) return 'text-amber-300 font-black';
  if (val >= 68) return 'text-cyan-300 font-bold';
  if (val >= 55) return 'text-emerald-300 font-semibold';
  return 'text-slate-400';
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
      {/* Filter & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDiv('ALL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
              selectedDiv === 'ALL'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Semua Divisi ({Object.values(org.rosters).flat().length})
          </button>
          {org.activeDivisions.map((div) => (
            <button
              key={div}
              type="button"
              onClick={() => setSelectedDiv(div)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase ${
                selectedDiv === div
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {DIVISION_REGISTRY[div].displayName}
            </button>
          ))}
        </div>

        <div className="flex gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('CARDS')}
            className={`rounded-md px-2.5 py-1 font-semibold ${
              viewMode === 'CARDS' ? 'bg-slate-800 text-cyan-400' : 'text-slate-400'
            }`}
          >
            Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('TABLE')}
            className={`rounded-md px-2.5 py-1 font-semibold ${
              viewMode === 'TABLE' ? 'bg-slate-800 text-cyan-400' : 'text-slate-400'
            }`}
          >
            FM Table
          </button>
        </div>
      </div>

      {/* Cards Mode */}
      {viewMode === 'CARDS' ? (
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {roster.map((p) => {
            const ovr = getPlayerAverageStat(p);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPlayer(p)}
                className="group flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-4 text-left transition hover:border-cyan-500/70 hover:bg-slate-900"
              >
                <div className="flex items-center gap-3.5">
                  <PlayerAvatar player={p} size={62} showOvrBadge />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-cyan-400 uppercase">
                        {p.division}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">{p.role}</span>
                    </div>
                    <h3 className="mt-0.5 truncate text-sm font-black text-white group-hover:text-cyan-300">
                      {p.name}
                    </h3>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Usia {p.age} · Pot <span className="font-mono text-amber-300">{p.potential}</span> ·{' '}
                      <span className="font-mono text-emerald-400">${p.weeklySalary}/mg</span>
                    </div>
                  </div>
                </div>

                {/* Mini Stat Strip */}
                <div className="grid grid-cols-5 gap-1 rounded-xl border border-slate-800 bg-slate-950/80 p-2 text-center font-mono text-[10px]">
                  <div>
                    <div className="text-slate-500">MEK</div>
                    <div className={pillClass(p.stats.mechanics)}>{p.stats.mechanics}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">MAK</div>
                    <div className={pillClass(p.stats.macro)}>{p.stats.macro}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">CMP</div>
                    <div className={pillClass(p.stats.composure)}>{p.stats.composure}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">SYN</div>
                    <div className={pillClass(p.stats.synergy)}>{p.stats.synergy}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">OVR</div>
                    <div className="font-black text-white">{ovr}</div>
                  </div>
                </div>

                {/* Stamina & Morale Bars */}
                <div className="grid grid-cols-2 gap-2.5 text-[10px]">
                  <div>
                    <div className="mb-1 flex justify-between text-slate-400">
                      <span>Stamina</span>
                      <span className={p.stamina < 45 ? 'font-bold text-rose-400' : 'text-emerald-400'}>
                        {p.stamina}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full ${p.stamina < 45 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                        style={{ width: `${p.stamina}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-slate-400">
                      <span>Moral</span>
                      <span className="text-amber-300">{p.morale}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-amber-400" style={{ width: `${p.morale}%` }} />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400 uppercase">
                <tr>
                  <th className="pb-2">Pemain</th>
                  <th className="pb-2">Div / Role</th>
                  <th className="pb-2 text-center">OVR</th>
                  <th className="pb-2 text-center">MEK</th>
                  <th className="pb-2 text-center">MAK</th>
                  <th className="pb-2 text-center">Stamina</th>
                  <th className="pb-2 text-center">Moral</th>
                  <th className="pb-2 text-right">Kontrak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {roster.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => onSelectPlayer(p)}
                    className="cursor-pointer hover:bg-slate-800/40"
                  >
                    <td className="py-2.5">
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar player={p} size={34} showOvrBadge={false} />
                        <div>
                          <div className="font-bold text-white">{p.name}</div>
                          <div className="text-[10px] text-slate-500">Usia {p.age}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 text-slate-400">
                      {p.division.toUpperCase()} · {p.role}
                    </td>
                    <td className="py-2.5 text-center font-mono font-black text-cyan-300">
                      {getPlayerAverageStat(p)}
                    </td>
                    <td className={`py-2.5 text-center font-mono ${pillClass(p.stats.mechanics)}`}>
                      {p.stats.mechanics}
                    </td>
                    <td className={`py-2.5 text-center font-mono ${pillClass(p.stats.macro)}`}>
                      {p.stats.macro}
                    </td>
                    <td className="py-2.5 text-center font-mono">
                      <span className={p.stamina < 45 ? 'font-bold text-rose-400' : 'text-emerald-400'}>
                        {p.stamina}%
                      </span>
                    </td>
                    <td className="py-2.5 text-center font-mono text-amber-300">{p.morale}%</td>
                    <td className="py-2.5 text-right font-mono text-slate-400">
                      {p.contractWeeksLeft} mg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
