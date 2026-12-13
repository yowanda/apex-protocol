import React, { useEffect } from 'react';
import { calculateTransferFee, getPlayerAverageStat, getRenewContractCost } from '../../core/orgOperations';
import { DIVISION_REGISTRY } from '../../divisions';
import { PlayerId } from '../../types/core';
import { PlayerEntity } from '../../types/division';
import { WorldState } from '../../types/worldState';
import { getPlayerRarity, getStatGrade } from '../assets/arcadeGrades';
import { AttributeRadarChart } from './AttributeRadarChart';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamCrest } from './TeamCrest';

interface PlayerProfileModalProps {
  player: PlayerEntity;
  state: WorldState;
  busy: boolean;
  onClose: () => void;
  onRenewContract?: (playerId: PlayerId) => void;
  onSignPlayer?: (playerId: PlayerId) => void;
}

function statColor(val: number): string {
  if (val >= 80) return 'text-amber-300 bg-amber-500/15 border-amber-500/40';
  if (val >= 68) return 'text-cyan-300 bg-cyan-500/15 border-cyan-500/40';
  if (val >= 55) return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40';
  return 'text-slate-300 bg-slate-800 border-slate-700';
}

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  player,
  state,
  busy,
  onClose,
  onRenewContract,
  onSignPlayer,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const org = player.orgId ? state.organizations[player.orgId] : null;
  const isOwnPlayer = player.orgId !== null && player.orgId === state.controlledOrgId;
  const isManager = state.activeMode === 'MANAGER_CAREER';
  const ovr = getPlayerAverageStat(player);
  const rarity = getPlayerRarity(ovr, player.potential);
  const marketValue = calculateTransferFee(player);
  const [peakMin, peakMax] = player.peakAgeRange;
  const careerPhase =
    player.age < peakMin ? 'Wonderkid / Rising' : player.age <= peakMax ? 'Prime Peak' : 'Veteran';

  const statRows: { label: string; val: number; desc: string }[] = [
    { label: 'Mechanics', val: player.stats.mechanics, desc: 'Eksekusi mikro, aim, & outplay duel' },
    { label: 'Macro IQ', val: player.stats.macro, desc: 'Rotasi map, kontrol objektif & ekonomi' },
    { label: 'Composure', val: player.stats.composure, desc: 'Ketenangan saat clutch & laga playoff' },
    { label: 'Synergy', val: player.stats.synergy, desc: 'Koordinasi teamfight & komunikasi' },
    { label: 'Consistency', val: player.stats.consistency, desc: 'Stabilitas performa antar pekan' },
  ];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="bs-panel-gold animate-pop-bounce flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl">
        {/* Top Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-cyan-950/40 px-6 py-5">
          <div className="flex items-center gap-4">
            <PlayerAvatar player={player} size={82} showOvrBadge showFlag showRarity />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300 uppercase">
                  {DIVISION_REGISTRY[player.division].displayName} · {player.role}
                </span>
                <span className={`-skew-x-6 rounded border px-2 py-0.5 font-mono text-[10px] font-black ${rarity.badgeClass}`}>
                  {rarity.tier}
                </span>
                <span className="rounded bg-blue-950 px-2 py-0.5 text-[10px] font-bold text-yellow-300">
                  {careerPhase}
                </span>
              </div>
              <h2 className="mt-1 text-2xl font-black tracking-tight text-white">{player.name}</h2>
              <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                <TeamCrest orgId={org?.id} shortCode={org?.shortCode ?? 'FA'} size={22} />
                <span className="font-semibold text-slate-200">
                  {org?.name ?? 'Free Agent'}
                </span>
                <span>·</span>
                <span>Usia {player.age} (Peak {peakMin}–{peakMax})</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            Tutup ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="grid flex-1 gap-6 overflow-y-auto p-5 md:grid-cols-12 sm:p-6">
          {/* Left: Radar + Condition */}
          <div className="flex flex-col gap-4 md:col-span-5">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase">
                <span>Attribute Polygon</span>
                <span className="font-mono text-cyan-400">
                  OVR {ovr} / POT {player.potential}
                </span>
              </div>
              <AttributeRadarChart stats={player.stats} size={195} />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="text-[10px] text-slate-400 uppercase">Stamina</div>
                <div className="mt-1 font-mono text-base font-bold text-emerald-400">
                  {player.stamina}%
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full ${player.stamina < 45 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                    style={{ width: `${player.stamina}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="text-[10px] text-slate-400 uppercase">Moral</div>
                <div className="mt-1 font-mono text-base font-bold text-amber-300">
                  {player.morale}%
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-amber-400" style={{ width: `${player.morale}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Right: FM Detailed Attributes + Contract */}
          <div className="flex flex-col justify-between gap-4 md:col-span-7">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <h3 className="mb-3 text-xs font-bold tracking-wider text-slate-400 uppercase">
                Scouting Attribute Breakdown
              </h3>
              <div className="space-y-2.5">
                {statRows.map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-white">{row.label}</div>
                      <div className="text-[10px] text-slate-500">{row.desc}</div>
                    </div>
                    {(() => {
                      const gr = getStatGrade(row.val);
                      return (
                        <div className="flex items-center gap-2">
                          <span className={`-skew-x-6 rounded border px-2 py-0.5 font-mono text-xs font-black ${gr.pillClass}`}>
                            {gr.grade}
                          </span>
                          <span className={`min-w-10 rounded-lg border px-2.5 py-1 text-center font-mono text-sm font-black ${statColor(row.val)}`}>
                            {row.val}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            </div>

            {/* Contract & Valuation */}
            <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
              <div>
                <div className="text-[10px] text-slate-400 uppercase">Gaji Mingguan</div>
                <div className="mt-0.5 font-mono font-bold text-emerald-400">
                  ${player.weeklySalary.toLocaleString('en-US')}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase">Sisa Kontrak</div>
                <div className="mt-0.5 font-mono font-bold text-white">
                  {player.contractWeeksLeft} minggu
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase">Estimasi Nilai</div>
                <div className="mt-0.5 font-mono font-bold text-cyan-300">
                  ${marketValue.toLocaleString('en-US')}
                </div>
              </div>
            </div>

            {isManager && (
              <div className="flex justify-end gap-2">
                {isOwnPlayer && onRenewContract && (() => {
                  const rc = getRenewContractCost(player);
                  const canPay = (org?.budget ?? 0) >= rc.signingBonus;
                  return (
                    <button
                      type="button"
                      disabled={busy || !rc.canRenew || !canPay}
                      onClick={() => {
                        onRenewContract(player.id);
                        onClose();
                      }}
                      title={
                        !rc.canRenew
                          ? 'Perpanjangan dibuka saat sisa kontrak <= 14 minggu'
                          : `Bonus tanda tangan $${rc.signingBonus.toLocaleString('en-US')}`
                      }
                      className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                    >
                      {rc.canRenew
                        ? `Perpanjang (+28 mg · $${rc.signingBonus.toLocaleString('en-US')})`
                        : `Kontrak Aman (${player.contractWeeksLeft} mg)`}
                    </button>
                  );
                })()}
                {!isOwnPlayer && onSignPlayer && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      onSignPlayer(player.id);
                      onClose();
                    }}
                    className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                  >
                    {player.orgId ? 'Buyout' : 'Rekrut'} (${marketValue.toLocaleString('en-US')})
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
