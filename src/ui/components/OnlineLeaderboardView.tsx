import React, { useCallback, useEffect, useState } from 'react';
import { DIVISION_REGISTRY } from '../../divisions';
import {
  buildLeaderboardPayload,
  computeApexRating,
  fetchGlobalLeaderboard,
  getSavedPlayerHandle,
  getSavedServerUrl,
  saveServerUrl,
  submitCareerToLeaderboard,
} from '../../services/onlineLeaderboard';
import {
  LeaderboardEntry,
  LeaderboardModeFilter,
  LeaderboardSortKey,
} from '../../types/leaderboard';
import { WorldState } from '../../types/worldState';
import { TeamCrest } from './TeamCrest';

interface OnlineLeaderboardViewProps {
  state: WorldState;
}

const PODIUM_STYLE = [
  {
    medal: '🥇 #1',
    border: 'border-yellow-300 shadow-[0_0_25px_rgba(250,204,21,0.3)]',
    bg: 'from-amber-900/55 via-blue-950/90 to-slate-950',
    badge: 'bg-gradient-to-r from-yellow-300 to-amber-500 text-slate-950',
  },
  {
    medal: '🥈 #2',
    border: 'border-slate-300/80',
    bg: 'from-slate-800/60 via-blue-950/90 to-slate-950',
    badge: 'bg-gradient-to-r from-slate-200 to-slate-400 text-slate-950',
  },
  {
    medal: '🥉 #3',
    border: 'border-orange-400/75',
    bg: 'from-orange-950/55 via-blue-950/90 to-slate-950',
    badge: 'bg-gradient-to-r from-orange-300 to-amber-600 text-slate-950',
  },
] as const;

export const OnlineLeaderboardView: React.FC<OnlineLeaderboardViewProps> = ({ state }) => {
  const [modeFilter, setModeFilter] = useState<LeaderboardModeFilter>('ALL');
  const [sortBy, setSortBy] = useState<LeaderboardSortKey>('rating');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [source, setSource] = useState<'ONLINE' | 'OFFLINE_LOCAL'>('OFFLINE_LOCAL');
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [connNote, setConnNote] = useState<string | null>(null);

  const [serverUrlInput, setServerUrlInput] = useState<string>(() => getSavedServerUrl());
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [playerHandle, setPlayerHandle] = useState<string>(() =>
    getSavedPlayerHandle(state.saveMeta.saveName.slice(0, 20))
  );

  const myPreview = buildLeaderboardPayload(state, playerHandle);
  const myComputed = computeApexRating(myPreview);

  const loadBoard = useCallback(
    async (overrideUrl?: string) => {
      setLoading(true);
      try {
        const res = await fetchGlobalLeaderboard(modeFilter, sortBy, overrideUrl);
        setEntries(res.entries);
        setSource(res.source);
        setTotalPlayers(res.totalPlayers);
        setConnNote(res.error ?? null);
      } finally {
        setLoading(false);
      }
    },
    [modeFilter, sortBy]
  );

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const handleSubmitScore = async () => {
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await submitCareerToLeaderboard(state, playerHandle, serverUrlInput);
      setStatusMsg(res.message);
      await loadBoard(serverUrlInput);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveServerUrl = async () => {
    const saved = saveServerUrl(serverUrlInput);
    setServerUrlInput(saved);
    setShowServerConfig(false);
    await loadBoard(saved);
  };

  const myEntryIndex = entries.findIndex((e) => e.entryId === state.saveMeta.saveId);
  const topThree = entries.slice(0, 3);

  return (
    <div className="flex flex-col gap-5">
      {/* Top Global Leaderboard Header */}
      <section className="bs-panel-gold bs-speedlines flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`-skew-x-6 inline-flex items-center gap-1.5 rounded px-2.5 py-0.5 font-mono text-[10px] font-black uppercase ${
                source === 'ONLINE'
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-amber-300 text-slate-950'
              }`}
            >
              <span>{source === 'ONLINE' ? '● ONLINE CONNECTED' : '○ OFFLINE / LOCAL BOARD'}</span>
            </span>
            <span className="font-mono text-[11px] font-bold text-sky-200">
              {totalPlayers} Pemain Terdaftar
            </span>
          </div>
          <h1 className="mt-1.5 text-xl font-black italic tracking-tight text-white">
            🌐 APEX GLOBAL LEADERBOARD
          </h1>
          <p className="text-xs text-sky-200">
            Sinkronkan rekor kariermu ke papan peringkat online & bandingkan Apex Rating antar pemain!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowServerConfig((v) => !v)}
            className="rounded-xl border border-sky-400/50 bg-slate-950/85 px-3.5 py-2 text-xs font-bold text-sky-200 hover:border-yellow-300"
          >
            ⚙ Server Online
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => loadBoard()}
            className="bs-btn-cyan -skew-x-6 rounded-xl px-4 py-2 text-xs font-black uppercase disabled:opacity-50"
          >
            {loading ? 'Memuat...' : '↻ Refresh'}
          </button>
        </div>
      </section>

      {/* Collapsible Server URL Config */}
      {showServerConfig && (
        <section className="bs-panel rounded-2xl p-4 text-xs">
          <div className="mb-2 font-black tracking-wider text-yellow-300 uppercase">
            Konfigurasi URL Server Leaderboard Online
          </div>
          <p className="mb-3 text-blue-200">
            Jalankan <code className="rounded bg-slate-950 px-1.5 py-0.5 text-sky-300">node server/index.mjs</code> di lokal atau VPS, lalu masukkan URL publiknya di sini (misal <code className="text-sky-300">https://api.domainkamu.com</code>).
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              value={serverUrlInput}
              onChange={(e) => setServerUrlInput(e.target.value)}
              placeholder="http://localhost:8787"
              className="min-w-[240px] flex-1 rounded-xl border border-blue-400/40 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
            />
            <button
              type="button"
              onClick={handleSaveServerUrl}
              className="bs-btn-gold rounded-xl px-4 py-2 text-xs font-black uppercase"
            >
              Simpan & Hubungkan
            </button>
          </div>
        </section>
      )}

      {/* Sync My Career Card */}
      <section className="bs-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <TeamCrest
              orgId={state.controlledOrgId}
              shortCode={myPreview.orgShortCode}
              size={52}
            />
            <div>
              <div className="text-[10px] font-black tracking-wider text-yellow-300 uppercase">
                Skor Kariermu Saat Ini
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <span className="font-mono text-2xl font-black text-white">
                  {myComputed.apexRating.toLocaleString('en-US')}
                </span>
                <span className="-skew-x-6 rounded bg-sky-400/20 px-2 py-0.5 font-mono text-[10px] font-black text-sky-300">
                  APEX RATING
                </span>
                {myEntryIndex >= 0 && (
                  <span className="-skew-x-6 rounded bg-yellow-300 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                    RANK #{myEntryIndex + 1}
                  </span>
                )}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-blue-200">
                🏆 {myPreview.trophies} Trofi · {myPreview.totalWins}W-{myPreview.totalLosses}L ({myComputed.winRate}%) · S{myPreview.season}W{myPreview.week}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={playerHandle}
              maxLength={24}
              onChange={(e) => setPlayerHandle(e.target.value)}
              placeholder="Nama / Nickname kamu..."
              className="rounded-xl border border-blue-400/45 bg-slate-950 px-3 py-2 text-xs font-bold text-white"
            />
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitScore}
              className="bs-btn-gold -skew-x-6 rounded-xl px-5 py-2.5 text-xs font-black uppercase disabled:opacity-50"
            >
              {submitting ? 'Mengirim...' : '⬆ Upload Skor Online'}
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="mt-3 rounded-xl border border-emerald-400/50 bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-emerald-200">
            {statusMsg}
          </div>
        )}
        {connNote && (
          <div className="mt-2 rounded-xl border border-amber-400/40 bg-amber-950/40 px-3.5 py-2 text-[11px] text-amber-200">
            {connNote}
          </div>
        )}
      </section>

      {/* Filter & Sort Controls */}
      <div className="bs-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['ALL', 'Semua Mode'],
              ['MANAGER_CAREER', 'Manager Career'],
              ['PLAYER_CAREER', 'Player Career'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`-skew-x-6 rounded-xl px-3 py-1.5 text-xs font-black uppercase ${
                modeFilter === m
                  ? 'bs-btn-gold'
                  : 'border border-blue-400/35 bg-blue-950 text-blue-200 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-bold text-blue-300">Urutkan:</span>
          {(
            [
              ['rating', 'Apex Rating'],
              ['trophies', 'Trofi'],
              ['winRate', 'Win Rate'],
              ['prize', 'Hadiah'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSortBy(k)}
              className={`rounded-lg px-2.5 py-1 font-bold ${
                sortBy === k ? 'bg-sky-400 text-slate-950' : 'bg-blue-950 text-blue-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Top 3 Championship Podium */}
      {topThree.length > 0 && (
        <section className="grid gap-3 md:grid-cols-3">
          {topThree.map((entry, idx) => {
            const st = PODIUM_STYLE[idx];
            const isMe = entry.entryId === state.saveMeta.saveId;
            return (
              <div
                key={entry.entryId}
                className={`bs-speedlines flex flex-col justify-between rounded-2xl border-2 bg-gradient-to-b p-4 ${st.bg} ${st.border}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`-skew-x-6 rounded px-2.5 py-0.5 font-mono text-xs font-black ${st.badge}`}>
                    {st.medal}
                  </span>
                  <span className="font-mono text-base font-black text-yellow-300">
                    {entry.apexRating.toLocaleString('en-US')} PTS
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <TeamCrest orgId={entry.entryId} shortCode={entry.orgShortCode} size={46} />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-black text-white">
                      {entry.playerHandle}{' '}
                      {isMe && <span className="text-[10px] text-yellow-300">(YOU)</span>}
                    </div>
                    <div className="truncate text-xs font-bold text-sky-300">
                      {entry.orgName} · {entry.tier === 4 ? 'LEGACY' : `T${entry.tier}`}
                    </div>
                    <div className="mt-0.5 text-[10px] text-blue-200">
                      ★ {entry.topStarName} (OVR {entry.topStarOvr})
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-blue-400/25 pt-2 font-mono text-[11px]">
                  <span className="text-amber-300">🏆 {entry.trophies}</span>
                  <span className="text-emerald-300">
                    {entry.totalWins}W-{entry.totalLosses}L ({entry.winRate}%)
                  </span>
                  <span className="text-blue-200">S{entry.season}</span>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Full Leaderboard Table */}
      <section className="bs-panel rounded-2xl p-5">
        <h2 className="mb-3 text-sm font-black tracking-wider text-yellow-300 uppercase">
          Peringkat Pemain ({entries.length})
        </h2>

        {entries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-blue-400/40 p-8 text-center text-xs text-blue-200">
            Belum ada skor yang masuk di papan peringkat ini. Klik{' '}
            <strong className="text-yellow-300">⬆ Upload Skor Online</strong> di atas untuk menjadi peringkat #1 pertama!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b-2 border-blue-500/40 text-yellow-300 uppercase">
                <tr>
                  <th className="pb-2">#</th>
                  <th className="pb-2">Pemain / Klub</th>
                  <th className="pb-2">Mode & Divisi</th>
                  <th className="pb-2 text-center">Trofi</th>
                  <th className="pb-2 text-center">Rekor (WR)</th>
                  <th className="pb-2 text-right">Hadiah</th>
                  <th className="pb-2 text-right">Apex Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-500/20">
                {entries.map((entry, idx) => {
                  const isMe = entry.entryId === state.saveMeta.saveId;
                  return (
                    <tr
                      key={entry.entryId}
                      className={isMe ? 'bg-yellow-400/15 font-bold' : 'hover:bg-blue-900/35'}
                    >
                      <td className="py-2.5 font-mono font-black text-yellow-300">
                        #{idx + 1}
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-2.5">
                          <TeamCrest orgId={entry.entryId} shortCode={entry.orgShortCode} size={30} />
                          <div>
                            <div className="font-black text-white">
                              {entry.playerHandle}
                              {isMe && (
                                <span className="ml-1.5 rounded bg-yellow-300 px-1 py-0.2 text-[9px] text-slate-950">
                                  YOU
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-blue-200">
                              {entry.orgName} · ★ {entry.topStarName} ({entry.topStarOvr})
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 text-[11px] text-sky-200">
                        <div>{entry.mode === 'MANAGER_CAREER' ? 'Manager' : 'Player'}</div>
                        <div className="text-[10px] text-blue-300">
                          {DIVISION_REGISTRY[entry.primaryDivision]?.displayName ?? entry.primaryDivision} · S{entry.season}
                        </div>
                      </td>
                      <td className="py-2.5 text-center font-mono font-black text-amber-300">
                        🏆 {entry.trophies}
                      </td>
                      <td className="py-2.5 text-center font-mono">
                        <span className="text-emerald-300">{entry.totalWins}W</span>-
                        <span className="text-rose-400">{entry.totalLosses}L</span>
                        <span className="ml-1 text-[10px] text-blue-200">({entry.winRate}%)</span>
                      </td>
                      <td className="py-2.5 text-right font-mono text-emerald-300">
                        ${entry.totalPrizeEarned.toLocaleString('en-US')}
                      </td>
                      <td className="py-2.5 text-right font-mono text-sm font-black text-yellow-300">
                        {entry.apexRating.toLocaleString('en-US')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
