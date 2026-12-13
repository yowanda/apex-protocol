import React, { useState } from 'react';
import { getPlayerAverageStat, ManualTrainingFocus } from '../../core/orgOperations';
import { DIVISION_REGISTRY } from '../../divisions';
import { getAbsoluteWeek } from '../../mia/eventDirector';
import { DivisionId, OrgId } from '../../types/core';
import { PlayerEntity } from '../../types/division';
import { OrganizationEntity, WorldState } from '../../types/worldState';
import { getPlayerRarity, getStatGrade } from '../assets/arcadeGrades';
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

const TRAINING_OPTIONS: {
  id: ManualTrainingFocus;
  icon: string;
  label: string;
  desc: string;
  accent: string;
}[] = [
  { id: 'MECHANICS', icon: '⚡', label: 'Mechanics Drill', desc: '+1 MEK (STA -9)', accent: 'from-sky-500/25 to-blue-900/60 border-sky-400/60' },
  { id: 'MACRO', icon: '🧠', label: 'Tactical Macro', desc: '+1 MAK (STA -7)', accent: 'from-indigo-500/25 to-blue-900/60 border-indigo-400/60' },
  { id: 'SYNERGY', icon: '🤝', label: 'Team Synergy', desc: '+1 SYN, +2 MOR', accent: 'from-amber-500/25 to-blue-900/60 border-amber-400/60' },
  { id: 'RECOVERY', icon: '💚', label: 'Spa & Recovery', desc: '+18 STA, +5 MOR', accent: 'from-emerald-500/25 to-blue-900/60 border-emerald-400/60' },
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

  const weekFixtures = Object.values(state.leagues)
    .flatMap((lg) => lg.schedule)
    .filter(
      (fx) =>
        fx.season === state.date.season &&
        fx.week === state.date.week &&
        fx.status === 'SCHEDULED' &&
        (fx.homeOrgId === org.id || fx.awayOrgId === org.id)
    );

  const nextFixture = weekFixtures[0] ?? null;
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
      {/* Row 1: Arcade Matchday Clash Card + Club KPIs */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="bs-panel-gold bs-speedlines flex flex-col justify-between rounded-2xl p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <span className="-skew-x-6 rounded-lg bg-gradient-to-r from-yellow-300 to-amber-500 px-3 py-1 text-[10px] font-black tracking-wider text-slate-950 uppercase shadow">
              ⚡ NEXT MATCHDAY · W{state.date.week} ({state.date.phase.replace('_', ' ')})
            </span>
            {nextFixture && (
              <span className="rounded-lg border border-sky-400/40 bg-blue-950/90 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-300">
                {DIVISION_REGISTRY[nextFixture.division].displayName}
              </span>
            )}
          </div>

          {nextFixture && nextOpponent ? (
            <>
              <div className="my-4 flex items-center justify-around gap-3">
                <div className="flex flex-col items-center text-center">
                  <TeamCrest orgId={org.id} shortCode={org.shortCode} size={62} />
                  <div className="mt-1.5 text-sm font-black text-white">{org.name}</div>
                  <span className="-skew-x-6 rounded bg-sky-400/20 px-2 py-0.5 text-[10px] font-black text-sky-300">
                    TIER {org.tier}
                  </span>
                </div>
                <div className="-skew-x-12 rounded-xl border-2 border-yellow-300 bg-gradient-to-b from-rose-500 to-red-700 px-4 py-2 font-black text-lg text-yellow-200 shadow-lg">
                  VS
                </div>
                <div className="flex flex-col items-center text-center">
                  <TeamCrest orgId={nextOpponent.id} shortCode={nextOpponent.shortCode} size={62} />
                  <div className="mt-1.5 text-sm font-black text-white">{nextOpponent.name}</div>
                  <span className="-skew-x-6 rounded bg-rose-500/25 px-2 py-0.5 text-[10px] font-black text-rose-300">
                    TIER {nextOpponent.tier}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPlayFixture(nextFixture.division, nextOpponent.id)}
                  className="bs-btn-gold w-full rounded-xl py-3 text-sm font-black tracking-wide uppercase disabled:opacity-45"
                >
                  ▶ PLAY LIVE MATCHDAY!
                </button>
                {weekFixtures.length > 1 && (
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {weekFixtures.slice(1).map((fx) => {
                      const oppId = fx.homeOrgId === org.id ? fx.awayOrgId : fx.homeOrgId;
                      const opp = state.organizations[oppId];
                      return (
                        <button
                          key={fx.fixtureId}
                          type="button"
                          disabled={busy}
                          onClick={() => onPlayFixture(fx.division, oppId)}
                          className="rounded-lg border border-sky-400/40 bg-blue-950/90 px-2.5 py-1 text-[10px] font-bold text-sky-200 hover:border-yellow-300"
                        >
                          Also: {fx.division.toUpperCase()} vs {opp?.shortCode ?? 'OPP'} →
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="my-6 rounded-xl border border-blue-400/30 bg-blue-950/60 p-4 text-center text-xs text-blue-100">
              Tidak ada laga resmi pekan ini. Latih roster di Training Ground atau klik{' '}
              <strong className="text-yellow-300">NEXT WEEK ▶</strong>!
            </div>
          )}
        </section>

        {/* Club Arcade KPI Tiles */}
        <section className="grid grid-cols-2 gap-3 lg:col-span-5">
          <div className="bs-panel rounded-2xl p-4">
            <div className="text-[10px] font-black tracking-wider text-sky-300 uppercase">
              💰 Club Cash
            </div>
            <div
              className={`mt-1 font-mono text-lg font-black ${
                org.budget < 0 ? 'text-rose-400' : 'text-emerald-300'
              }`}
            >
              ${org.budget.toLocaleString('en-US')}
            </div>
            <div
              className={`mt-1 font-mono text-[11px] font-bold ${
                weeklyNet >= 0 ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {weeklyNet >= 0 ? '+' : ''}${weeklyNet.toLocaleString('en-US')}/mg
            </div>
          </div>

          <div className="bs-panel rounded-2xl p-4">
            <div className="text-[10px] font-black tracking-wider text-pink-300 uppercase">
              ♥ CEO Trust
            </div>
            <div
              className={`mt-1 font-mono text-lg font-black ${
                state.board.ceoTrust <= 35 ? 'text-rose-400' : 'text-yellow-300'
              }`}
            >
              {state.board.ceoTrust}%
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full border border-slate-950 bg-slate-950">
              <div
                className={`h-full ${
                  state.board.ceoTrust <= 35
                    ? 'bg-gradient-to-r from-rose-500 to-orange-500'
                    : 'bg-gradient-to-r from-sky-400 to-yellow-300'
                }`}
                style={{ width: `${state.board.ceoTrust}%` }}
              />
            </div>
          </div>

          <div className="bs-panel rounded-2xl p-4">
            <div className="text-[10px] font-black tracking-wider text-yellow-300 uppercase">
              ★ Brand Fame
            </div>
            <div className="mt-1 font-mono text-lg font-black text-white">
              {org.brandReputation}
              <span className="text-xs font-normal text-blue-300">/100</span>
            </div>
            <div className="mt-1 text-[10px] font-bold text-blue-200">
              {org.sponsors.length} Sponsor Aktif
            </div>
          </div>

          <div className="bs-panel rounded-2xl p-4">
            <div className="text-[10px] font-black tracking-wider text-amber-300 uppercase">
              🏆 Trophies
            </div>
            <div className="mt-1 font-mono text-lg font-black text-yellow-300">
              {state.careerHistory.trophies.length}
            </div>
            <div className="mt-1 font-mono text-[10px] font-bold text-blue-200">
              {state.careerHistory.totalWins}W - {state.careerHistory.totalLosses}L
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Superstar Roster Spotlight */}
      <section className="bs-panel rounded-2xl p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-black tracking-wider text-yellow-300 uppercase">
              ★ Superstar Roster Spotlight
            </h2>
            <p className="text-xs text-blue-200/80">
              Klik kartu superstar untuk membuka profil lengkap, grade S–D & radar atribut.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {topPlayers.map((p) => {
            const ovr = getPlayerAverageStat(p);
            const rar = getPlayerRarity(ovr, p.potential);
            const gr = getStatGrade(ovr);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPlayer(p)}
                className={`group flex items-center gap-3 rounded-2xl border-2 bg-blue-950/85 p-3 text-left transition hover:-translate-y-0.5 ${rar.cardBorderClass}`}
              >
                <PlayerAvatar player={p} size={54} showOvrBadge showRarity />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-black text-white group-hover:text-yellow-300">
                    {p.name}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold text-sky-300 uppercase">
                    <span>{p.role}</span>
                    <span className={`rounded border px-1 font-mono text-[9px] font-black ${gr.pillClass}`}>
                      {gr.grade}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-blue-200">
                    ⚡{p.stamina}% · ★{p.morale}%
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Row 3: Arcade Training Ground */}
      <section className="bs-panel rounded-2xl p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black tracking-wider text-sky-300 uppercase">
              🏋️ Training Ground · Weekly Drill
            </h2>
            <p className="text-xs text-blue-200/80">
              1 sesi latihan manual per divisi tiap minggu (melengkapi jadwal Asisten Manajer).
            </p>
          </div>
          <div className="flex gap-1.5">
            {org.activeDivisions.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setTrainingDiv(d)}
                className={`-skew-x-6 rounded-lg px-3 py-1 text-[11px] font-black uppercase ${
                  activeTrainingDiv === d
                    ? 'bs-btn-gold'
                    : 'border border-blue-400/35 bg-blue-950 text-blue-200'
                }`}
              >
                {d.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TRAINING_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={busy || manualTrainingDone}
              onClick={() => onManualTraining(activeTrainingDiv, opt.id)}
              className={`rounded-2xl border-2 bg-gradient-to-b p-3.5 text-left shadow-[0_4px_0_rgba(5,12,34,0.65)] transition hover:-translate-y-0.5 disabled:opacity-45 ${opt.accent}`}
            >
              <div className="flex items-center gap-2 text-sm font-black text-white">
                <span>{opt.icon}</span>
                <span>{opt.label}</span>
              </div>
              <div className="mt-1 text-[11px] font-semibold text-blue-100/85">{opt.desc}</div>
            </button>
          ))}
        </div>
        {manualTrainingDone && (
          <p className="mt-2.5 text-xs font-bold text-emerald-300">
            ✓ Sesi drill {activeTrainingDiv.toUpperCase()} pekan ini sudah tuntas!
          </p>
        )}
      </section>
    </div>
  );
};
