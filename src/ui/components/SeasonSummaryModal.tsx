import React from 'react';
import { WeeklyTickResult } from '../../core/timeEngine';
import { DIVISION_REGISTRY } from '../../divisions';
import { WorldState } from '../../types/worldState';

interface SeasonSummaryModalProps {
  season: number;
  state: WorldState;
  tick: WeeklyTickResult;
  onClose: () => void;
  onWatchCeremony?: () => void;
}

export const SeasonSummaryModal: React.FC<SeasonSummaryModalProps> = ({
  season,
  state,
  tick,
  onClose,
  onWatchCeremony,
}) => {
  const userOrgId = state.controlledOrgId;
  const userWonTrophy = tick.seasonPrizes.some((p) => p.orgId === userOrgId && p.placement === 'CHAMPION');
  const championsAndPrizes = tick.seasonPrizes.filter(
    (p) => p.placement === 'CHAMPION' || p.orgId === userOrgId
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="border-b border-slate-800 bg-slate-950/80 px-6 py-4">
          <div className="text-xs font-bold tracking-wider text-cyan-400 uppercase">
            Off-Season Report · MIA World Digest
          </div>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-black text-white">
              Ringkasan Akhir Musim {season}
            </h2>
            {userWonTrophy && onWatchCeremony && (
              <button
                type="button"
                onClick={onWatchCeremony}
                className="bs-btn-gold -skew-x-6 rounded-xl px-3.5 py-1.5 text-xs font-black uppercase"
              >
                🎬 Putar Video Selebrasi Trofi
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {tick.miaTalentReport && (
            <section className="rounded-xl border border-fuchsia-400/50 bg-fuchsia-950/30 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black tracking-wider text-fuchsia-300 uppercase">
                  🔬 MIA Endless Talent Pipeline
                </span>
                <span className="rounded bg-fuchsia-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-fuchsia-200">
                  +{tick.miaTalentReport.totalGenerated} Rookie · +{tick.miaTalentReport.newStaffCount} Staf
                </span>
              </div>
              <p className="mt-1.5 text-blue-100">{tick.miaTalentReport.summary}</p>
            </section>
          )}
          <section>
            <h3 className="mb-2.5 text-xs font-bold tracking-wider text-amber-400 uppercase">
              Juara & Distribusi Hadiah Turnamen
            </h3>
            {championsAndPrizes.length === 0 ? (
              <p className="text-xs text-slate-500">
                Tidak ada hadiah turnamen yang dibagikan musim ini.
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {championsAndPrizes.map((item, idx) => {
                  const org = state.organizations[item.orgId];
                  const isUser = item.orgId === userOrgId;
                  return (
                    <div
                      key={`${item.leagueId}_${item.orgId}_${idx}`}
                      className={`rounded-xl border p-3 text-xs ${
                        isUser
                          ? 'border-cyan-500/60 bg-cyan-950/25'
                          : 'border-slate-800 bg-slate-950/70'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-300 uppercase">
                          {DIVISION_REGISTRY[item.division].displayName} · Tier {item.tier}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            item.placement === 'CHAMPION'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {item.placement}
                        </span>
                      </div>
                      <div className="mt-1.5 text-sm font-bold text-white">
                        {org?.name ?? item.orgId}
                        {isUser && (
                          <span className="ml-1.5 text-[10px] font-semibold text-cyan-400">
                            (Tim Kamu)
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex gap-3 font-mono text-[11px]">
                        <span className="text-emerald-400">
                          +${item.prizeMoney.toLocaleString('en-US')}
                        </span>
                        <span className="text-sky-400">+{item.reputationGain} Rep</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h3 className="mb-2.5 text-xs font-bold tracking-wider text-emerald-400 uppercase">
              Promosi & Degradasi Tier
            </h3>
            {tick.tierMovements.length === 0 ? (
              <p className="text-xs text-slate-500">Tidak ada perpindahan tier pada musim ini.</p>
            ) : (
              <div className="space-y-2">
                {tick.tierMovements.map((mv, idx) => {
                  const org = state.organizations[mv.orgId];
                  const isPromo = mv.type === 'PROMOTION';
                  const isLegacy = mv.type === 'LEGACY_CROWNED';
                  return (
                    <div
                      key={`${mv.division}_${mv.orgId}_${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="mr-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 uppercase">
                          {mv.division.replace('_', ' ')}
                        </span>
                        <span className="font-semibold text-white">
                          {org?.name ?? mv.orgId}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isLegacy
                            ? 'bg-amber-500/20 text-amber-300'
                            : isPromo
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {isLegacy
                          ? 'LEGACY TIER CROWNED'
                          : `${isPromo ? 'PROMOSI' : 'DEGRADASI'}: Tier ${mv.fromTier} → Tier ${mv.toTier}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h3 className="mb-2.5 text-xs font-bold tracking-wider text-cyan-400 uppercase">
              MIA Seasonal Balance Patch Notes
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {tick.seasonalPatches.map((patch) => (
                <div
                  key={patch.divisionId}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white uppercase">
                      {patch.divisionId.replace('_', ' ')}
                    </span>
                    <span className="font-mono text-cyan-400">{patch.newPatchVersion}</span>
                  </div>
                  <div className="mt-2 space-y-1 font-mono text-[11px]">
                    <div className="text-rose-400">▼ Nerf: {patch.nerfedTactic}</div>
                    <div className="text-emerald-400">▲ Buff: {patch.buffedTactic}</div>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">{patch.reason}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs text-slate-300">
            <span className="font-bold text-white">Pembaruan Ekosistem Pemain: </span>
            <span>{tick.newRegenCount} rookie baru telah masuk ke bursa transfer.</span>{' '}
            {tick.retiredPlayerNames.length > 0 ? (
              <span className="text-slate-400">
                Pensiun musim ini: {tick.retiredPlayerNames.join(', ')} (sebagian tersedia di
                bursa Asisten Manajer).
              </span>
            ) : (
              <span className="text-slate-400">
                Belum ada pemain veteran yang pensiun musim ini.
              </span>
            )}
          </section>
        </div>

        <div className="border-t border-slate-800 bg-slate-950/80 px-6 py-4 text-right">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-cyan-500 px-6 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            Lanjut ke Off-Season →
          </button>
        </div>
      </div>
    </div>
  );
};
