import React, { useState } from 'react';
import { getPlayerAverageStat } from '../../core/orgOperations';
import { getAvailablePlayerTransferOffers } from '../../core/playerCareerEngine';
import {
  formatStarString,
  getAbilityStars,
  getNationalityInfo,
} from '../../core/playerGenerator';
import { DIVISION_REGISTRY } from '../../divisions';
import { DivisionId, OrgId } from '../../types/core';
import { PlayerEntity, PlayerStats } from '../../types/division';
import {
  PlayerWeeklyActionType,
  RetireToManagerOptions,
} from '../../types/playerCareer';
import { WorldState } from '../../types/worldState';
import { AttributeRadarChart } from './AttributeRadarChart';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamCrest } from './TeamCrest';

interface PlayerCareerHubProps {
  state: WorldState;
  busy: boolean;
  onPerformAction: (action: PlayerWeeklyActionType) => void;
  onTransferOrg: (targetOrgId: OrgId) => void;
  onRetireToManager: (options: RetireToManagerOptions) => void;
  onSelectPlayer?: (player: PlayerEntity) => void;
}

const WEEKLY_ACTIONS: {
  id: PlayerWeeklyActionType;
  title: string;
  subtitle: string;
  staminaTag: string;
  accent: string;
}[] = [
  {
    id: 'TRAIN_MECHANICS',
    title: 'Latihan Mekanik Intensif',
    subtitle: '+75 XP Potensi (fokus Mechanics, Consistency, Composure) · Discipline +',
    staminaTag: 'Stamina -14',
    accent: 'hover:border-cyan-400',
  },
  {
    id: 'REVIEW_VOD',
    title: 'Review VOD & Analisis MIA',
    subtitle: '+78 XP Potensi (fokus Macro, Composure, Synergy) · Discipline +',
    staminaTag: 'Stamina -9',
    accent: 'hover:border-indigo-400',
  },
  {
    id: 'STREAMING',
    title: 'Live Streaming & Konten',
    subtitle: 'Pendapatan pribadi + Reputasi +2–4 + Moral +3 + 22 XP · Commercial +',
    staminaTag: 'Stamina -11',
    accent: 'hover:border-amber-400',
  },
  {
    id: 'REST',
    title: 'Istirahat & Pemulihan Total',
    subtitle: 'Pulihkan Stamina +22–30 dan Moral +6–10 untuk mencegah burnout.',
    staminaTag: 'Stamina +25',
    accent: 'hover:border-emerald-400',
  },
];

export const PlayerCareerHub: React.FC<PlayerCareerHubProps> = ({
  state,
  busy,
  onPerformAction,
  onTransferOrg,
  onRetireToManager,
  onSelectPlayer,
}) => {
  const player = state.controlledPlayerId
    ? state.players[state.controlledPlayerId]
    : null;
  const currentOrg = player?.orgId ? state.organizations[player.orgId] : null;
  const { playerCareer } = state;

  const [showRetirePanel, setShowRetirePanel] = useState(false);
  const [confirmRetireStep, setConfirmRetireStep] = useState(false);
  const [retirePath, setRetirePath] =
    useState<RetireToManagerOptions['path']>('FOUND_NEW_ORG');
  const [newOrgName, setNewOrgName] = useState(
    player ? `${player.name.split(' ')[0]} Dynasty` : 'Legacy Esports'
  );
  const [newOrgCode, setNewOrgCode] = useState('LGC');
  const [startingDiv, setStartingDiv] = useState<DivisionId>(player?.division ?? 'moba');

  if (!player) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-xs text-slate-400">
        Data atlet Player Career tidak ditemukan.
      </div>
    );
  }

  const ovr = getPlayerAverageStat(player);
  const caStars = getAbilityStars(ovr);
  const paStars = getAbilityStars(player.potential);
  const nat = getNationalityInfo(player.nationality);
  const xpPct = player.xp ?? 0;
  const potentialGap = Math.max(0, player.potential - ovr);
  const energyExhausted = playerCareer.remainingEnergy <= 0;
  const transferOffers = getAvailablePlayerTransferOffers(state);

  const teammates: PlayerEntity[] = currentOrg
    ? (currentOrg.rosters[player.division] ?? [])
        .map((id) => state.players[id])
        .filter((p): p is PlayerEntity => Boolean(p) && !p.isRetired && p.id !== player.id)
    : [];

  const statItems: { key: keyof PlayerStats; label: string; color: string }[] = [
    { key: 'mechanics', label: 'Mechanics', color: 'text-cyan-300' },
    { key: 'macro', label: 'Macro IQ', color: 'text-indigo-300' },
    { key: 'composure', label: 'Composure', color: 'text-sky-300' },
    { key: 'synergy', label: 'Synergy', color: 'text-teal-300' },
    { key: 'consistency', label: 'Consistency', color: 'text-emerald-300' },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* 1. PRO HERO CARD: ANIMATED PORTRAIT + RADAR + POTENTIAL GROWTH */}
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30 p-5">
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Portrait & Identity */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-4">
              <PlayerAvatar player={player} size={84} showOvrBadge showFlag animated />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300 uppercase">
                    {DIVISION_REGISTRY[player.division].displayName} · {player.role}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                    {nat.flag} {nat.label}
                  </span>
                  {player.traits.map((tr) => (
                    <span
                      key={tr}
                      className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[9px] font-bold text-amber-300"
                    >
                      {tr.replace('_', ' ')}
                    </span>
                  ))}
                </div>
                <h2 className="mt-1 text-2xl font-black tracking-tight text-white">
                  {player.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <TeamCrest orgId={currentOrg?.id} shortCode={currentOrg?.shortCode ?? 'FA'} size={22} />
                  <span className="font-semibold text-slate-200">
                    {currentOrg?.name ?? 'Free Agent'}
                  </span>
                  <span>· Usia {player.age} (Peak {player.peakAgeRange[0]}–{player.peakAgeRange[1]})</span>
                  <span>· Gaji ${player.weeklySalary.toLocaleString('en-US')}/mg</span>
                </div>
              </div>
            </div>

            {/* FM27 Current Ability vs Potential Ability + XP Growth Bar */}
            <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 sm:grid-cols-3">
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">
                  Current Ability (CA)
                </div>
                <div className="mt-0.5 text-sm font-bold text-cyan-300">
                  {formatStarString(caStars)} <span className="font-mono text-xs text-white">({ovr})</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">
                  Potential Ability (PA)
                </div>
                <div className="mt-0.5 text-sm font-bold text-amber-400">
                  {formatStarString(paStars)}{' '}
                  <span className="font-mono text-xs text-white">({player.potential})</span>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] font-bold text-slate-400 uppercase">
                  <span>XP Level-Up</span>
                  <span className="font-mono text-emerald-400">{xpPct}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-500"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  Ruang berkembang: +{potentialGap} poin
                </div>
              </div>
            </div>

            {/* 5 Core Attributes with Animated +1 Growth Pop */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {statItems.map((st) => {
                const val = player.stats[st.key];
                const recentGain = player.lastStatGains?.[st.key];
                return (
                  <div
                    key={st.key}
                    className="relative rounded-xl border border-slate-800 bg-slate-950/75 p-2.5 text-center"
                  >
                    <div className="text-[10px] text-slate-400 uppercase">{st.label}</div>
                    <div className={`mt-0.5 font-mono text-base font-black ${st.color}`}>
                      {val}
                      <span className="text-[10px] font-normal text-slate-600">
                        /{player.potential}
                      </span>
                    </div>
                    {recentGain && recentGain > 0 && (
                      <span className="animate-stat-pop absolute -top-2 -right-1 rounded-full bg-emerald-500 px-1.5 py-0.5 font-mono text-[9px] font-black text-slate-950 shadow">
                        ▲ +{recentGain}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Radar Chart + Wealth/Condition */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 lg:col-span-4">
            <AttributeRadarChart stats={player.stats} size={175} />
            <div className="grid grid-cols-3 gap-2 border-t border-slate-800 pt-2.5 text-center text-xs">
              <div>
                <div className="text-[9px] text-slate-400 uppercase">Tabungan</div>
                <div className="font-mono font-bold text-emerald-400">
                  ${playerCareer.personalWealth.toLocaleString('en-US')}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-400 uppercase">Stamina</div>
                <div
                  className={`font-mono font-bold ${
                    player.stamina < 40 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {player.stamina}%
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-400 uppercase">Reputasi</div>
                <div className="font-mono font-bold text-amber-300">{player.reputation}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ALOKASI ENERGI MINGGUAN */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">Alokasi Energi & Pengembangan Potensi</h3>
            <p className="text-xs text-slate-400">
              Latihan & pertandingan live mengisi XP Potensi untuk menaikkan statistik hingga batas PA ({player.potential}).
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: playerCareer.maxWeeklyEnergy }).map((_, i) => (
              <span
                key={i}
                className={`h-3 w-8 rounded-full transition ${
                  i < playerCareer.remainingEnergy ? 'bg-cyan-400' : 'bg-slate-800'
                }`}
              />
            ))}
            <span className="ml-2 font-mono text-xs font-bold text-cyan-300">
              {playerCareer.remainingEnergy}/{playerCareer.maxWeeklyEnergy} Slot
            </span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {WEEKLY_ACTIONS.map((act) => {
            const lowStaminaBlocked = act.id !== 'REST' && player.stamina < 15;
            const disabled = busy || energyExhausted || lowStaminaBlocked;

            return (
              <button
                key={act.id}
                type="button"
                disabled={disabled}
                onClick={() => onPerformAction(act.id)}
                className={`flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-left transition ${act.accent} disabled:opacity-45`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{act.title}</span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        act.id === 'REST'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {act.staminaTag}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{act.subtitle}</p>
                </div>
                <div className="mt-3 text-[11px] font-semibold text-cyan-400">
                  {energyExhausted
                    ? 'Slot Minggu Ini Habis'
                    : lowStaminaBlocked
                      ? 'Butuh Istirahat Dulu'
                      : 'Gunakan 1 Slot Energi →'}
                </div>
              </button>
            );
          })}
        </div>

        {playerCareer.weeklyActionLogs.length > 0 && (
          <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950 p-3">
            <div className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              Aktivitas Pekan {state.date.week}
            </div>
            <ul className="space-y-1 text-xs text-slate-300">
              {playerCareer.weeklyActionLogs.map((log, idx) => (
                <li key={idx}>• {log.summary}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 3. REKAN SETIM (SETIAP PEMAIN PUNYA PORTRAIT, NAMA RANDOM & POTENSI) */}
      {teammates.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-white">
              Rekan Setim di {currentOrg?.name} ({teammates.length} Pemain)
            </h3>
            <p className="text-xs text-slate-400">
              Klik rekan setim untuk melihat profil lengkap, statistik acak, dan potensi perkembangannya.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {teammates.map((tm) => (
              <button
                key={tm.id}
                type="button"
                onClick={() => onSelectPlayer?.(tm)}
                className="group flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-left transition hover:border-cyan-400"
              >
                <PlayerAvatar player={tm} size={48} showOvrBadge showFlag />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold text-white group-hover:text-cyan-300">
                    {tm.name}
                  </div>
                  <div className="text-[10px] font-semibold text-cyan-400 uppercase">{tm.role}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    Usia {tm.age} · PA <span className="text-amber-300">{tm.potential}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 4. TAWARAN KONTRAK ORGANISASI LAIN */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h3 className="text-sm font-bold text-white">Tawaran Kontrak Organisasi Lain</h3>
        <p className="mt-0.5 mb-3 text-xs text-slate-400">
          Tingkatkan OVR dan Reputasi untuk membuka pinangan dari tim Tier 2 dan Tier 1.
        </p>

        {transferOffers.length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada organisasi lain yang membuka divisi {player.division.toUpperCase()}.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {transferOffers.map((offer) => (
              <div
                key={offer.orgId}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs"
              >
                <div className="flex items-start gap-3">
                  <TeamCrest orgId={offer.orgId} shortCode={offer.shortCode} size={38} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold text-white">{offer.orgName}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        Tier {offer.tier}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-emerald-400">
                      Gaji ${offer.offeredSalary.toLocaleString('en-US')}/mg · Bonus $
                      {offer.signingBonus.toLocaleString('en-US')}
                    </div>
                    <div
                      className={`mt-1 text-[11px] ${
                        offer.eligible ? 'text-cyan-400' : 'text-slate-500'
                      }`}
                    >
                      {offer.requirementNote}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy || !offer.eligible}
                  onClick={() => onTransferOrg(offer.orgId)}
                  className="mt-3 w-full rounded-lg bg-cyan-500 py-1.5 font-bold text-slate-950 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  {offer.eligible ? 'Pindah ke Tim Ini' : 'Syarat Belum Terpenuhi'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. PENSIUN -> MANAGER CAREER */}
      <section className="rounded-2xl border border-amber-500/30 bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-amber-300">
              Pensiun dari Atlet & Lanjut Jadi Manajer
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Seluruh sejarah liga, rival, memori MIA, dan tabungan pribadimu tetap berlanjut di
              dunia yang sama.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRetirePanel((prev) => !prev)}
            className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
          >
            {showRetirePanel ? 'Tutup Opsi Pensiun' : 'Rencanakan Pensiun'}
          </button>
        </div>

        {showRetirePanel && (
          <div className="mt-4 space-y-4 border-t border-slate-800 pt-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setRetirePath('FOUND_NEW_ORG')}
                className={`rounded-xl border p-3.5 text-left text-xs ${
                  retirePath === 'FOUND_NEW_ORG'
                    ? 'border-cyan-400 bg-cyan-950/30 text-white'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                <div className="font-bold">Dirikan Organisasi Baru (Tier 3)</div>
                <p className="mt-1 text-[11px] opacity-80">
                  Gunakan tabungan ${playerCareer.personalWealth.toLocaleString('en-US')} + modal
                  awal untuk membangun dinasti dari nol.
                </p>
              </button>

              <button
                type="button"
                disabled={!currentOrg}
                onClick={() => setRetirePath('TAKEOVER_CURRENT_ORG')}
                className={`rounded-xl border p-3.5 text-left text-xs disabled:opacity-40 ${
                  retirePath === 'TAKEOVER_CURRENT_ORG'
                    ? 'border-cyan-400 bg-cyan-950/30 text-white'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                <div className="font-bold">
                  Ambil Alih {currentOrg?.name ?? 'Organisasi Saat Ini'}
                </div>
                <p className="mt-1 text-[11px] opacity-80">
                  Langsung menduduki kursi Manajer di tim terakhirmu dengan kepercayaan awal CEO
                  75%.
                </p>
              </button>
            </div>

            {retirePath === 'FOUND_NEW_ORG' && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Nama Organisasi</label>
                  <input
                    value={newOrgName}
                    onChange={(e) => setNewOrgName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Kode (3-4 Huruf)</label>
                  <input
                    value={newOrgCode}
                    maxLength={4}
                    onChange={(e) => setNewOrgCode(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Divisi Pembuka</label>
                  <select
                    value={startingDiv}
                    onChange={(e) => setStartingDiv(e.target.value as DivisionId)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-xs text-white"
                  >
                    {(Object.keys(DIVISION_REGISTRY) as DivisionId[]).map((d) => (
                      <option key={d} value={d}>
                        {DIVISION_REGISTRY[d].displayName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              {confirmRetireStep ? (
                <>
                  <span className="text-xs font-semibold text-amber-300">
                    Yakin pensiun permanen dari karier atlet?
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmRetireStep(false)}
                    className="rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setConfirmRetireStep(false);
                      onRetireToManager({
                        path: retirePath,
                        newOrgName,
                        newOrgCode,
                        startingDivision: startingDiv,
                      });
                    }}
                    className="rounded-xl bg-rose-500 px-5 py-2 text-xs font-black text-white hover:bg-rose-400 disabled:opacity-50"
                  >
                    Ya, Pensiun Sekarang →
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmRetireStep(true)}
                  className="rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  Konfirmasi Pensiun & Masuk Manager Career →
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
