import React from 'react';
import { getPlayerAverageStat } from '../../core/orgOperations';
import { DIVISION_REGISTRY } from '../../divisions';
import { DivisionId } from '../../types/core';
import { PlayoffFinish } from '../../types/history';
import { MiaDirective, PlayerBehaviorProfile } from '../../types/mia';
import { TrophyRecord } from '../../types/history';
import { WorldState } from '../../types/worldState';

interface MiaMemoryProfileViewProps {
  state: WorldState;
  onReplayTrophy?: (trophy: TrophyRecord) => void;
}

function deriveMiaArchetype(profile: PlayerBehaviorProfile): {
  title: string;
  description: string;
} {
  if (profile.riskAppetite >= 0.68 && profile.discipline <= 0.45) {
    return {
      title: 'High-Risk Maverick',
      description:
        'Cenderung mengambil keputusan agresif dan taktik berisiko tinggi. MIA akan lebih sering memunculkan event peluang ekstrem dan rival agresif.',
    };
  }
  if (profile.commercialFocus >= 0.68) {
    return {
      title: 'Commercial Architect',
      description:
        'Memprioritaskan ekspansi brand, sponsor, dan monetisasi organisasi. Nilai tawar sponsor meningkat, tetapi risiko kelelahan roster perlu diawasi.',
    };
  }
  if (profile.discipline >= 0.68) {
    return {
      title: 'Iron Disciplinarian',
      description:
        'Menekankan struktur latihan ketat dan konsistensi kompetitif. Efisiensi scrim tinggi, namun tekanan ruang ganti bisa memicu gesekan ego.',
    };
  }
  if (profile.riskAppetite <= 0.35 && profile.commercialFocus <= 0.45) {
    return {
      title: 'Calculated Strategist',
      description:
        'Bermain aman, menjaga stabilitas kas, dan mengandalkan eksekusi makro jangka panjang.',
    };
  }
  return {
    title: 'Adaptive Tactician',
    description:
      'Profil seimbang antara ambisi kompetitif, stabilitas finansial, dan manajemen mental skuad.',
  };
}

const DIRECTIVE_STATUS_STYLE: Record<MiaDirective['status'], string> = {
  ARMED: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
  EXECUTED: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  CANCELLED: 'border-slate-700 bg-slate-800 text-slate-400',
};

const DIRECTIVE_LABEL: Record<MiaDirective['type'], string> = {
  COUNTER_META: 'Counter-Meta Patch',
  SPAWN_NEMESIS: 'Nemesis Escalation',
  DYNAMIC_MILESTONE: 'Dynamic Milestone',
  BUDGET_PRESSURE: 'Financial Pressure',
};

const FINISH_BADGE: Record<PlayoffFinish, { label: string; style: string }> = {
  CHAMPION: {
    label: 'Juara',
    style: 'border-amber-400/50 bg-amber-500/20 text-amber-300',
  },
  RUNNER_UP: {
    label: 'Runner-Up',
    style: 'border-slate-400/40 bg-slate-500/20 text-slate-200',
  },
  SEMIFINALIST: {
    label: 'Semifinalis',
    style: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  },
  GROUP_STAGE: {
    label: 'Regular Split',
    style: 'border-slate-700 bg-slate-800 text-slate-400',
  },
};

const MILESTONE_COLOR: Record<string, string> = {
  TROPHY: 'border-amber-500/40 bg-amber-950/20 text-amber-300',
  TIER: 'border-emerald-500/40 bg-emerald-950/20 text-emerald-300',
  DYNASTY: 'border-cyan-500/40 bg-cyan-950/20 text-cyan-300',
  CAREER: 'border-purple-500/40 bg-purple-950/20 text-purple-300',
};

export const MiaMemoryProfileView: React.FC<MiaMemoryProfileViewProps> = ({ state, onReplayTrophy }) => {
  const { mia, board, date, careerHistory } = state;
  const { playerProfile } = mia;
  const userOrg = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const userPlayer = state.controlledPlayerId
    ? state.players[state.controlledPlayerId]
    : null;

  const archetype = deriveMiaArchetype(playerProfile);

  const behaviorAxes = [
    {
      label: 'Risk Appetite',
      leftTag: 'Konservatif',
      rightTag: 'Agresif',
      value: playerProfile.riskAppetite,
      barColor: 'bg-rose-400',
    },
    {
      label: 'Commercial Focus',
      leftTag: 'Kompetitif Murni',
      rightTag: 'Fokus Brand',
      value: playerProfile.commercialFocus,
      barColor: 'bg-amber-400',
    },
    {
      label: 'Discipline',
      leftTag: 'Fleksibel',
      rightTag: 'Ketat',
      value: playerProfile.discipline,
      barColor: 'bg-cyan-400',
    },
    {
      label: 'Delegation Trust',
      leftTag: 'Manual',
      rightTag: 'Auto-Delegasi',
      value: playerProfile.delegationTrust,
      barColor: 'bg-emerald-400',
    },
  ];

  const hostileRelationOrgIds = userOrg
    ? Object.entries(userOrg.rivalRelations)
        .filter(([, score]) => score <= -15)
        .map(([orgId]) => orgId)
    : [];

  const rivalOrgIds = Array.from(new Set([...mia.nemesisOrgs, ...hostileRelationOrgIds]));
  const nemesisPlayers = mia.nemesisPlayers
    .map((id) => state.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const activeTitles = Object.values(state.leagues).filter(
    (lg) => lg.championOrgId && lg.championOrgId === state.controlledOrgId
  );

  const seasonRecord = Object.values(state.leagues).reduce(
    (acc, lg) => {
      if (!state.controlledOrgId) return acc;
      const rec = lg.standings[state.controlledOrgId];
      if (!rec) return acc;
      return {
        wins: acc.wins + rec.wins,
        losses: acc.losses + rec.losses,
        points: acc.points + rec.points,
      };
    },
    { wins: 0, losses: 0, points: 0 }
  );

  const sortedDirectives = [...mia.activeDirectives].sort((a, b) => {
    if (a.status === 'ARMED' && b.status !== 'ARMED') return -1;
    if (a.status !== 'ARMED' && b.status === 'ARMED') return 1;
    return b.triggerSeason - a.triggerSeason || b.triggerWeek - a.triggerWeek;
  });

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="text-[11px] font-bold tracking-wider text-cyan-400 uppercase">
              MIA Behavioral Profiler
            </div>
            <h2 className="mt-0.5 text-xl font-black text-white">{archetype.title}</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
              {archetype.description}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-right">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">
              MIA Tension Score
            </div>
            <div className="font-mono text-lg font-black text-cyan-400">
              {mia.tensionScore}
              <span className="text-xs font-normal text-slate-500"> / 100</span>
            </div>
          </div>
        </div>

        {mia.fairDifficulty && (
          <div className="mt-4 rounded-xl border border-sky-500/40 bg-sky-950/30 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black tracking-wider text-sky-300 uppercase">
                ⚖ MIA Fair-Play Difficulty Engine
              </span>
              <span className="rounded bg-yellow-300 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                {mia.fairDifficulty.tierLabel.replace('_', ' ')} · {mia.fairDifficulty.leagueParityIndex.toFixed(2)}x
              </span>
            </div>
            <p className="mt-1 text-blue-100">{mia.fairDifficulty.lastAuditSummary}</p>
          </div>
        )}

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {behaviorAxes.map((axis) => {
            const pct = Math.round(axis.value * 100);
            return (
              <div
                key={axis.label}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
              >
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-bold text-white">{axis.label}</span>
                  <span className="font-mono font-semibold text-cyan-300">{pct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${axis.barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-[10px] text-slate-500">
                  <span>{axis.leftTag}</span>
                  <span>{axis.rightTag}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(Object.keys(DIVISION_REGISTRY) as DivisionId[]).map((divId) => {
            const prefTactic = playerProfile.preferredStyleByDiv[divId];
            const recentWr = playerProfile.recentWinRateByDiv[divId];
            if (!prefTactic && recentWr === undefined) return null;

            return (
              <div
                key={divId}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
              >
                <div className="font-bold text-slate-300 uppercase">
                  {DIVISION_REGISTRY[divId].displayName}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Taktik Favorit:</span>
                  <span className="font-mono text-cyan-300">{prefTactic ?? '-'}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Win Rate (10 Laga):</span>
                  <span
                    className={`font-mono font-bold ${
                      (recentWr ?? 0.5) >= 0.6
                        ? 'text-emerald-400'
                        : (recentWr ?? 0.5) <= 0.4
                          ? 'text-rose-400'
                          : 'text-slate-200'
                    }`}
                  >
                    {recentWr !== undefined ? `${Math.round(recentWr * 100)}%` : 'Belum ada data'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 lg:col-span-6">
          <h3 className="text-sm font-bold text-white">Daftar Rival & Nemesis</h3>
          <p className="mt-0.5 mb-4 text-xs text-slate-400">
            Organisasi dan pemain yang ditandai MIA sebagai rival utama atau memiliki relasi panas.
          </p>

          {rivalOrgIds.length === 0 && nemesisPlayers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">
              Belum ada Rival Nemesis yang terbentuk. Keputusan agresif pada event atau dominasi
              liga akan memicu rivalitas baru.
            </div>
          ) : (
            <div className="space-y-3">
              {rivalOrgIds.map((orgId) => {
                const rival = state.organizations[orgId];
                if (!rival) return null;
                const relation = userOrg?.rivalRelations[orgId] ?? 0;
                const isOfficialNemesis = mia.nemesisOrgs.includes(orgId);

                return (
                  <div
                    key={orgId}
                    className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-950/15 p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                          {rival.shortCode}
                        </span>
                        <span className="font-bold text-white">{rival.name}</span>
                        {isOfficialNemesis && (
                          <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300 uppercase">
                            Nemesis
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        Tier {rival.tier} · Divisi:{' '}
                        {rival.activeDivisions.map((d) => d.toUpperCase()).join(', ')}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-[10px] text-slate-400">Relasi</div>
                      <div className="font-bold text-rose-400">{relation}</div>
                    </div>
                  </div>
                );
              })}

              {nemesisPlayers.map((plr) => {
                const plrOrg = plr.orgId ? state.organizations[plr.orgId] : null;
                return (
                  <div
                    key={plr.id}
                    className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-950/15 p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{plr.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {plr.division.toUpperCase()} · {plr.role} ·{' '}
                        {plrOrg?.name ?? 'Free Agent'}
                      </div>
                    </div>
                    <div className="rounded bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                      OVR {getPlayerAverageStat(plr)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5 lg:col-span-6">
          <div>
            <h3 className="text-sm font-bold text-white">MIA Active Directives</h3>
            <p className="mt-0.5 mb-3 text-xs text-slate-400">
              Agenda adaptif MIA untuk menjaga tantangan jangka panjang dan keseimbangan meta.
            </p>

            {sortedDirectives.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                Belum ada directive khusus yang aktif. Pertahankan dominasi win rate untuk memicu
                respons adaptif MIA.
              </div>
            ) : (
              <div className="space-y-2.5">
                {sortedDirectives.slice(0, 5).map((dir) => (
                  <div
                    key={dir.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">
                        {DIRECTIVE_LABEL[dir.type]}
                        {dir.targetDivision && (
                          <span className="ml-1.5 font-mono text-[10px] text-cyan-400 uppercase">
                            [{dir.targetDivision}]
                          </span>
                        )}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold ${DIRECTIVE_STATUS_STYLE[dir.status]}`}
                      >
                        {dir.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{dir.reason}</p>
                    <div className="mt-1.5 font-mono text-[10px] text-slate-500">
                      Jadwal Eksekusi: Season {dir.triggerSeason} · Week {dir.triggerWeek}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-slate-800 pt-4">
            <h4 className="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Jejak Konsekuensi Event (Active Flags)
            </h4>
            {mia.activeFlags.length === 0 ? (
              <p className="text-xs text-slate-500">
                Tidak ada flag rantai event yang sedang aktif.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {mia.activeFlags.map((flag, idx) => (
                  <span
                    key={`${flag.flag}_${idx}`}
                    className="rounded-lg border border-purple-500/30 bg-purple-950/30 px-2.5 py-1 font-mono text-[11px] text-purple-200"
                  >
                    {flag.flag}{' '}
                    <span className="text-purple-400/70">
                      (exp S{flag.expiresAtSeason}W{flag.expiresAtWeek})
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h3 className="mb-4 text-sm font-bold text-white">Catatan Karier & Rekam Jejak</h3>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">
              Identitas Karier
            </div>
            <div className="mt-1 text-sm font-bold text-white">
              {state.activeMode === 'MANAGER_CAREER'
                ? userOrg?.name ?? 'Unemployed Manager'
                : userPlayer?.name ?? 'Pro Player'}
            </div>
            <div className="mt-0.5 text-[11px] text-cyan-400">
              {state.activeMode === 'MANAGER_CAREER' ? 'Manager Career' : 'Player Career'} · S
              {date.season} W{date.week}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">
              Reputasi & Status
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-emerald-400">
              Mgr {board.managerReputation}/100 · Brand {userOrg?.brandReputation ?? 0}/100
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {userOrg?.tier === 4
                ? 'Legacy Tier (Endless)'
                : `Tier ${userOrg?.tier ?? 3} Circuit`}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">
              Rekor Musim {date.season}
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-white">
              <span className="text-emerald-400">{seasonRecord.wins}M</span>
              <span className="text-slate-500"> - </span>
              <span className="text-rose-400">{seasonRecord.losses}K</span>
              <span className="ml-2 text-xs text-cyan-400">({seasonRecord.points} pts)</span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              Gelar Musim Ini: {activeTitles.length}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="text-[10px] tracking-wider text-slate-400 uppercase">
              Insiden & Milestone
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-amber-300">
              {mia.completedUniqueEvents.length} Event Unik
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              Pemecatan: {board.careerSackCount} · Burnout: {playerProfile.burnoutIncidents}
            </div>
          </div>
        </div>
      </section>

      {/* Trophy Room Permanen */}
      <section className="rounded-xl border border-amber-500/30 bg-slate-900 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-amber-300">Trophy Room</h3>
            <p className="text-xs text-slate-400">
              Koleksi permanen seluruh gelar liga lintas divisi, organisasi, dan mode karier.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 font-mono text-xs">
            <span className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1 text-amber-300">
              Total Trofi: <strong>{careerHistory.trophies.length}</strong>
            </span>
            <span className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1 text-emerald-400">
              Hadiah: <strong>${careerHistory.totalPrizeEarned.toLocaleString('en-US')}</strong>
            </span>
            <span className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1 text-slate-300">
              All-Time: <strong className="text-emerald-400">{careerHistory.totalWins}M</strong>-
              <strong className="text-rose-400">{careerHistory.totalLosses}K</strong>
            </span>
          </div>
        </div>

        {careerHistory.trophies.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            Lemari trofi masih kosong. Menangkan Grand Final Playoff di Minggu 12 untuk meraih
            gelar pertamamu.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {careerHistory.trophies.map((trp) => (
              <div
                key={trp.id}
                className="rounded-xl border border-amber-500/40 bg-gradient-to-br from-amber-950/30 to-slate-950 p-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-amber-400 uppercase">
                    Season {trp.season} · Tier {trp.tier}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-300 uppercase">
                    {trp.mode === 'MANAGER_CAREER' ? 'Manager' : 'Player'}
                  </span>
                </div>
                <div className="mt-2 text-sm font-black text-white">{trp.leagueName}</div>
                <div className="mt-1 text-[11px] text-slate-300">
                  Bersama <span className="font-semibold text-cyan-300">{trp.orgName}</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-emerald-400">
                    Hadiah: +${trp.prizeMoney.toLocaleString('en-US')}
                  </span>
                  {onReplayTrophy && (
                    <button
                      type="button"
                      onClick={() => onReplayTrophy(trp)}
                      className="rounded-lg bg-amber-400 px-2.5 py-1 text-[10px] font-black text-slate-950 hover:bg-amber-300"
                    >
                      🎬 Video
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Milestones */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h3 className="mb-3 text-sm font-bold text-white">Pencapaian Karier (Milestones)</h3>
        {careerHistory.milestones.length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada pencapaian terbuka. Selesaikan musim pertama atau raih promosi untuk membuka
            milestone karier.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {careerHistory.milestones.map((ms) => (
              <div
                key={ms.id}
                className={`rounded-xl border p-3 text-xs ${
                  MILESTONE_COLOR[ms.category] ?? 'border-slate-700 bg-slate-950'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">{ms.title}</span>
                  <span className="font-mono text-[10px] opacity-75">
                    S{ms.unlockedAtSeason}W{ms.unlockedAtWeek}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">{ms.description}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Arsip Peringkat Lintas Musim */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h3 className="mb-3 text-sm font-bold text-white">Riwayat Peringkat Lintas Musim</h3>
        {careerHistory.seasons.length === 0 ? (
          <p className="text-xs text-slate-500">
            Riwayat musim akan tercatat otomatis setiap kali kamu menyelesaikan Playoff dan
            memasuki Off-Season (Week 13).
          </p>
        ) : (
          <div className="space-y-3">
            {careerHistory.seasons.map((entry) => (
              <div
                key={entry.season}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <div>
                    <span className="font-mono text-sm font-black text-cyan-400">
                      Season {entry.season}
                    </span>
                    <span className="mx-2 text-slate-600">·</span>
                    <span className="font-bold text-white">{entry.orgName}</span>
                    <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {entry.tierAtEnd === 4 ? 'LEGACY TIER' : `Tier ${entry.tierAtEnd}`}
                    </span>
                  </div>
                  {entry.totalPrizeMoney > 0 && (
                    <span className="font-mono font-bold text-emerald-400">
                      +${entry.totalPrizeMoney.toLocaleString('en-US')}
                    </span>
                  )}
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {entry.divisionSnapshots.map((snap) => {
                    const badge = FINISH_BADGE[snap.playoffFinish];
                    return (
                      <div
                        key={`${entry.season}_${snap.division}`}
                        className="rounded-lg border border-slate-800 bg-slate-900/90 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-200 uppercase">
                            {DIVISION_REGISTRY[snap.division].displayName} (T{snap.tier})
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${badge.style}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-slate-400">
                          <span>
                            Peringkat #{snap.rank}/{snap.totalTeams}
                          </span>
                          <span>
                            <span className="text-emerald-400">{snap.wins}M</span>-
                            <span className="text-rose-400">{snap.losses}K</span> ({snap.points}{' '}
                            pts)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {entry.notableEvents.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {entry.notableEvents.map((note, idx) => (
                      <span
                        key={idx}
                        className="rounded bg-slate-800/80 px-2 py-0.5 text-[10px] text-slate-300"
                      >
                        ★ {note}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
