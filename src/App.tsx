import { useMemo, useState } from 'react';
import type { DivisionId, GameMode, MatchTacticId, WorldState } from './types/index';
import { DIVISIONS, tacticLabel } from './divisions/index';
import { createNewGame } from './core/newGameFactory';
import { advanceWeek, pendingUserFixtures, completeUserFixture } from './core/timeEngine';
import { createMatchSession, advanceMatchPhase, finalizeMatch, type MatchSession } from './core/matchEngine';
import { Prng } from './core/prng';
import { applyEventChoice } from './mia/eventDirector';
import { hireStaff, fireStaff, setDelegation } from './core/staffDelegation';
import {
  playerValue, signFreeAgent, buyPlayer, sellPlayer, releasePlayer,
  expandDivision, upgradeFacility, DIVISION_EXPANSION_COST, FACILITY_UPGRADE_COST,
} from './core/transferEngine';
import { acceptJobOffer } from './core/boardEngine';
import { retireToManager } from './core/playerCareerEngine';
import { saveGame, loadGame, deleteSave, exportJson, importJson } from './storage';

const fmt = (n: number) => n.toLocaleString('id-ID');
const DIVS = Object.keys(DIVISIONS) as DivisionId[];
type Tab = 'overview' | 'match' | 'liga' | 'staff' | 'transfer' | 'org' | 'karier' | 'trofi' | 'save';

export default function App() {
  const [state, setState] = useState<WorldState | null>(() => loadGame());
  const [tab, setTab] = useState<Tab>('overview');
  const [notice, setNotice] = useState<string[]>([]);
  const [, setTick] = useState(0);
  const [session, setSession] = useState<MatchSession | null>(null);
  const [sessionFixture, setSessionFixture] = useState<{ leagueId: string; fixtureId: string } | null>(null);
  const [showSummary, setShowSummary] = useState(false);

  // New game form
  const [mode, setMode] = useState<GameMode>('MANAGER_CAREER');
  const [orgName, setOrgName] = useState('Garuda Esports');
  const [division, setDivision] = useState<DivisionId>('moba');

  const org = state?.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const pending = useMemo(() => (state ? pendingUserFixtures(state) : []), [state, notice]);

  function refresh(msgs: string[] = []) {
    if (state) saveGame(state);
    setNotice(msgs);
    setTick((t) => t + 1);
  }

  function startNewGame() {
    const s = createNewGame(mode, orgName.trim() || 'Garuda Esports', division);
    saveGame(s);
    setState(s);
    setNotice([`Selamat datang di APEX PROTOCOL! Kamu memimpin ${orgName} di divisi ${DIVISIONS[division].displayName}, Tier 3 Amateur.`]);
    setTab('overview');
  }

  if (!state || !org) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
          <h1 className="text-3xl font-black tracking-tight">APEX PROTOCOL</h1>
          <p className="text-slate-400">Esports Dynasty — sim manajer &amp; pemain pro multi-divisi dengan MIA, asisten AI pribadimu. Progres tanpa akhir, event acak tiap pemain, CEO bisa memecatmu.</p>
          <label className="block text-sm">Mode karier
            <select className="mt-1 w-full bg-slate-800 rounded p-2" value={mode} onChange={(e) => setMode(e.target.value as GameMode)}>
              <option value="MANAGER_CAREER">Manager Career — pimpin organisasi</option>
              <option value="PLAYER_CAREER">Player Career — jadi pemain pro</option>
            </select>
          </label>
          <label className="block text-sm">Nama organisasi
            <input className="mt-1 w-full bg-slate-800 rounded p-2" value={orgName} onChange={(e) => setOrgName(e.target.value)} />
          </label>
          <label className="block text-sm">Divisi awal
            <select className="mt-1 w-full bg-slate-800 rounded p-2" value={division} onChange={(e) => setDivision(e.target.value as DivisionId)}>
              {DIVS.map((d) => <option key={d} value={d}>{DIVISIONS[d].displayName}</option>)}
            </select>
          </label>
          <button className="w-full bg-cyan-600 hover:bg-cyan-500 font-bold rounded p-3" onClick={startNewGame}>
            Mulai Karier Baru
          </button>
          <p className="text-xs text-slate-500">Save tersimpan otomatis di browser ini. Tanpa akun, tanpa server.</p>
        </div>
      </div>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Command Center' },
    { id: 'match', label: `Match${pending.length ? ` (${pending.length})` : ''}` },
    { id: 'liga', label: 'Liga' },
    { id: 'staff', label: 'Staf & Delegasi' },
    { id: 'transfer', label: 'Transfer' },
    { id: 'org', label: 'Organisasi' },
    ...(state.activeMode === 'PLAYER_CAREER' ? [{ id: 'karier' as Tab, label: 'Karier Pemain' }] : []),
    { id: 'trofi', label: 'Trofi' },
    { id: 'save', label: 'Save' },
  ];

  return (
    <div className="min-h-screen">
      <header className="bg-slate-900 border-b border-slate-700 px-4 py-3 flex flex-wrap gap-3 items-center justify-between">
        <div>
          <div className="font-black text-lg leading-none">APEX PROTOCOL</div>
          <div className="text-xs text-slate-400">{org.name} ({org.shortCode}) • Tier {org.tier} • {state.activeMode === 'MANAGER_CAREER' ? 'Manager Career' : 'Player Career'}</div>
        </div>
        <div className="text-sm flex gap-4 flex-wrap">
          <span>Musim {state.date.season} • Minggu {state.date.week} ({state.date.phase})</span>
          <span className={org.budget < 0 ? 'text-red-400 font-bold' : ''}>Budget {fmt(org.budget)}</span>
          <span>Reputasi {Math.round(org.brandReputation)}</span>
          {state.activeMode === 'MANAGER_CAREER' && (
            <span className={state.board.ceoTrust < 45 ? 'text-amber-400 font-bold' : ''}>
              Kepercayaan CEO {Math.round(state.board.ceoTrust)}
              {state.board.ultimatum ? ` • ULTIMATUM: menang ${state.board.ultimatum.winsNeeded} dari ${state.board.ultimatum.matchesLeft} match (sudah ${state.board.ultimatum.winsSoFar})` : ''}
            </span>
          )}
        </div>
        <button
          className="bg-cyan-600 hover:bg-cyan-500 font-bold rounded px-4 py-2 disabled:opacity-40"
          disabled={!!state.pendingEvent || state.board.fired}
          onClick={() => {
            const before = state.date.season;
            const log = advanceWeek(state);
            if (state.date.season !== before && state.lastSeasonSummary) setShowSummary(true);
            refresh(log);
          }}
        >
          Lanjut Minggu →
        </button>
      </header>

      <nav className="flex gap-1 px-4 py-2 overflow-x-auto bg-slate-950">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded text-sm whitespace-nowrap ${tab === t.id ? 'bg-cyan-700 font-bold' : 'bg-slate-800 hover:bg-slate-700'}`}>
            {t.label}
          </button>
        ))}
      </nav>

      <main className="p-4 max-w-6xl mx-auto space-y-4">
        {notice.length > 0 && (
          <div className="bg-slate-900 border border-cyan-800 rounded-xl p-3 text-sm space-y-1">
            {notice.map((n, i) => <div key={i}>{n}</div>)}
          </div>
        )}

        {state.board.fired && (
          <section className="bg-red-950 border border-red-700 rounded-xl p-4 space-y-3">
            <h2 className="font-bold text-xl">Kamu dipecat CEO.</h2>
            <p className="text-sm text-red-200">Bukan akhir karier — organisasi lain menawarimu pekerjaan:</p>
            {state.jobOffers.map((o) => (
              <div key={o.id} className="bg-slate-900 rounded p-3 flex justify-between items-center gap-3">
                <div><b>{o.orgName}</b> • Tier {o.tier} • Budget {fmt(o.budget)}<div className="text-sm text-slate-400">{o.message}</div></div>
                <button className="bg-cyan-600 rounded px-3 py-2 font-bold" onClick={() => { acceptJobOffer(state, o.id); refresh([`Kamu menerima tawaran ${o.orgName}. Babak baru dimulai!`]); }}>
                  Terima
                </button>
              </div>
            ))}
          </section>
        )}

        {tab === 'overview' && (
          <div className="grid md:grid-cols-2 gap-4">
            <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-2">
              <h2 className="font-bold">MIA — Briefing Minggu Ini</h2>
              {state.mia.currentBriefing.length === 0 && <p className="text-sm text-slate-400">MIA sedang menganalisis… lanjutkan minggu untuk briefing pertama.</p>}
              {state.mia.currentBriefing.map((a) => (
                <div key={a.id} className="bg-slate-800 rounded p-3">
                  <div className="font-semibold text-sm">{a.title} <span className="text-xs text-cyan-400">{a.mood}</span></div>
                  <div className="text-sm text-slate-300">{a.message}</div>
                </div>
              ))}
              <div className="text-xs text-slate-500 pt-1">
                Profil gaya main — risiko {Math.round(state.mia.playerProfile.riskAppetite * 100)}%, komersial {Math.round(state.mia.playerProfile.commercialFocus * 100)}%, disiplin {Math.round(state.mia.playerProfile.discipline * 100)}%
                {state.mia.nemesisOrgs.length > 0 && <> • Nemesis: {state.mia.nemesisOrgs.map((id) => state.organizations[id]?.name).join(', ')}</>}
              </div>
            </section>
            <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-2">
              <h2 className="font-bold">Roster</h2>
              {org.activeDivisions.map((d) => (
                <div key={d}>
                  <div className="text-sm font-semibold text-cyan-300">{DIVISIONS[d].displayName} — patch {state.divisionMeta[d].activePatch}</div>
                  {(org.rosters[d] ?? []).map((pid) => {
                    const p = state.players[pid];
                    if (!p) return null;
                    const avg = Math.round((p.stats.mechanics + p.stats.macro + p.stats.composure + p.stats.synergy + p.stats.consistency) / 5);
                    return (
                      <div key={pid} className="text-sm flex justify-between border-b border-slate-800 py-1">
                        <span>{p.name} <span className="text-slate-500">({p.role}, {p.age} th)</span></span>
                        <span>OVR {avg} • stamina {Math.round(p.stamina)} • moral {Math.round(p.morale)} • gaji {fmt(p.weeklySalary)}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </section>
            <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 md:col-span-2">
              <h2 className="font-bold mb-2">Log Terakhir</h2>
              <div className="text-sm space-y-1 text-slate-300">
                {state.log.slice(0, 15).map((l, i) => <div key={i}>{l}</div>)}
                {state.log.length === 0 && <div className="text-slate-500">Belum ada kejadian. Mainkan match minggu ini, lalu lanjut minggu.</div>}
              </div>
            </section>
          </div>
        )}

        {tab === 'match' && (
          <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-3">
            <h2 className="font-bold">Match Center</h2>
            {!session && pending.length === 0 && <p className="text-sm text-slate-400">Tidak ada match minggu ini. Lanjutkan minggu.</p>}
            {!session && pending.map((pf) => (
              <div key={pf.fixtureId} className="bg-slate-800 rounded p-3 flex justify-between items-center">
                <span>{DIVISIONS[pf.division].displayName}: <b>{state.organizations[pf.homeOrgId]?.name}</b> vs <b>{state.organizations[pf.awayOrgId]?.name}</b></span>
                <button className="bg-cyan-600 rounded px-3 py-2 font-bold" onClick={() => {
                  setSession(createMatchSession(state, pf.division, pf.homeOrgId, pf.awayOrgId));
                  setSessionFixture({ leagueId: pf.leagueId, fixtureId: pf.fixtureId });
                }}>Mainkan</button>
              </div>
            ))}
            {session && (
              <div className="space-y-3">
                <div className="text-center">
                  <div className="text-sm text-slate-400">{DIVISIONS[session.division].displayName} • Fase {Math.min(session.phaseIndex + 1, DIVISIONS[session.division].phases.length)}/{DIVISIONS[session.division].phases.length}: {DIVISIONS[session.division].phases[Math.min(session.phaseIndex, DIVISIONS[session.division].phases.length - 1)]}</div>
                  <div className="text-3xl font-black">{state.organizations[session.homeOrgId]?.shortCode} {session.homeScore} — {session.awayScore} {state.organizations[session.awayOrgId]?.shortCode}</div>
                  <div className="text-xs text-slate-500">Momentum {session.momentum > 0 ? '+' : ''}{Math.round(session.momentum)}</div>
                </div>
                <div className="bg-slate-950 rounded p-3 text-sm space-y-1 max-h-48 overflow-y-auto">
                  {session.log.map((l, i) => <div key={i}>{l}</div>)}
                </div>
                {!session.finished ? (
                  <div>
                    <div className="text-sm mb-2">Pilih taktik fase ini:</div>
                    <div className="flex gap-2 flex-wrap">
                      {DIVISIONS[session.division].tactics.map((t: MatchTacticId) => (
                        <button key={t} className="bg-slate-700 hover:bg-cyan-700 rounded px-3 py-2 text-sm font-semibold"
                          onClick={() => {
                            const prng = new Prng(state.prng);
                            const s = advanceMatchPhase(state, session, t, prng);
                            state.prng = prng.state;
                            if (s.phaseIndex >= DIVISIONS[s.division].phases.length) {
                              const res = finalizeMatch(state, s);
                              s.finished = true; s.winnerOrgId = res.winnerOrgId;
                              s.homeScore = res.homeScore; s.awayScore = res.awayScore;
                            }
                            setSession({ ...s });
                          }}>
                          {tacticLabel(t)} <span className="text-xs text-slate-400">×{(state.divisionMeta[session.division].metaModifiers[t] ?? 1).toFixed(2)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <button className="bg-cyan-600 rounded px-4 py-2 font-bold" onClick={() => {
                    const msgs = sessionFixture
                      ? completeUserFixture(state, sessionFixture.leagueId, sessionFixture.fixtureId, session.homeScore, session.awayScore)
                      : [];
                    setSession(null); setSessionFixture(null);
                    refresh(msgs);
                  }}>Selesai — Catat Hasil</button>
                )}
              </div>
            )}
          </section>
        )}

        {tab === 'liga' && (
          <div className="grid md:grid-cols-2 gap-4">
            {Object.values(state.leagues)
              .filter((l) => org.activeDivisions.includes(l.division))
              .sort((a, b) => a.tier - b.tier)
              .map((league) => (
                <section key={league.id} className="bg-slate-900 border border-slate-700 rounded-xl p-4">
                  <h3 className="font-bold">{league.name}</h3>
                  <table className="w-full text-sm mt-2">
                    <thead><tr className="text-slate-500 text-left"><th>#</th><th>Tim</th><th>M</th><th>K</th><th>Poin</th></tr></thead>
                    <tbody>
                      {Object.entries(league.standings)
                        .sort((a, b) => b[1].points - a[1].points || b[1].wins - a[1].wins)
                        .map(([orgId, row], i) => (
                          <tr key={orgId} className={orgId === org.id ? 'text-cyan-300 font-bold' : ''}>
                            <td>{i + 1}</td><td>{state.organizations[orgId]?.name}</td>
                            <td>{row.wins}</td><td>{row.losses}</td><td>{row.points}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  <div className="text-xs text-slate-500 mt-2">
                    {league.fixtures.filter((f) => f.week === state.date.week).map((f) => (
                      <div key={f.id}>Minggu ini: {state.organizations[f.homeOrgId]?.shortCode} vs {state.organizations[f.awayOrgId]?.shortCode}{f.played ? ` (${f.homeScore}-${f.awayScore})` : ''}</div>
                    ))}
                    {league.championOrgId && <div>Juara: {state.organizations[league.championOrgId]?.name}</div>}
                  </div>
                </section>
              ))}
          </div>
        )}

        {tab === 'staff' && (
          <div className="grid md:grid-cols-2 gap-4">
            <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-2">
              <h3 className="font-bold">Staf Kamu</h3>
              {org.staffIds.length === 0 && <p className="text-sm text-slate-400">Belum ada asisten manajer. Rekrut dari bursa — mereka bisa mengerjakan tugas sederhana tiap minggu.</p>}
              {org.staffIds.map((sid) => {
                const s = state.staff[sid];
                if (!s) return null;
                return (
                  <div key={sid} className="bg-slate-800 rounded p-3 text-sm">
                    <b>{s.name}</b> ({s.age} th) • spesialisasi {s.specialty === 'GENERALIST' ? 'Umum' : DIVISIONS[s.specialty].displayName}
                    <div className="text-slate-400">Admin {s.stats.administration} • ManMgmt {s.stats.manManagement} • Taktik {s.stats.tacticalExecution} • gaji {fmt(s.weeklySalary)}/minggu</div>
                    <button className="mt-1 text-red-400 text-xs" onClick={() => refresh([fireStaff(state, sid)])}>Pecat</button>
                  </div>
                );
              })}
              <h3 className="font-bold pt-2">Bursa Staf</h3>
              {Object.values(state.staff).filter((s) => !s.orgId).map((s) => (
                <div key={s.id} className="bg-slate-800 rounded p-3 text-sm flex justify-between gap-2">
                  <span><b>{s.name}</b> • {s.specialty === 'GENERALIST' ? 'Umum' : DIVISIONS[s.specialty].displayName} • Admin {s.stats.administration} ManMgmt {s.stats.manManagement} Taktik {s.stats.tacticalExecution} • {fmt(s.weeklySalary)}/minggu</span>
                  <span className="flex gap-1">
                    {org.activeDivisions.map((d) => (
                      <button key={d} className="bg-cyan-700 rounded px-2 py-1 text-xs font-bold whitespace-nowrap"
                        onClick={() => refresh([hireStaff(state, s.id, d)])}>
                        Rekrut {DIVISIONS[d].displayName}
                      </button>
                    ))}
                  </span>
                </div>
              ))}
            </section>
            <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-3">
              <h3 className="font-bold">Delegasi Tugas</h3>
              {org.activeDivisions.map((d) => (
                <div key={d} className="space-y-1">
                  <div className="text-sm font-semibold text-cyan-300">{DIVISIONS[d].displayName}</div>
                  {(['trainingSchedule', 'scrimBooking', 'mediaResponses', 'minorContracts', 'matchControl'] as const).map((task) => (
                    <label key={task} className="flex justify-between text-sm gap-2">
                      <span>{({ trainingSchedule: 'Jadwal latihan', scrimBooking: 'Booking scrim', mediaResponses: 'Media', minorContracts: 'Kontrak minor', matchControl: 'Kontrol match (auto-manage)' })[task]}</span>
                      <select className="bg-slate-800 rounded px-2 py-1"
                        value={org.delegation[d]?.[task] ?? 'PLAYER'}
                        onChange={(e) => { setDelegation(state, d, task, e.target.value); refresh(); }}>
                        <option value="PLAYER">Saya sendiri</option>
                        {org.staffIds.map((sid) => <option key={sid} value={sid}>{state.staff[sid]?.name}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
              ))}
              {state.weeklyDelegationLogs.length > 0 && (
                <div className="text-sm text-slate-300 space-y-1 pt-2">
                  <div className="font-semibold">Laporan delegasi minggu lalu:</div>
                  {state.weeklyDelegationLogs.map((r, i) => <div key={i}>• {r.summary}</div>)}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'transfer' && (
          <div className="grid md:grid-cols-2 gap-4">
            <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-2">
              <h3 className="font-bold">Pemain Tersedia</h3>
              <div className="max-h-[32rem] overflow-y-auto space-y-1">
                {Object.values(state.players)
                  .filter((p) => !p.isRetired && p.orgId !== org.id && org.activeDivisions.includes(p.division))
                  .sort((a, b) => playerValue(state, b) - playerValue(state, a))
                  .slice(0, 40)
                  .map((p) => (
                    <div key={p.id} className="bg-slate-800 rounded p-2 text-sm flex justify-between gap-2">
                      <span><b>{p.name}</b> ({DIVISIONS[p.division].displayName} {p.role}, {p.age} th)<br />
                        <span className="text-slate-400">{p.orgId ? state.organizations[p.orgId]?.name : 'Free Agent'} • nilai {fmt(playerValue(state, p))} • gaji {fmt(p.weeklySalary)}</span></span>
                      <button className="bg-cyan-700 rounded px-2 py-1 text-xs font-bold h-fit"
                        onClick={() => refresh([p.orgId ? buyPlayer(state, p.id) : signFreeAgent(state, p.id)])}>
                        {p.orgId ? 'Beli' : 'Rekrut'}
                      </button>
                    </div>
                  ))}
              </div>
            </section>
            <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-2">
              <h3 className="font-bold">Pemain Kamu</h3>
              {org.activeDivisions.map((d) => (org.rosters[d] ?? []).map((pid) => {
                const p = state.players[pid];
                if (!p) return null;
                return (
                  <div key={pid} className="bg-slate-800 rounded p-2 text-sm flex justify-between gap-2">
                    <span><b>{p.name}</b> ({DIVISIONS[d].displayName} {p.role}) • nilai {fmt(playerValue(state, p))} • kontrak {p.contractWeeksLeft} minggu</span>
                    <span className="flex gap-1 h-fit">
                      <button className="bg-slate-600 rounded px-2 py-1 text-xs font-bold" onClick={() => refresh([sellPlayer(state, pid)])}>Jual</button>
                      <button className="bg-red-800 rounded px-2 py-1 text-xs font-bold" onClick={() => refresh([releasePlayer(state, pid)])}>Lepas</button>
                    </span>
                  </div>
                );
              }))}
            </section>
          </div>
        )}

        {tab === 'org' && (
          <div className="grid md:grid-cols-2 gap-4">
            <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-2">
              <h3 className="font-bold">Fasilitas</h3>
              {([
                ['gamingHouseLevel', 'Gaming House (pemulihan stamina)'],
                ['analystLabLevel', 'Analyst Lab (akurasi MIA)'],
                ['psychologistLevel', 'Psikolog (anti-tilt)'],
                ['mediaStudioLevel', 'Media Studio (pendapatan)'],
              ] as const).map(([key, label]) => (
                <div key={key} className="flex justify-between text-sm bg-slate-800 rounded p-2">
                  <span>{label} — Lv {org.facilities[key]}/5</span>
                  {org.facilities[key] < 5 && (
                    <button className="bg-cyan-700 rounded px-2 py-1 text-xs font-bold"
                      onClick={() => refresh([upgradeFacility(state, key)])}>
                      Upgrade {fmt(FACILITY_UPGRADE_COST(org.facilities[key]))}
                    </button>
                  )}
                </div>
              ))}
              <h3 className="font-bold pt-2">Sponsor</h3>
              {org.sponsors.map((sp) => (
                <div key={sp.id} className="text-sm bg-slate-800 rounded p-2">{sp.name}: +{fmt(sp.weeklyPayout)}/minggu, sisa {sp.weeksRemaining} minggu</div>
              ))}
              {org.sponsors.length === 0 && <p className="text-sm text-slate-400">Tidak ada sponsor aktif.</p>}
            </section>
            <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-2">
              <h3 className="font-bold">Ekspansi Divisi</h3>
              {DIVS.map((d) => (
                <div key={d} className="flex justify-between text-sm bg-slate-800 rounded p-2">
                  <span>{DIVISIONS[d].displayName} {org.activeDivisions.includes(d) ? '— aktif' : ''}</span>
                  {!org.activeDivisions.includes(d) && (
                    <button className="bg-cyan-700 rounded px-2 py-1 text-xs font-bold"
                      onClick={() => refresh([expandDivision(state, d)])}>
                      Buka {fmt(DIVISION_EXPANSION_COST)}
                    </button>
                  )}
                </div>
              ))}
              <p className="text-xs text-slate-500">Divisi baru mulai dari Tier 3 musim berikutnya. Rekrut roster lewat tab Transfer.</p>
            </section>
          </div>
        )}

        {tab === 'karier' && state.activeMode === 'PLAYER_CAREER' && (
          <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-3 max-w-xl">
            <h3 className="font-bold">Alokasi Energi Mingguan ({state.playerCareer.energySlots} slot)</h3>
            {([
              ['mechanicsTraining', 'Latihan mekanik'],
              ['vodReview', 'Review VOD'],
              ['streaming', 'Streaming (brand + income)'],
              ['rest', 'Istirahat'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex justify-between text-sm">
                <span>{label}</span>
                <input type="number" min={0} max={5} className="bg-slate-800 rounded w-20 px-2 py-1"
                  value={state.playerCareer.allocation[key]}
                  onChange={(e) => {
                    state.playerCareer.allocation[key] = Math.max(0, Math.min(5, Number(e.target.value) || 0));
                    refresh();
                  }} />
              </label>
            ))}
            <div className="text-sm text-slate-300">
              Brand pribadi {Math.round(state.playerCareer.personalBrand)} • income mingguan {fmt(state.playerCareer.weeklyIncome)}
              {state.controlledPlayerId && state.players[state.controlledPlayerId] && (
                <> • Kamu: <b>{state.players[state.controlledPlayerId].name}</b> ({state.players[state.controlledPlayerId].age} th, stamina {Math.round(state.players[state.controlledPlayerId].stamina)})</>
              )}
            </div>
            <button className="bg-amber-700 rounded px-3 py-2 font-bold text-sm"
              onClick={() => { const msg = retireToManager(state); refresh([msg]); setTab('overview'); }}>
              Pensiun &amp; Jadi Manajer
            </button>
          </section>
        )}

        {tab === 'trofi' && (
          <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-2">
            <h3 className="font-bold">Trophy Room</h3>
            <div className="text-sm">Total hadiah sepanjang karier: <b>{fmt(state.history.totalPrizeMoney)}</b></div>
            {state.history.trophies.map((t, i) => <div key={i} className="text-sm">🏆 {t}</div>)}
            {state.history.trophies.length === 0 && <p className="text-sm text-slate-400">Belum ada trofi. Juara playoff untuk yang pertama!</p>}
            <div className="pt-2 space-y-1">
              {state.history.seasons.map((r, i) => (
                <div key={i} className="text-sm bg-slate-800 rounded p-2">
                  Musim {r.season} • {DIVISIONS[r.division].displayName} Tier {r.tier} • Juara: {r.championName} • Kamu: {r.ourPlacement}
                  {r.promoted ? ' • PROMOSI!' : ''}{r.relegated ? ' • DEGRADASI' : ''} • hadiah {fmt(r.prizeMoney)}
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'save' && (
          <section className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-3 max-w-xl">
            <h3 className="font-bold">Save Manager</h3>
            <p className="text-sm text-slate-400">Save otomatis tiap aksi di browser ini ({state.saveMeta.saveName}, diperbarui {new Date(state.saveMeta.updatedAtIso).toLocaleString('id-ID')}).</p>
            <div className="flex gap-2 flex-wrap">
              <button className="bg-slate-700 rounded px-3 py-2 text-sm font-bold" onClick={() => {
                const blob = new Blob([exportJson(state)], { type: 'application/json' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'apex-protocol-save.json';
                a.click();
              }}>Export JSON</button>
              <label className="bg-slate-700 rounded px-3 py-2 text-sm font-bold cursor-pointer">
                Import JSON
                <input type="file" accept=".json" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const s = importJson(await f.text());
                    saveGame(s); setState(s); setNotice(['Save berhasil diimpor.']);
                  } catch (err) { setNotice([`Import gagal: ${(err as Error).message}`]); }
                }} />
              </label>
              <button className="bg-red-800 rounded px-3 py-2 text-sm font-bold" onClick={() => {
                if (confirm('Hapus save dan mulai dari awal?')) { deleteSave(); setState(null); }
              }}>Hapus Save / Game Baru</button>
            </div>
          </section>
        )}
      </main>

      {state.pendingEvent && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-amber-600 rounded-2xl p-5 max-w-lg w-full space-y-3">
            <div className="text-xs text-amber-400 font-bold">{state.pendingEvent.category}</div>
            <h2 className="text-xl font-bold">{state.pendingEvent.title}</h2>
            <p className="text-sm text-slate-200">{state.pendingEvent.resolvedText}</p>
            <div className="space-y-2">
              {state.pendingEvent.choices.map((c) => (
                <button key={c.id} className="w-full text-left bg-slate-800 hover:bg-cyan-800 rounded p-3"
                  onClick={() => refresh([applyEventChoice(state, c.id)])}>
                  <div className="font-semibold text-sm">{c.label}</div>
                  {c.description && <div className="text-xs text-slate-400">{c.description}</div>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showSummary && state.lastSeasonSummary && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-cyan-600 rounded-2xl p-5 max-w-lg w-full space-y-3 max-h-[85vh] overflow-y-auto">
            <h2 className="text-xl font-bold">Ringkasan Akhir Musim {state.lastSeasonSummary.season}</h2>
            {state.lastSeasonSummary.records.map((r, i) => (
              <div key={i} className="text-sm bg-slate-800 rounded p-2">
                {DIVISIONS[r.division].displayName} Tier {r.tier} — Juara: <b>{r.championName}</b>, kamu {r.ourPlacement}
                {r.promoted ? ' • PROMOSI!' : ''}{r.relegated ? ' • degradasi' : ''} • hadiah {fmt(r.prizeMoney)}
              </div>
            ))}
            {state.lastSeasonSummary.patchNotes.length > 0 && (
              <div className="text-sm"><div className="font-semibold">Patch Notes MIA:</div>
                {state.lastSeasonSummary.patchNotes.map((n, i) => <div key={i} className="text-slate-300">• {n}</div>)}
              </div>
            )}
            {state.lastSeasonSummary.retiredNames.length > 0 && (
              <div className="text-sm text-slate-300">Pensiun: {state.lastSeasonSummary.retiredNames.join(', ')}</div>
            )}
            {state.lastSeasonSummary.rookieNames.length > 0 && (
              <div className="text-sm text-slate-300">Rookie baru di bursa: {state.lastSeasonSummary.rookieNames.join(', ')}</div>
            )}
            <button className="w-full bg-cyan-600 rounded p-2 font-bold" onClick={() => setShowSummary(false)}>Mulai Musim Baru</button>
          </div>
        </div>
      )}
    </div>
  );
}
