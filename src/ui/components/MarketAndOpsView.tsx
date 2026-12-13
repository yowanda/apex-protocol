import React, { useState } from 'react';
import {
  calculateExpansionCost,
  calculateFacilityUpgradeCost,
  calculateTransferFee,
  FacilityKey,
  getPlayerAverageStat,
  getRenewContractCost,
  MAX_ACTIVE_SPONSORS,
  MAX_FACILITY_LEVEL,
  SPONSOR_CATALOG,
} from '../../core/orgOperations';
import { DIVISION_REGISTRY } from '../../divisions';
import { DivisionId, PlayerId } from '../../types/core';
import { OrganizationEntity, WorldState } from '../../types/worldState';

interface MarketAndOpsViewProps {
  state: WorldState;
  org: OrganizationEntity;
  busy: boolean;
  onSignPlayer: (playerId: PlayerId) => void;
  onReleasePlayer: (playerId: PlayerId) => void;
  onRenewContract: (playerId: PlayerId) => void;
  onSignSponsor: (templateId: string) => void;
  onExpandDivision: (divisionId: DivisionId) => void;
  onUpgradeFacility: (facility: FacilityKey) => void;
}

type SubTab = 'TRANSFER' | 'SPONSORS' | 'EXPANSION' | 'FACILITIES';

const FACILITY_META: { key: FacilityKey; title: string; effect: string }[] = [
  {
    key: 'gamingHouseLevel',
    title: 'Gaming House & Ruang Latihan',
    effect: '+2 pemulihan stamina otomatis per minggu untuk seluruh divisi.',
  },
  {
    key: 'analystLabLevel',
    title: 'MIA Analyst Lab',
    effect: 'Meningkatkan efektivitas latihan manual & analisis taktis MIA.',
  },
  {
    key: 'psychologistLevel',
    title: 'Sports Psychologist Center',
    effect: '+1 pemulihan moral mingguan & mengurangi risiko tilt/burnout.',
  },
  {
    key: 'mediaStudioLevel',
    title: 'Brand & Media Studio',
    effect: '+$450 pendapatan pasif mingguan per level & mendongkrak reputasi.',
  },
];

export const MarketAndOpsView: React.FC<MarketAndOpsViewProps> = ({
  state,
  org,
  busy,
  onSignPlayer,
  onReleasePlayer,
  onRenewContract,
  onSignSponsor,
  onExpandDivision,
  onUpgradeFacility,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('TRANSFER');
  const [divFilter, setDivFilter] = useState<DivisionId | 'ALL'>('ALL');
  const [onlyFreeAgents, setOnlyFreeAgents] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const allDivisions = Object.keys(DIVISION_REGISTRY) as DivisionId[];
  const expansionCost = calculateExpansionCost(org);

  const marketPlayers = Object.values(state.players)
    .filter((p) => !p.isRetired && p.orgId !== org.id)
    .filter((p) => (divFilter === 'ALL' ? true : p.division === divFilter))
    .filter((p) => (onlyFreeAgents ? p.orgId === null : true))
    .filter((p) => !searchQuery.trim() || p.name.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    .sort((a, b) => getPlayerAverageStat(b) - getPlayerAverageStat(a));

  const ownPlayers = Object.values(org.rosters)
    .flat()
    .map((id) => (id ? state.players[id] : undefined))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-800 bg-slate-900 p-2">
        {(
          [
            ['TRANSFER', 'Bursa Transfer'],
            ['SPONSORS', `Sponsor (${org.sponsors.length}/${MAX_ACTIVE_SPONSORS})`],
            ['EXPANSION', 'Ekspansi Divisi'],
            ['FACILITIES', 'Fasilitas'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              subTab === key
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: BURSA TRANSFER & KONTRAK */}
      {subTab === 'TRANSFER' && (
        <div className="flex flex-col gap-5">
          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">Bursa Transfer & Free Agent</h2>
                <p className="text-xs text-slate-400">
                  Rekrut pemain bebas kontrak (3x gaji) atau tebus kontrak dari tim rival.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama pemain..."
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
                />
                <select
                  value={divFilter}
                  onChange={(e) => setDivFilter(e.target.value as DivisionId | 'ALL')}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                >
                  <option value="ALL">Semua Divisi</option>
                  {allDivisions.map((d) => (
                    <option key={d} value={d}>
                      {DIVISION_REGISTRY[d].displayName}
                    </option>
                  ))}
                </select>
                <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={onlyFreeAgents}
                    onChange={(e) => setOnlyFreeAgents(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  Free Agent Saja
                </label>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400 uppercase">
                  <tr>
                    <th className="pb-2">Pemain</th>
                    <th className="pb-2">Divisi / Role</th>
                    <th className="pb-2">Tim Asal</th>
                    <th className="pb-2">OVR / Pot</th>
                    <th className="pb-2">Gaji</th>
                    <th className="pb-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {marketPlayers.slice(0, 60).map((player) => {
                    const fee = calculateTransferFee(player);
                    const divUnlocked = org.activeDivisions.includes(player.division);
                    const canAfford = org.budget >= fee;
                    const avg = getPlayerAverageStat(player);
                    const sellerName = player.orgId
                      ? state.organizations[player.orgId]?.shortCode ?? 'AI'
                      : 'FREE AGENT';

                    return (
                      <tr key={player.id} className="hover:bg-slate-800/30">
                        <td className="py-2.5">
                          <div className="font-semibold text-white">{player.name}</div>
                          <div className="text-[10px] text-slate-400">Usia {player.age}</div>
                        </td>
                        <td className="py-2.5 text-slate-300">
                          {player.division.toUpperCase()} · {player.role}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              player.orgId === null
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {sellerName}
                          </span>
                        </td>
                        <td className="py-2.5 font-mono">
                          <span className="font-bold text-cyan-300">{avg}</span>
                          <span className="text-slate-500"> / {player.potential}</span>
                        </td>
                        <td className="py-2.5 font-mono text-slate-300">
                          ${player.weeklySalary}/mg
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            disabled={busy || !divUnlocked || !canAfford}
                            onClick={() => onSignPlayer(player.id)}
                            className="rounded-lg bg-cyan-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500"
                          >
                            {!divUnlocked
                              ? 'Divisi Terkunci'
                              : `${player.orgId ? 'Buyout' : 'Rekrut'} $${fee.toLocaleString('en-US')}`}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="mb-3 text-sm font-bold text-white">Manajemen Kontrak Roster Saat Ini</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {ownPlayers.map((p) => {
                const mod = DIVISION_REGISTRY[p.division];
                const divCount = (org.rosters[p.division] ?? []).length;
                const canRelease = divCount > mod.rosterSize;

                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.division.toUpperCase()} · {p.role} · Sisa{' '}
                        <span className={p.contractWeeksLeft <= 4 ? 'font-bold text-amber-400' : ''}>
                          {p.contractWeeksLeft} mg
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      {(() => {
                        const rc = getRenewContractCost(p);
                        const canPay = org.budget >= rc.signingBonus;
                        return (
                          <button
                            type="button"
                            disabled={busy || !rc.canRenew || !canPay}
                            onClick={() => onRenewContract(p.id)}
                            title={
                              !rc.canRenew
                                ? 'Perpanjangan dibuka saat sisa kontrak <= 14 minggu'
                                : `Bonus tanda tangan $${rc.signingBonus.toLocaleString('en-US')}`
                            }
                            className="rounded bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40"
                          >
                            {rc.canRenew ? `Perpanjang ($${rc.signingBonus.toLocaleString('en-US')})` : 'Aman'}
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        disabled={busy || !canRelease}
                        onClick={() => onReleasePlayer(p.id)}
                        title={
                          canRelease
                            ? 'Lepas ke Free Agent'
                            : `Minimal ${mod.rosterSize} pemain aktif di divisi ini`
                        }
                        className="rounded bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/30 disabled:opacity-40"
                      >
                        Lepas
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: BURSA SPONSOR */}
      {subTab === 'SPONSORS' && (
        <div className="flex flex-col gap-5">
          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">Sponsor Aktif Organisasi</h2>
                <p className="text-xs text-slate-400">
                  Brand Reputation saat ini:{' '}
                  <span className="font-bold text-cyan-400">{org.brandReputation}/100</span> ·
                  Slot terpakai: {org.sponsors.length}/{MAX_ACTIVE_SPONSORS}
                </p>
              </div>
            </div>

            {org.sponsors.length === 0 ? (
              <p className="rounded-lg border border-dashed border-amber-500/40 p-4 text-xs text-amber-300">
                Belum ada sponsor aktif. Segera teken kontrak di bawah untuk menjaga kas mingguan.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                {org.sponsors.map((sp) => (
                  <div
                    key={sp.id}
                    className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-3.5 text-xs"
                  >
                    <div className="font-bold text-white">{sp.name}</div>
                    <div className="mt-1 font-mono text-emerald-400">
                      +${sp.weeklyPayout.toLocaleString('en-US')}/minggu
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      Sisa kontrak: {sp.weeksRemaining} minggu
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="mb-3 text-sm font-bold text-white">Katalog Penawaran Sponsor</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {SPONSOR_CATALOG.map((tpl) => {
                const alreadySigned = org.sponsors.some((s) => s.name === tpl.name);
                const slotsFull = org.sponsors.length >= MAX_ACTIVE_SPONSORS;
                const repMet = org.brandReputation >= tpl.minReputationRequired;
                const canSign = !alreadySigned && !slotsFull && repMet;

                return (
                  <div
                    key={tpl.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{tpl.name}</span>
                        <span className="font-mono font-bold text-emerald-400">
                          +${tpl.weeklyPayout.toLocaleString('en-US')}/mg
                        </span>
                      </div>
                      <p className="mt-1 text-slate-400">
                        Durasi: {tpl.durationWeeks} minggu · Syarat Brand Rep:{' '}
                        <span className={repMet ? 'text-cyan-400' : 'text-rose-400'}>
                          {tpl.minReputationRequired}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busy || !canSign}
                      onClick={() => onSignSponsor(tpl.id)}
                      className="mt-3 w-full rounded-lg bg-cyan-500 py-2 font-bold text-slate-950 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      {alreadySigned
                        ? 'Kontrak Aktif'
                        : slotsFull
                          ? 'Slot Sponsor Penuh'
                          : !repMet
                            ? `Butuh Brand Rep ${tpl.minReputationRequired}`
                            : 'Tandatangani Sponsor'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 3: EKSPANSI MULTI-DIVISI */}
      {subTab === 'EXPANSION' && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-base font-bold text-white">Ekspansi Cabang E-Sports</h2>
          <p className="mt-1 mb-5 text-xs text-slate-400">
            Membuka divisi baru langsung menyertakan skuad akademi awal dan mendaftarkan
            organisasimu ke liga divisi tersebut (+5 Brand Reputation).
          </p>

          <div className="grid gap-4 md:grid-cols-3">
            {allDivisions.map((divId) => {
              const mod = DIVISION_REGISTRY[divId];
              const isActive = org.activeDivisions.includes(divId);
              const canAfford = org.budget >= expansionCost;

              return (
                <div
                  key={divId}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    isActive
                      ? 'border-emerald-500/40 bg-emerald-950/20'
                      : 'border-slate-800 bg-slate-950/70'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white">{mod.displayName}</h3>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isActive
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {isActive ? 'Aktif' : 'Terkunci'}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-400">
                      Ukuran Roster: {mod.rosterSize} pemain ({mod.roles.join(', ')})
                    </p>
                    <p className="mt-1 text-xs text-cyan-400">
                      Patch Aktif: {state.divisionMeta[divId]?.activePatch}
                    </p>
                  </div>

                  {isActive ? (
                    <div className="mt-4 rounded-lg bg-slate-900 py-2 text-center text-xs font-semibold text-emerald-400">
                      Roster Aktif: {(org.rosters[divId] ?? []).length} Pemain
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !canAfford}
                      onClick={() => onExpandDivision(divId)}
                      className="mt-4 w-full rounded-lg bg-cyan-500 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      {canAfford
                        ? `Buka Divisi ($${expansionCost.toLocaleString('en-US')})`
                        : `Butuh $${expansionCost.toLocaleString('en-US')}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SUB-TAB 4: UPGRADE FASILITAS */}
      {subTab === 'FACILITIES' && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-base font-bold text-white">Fasilitas Bersama Organisasi</h2>
          <p className="mt-1 mb-5 text-xs text-slate-400">
            Seluruh divisi aktif mendapatkan manfaat dari peningkatan fasilitas bersama.
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            {FACILITY_META.map((fac) => {
              const level = org.facilities[fac.key];
              const isMax = level >= MAX_FACILITY_LEVEL;
              const cost = calculateFacilityUpgradeCost(level);
              const canAfford = org.budget >= cost;

              return (
                <div
                  key={fac.key}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white">{fac.title}</h3>
                      <span className="font-mono text-xs font-bold text-cyan-400">
                        Lv. {level} / {MAX_FACILITY_LEVEL}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">{fac.effect}</p>

                    <div className="mt-3 flex gap-1">
                      {Array.from({ length: MAX_FACILITY_LEVEL }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`h-1.5 flex-1 rounded-full ${
                            idx < level ? 'bg-cyan-400' : 'bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy || isMax || !canAfford}
                    onClick={() => onUpgradeFacility(fac.key)}
                    className="mt-4 w-full rounded-lg bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    {isMax
                      ? 'Level Maksimal'
                      : canAfford
                        ? `Upgrade ke Lv. ${level + 1} ($${cost.toLocaleString('en-US')})`
                        : `Kas Kurang ($${cost.toLocaleString('en-US')})`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
