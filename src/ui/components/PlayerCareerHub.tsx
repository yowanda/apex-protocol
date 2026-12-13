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
import { getPlayerRarity, getStatGrade } from '../assets/arcadeGrades';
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
  icon: string;
  title: string;
  subtitle: string;
  staminaTag: string;
  cardGrad: string;
}[] = [
  {
    id: 'TRAIN_MECHANICS',
    icon: '⚡',
    title: 'Mechanics Training',
    subtitle: '+75 XP Potensi (MEK / CON / CMP) · Discipline +',
    staminaTag: 'STA -14',
    cardGrad: 'from-sky-600/35 to-blue-950/90 border-sky-400/70',
  },
  {
    id: 'REVIEW_VOD',
    icon: '📺',
    title: 'VOD & MIA Analysis',
    subtitle: '+78 XP Potensi (MAK / CMP / SYN) · Discipline +',
    staminaTag: 'STA -9',
    cardGrad: 'from-purple-600/35 to-indigo-950/90 border-purple-400/70',
  },
  {
    id: 'STREAMING',
    icon: '🎥',
    title: 'Superstar Live Stream',
    subtitle: 'Bonus Cash + Fame +2–4 + Morale +3 + 22 XP',
    staminaTag: 'STA -11',
    cardGrad: 'from-amber-500/35 to-blue-950/90 border-amber-400/70',
  },
  {
    id: 'REST',
    icon: '💚',
    title: 'Rest & Recovery',
    subtitle: 'Pulihkan Stamina +22–30 & Morale +6–10!',
    staminaTag: 'STA +25',
    cardGrad: 'from-emerald-500/35 to-blue-950/90 border-emerald-400/70',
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
      <div className="bs-panel rounded-2xl p-6 text-xs text-blue-200">
        Data atlet Player Career tidak ditemukan.
      </div>
    );
  }

  const ovr = getPlayerAverageStat(player);
  const rarity = getPlayerRarity(ovr, player.potential);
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

  const statItems: { key: keyof PlayerStats; label: string }[] = [
    { key: 'mechanics', label: 'MEK' },
    { key: 'macro', label: 'MAK' },
    { key: 'composure', label: 'CMP' },
    { key: 'synergy', label: 'SYN' },
    { key: 'consistency', label: 'CON' },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* 1. MY PLAYER SUPERSTAR SHOWCASE */}
      <section className="bs-panel-gold bs-speedlines rounded-2xl p-5">
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-4 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-4">
              <PlayerAvatar player={player} size={92} showOvrBadge showFlag showRarity animated />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`-skew-x-6 rounded border px-2 py-0.5 font-mono text-[10px] font-black ${rarity.badgeClass}`}>
                    {rarity.tier} SUPERSTAR
                  </span>
                  <span className="-skew-x-6 rounded bg-sky-400 px-2 py-0.5 text-[10px] font-black text-slate-950 uppercase">
                    {DIVISION_REGISTRY[player.division].displayName} · {player.role}
                  </span>
                  <span className="rounded bg-blue-950/90 px-2 py-0.5 text-[10px] font-bold text-blue-100">
                    {nat.flag} {nat.label}
                  </span>
                </div>
                <h2 className="mt-1.5 text-2xl font-black tracking-tight text-white drop-shadow">
                  {player.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-blue-100">
                  <TeamCrest orgId={currentOrg?.id} shortCode={currentOrg?.shortCode ?? 'FA'} size={24} />
                  <span className="font-bold text-yellow-300">
                    {currentOrg?.name ?? 'Free Agent'}
                  </span>
                  <span>· Age {player.age}</span>
                  <span>· ${player.weeklySalary.toLocaleString('en-US')}/w</span>
                </div>
              </div>
            </div>

            {/* CA vs PA + Glowing XP Level Bar */}
            <div className="bs-subcard grid gap-3 rounded-xl p-3.5 sm:grid-cols-3">
              <div>
                <div className="text-[10px] font-black text-sky-300 uppercase">Current Ability</div>
                <div className="mt-0.5 text-sm font-black text-yellow-300">
                  {formatStarString(caStars)}{' '}
                  <span className="font-mono text-xs text-white">({ovr})</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-black text-pink-300 uppercase">Potential Ceiling</div>
                <div className="mt-0.5 text-sm font-black text-amber-300">
                  {formatStarString(paStars)}{' '}
                  <span className="font-mono text-xs text-white">({player.potential})</span>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] font-black text-emerald-300 uppercase">
                  <span>XP Level-Up</span>
                  <span className="font-mono">{xpPct}%</span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full border border-slate-950 bg-slate-950">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-yellow-300 via-emerald-400 to-sky-400 transition-all duration-500"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] font-semibold text-blue-200">
                  Potensi tersisa: +{potentialGap} poin
                </div>
              </div>
            </div>

            {/* 5 Core Attributes with Baseball Superstars Letter Grades */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {statItems.map((st) => {
                const val = player.stats[st.key];
                const grade = getStatGrade(val);
                const recentGain = player.lastStatGains?.[st.key];
                return (
                  <div
                    key={st.key}
                    className="bs-subcard relative flex flex-col items-center rounded-xl p-2.5 text-center"
                  >
                    <span className="text-[10px] font-black text-blue-300 uppercase">{st.label}</span>
                    <span
                      className={`mt-1 -skew-x-6 rounded border px-2 py-0.2 font-mono text-xs font-black ${grade.pillClass}`}
                    >
                      {grade.grade}
                    </span>
                    <div className="mt-1 font-mono text-sm font-black text-white">
                      {val}
                      <span className="text-[10px] font-normal text-blue-400">/{player.potential}</span>
                    </div>
                    {recentGain && recentGain > 0 && (
                      <span className="animate-stat-pop absolute -top-2 -right-1 rounded-full bg-emerald-400 px-1.5 py-0.5 font-mono text-[9px] font-black text-slate-950 shadow">
                        ▲+{recentGain}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Radar + Resource Strip */}
          <div className="bs-subcard flex flex-col justify-between gap-3 rounded-2xl p-3.5 lg:col-span-4">
            <AttributeRadarChart stats={player.stats} size={175} />
            <div className="grid grid-cols-3 gap-2 border-t border-blue-500/30 pt-2.5 text-center text-xs">
              <div>
                <div className="text-[9px] font-bold text-blue-300 uppercase">💰 Cash</div>
                <div className="font-mono font-black text-emerald-300">
                  ${playerCareer.personalWealth.toLocaleString('en-US')}
                </div>
              </div>
              <div>
                <div className="text-[9px] font-bold text-blue-300 uppercase">⚡ Stamina</div>
                <div
                  className={`font-mono font-black ${
                    player.stamina < 40 ? 'text-rose-400' : 'text-emerald-300'
                  }`}
                >
                  {player.stamina}%
                </div>
              </div>
              <div>
                <div className="text-[9px] font-bold text-blue-300 uppercase">★ Fame</div>
                <div className="font-mono font-black text-yellow-300">{player.reputation}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ARCADE WEEKLY ENERGY ACTIONS */}
      <section className="bs-panel rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black tracking-wide text-yellow-300 uppercase">
              ⚡ Weekly Training & Life Actions
            </h3>
            <p className="text-xs text-blue-200/80">
              Gunakan slot energi mingguan untuk menembus batas Potential ({player.potential})!
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-yellow-400/50 bg-blue-950/90 px-3 py-1.5">
            {Array.from({ length: playerCareer.maxWeeklyEnergy }).map((_, i) => (
              <span
                key={i}
                className={`text-base transition ${
                  i < playerCareer.remainingEnergy ? 'scale-105 text-yellow-300' : 'opacity-25'
                }`}
              >
                ⚡
              </span>
            ))}
            <span className="ml-1 font-mono text-xs font-black text-white">
              {playerCareer.remainingEnergy}/{playerCareer.maxWeeklyEnergy}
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
                className={`flex flex-col justify-between rounded-2xl border-2 bg-gradient-to-br p-4 text-left shadow-[0_5px_0_rgba(5,12,34,0.7)] transition hover:-translate-y-0.5 disabled:opacity-45 ${act.cardGrad}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-black text-white">
                      <span className="text-lg">{act.icon}</span>
                      <span>{act.title}</span>
                    </span>
                    <span
                      className={`-skew-x-6 rounded px-2 py-0.5 font-mono text-[10px] font-black ${
                        act.id === 'REST'
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-slate-950/80 text-yellow-300'
                      }`}
                    >
                      {act.staminaTag}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-blue-100/85">{act.subtitle}</p>
                </div>
                <div className="mt-3 text-[11px] font-black tracking-wide text-yellow-300 uppercase">
                  {energyExhausted
                    ? 'Energi Minggu Ini Habis'
                    : lowStaminaBlocked
                      ? 'Stamina Kritis — Istirahat Dulu!'
                      : 'GO! Gunakan 1 ⚡ →'}
                </div>
              </button>
            );
          })}
        </div>

        {playerCareer.weeklyActionLogs.length > 0 && (
          <div className="bs-subcard mt-4 rounded-xl p-3">
            <div className="mb-1.5 text-[10px] font-black tracking-wider text-yellow-300 uppercase">
              Log Pekan {state.date.week}
            </div>
            <ul className="space-y-1 text-xs text-blue-100">
              {playerCareer.weeklyActionLogs.map((log, idx) => (
                <li key={idx}>• {log.summary}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 3. TEAMMATES */}
      {teammates.length > 0 && (
        <section className="bs-panel rounded-2xl p-5">
          <h3 className="mb-3 text-sm font-black tracking-wider text-sky-300 uppercase">
            👥 Rekan Setim — {currentOrg?.name}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {teammates.map((tm) => (
              <button
                key={tm.id}
                type="button"
                onClick={() => onSelectPlayer?.(tm)}
                className="bs-subcard group flex items-center gap-3 rounded-2xl p-3 text-left transition hover:border-yellow-300"
              >
                <PlayerAvatar player={tm} size={48} showOvrBadge showFlag showRarity />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-black text-white group-hover:text-yellow-300">
                    {tm.name}
                  </div>
                  <div className="text-[10px] font-bold text-sky-300 uppercase">{tm.role}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-blue-200">
                    Age {tm.age} · PA <span className="text-yellow-300">{tm.potential}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 4. TRANSFER OFFERS */}
      <section className="bs-panel rounded-2xl p-5">
        <h3 className="text-sm font-black tracking-wider text-yellow-300 uppercase">
          ⇄ Tawaran Kontrak Organisasi Lain
        </h3>
        <p className="mt-0.5 mb-3 text-xs text-blue-200/80">
          Naikkan OVR & Fame untuk membuka pinangan tim Tier 2 dan Tier 1 (cooldown 14 minggu).
        </p>

        {transferOffers.length === 0 ? (
          <p className="text-xs text-blue-300">
            Belum ada organisasi lain yang membuka divisi {player.division.toUpperCase()}.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {transferOffers.map((offer) => (
              <div
                key={offer.orgId}
                className="bs-subcard flex flex-col justify-between rounded-2xl p-3.5 text-xs"
              >
                <div className="flex items-start gap-3">
                  <TeamCrest orgId={offer.orgId} shortCode={offer.shortCode} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-black text-white">{offer.orgName}</span>
                      <span className="-skew-x-6 rounded bg-sky-400/20 px-1.5 py-0.5 text-[10px] font-black text-sky-300">
                        TIER {offer.tier}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] font-bold text-emerald-300">
                      ${offer.offeredSalary.toLocaleString('en-US')}/w · Bonus $
                      {offer.signingBonus.toLocaleString('en-US')}
                    </div>
                    <div
                      className={`mt-1 text-[11px] font-semibold ${
                        offer.eligible ? 'text-yellow-300' : 'text-blue-300/60'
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
                  className={`mt-3 w-full rounded-xl py-2 text-xs font-black uppercase ${
                    offer.eligible
                      ? 'bs-btn-cyan'
                      : 'bg-blue-950 text-blue-400/50 disabled:opacity-60'
                  }`}
                >
                  {offer.eligible ? 'Sign Contract →' : 'Syarat Belum Terpenuhi'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. RETIRE TO MANAGER */}
      <section className="bs-panel-gold rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black tracking-wide text-yellow-300 uppercase">
              👑 Pensiun & Lanjut Jadi Manager
            </h3>
            <p className="mt-0.5 text-xs text-blue-200/85">
              Seluruh sejarah liga, rival, memori MIA, dan tabungan pribadimu tetap berlanjut.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRetirePanel((prev) => !prev)}
            className="bs-btn-gold rounded-xl px-4 py-2 text-xs font-black uppercase"
          >
            {showRetirePanel ? 'Tutup Panel' : 'Rencanakan Pensiun'}
          </button>
        </div>

        {showRetirePanel && (
          <div className="mt-4 space-y-4 border-t border-blue-400/30 pt-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setRetirePath('FOUND_NEW_ORG')}
                className={`rounded-xl border-2 p-3.5 text-left text-xs ${
                  retirePath === 'FOUND_NEW_ORG'
                    ? 'border-yellow-300 bg-blue-900/70 text-white'
                    : 'border-blue-500/30 bg-blue-950/70 text-blue-200'
                }`}
              >
                <div className="font-black">Dirikan Organisasi Baru (Tier 3)</div>
                <p className="mt-1 text-[11px] opacity-85">
                  Modal tabungan ${playerCareer.personalWealth.toLocaleString('en-US')} + investor awal.
                </p>
              </button>

              <button
                type="button"
                disabled={!currentOrg}
                onClick={() => setRetirePath('TAKEOVER_CURRENT_ORG')}
                className={`rounded-xl border-2 p-3.5 text-left text-xs disabled:opacity-40 ${
                  retirePath === 'TAKEOVER_CURRENT_ORG'
                    ? 'border-yellow-300 bg-blue-900/70 text-white'
                    : 'border-blue-500/30 bg-blue-950/70 text-blue-200'
                }`}
              >
                <div className="font-black">Ambil Alih {currentOrg?.name ?? 'Tim Saat Ini'}</div>
                <p className="mt-1 text-[11px] opacity-85">
                  Langsung pimpin tim terakhirmu dengan kepercayaan awal CEO 75%.
                </p>
              </button>
            </div>

            {retirePath === 'FOUND_NEW_ORG' && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-blue-200">Nama Organisasi</label>
                  <input
                    value={newOrgName}
                    onChange={(e) => setNewOrgName(e.target.value)}
                    className="w-full rounded-xl border border-blue-400/40 bg-slate-950 p-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-blue-200">Kode (3-4 Huruf)</label>
                  <input
                    value={newOrgCode}
                    maxLength={4}
                    onChange={(e) => setNewOrgCode(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-blue-400/40 bg-slate-950 p-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-blue-200">Divisi Pembuka</label>
                  <select
                    value={startingDiv}
                    onChange={(e) => setStartingDiv(e.target.value as DivisionId)}
                    className="w-full rounded-xl border border-blue-400/40 bg-slate-950 p-2 text-xs text-white"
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
                  <span className="text-xs font-bold text-yellow-300">
                    Yakin pensiun permanen dari karier atlet?
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmRetireStep(false)}
                    className="rounded-xl bg-blue-950 px-3.5 py-2 text-xs font-bold text-blue-200"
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
                    className="bs-btn-rose rounded-xl px-5 py-2 text-xs font-black uppercase disabled:opacity-50"
                  >
                    Ya, Pensiun Sekarang →
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmRetireStep(true)}
                  className="bs-btn-gold rounded-xl px-5 py-2.5 text-xs font-black uppercase disabled:opacity-50"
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
