import React, { useEffect, useRef, useState } from 'react';
import { MatchLiveModifiers, MatchOutcomeSummary, MatchSessionState } from '../core/matchEngine';
import { SandboxEditPayload } from '../core/gachaDlcEngine';
import { FacilityKey, getPlayerAverageStat, ManualTrainingFocus } from '../core/orgOperations';
import { WeeklyTickResult } from '../core/timeEngine';
import { autoCompleteDraft, getDefaultPoolForDivision, MatchDraftState } from '../data/heroPools';
import { DIVISION_REGISTRY } from '../divisions';
import { DivisionId, GameMode, OrgId, PlayerId, StaffId } from '../types/core';
import { DlcPackId, GachaAndDlcState, GachaBannerId, GachaPullResultItem, StadiumThemeId } from '../types/gachaDlc';
import { MatchTacticId, PlayerEntity } from '../types/division';
import { PlayerWeeklyActionType, RetireToManagerOptions } from '../types/playerCareer';
import { DivisionDelegationConfig } from '../types/staff';
import { WorldState } from '../types/worldState';
import { simBridge } from '../worker/workerBridge';
import { GachaDlcPlazaView } from './components/GachaDlcPlazaView';
import { InboxOverviewView } from './components/InboxOverviewView';
import { LeagueStandingsView } from './components/LeagueStandingsView';
import { MarketAndOpsView } from './components/MarketAndOpsView';
import { MatchCenterView } from './components/MatchCenterView';
import { MiaLivePanel } from './components/MiaLivePanel';
import { MiaMemoryProfileView } from './components/MiaMemoryProfileView';
import { OnlineLeaderboardView } from './components/OnlineLeaderboardView';
import { PlayerCareerHub } from './components/PlayerCareerHub';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { PwaInstallButton } from './components/PwaInstallButton';
import { RandomEventModal } from './components/RandomEventModal';
import { SaveManagerModal } from './components/SaveManagerModal';
import { SeasonSummaryModal } from './components/SeasonSummaryModal';
import { SquadView } from './components/SquadView';
import { StadiumCampusHub } from './components/StadiumCampusHub';
import { StaffDelegationView } from './components/StaffDelegationView';
import { TeamCrest } from './components/TeamCrest';
import { TrophyCeremonyData, TrophyCeremonyModal } from './components/TrophyCeremonyModal';

type ActiveTab = 'CAMPUS' | 'OVERVIEW' | 'SQUAD' | 'LEAGUE' | 'STAFF' | 'MARKET' | 'MATCH' | 'MIA_PROFILE' | 'GACHA_DLC' | 'LEADERBOARD';

export const CommandCenterApp: React.FC = () => {
  const [world, setWorld] = useState<WorldState | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('CAMPUS');
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerEntity | null>(null);
  const [matchSession, setMatchSession] = useState<MatchSessionState | null>(null);
  const [matchOutcome, setMatchOutcome] = useState<MatchOutcomeSummary | null>(null);
  const [seasonSummary, setSeasonSummary] = useState<{
    season: number;
    tick: WeeklyTickResult;
  } | null>(null);
  const [showSaveManager, setShowSaveManager] = useState(false);
  const [activeCeremony, setActiveCeremony] = useState<TrophyCeremonyData | null>(null);
  const [lastPullResults, setLastPullResults] = useState<GachaPullResultItem[] | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmNewCareer, setConfirmNewCareer] = useState(false);
  const [confirmUnemployedNew, setConfirmUnemployedNew] = useState(false);
  const userActedRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [mode, setMode] = useState<GameMode>('MANAGER_CAREER');
  const [division, setDivision] = useState<DivisionId>('moba');
  const [orgName, setOrgName] = useState('Apex Vanguard');
  const [orgCode, setOrgCode] = useState('APX');
  const [playerName, setPlayerName] = useState('Raka "Apex"');
  const [scenarioId, setScenarioId] = useState<'STANDARD' | 'DEBT_RESCUE' | 'WONDERKID_DYNASTY'>('STANDARD');
  const [accountDlc, setAccountDlc] = useState<GachaAndDlcState | null>(null);

  useEffect(() => {
    if (world) return;
    let mounted = true;
    simBridge
      .getAccountDlc()
      .then((dlc) => {
        if (mounted) setAccountDlc(dlc);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [world]);

  useEffect(() => {
    let mounted = true;
    let skipAutoload = false;
    try {
      if (window.sessionStorage.getItem('apex_skip_autoload') === '1') {
        skipAutoload = true;
      }
    } catch {
      // ignore
    }

    if (skipAutoload) {
      setToastMsg('Mode Aman aktif: auto-load dilewati. Silakan pilih save lain atau mulai karier baru.');
      return () => {
        mounted = false;
      };
    }

    (async () => {
      try {
        const active = await simBridge.getState();
        if (!mounted || userActedRef.current) return;
        if (active) {
          setWorld(active);
          return;
        }
        const saves = await simBridge.listSaves();
        if (!mounted || userActedRef.current) return;
        if (saves.length > 0) {
          const latest = await simBridge.loadSave(saves[0].saveId);
          if (mounted && !userActedRef.current && latest) setWorld(latest);
        }
      } catch (err) {
        if (mounted && !userActedRef.current) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal menghubungi Simulation Worker.'
          );
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const runAction = async (fn: () => Promise<void>) => {
    userActedRef.current = true;
    setBusy(true);
    setErrorMsg(null);
    setToastMsg(null);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan simulasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleNewGame = () =>
    runAction(async () => {
      const next = await simBridge.newGame({
        saveName: mode === 'MANAGER_CAREER' ? `${orgName} Dynasty` : `${playerName} Career`,
        mode,
        startingDivision: division,
        customOrgName: orgName,
        customOrgCode: orgCode,
        customPlayerName: playerName,
        scenarioId: mode === 'MANAGER_CAREER' ? scenarioId : 'STANDARD',
      });
      try { window.sessionStorage.removeItem('apex_skip_autoload'); } catch { /* ignore */ }
      setWorld(next);
      setActiveTab('CAMPUS');
    });

  const handleContinueWeek = () =>
    runAction(async () => {
      const { state, tick } = await simBridge.advanceWeek();
      setWorld(state);

      if (tick.boardEvaluation.summaryMessage) {
        setToastMsg(tick.boardEvaluation.summaryMessage);
      }

      const hasOffSeasonReport =
        tick.seasonalPatches.length > 0 ||
        tick.seasonPrizes.length > 0 ||
        tick.tierMovements.length > 0;

      if (hasOffSeasonReport) {
        setSeasonSummary({ season: state.date.season, tick });
        const userChampPrize = tick.seasonPrizes.find(
          (p) => p.orgId === state.controlledOrgId && p.placement === 'CHAMPION'
        );
        if (userChampPrize) {
          const champOrg = state.organizations[userChampPrize.orgId];
          const lg = state.leagues[userChampPrize.leagueId];
          const mvp = (champOrg?.rosters[userChampPrize.division] ?? [])
            .map((id) => state.players[id])
            .filter((p): p is PlayerEntity => Boolean(p) && !p.isRetired)
            .sort((a, b) => getPlayerAverageStat(b) - getPlayerAverageStat(a))[0] ?? null;

          setActiveCeremony({
            season: state.date.season,
            division: userChampPrize.division,
            tier: userChampPrize.tier,
            leagueName: lg?.name ?? `${DIVISION_REGISTRY[userChampPrize.division].displayName} Circuit`,
            orgId: userChampPrize.orgId,
            orgName: champOrg?.name ?? 'Your Team',
            orgShortCode: champOrg?.shortCode ?? 'APX',
            prizeMoney: userChampPrize.prizeMoney,
            mvpPlayer: mvp,
          });
        }
      }
    });

  const handleResolveEvent = (choiceId: string) =>
    runAction(async () => setWorld(await simBridge.resolveEvent(choiceId)));

  const handleHireStaff = (staffId: StaffId, assignDiv: DivisionId | null) =>
    runAction(async () => setWorld(await simBridge.hireStaff(staffId, assignDiv)));

  const handleFireStaff = (staffId: StaffId) =>
    runAction(async () => {
      setWorld(await simBridge.fireStaff(staffId));
      setToastMsg('Staf telah dilepas dan tugas delegasi dikembalikan ke manual.');
    });

  const handleAbandonMatch = () =>
    runAction(async () => {
      await simBridge.abandonMatch();
      setMatchSession(null);
      setMatchOutcome(null);
    });

  const handleUpdateDelegation = (divId: DivisionId, patch: Partial<DivisionDelegationConfig>) =>
    runAction(async () => setWorld(await simBridge.updateDelegation(divId, patch)));

  const handleSignPlayer = (playerId: PlayerId) =>
    runAction(async () => setWorld(await simBridge.signPlayer(playerId)));

  const handleReleasePlayer = (playerId: PlayerId) =>
    runAction(async () => setWorld(await simBridge.releasePlayer(playerId)));

  const handleRenewContract = (playerId: PlayerId) =>
    runAction(async () => {
      setWorld(await simBridge.renewContract(playerId));
      setToastMsg('Kontrak pemain berhasil diperpanjang (+28 minggu).');
    });

  const handleSignSponsor = (templateId: string) =>
    runAction(async () => {
      setWorld(await simBridge.signSponsor(templateId));
      setToastMsg('Kontrak sponsor baru aktif.');
    });

  const handleExpandDivision = (divId: DivisionId) =>
    runAction(async () => setWorld(await simBridge.expandDivision(divId)));

  const handleUpgradeFacility = (facility: FacilityKey) =>
    runAction(async () => setWorld(await simBridge.upgradeFacility(facility)));

  const handleManualTraining = (divId: DivisionId, focus: ManualTrainingFocus) =>
    runAction(async () => {
      const { state, summary } = await simBridge.runManualTraining(divId, focus);
      setWorld(state);
      setToastMsg(summary);
    });

  const handlePlayerAction = (action: PlayerWeeklyActionType) =>
    runAction(async () => {
      const { state, summary } = await simBridge.performPlayerAction(action);
      setWorld(state);
      setToastMsg(summary);
    });

  const handlePlayerTransfer = (targetOrgId: OrgId) =>
    runAction(async () => {
      setWorld(await simBridge.playerTransferOrg(targetOrgId));
      setToastMsg('Transfer berhasil! Selamat bergabung dengan organisasi baru.');
    });

  const handleRetireToManager = (options: RetireToManagerOptions) =>
    runAction(async () => {
      setWorld(await simBridge.retireToManager(options));
      setActiveTab('CAMPUS');
      setToastMsg('Selamat datang di Manager Career! Dunia dan memori MIA tetap berlanjut.');
    });

  const handleStartMatch = (
    divId: DivisionId,
    awayId: OrgId,
    tactic: MatchTacticId,
    draft?: MatchDraftState
  ) =>
    runAction(async () => {
      setMatchOutcome(null);
      let resolvedDraft = draft;
      if (!resolvedDraft && world && world.controlledOrgId) {
        const homeOrgObj = world.organizations[world.controlledOrgId];
        const awayOrgObj = world.organizations[awayId];
        const hRoster = (homeOrgObj?.rosters[divId] ?? [])
          .map((id) => world.players[id])
          .filter((p) => Boolean(p) && !p.isRetired);
        const aRoster = (awayOrgObj?.rosters[divId] ?? [])
          .map((id) => world.players[id])
          .filter((p) => Boolean(p) && !p.isRetired);
        resolvedDraft = autoCompleteDraft({
          poolId: getDefaultPoolForDivision(divId),
          homeRoster: hRoster,
          awayRoster: aRoster,
        });
      }
      setMatchSession(await simBridge.startMatch(divId, awayId, tactic, resolvedDraft));
    });

  const handleAdvanceMatchPhase = (
    overrideTactic?: MatchTacticId,
    liveModifiers?: MatchLiveModifiers
  ) =>
    runAction(async () => {
      const res = await simBridge.advanceMatchPhase(overrideTactic, liveModifiers);
      setMatchSession({ ...res.session });
      setMatchOutcome(res.outcome);
      setWorld(res.state);
    });

  const handleGachaPull = (banner: GachaBannerId, count: 1 | 10) =>
    runAction(async () => {
      const res = await simBridge.pullGacha(banner, count);
      setWorld(res.state);
      setLastPullResults(res.results);
    });

  const handleToggleEquipTrainer = (trainerId: string) =>
    runAction(async () => {
      setWorld(await simBridge.toggleEquipTrainer(trainerId));
    });

  const handleUnlockDlc = (packId: DlcPackId) =>
    runAction(async () => {
      const res = await simBridge.unlockDlcPack(packId);
      setWorld(res.state);
      setToastMsg(res.message);
    });

  const handleSetStadiumTheme = (themeId: StadiumThemeId) =>
    runAction(async () => {
      setWorld(await simBridge.setStadiumTheme(themeId));
      setToastMsg(`Tema Stadium diubah ke ${themeId.replace('_', ' ')}!`);
    });

  const handleSandboxEdit = (payload: SandboxEditPayload) =>
    runAction(async () => {
      const res = await simBridge.sandboxEdit(payload);
      setWorld(res.state);
      setToastMsg(res.message);
    });

  const handleAcceptJobOffer = (offerId: string) =>
    runAction(async () => {
      const res = await simBridge.acceptJobOffer(offerId);
      if (res.accepted) setWorld(res.state);
    });

  // ==================== 1. START / NEW GAME SCREEN ====================
  if (!world) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-slate-100">
        <div className="bs-panel-gold bs-speedlines animate-pop-bounce w-full max-w-lg rounded-3xl p-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="flex items-center gap-3.5">
              <TeamCrest orgId="org_user" shortCode={orgCode || 'APX'} size={58} />
              <div>
                <span className="-skew-x-6 inline-block rounded bg-gradient-to-r from-yellow-300 to-amber-500 px-2.5 py-0.5 font-mono text-[10px] font-black text-slate-950 uppercase shadow">
                  ESPORTS SUPERSTARS · v8.2
                </span>
                <h1 className="mt-1 bg-gradient-to-b from-white via-yellow-100 to-amber-300 bg-clip-text text-3xl font-black italic tracking-tight text-transparent drop-shadow">
                  APEX PROTOCOL
                </h1>
                <p className="text-xs font-semibold text-sky-200">
                  Anime Arcade Sim · Ban & Pick Draft · Trainer MIA
                </p>
              </div>
            </div>
            <PwaInstallButton />
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-rose-500/50 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
          {toastMsg && (
            <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-950/40 px-3.5 py-2 text-xs text-amber-200">
              {toastMsg}
            </div>
          )}
          <div className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-400">
                Pilih Mode Karier
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['MANAGER_CAREER', 'PLAYER_CAREER'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`rounded-xl border p-3 text-left transition ${
                      mode === m
                        ? 'border-cyan-400 bg-cyan-500/15 text-white'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-black">
                      {m === 'MANAGER_CAREER' ? 'Manager Career' : 'Player Career'}
                    </div>
                    <div className="mt-0.5 text-[10px] opacity-75">
                      {m === 'MANAGER_CAREER'
                        ? 'Bangun dinasti multi-divisi & taktik live'
                        : 'Naik dari rookie hingga pensiun jadi bos'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">
                Divisi Awal
              </label>
              <select
                value={division}
                onChange={(e) => setDivision(e.target.value as DivisionId)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
              >
                <option value="moba">MOBA 5v5</option>
                <option value="fps">Tactical FPS 5v5</option>
                <option value="battle_royale">Battle Royale Squad</option>
              </select>
            </div>

            {mode === 'MANAGER_CAREER' && (() => {
              const debtUnlocked = accountDlc?.unlockedDlcIds.includes('dlc_scenario_bankrupt') ?? false;
              const rookieUnlocked = accountDlc?.unlockedDlcIds.includes('dlc_scenario_rookie') ?? false;
              return (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-400">
                    Skenario / Challenge Pack (Buka di DLC Store pakai 💎 Gems)
                  </label>
                  <select
                    value={
                      (scenarioId === 'DEBT_RESCUE' && !debtUnlocked) ||
                      (scenarioId === 'WONDERKID_DYNASTY' && !rookieUnlocked)
                        ? 'STANDARD'
                        : scenarioId
                    }
                    onChange={(e) =>
                      setScenarioId(e.target.value as 'STANDARD' | 'DEBT_RESCUE' | 'WONDERKID_DYNASTY')
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
                  >
                    <option value="STANDARD">Standard Career (Tier 3 · $35,000)</option>
                    <option value="DEBT_RESCUE" disabled={!debtUnlocked}>
                      {debtUnlocked ? '✓ ' : '🔒 '}DLC Scenario: Debt Rescue (Tier 2 · -$38,000 Hardcore)
                    </option>
                    <option value="WONDERKID_DYNASTY" disabled={!rookieUnlocked}>
                      {rookieUnlocked ? '✓ ' : '🔒 '}DLC Scenario: Wonderkid Dynasty (Tier 2 · All-17yo)
                    </option>
                  </select>
                </div>
              );
            })()}

            {mode === 'MANAGER_CAREER' ? (
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-400">
                    Nama Organisasi
                  </label>
                  <input
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-400">
                    Tag (Crest)
                  </label>
                  <input
                    value={orgCode}
                    maxLength={4}
                    onChange={(e) => setOrgCode(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 font-mono text-sm font-bold text-cyan-300 uppercase"
                  />
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-400">
                    Nama Atlet (atau kosongkan untuk acak otomatis)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const f = ['Raka','Kenji','Dimas','Sora','Bima','Liam','Yuki','Zaki','Niko','Hana'];
                      const t = ['Vex','Kuro','Zen','Frost','Blitz','Reign','Nyx','Volt','Kaze','Nova'];
                      setPlayerName(`${f[Math.floor(Math.random()*f.length)]} "${t[Math.floor(Math.random()*t.length)]}"`);
                    }}
                    className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300"
                  >
                    🎲 Acak Nama
                  </button>
                </div>
                <input
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Biarkan kosong untuk nama acak..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
                />
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleNewGame}
              className="bs-btn-gold w-full rounded-2xl py-3.5 text-base font-black italic tracking-wide uppercase disabled:opacity-50"
            >
              ⚡ PLAY BALL — START CAREER ▶
            </button>

            <button
              type="button"
              onClick={() => setShowSaveManager(true)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 text-xs font-semibold text-slate-300 hover:border-cyan-400 hover:text-white"
            >
              Muat Save Slot / Import Backup JSON
            </button>
          </div>
        </div>

        {showSaveManager && (
          <SaveManagerModal
            activeSaveId={null}
            onLoaded={(loaded) => {
              try { window.sessionStorage.removeItem('apex_skip_autoload'); } catch { /* ignore */ }
              setWorld(loaded);
              setActiveTab('CAMPUS');
            }}
            onActiveDeleted={() => setWorld(null)}
            onClose={() => setShowSaveManager(false)}
          />
        )}
      </div>
    );
  }

  // ==================== 2. UNEMPLOYED JOB MARKET SCREEN ====================
  if (world.board.isUnemployed) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-slate-100">
        <div className="w-full max-w-2xl rounded-2xl border border-rose-500/40 bg-slate-900 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-black text-rose-400">Kontrak Diputus oleh CEO</h1>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowSaveManager(true)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-cyan-400"
              >
                Save / Load
              </button>
              {confirmUnemployedNew ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      userActedRef.current = true;
                      setConfirmUnemployedNew(false);
                      try { window.sessionStorage.setItem('apex_skip_autoload', '1'); } catch { /* ignore */ }
                      simBridge.abandonMatch().catch(() => {});
                      setMatchSession(null);
                      setMatchOutcome(null);
                      setWorld(null);
                    }}
                    className="rounded-lg bg-amber-400 px-2.5 py-1.5 text-xs font-black text-slate-950"
                  >
                    Ya, Menu Awal
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUnemployedNew(false)}
                    className="rounded-lg bg-slate-800 px-2 py-1.5 text-xs text-slate-300"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmUnemployedNew(true)}
                  className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  Karier Baru
                </button>
              )}
            </div>
          </div>
          {errorMsg && (
            <div className="mt-3 rounded-lg border border-rose-500/50 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
          <p className="mt-1 text-sm text-slate-300">
            Reputasi Manajer: {world.board.managerReputation}/100 · Pilih tawaran organisasi baru
            untuk melanjutkan karier endless.
          </p>
          <div className="mt-5 grid gap-3">
            {world.board.availableJobOffers.map((offer) => (
              <div
                key={offer.offerId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 p-4"
              >
                <div className="flex items-center gap-3">
                  <TeamCrest
                    orgId={offer.orgId}
                    shortCode={world.organizations[offer.orgId]?.shortCode ?? 'ORG'}
                    size={44}
                  />
                  <div>
                    <h3 className="font-bold text-white">
                      {offer.orgName} (Tier {offer.tier})
                    </h3>
                    <p className="text-xs text-slate-400">{offer.reason}</p>
                    <p className="mt-1 text-xs text-emerald-400">
                      Kas Awal: ${offer.startingBudget.toLocaleString('en-US')} · Target WR:{' '}
                      {Math.round(offer.expectedWinRate * 100)}%
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleAcceptJobOffer(offer.offerId)}
                  className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                >
                  Terima Kontrak
                </button>
              </div>
            ))}
          </div>
        </div>
        {showSaveManager && (
          <SaveManagerModal
            activeSaveId={world.saveMeta.saveId}
            onLoaded={(loaded) => {
              try { window.sessionStorage.removeItem('apex_skip_autoload'); } catch { /* ignore */ }
              setWorld(loaded);
              setActiveTab('CAMPUS');
            }}
            onActiveDeleted={() => setWorld(null)}
            onClose={() => setShowSaveManager(false)}
          />
        )}
      </div>
    );
  }

  // ==================== 3. FM27 MAIN SIDEBAR SHELL ====================
  const org = world.controlledOrgId ? world.organizations[world.controlledOrgId] : null;
  const isManager = world.activeMode === 'MANAGER_CAREER';

  const navItems: { id: ActiveTab; icon: string; label: string; badge?: string }[] = isManager
    ? [
        { id: 'CAMPUS', icon: '🏟️', label: 'Stadium Hub' },
        { id: 'OVERVIEW', icon: '🏠', label: 'Gaming House (GH)' },
        { id: 'SQUAD', icon: '⭐', label: 'Superstar Dorms' },
        { id: 'MATCH', icon: '⚡', label: 'Main Arena', badge: matchSession ? 'LIVE' : undefined },
        { id: 'LEAGUE', icon: '🏆', label: 'League Colosseum' },
        { id: 'MARKET', icon: '🏢', label: 'Transfer & Sponsor' },
        { id: 'STAFF', icon: '⚙', label: 'Coach HQ & Staff' },
        { id: 'LEADERBOARD', icon: '🌐', label: 'Global Leaderboard' },
        { id: 'GACHA_DLC', icon: '🎰', label: 'Gacha & DLC Plaza' },
        { id: 'MIA_PROFILE', icon: '🔬', label: 'MIA & Trophy Hall' },
      ]
    : [
        { id: 'CAMPUS', icon: '🏟️', label: 'Stadium Hub' },
        { id: 'OVERVIEW', icon: '🏠', label: 'GH & My Player' },
        { id: 'MATCH', icon: '⚡', label: 'Main Arena', badge: matchSession ? 'LIVE' : undefined },
        { id: 'LEAGUE', icon: '🏆', label: 'League Colosseum' },
        { id: 'LEADERBOARD', icon: '🌐', label: 'Global Leaderboard' },
        { id: 'GACHA_DLC', icon: '🎰', label: 'Gacha & DLC Plaza' },
        { id: 'MIA_PROFILE', icon: '🔬', label: 'MIA & Trophy Hall' },
      ];

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* FM27 Left Sidebar */}
      <aside className="flex shrink-0 flex-col border-b-2 border-blue-500/40 bg-gradient-to-b from-[#132a63] via-[#0c1d4a] to-[#081333] shadow-xl lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:border-r-2 lg:border-b-0">
        {/* Club Brand Block */}
        <div className="flex items-center gap-3 border-b border-slate-800/90 p-4">
          <TeamCrest orgId={org?.id} shortCode={org?.shortCode ?? 'APX'} size={46} />
          <div className="min-w-0">
            <div className="truncate text-sm font-black text-white">
              {org?.name ?? 'Solo Career'}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono font-bold text-cyan-300">
                {org?.tier === 4 ? 'LEGACY' : `TIER ${org?.tier ?? 3}`}
              </span>
              <span className="text-slate-400">
                {isManager ? 'Manager' : 'Pro Player'}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex gap-1 overflow-x-auto p-2.5 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                  active
                    ? 'bs-btn-gold -skew-x-3'
                    : 'border border-transparent text-blue-200 hover:bg-blue-900/60 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-sm opacity-90">{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                {item.badge && (
                  <span className="animate-pulse rounded bg-rose-500 px-1.5 py-0.5 font-mono text-[9px] font-black text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Bottom Status */}
        <div className="hidden border-t border-slate-800/90 p-3.5 text-[11px] lg:block">
          <div className="flex items-center justify-between text-slate-400">
            <span>Manager Rep</span>
            <span className="font-mono font-bold text-white">{world.board.managerReputation}/100</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-slate-400">
            <span>Save Slot</span>
            <span className="max-w-[120px] truncate font-mono text-[10px] text-cyan-400">
              {world.saveMeta.saveName}
            </span>
          </div>
        </div>
      </aside>

      {/* Right Main Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* FM27 Top Broadcast Header */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b-2 border-blue-500/45 bg-gradient-to-r from-[#132a63]/95 via-[#18347a]/95 to-[#132a63]/95 px-5 py-3 shadow-lg backdrop-blur">
          <div className="flex flex-wrap items-center gap-4">
            <div className="-skew-x-6 rounded-xl border-2 border-yellow-400/70 bg-slate-950/90 px-3.5 py-1.5 shadow">
              <div className="font-mono text-xs font-black text-white">
                SEASON {world.date.season} · WEEK {world.date.week}
              </div>
              <div className="text-[10px] font-black tracking-wider text-yellow-300 uppercase">
                {world.date.phase.replace('_', ' ')}
              </div>
            </div>

            {org && isManager && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-slate-950/85 px-3 py-1">
                  <span>💰</span>
                  <span
                    className={`font-mono font-black ${
                      org.budget < 0 ? 'text-rose-400' : 'text-emerald-300'
                    }`}
                  >
                    ${org.budget.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 rounded-full border border-pink-400/50 bg-slate-950/85 px-3 py-1">
                  <span className="text-pink-400">♥</span>
                  <span
                    className={`font-mono font-black ${
                      world.board.ceoTrust <= 35 ? 'text-rose-400' : 'text-yellow-300'
                    }`}
                  >
                    {world.board.ceoTrust}%
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('GACHA_DLC')}
              title="Buka Gacha & DLC Plaza"
              className="flex items-center gap-1.5 rounded-full border border-sky-400/60 bg-slate-950/85 px-3 py-1 text-xs hover:border-yellow-300"
            >
              <span>💎</span>
              <span className="font-mono font-black text-sky-300">
                {(world.gachaDlc?.apexGems ?? 0).toLocaleString('en-US')}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== 'CAMPUS' && (
              <button
                type="button"
                onClick={() => setActiveTab('CAMPUS')}
                className="bs-btn-cyan -skew-x-6 rounded-xl px-3 py-1.5 text-xs font-black uppercase"
              >
                🏟️ Stadium
              </button>
            )}
            <PwaInstallButton />
            {confirmNewCareer ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    userActedRef.current = true;
                    setConfirmNewCareer(false);
                    try { window.sessionStorage.setItem('apex_skip_autoload', '1'); } catch { /* ignore */ }
                    simBridge.abandonMatch().catch(() => {});
                    setMatchSession(null);
                    setMatchOutcome(null);
                    setWorld(null);
                  }}
                  className="rounded-lg bg-amber-400 px-2.5 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300"
                >
                  Ya, Menu Awal
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmNewCareer(false)}
                  className="rounded-lg bg-slate-800 px-2 py-1.5 text-xs text-slate-300"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmNewCareer(true)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-400 hover:border-slate-500 hover:text-white"
              >
                New Career
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSaveManager(true)}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:border-cyan-400 hover:text-white"
            >
              Save / Load
            </button>
            <button
              type="button"
              disabled={busy || Boolean(world.pendingEvent)}
              onClick={handleContinueWeek}
              className="bs-btn-gold -skew-x-6 rounded-xl px-5 py-2 text-xs font-black tracking-wide uppercase disabled:opacity-50"
            >
              {world.pendingEvent ? 'Jawab Event Dulu' : 'NEXT WEEK ▶'}
            </button>
          </div>
        </header>

        {/* Alerts Strip */}
        <div className="px-5 pt-4">
          {errorMsg && (
            <div className="mb-3 rounded-xl border border-rose-500/50 bg-rose-950/50 px-4 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
          {toastMsg && (
            <div className="mb-3 rounded-xl border border-cyan-500/40 bg-cyan-950/40 px-4 py-2.5 text-xs text-cyan-200">
              {toastMsg}
            </div>
          )}
          {isManager && world.board.activeUltimatum && (
            <div className="mb-3 rounded-xl border border-rose-500 bg-rose-950/75 px-4 py-3 text-xs text-rose-100">
              <strong>ULTIMATUM CEO AKTIF:</strong> {world.board.activeUltimatum.reason} Target:{' '}
              {world.board.activeUltimatum.winsAchieved}/{world.board.activeUltimatum.winsRequired}{' '}
              menang (sisa {world.board.activeUltimatum.matchesRemaining} laga).
            </div>
          )}
        </div>

        {/* Main Workspace Grid */}
        <main className="grid flex-1 gap-5 p-5 xl:grid-cols-12">
          <div className="xl:col-span-9">
            {activeTab === 'CAMPUS' && org && (
              <StadiumCampusHub
                state={world}
                org={org}
                busy={busy}
                onNavigate={(tab) => setActiveTab(tab)}
                onPlayFixture={(divId, opponentId) => {
                  setActiveTab('MATCH');
                  handleStartMatch(divId, opponentId, DIVISION_REGISTRY[divId].tactics[0]);
                }}
              />
            )}

            {activeTab === 'OVERVIEW' && !isManager && (
              <PlayerCareerHub
                state={world}
                busy={busy}
                onPerformAction={handlePlayerAction}
                onTransferOrg={handlePlayerTransfer}
                onRetireToManager={handleRetireToManager}
                onSelectPlayer={setSelectedPlayer}
              />
            )}

            {activeTab === 'OVERVIEW' && isManager && org && (
              <InboxOverviewView
                state={world}
                org={org}
                busy={busy}
                onManualTraining={handleManualTraining}
                onPlayFixture={(divId, opponentId) => {
                  setActiveTab('MATCH');
                  handleStartMatch(divId, opponentId, DIVISION_REGISTRY[divId].tactics[0]);
                }}
                onSelectPlayer={setSelectedPlayer}
              />
            )}

            {activeTab === 'SQUAD' && isManager && org && (
              <SquadView state={world} org={org} onSelectPlayer={setSelectedPlayer} />
            )}

            {activeTab === 'LEAGUE' && (
              <LeagueStandingsView
                state={world}
                onPlayFixture={(divId, opponentId) => {
                  setActiveTab('MATCH');
                  handleStartMatch(divId, opponentId, DIVISION_REGISTRY[divId].tactics[0]);
                }}
              />
            )}

            {activeTab === 'STAFF' && isManager && org && (
              <StaffDelegationView
                state={world}
                org={org}
                busy={busy}
                onHireStaff={handleHireStaff}
                onFireStaff={handleFireStaff}
                onUpdateDelegation={handleUpdateDelegation}
              />
            )}

            {activeTab === 'MARKET' && isManager && org && (
              <MarketAndOpsView
                state={world}
                org={org}
                busy={busy}
                onSignPlayer={handleSignPlayer}
                onReleasePlayer={handleReleasePlayer}
                onRenewContract={handleRenewContract}
                onSignSponsor={handleSignSponsor}
                onExpandDivision={handleExpandDivision}
                onUpgradeFacility={handleUpgradeFacility}
              />
            )}

            {org && (activeTab === 'MATCH' || Boolean(matchSession)) && (
              <div className={activeTab === 'MATCH' ? '' : 'hidden'}>
                <MatchCenterView
                  state={world}
                  org={org}
                  session={matchSession}
                  outcome={matchOutcome}
                  busy={busy}
                  isVisible={activeTab === 'MATCH'}
                  onStartMatch={handleStartMatch}
                  onAdvancePhase={handleAdvanceMatchPhase}
                  onResetMatch={handleAbandonMatch}
                />
              </div>
            )}

            {activeTab === 'LEADERBOARD' && <OnlineLeaderboardView state={world} />}

            {activeTab === 'GACHA_DLC' && (
              <GachaDlcPlazaView
                state={world}
                busy={busy}
                lastPullResults={lastPullResults}
                onClearPullResults={() => setLastPullResults(null)}
                onPullGacha={handleGachaPull}
                onToggleEquipTrainer={handleToggleEquipTrainer}
                onUnlockDlc={handleUnlockDlc}
                onSetStadiumTheme={handleSetStadiumTheme}
                onSandboxEdit={handleSandboxEdit}
                onPreviewCeremony={() => {
                  const targetOrg = org ?? Object.values(world.organizations)[0];
                  const div = targetOrg?.activeDivisions[0] ?? 'moba';
                  const mvp = (targetOrg?.rosters[div] ?? [])
                    .map((id) => world.players[id])
                    .filter((p): p is PlayerEntity => Boolean(p) && !p.isRetired)
                    .sort((a, b) => getPlayerAverageStat(b) - getPlayerAverageStat(a))[0] ?? null;
                  setActiveCeremony({
                    season: world.date.season,
                    division: div,
                    tier: targetOrg?.tier ?? 1,
                    leagueName: `${DIVISION_REGISTRY[div].displayName} Showcase Ceremony`,
                    orgId: targetOrg?.id ?? 'org_user',
                    orgName: targetOrg?.name ?? 'Apex Vanguard',
                    orgShortCode: targetOrg?.shortCode ?? 'APX',
                    prizeMoney: 100000,
                    mvpPlayer: mvp,
                  });
                }}
              />
            )}

            {activeTab === 'MIA_PROFILE' && (
              <MiaMemoryProfileView
                state={world}
                onReplayTrophy={(trp) => {
                  const tOrg = world.organizations[trp.orgId];
                  const mvp = (tOrg?.rosters[trp.division] ?? [])
                    .map((id) => world.players[id])
                    .filter((p): p is PlayerEntity => Boolean(p) && !p.isRetired)
                    .sort((a, b) => getPlayerAverageStat(b) - getPlayerAverageStat(a))[0] ?? null;
                  setActiveCeremony({
                    season: trp.season,
                    division: trp.division,
                    tier: trp.tier,
                    leagueName: trp.leagueName,
                    orgId: trp.orgId,
                    orgName: trp.orgName,
                    orgShortCode: tOrg?.shortCode ?? 'APX',
                    prizeMoney: trp.prizeMoney,
                    mvpPlayer: mvp,
                  });
                }}
              />
            )}
          </div>

          <div className="xl:col-span-3">
            <MiaLivePanel
              briefing={world.mia.currentBriefing}
              tensionScore={world.mia.tensionScore}
              fairDifficultyLabel={world.mia.fairDifficulty?.tierLabel ?? 'BALANCED'}
              delegationLogs={world.weeklyDelegationLogs}
              onNavigate={(tab) => setActiveTab(!isManager && (tab === 'STAFF' || tab === 'SQUAD') ? 'OVERVIEW' : tab)}
            />
          </div>
        </main>
      </div>

      {/* Modals */}
      {selectedPlayer && (
        <PlayerProfileModal
          player={world.players[selectedPlayer.id] ?? selectedPlayer}
          state={world}
          busy={busy}
          onClose={() => setSelectedPlayer(null)}
          onRenewContract={handleRenewContract}
          onSignPlayer={handleSignPlayer}
        />
      )}

      {showSaveManager && (
        <SaveManagerModal
          activeSaveId={world.saveMeta.saveId}
          onLoaded={(loaded) => {
            setWorld(loaded);
            setMatchSession(null);
            setMatchOutcome(null);
            setActiveTab('CAMPUS');
          }}
          onActiveDeleted={() => {
            setWorld(null);
            setMatchSession(null);
            setMatchOutcome(null);
          }}
          onClose={() => setShowSaveManager(false)}
        />
      )}

      {seasonSummary && !activeCeremony && (
        <SeasonSummaryModal
          season={seasonSummary.season}
          state={world}
          tick={seasonSummary.tick}
          onClose={() => setSeasonSummary(null)}
          onWatchCeremony={() => {
            const champ = seasonSummary.tick.seasonPrizes.find(
              (p) => p.orgId === world.controlledOrgId && p.placement === 'CHAMPION'
            );
            if (!champ) return;
            const cOrg = world.organizations[champ.orgId];
            const lg = world.leagues[champ.leagueId];
            const mvp = (cOrg?.rosters[champ.division] ?? [])
              .map((id) => world.players[id])
              .filter((p): p is PlayerEntity => Boolean(p) && !p.isRetired)
              .sort((a, b) => getPlayerAverageStat(b) - getPlayerAverageStat(a))[0] ?? null;
            setActiveCeremony({
              season: seasonSummary.season,
              division: champ.division,
              tier: champ.tier,
              leagueName: lg?.name ?? 'Championship Circuit',
              orgId: champ.orgId,
              orgName: cOrg?.name ?? 'Your Team',
              orgShortCode: cOrg?.shortCode ?? 'APX',
              prizeMoney: champ.prizeMoney,
              mvpPlayer: mvp,
            });
          }}
        />
      )}

      {activeCeremony && (
        <TrophyCeremonyModal
          trophy={activeCeremony}
          onClose={() => setActiveCeremony(null)}
        />
      )}

      {!seasonSummary && world.pendingEvent && (
        <RandomEventModal
          event={world.pendingEvent}
          activeMode={world.activeMode}
          busy={busy}
          onResolve={handleResolveEvent}
        />
      )}
    </div>
  );
};
