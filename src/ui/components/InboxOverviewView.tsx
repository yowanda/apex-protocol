import React, { useState } from 'react';
import { getPlayerAverageStat, ManualTrainingFocus } from '../../core/orgOperations';
import { DIVISION_REGISTRY } from '../../divisions';
import { getAbsoluteWeek } from '../../mia/eventDirector';
import { DivisionId, OrgId } from '../../types/core';
import { PlayerEntity } from '../../types/division';
import { OrganizationEntity, WorldState } from '../../types/worldState';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamCrest } from './TeamCrest';

interface InboxOverviewViewProps {
  state: WorldState;
  org: OrganizationEntity;
  busy: boolean;
  onManualTraining: (divisionId: DivisionId, focus: ManualTrainingFocus) => void;
  onPlayFixture: (divisionId: DivisionId, opponentId: OrgId) => void;
  onSelectPlayer: (player: PlayerEntity) => void;
}

const TRAINING_OPTIONS: { id: ManualTrainingFocus; label: string; desc: string }[] = [
  { id: 'MECHANICS', label: 'Fokus Mekanik', desc: '+1 Mechanics (Stamina -9)' },
  { id: 'MACRO', label: 'Fokus Makro', desc: '+1 Macro (Stamina -7)' },
  { id: 'SYNERGY', label: 'Team Synergy', desc: '+1 Synergy, +2 Moral (Stamina -6)' },
  { id: 'RECOVERY', label: 'Pemulihan Total', desc: '+18 Stamina, +5 Moral' },
];

export const InboxOverviewView: React.FC<InboxOverviewViewProps> = ({
  state,
  org,
  busy,
  onManualTraining,
  onPlayFixture,
  onSelectPlayer,
}) => {
  const [trainingDiv, setTrainingDiv] = useState<DivisionId>(org.activeDivisions[0] ?? 'moba');
  const absWeek = getAbsoluteWeek(state.date);
  const activeTrainingDiv = org.activeDivisions.includes(trainingDiv)
    ? trainingDiv
    : org.activeDivisions[0] ?? 'moba';
  const manualTrainingDone = org.lastManualTrainingAbsWeek?.[activeTrainingDiv] === absWeek;

  // Cari jadwal pertandingan terdekat milik tim pemain minggu ini
  const nextFixture = Object.values(state.leagues)
    .flatMap((lg) => lg.schedule)
    .find(
      (fx) =>
        fx.season === state.date.season &&
        fx.week === state.date.week &&
        fx.status === 'SCHEDULED' &&
        (fx.homeOrgId === org.id || fx.awayOrgId === org.id)
    );

  const nextOpponent = nextFixture
    ? state.organizations[
        nextFixture.homeOrgId === org.id ? nextFixture.awayOrgId : nextFixture.homeOrgId
      ]
    : null;

  const rosterIds = Object.values(org.rosters).flat().filter((id): id is string => Boolean(id));
  const topPlayers = rosterIds
    .map((id) => state.players[id])
    .filter((p): p is PlayerEntity => Boolean(p) && !p.isRetired)
    .sort((a, b) => getPlayerAverageStat(b) - getPlayerAverageStat(a))
    .slice(0, 4);

  const weeklyIncome =
    org.sponsors.reduce((s, sp) => s + sp.weeklyPayout, 0) +
    org.facilities.mediaStudioLevel * 450 +
    Math.round(org.brandReputation * 15);
  const weeklyWages =
    rosterIds.reduce((s, id) => s + (state.players[id]?.weeklySalary ?? 0), 0) +
    org.staffIds.reduce((s, id) => s + (state.staff[id]?.weeklySalary ?? 0), 0);
  const weeklyNet = weeklyIncome - weeklyWages;

  return (
    <div className="flex flex-col gap-5">
      {/* Row 1: Next Match Broadcast Card + Club Finance/Board Strip */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="flex flex-col justify-between rounded-2xl border border-cyan-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30 p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-black tracking-wider text-cyan-300 uppercase">
              Next Matchday · Week {state.date.week} ({state.date.phase})
            </span>
            {nextFixture && (
              <span className="font-mono text-[11px] text-slate-400">
                {DIVISION_REGISTRY[nextFixture.division].displayName}
              </span>
            )}
          </div>

          {nextFixture && nextOpponent ? (
            <>
              <div className="my-4 flex items-center justify-around gap-3">
                <div className="flex flex-col items-center text-center">
                  <TeamCrest orgId={org.id} shortCode={org.shortCode} size={56} />
                  <div className="mt-1.5 text-xs font-black text-white">{org.name}</div>
                  <div className="text-[10px] text-cyan-400">Tier {org.tier}</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-1.5 font-mono text-sm font-black text-slate-400">
                  VS
                </div>
                <div className="flex flex-col items-center text-center">
                  <TeamCrest orgId={nextOpponent.id} shortCode={nextOpponent.shortCode} size={56} />
                  <div className="mt-1.5 text-xs font-black text-white">{nextOpponent.name}</div>
                  <div className="text-[10px] text-rose-400">Tier {nextOpponent.tier}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPlayFixture(nextFixture.division, nextOpponent.id)}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-2.5 text-xs font-black text-slate-950 shadow-lg shadow-cyan-500/15 hover:brightness-110"
              >
                ▶ MASUK LIVE MATCHDAY ARENA
              </button>
            </>
          ) : (
            <div className="my-6 text-center text-xs text-slate-400">
              Tidak ada laga resmi terjadwal pekan ini. Gunakan waktu ini untuk latihan, bursa
              transfer, atau tekan <strong>Continue</strong>.
            </div>
          )}
        </section>

        {/* Club KPI Summary */}
        <section className="grid grid-cols-2 gap-3 lg:col-span-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-[10px] font-bold text-slate-400 uppercase">Kas Organisasi</div>
            <div className="mt-1 font-mono text-lg font-black text-emerald-400">
              ${org.budget.toLocaleString('en-US')}
            </div>
            <div
              className={`mt-1 font-mono text-[11px] ${
                weeklyNet >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {weeklyNet >= 0 ? '+' : ''}${weeklyNet.toLocaleString('en-US')}/mg
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-[10px] font-bold text-slate-400 uppercase">CEO Confidence</div>
            <div
              className={`mt-1 font-mono text-lg font-black ${
                state.board.ceoTrust <= 35 ? 'text-rose-400' : 'text-cyan-400'
              }`}
            >
              {state.board.ceoTrust}%
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full ${state.board.ceoTrust <= 35 ? 'bg-rose-500' : 'bg-cyan-400'}`}
                style={{ width: `${state.board.ceoTrust}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-[10px] font-bold text-slate-400 uppercase">Brand Reputation</div>
            <div className="mt-1 font-mono text-lg font-black text-amber-300">
              {org.brandReputation}
              <span className="text-xs font-normal text-slate-500">/100</span>
            </div>
            <div className="mt-1 text-[10px] text-slate-400">
              {org.sponsors.length} Sponsor Aktif
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-[10px] font-bold text-slate-400 uppercase">Trophy Cabinet</div>
            <div className="mt-1 font-mono text-lg font-black text-white">
              🏆 {state.careerHistory.trophies.length}
            </div>
            <div className="mt-1 font-mono text-[10px] text-slate-400">
              {state.careerHistory.totalWins}M - {state.careerHistory.totalLosses}K
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Key Players Spotlight (Click to Inspect FM Profile) */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-black text-white uppercase tracking-wider">
              Key Players Spotlight
            </h2>
            <p className="text-xs text-slate-400">
              Klik kartu pemain untuk membuka profil atribut lengkap & radar FM.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {topPlayers.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPlayer(p)}
              className="group flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-left transition hover:border-cyan-400"
            >
              <PlayerAvatar player={p} size={50} showOvrBadge />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-white group-hover:text-cyan-300">
                  {p.name}
                </div>
                <div className="text-[10px] text-cyan-400 uppercase">
                  {p.division} · {p.role}
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-400">
                  STA {p.stamina}% · MOR {p.morale}%
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Row 3: Fokus Latihan Manual Mingguan */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-white uppercase tracking-wider">
              Training Ground · Fokus Mingguan
            </h2>
            <p className="text-xs text-slate-400">
              1 sesi manual per divisi per minggu (melengkapi jadwal otomatis Asisten Manajer).
            </p>
          </div>
          <div className="flex gap-1.5">
            {org.activeDivisions.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setTrainingDiv(d)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase ${
                  activeTrainingDiv === d
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {d.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {TRAINING_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={busy || manualTrainingDone}
              onClick={() => onManualTraining(activeTrainingDiv, opt.id)}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-cyan-400 disabled:opacity-45"
            >
              <div className="text-xs font-bold text-white">{opt.label}</div>
              <div className="mt-1 text-[10px] text-slate-400">{opt.desc}</div>
            </button>
          ))}
        </div>
        {manualTrainingDone && (
          <p className="mt-2 text-[11px] font-semibold text-emerald-400">
            ✓ Sesi latihan manual {activeTrainingDiv.toUpperCase()} pekan ini sudah selesai.
          </p>
        )}
      </section>
    </div>
  );
};
