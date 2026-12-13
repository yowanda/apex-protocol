import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildLivePlayEventForIndex,
  computeFairChoiceChance,
  createInitialZones,
  deterministicUnitFloat,
  evaluateTouchlineShout,
  generateMicroCommentary,
  LiveInstruction,
  LivePlayChoice,
  LivePlayEvent,
  TacticalZoneState,
  TeamMentality,
  TOUCHLINE_SHOUTS,
  TouchlineShout,
} from '../../core/livePlayEvents';
import {
  MatchLiveModifiers,
  MatchOutcomeSummary,
  MatchSessionState,
} from '../../core/matchEngine';
import { getPlayerAverageStat } from '../../core/orgOperations';
import { HERO_BY_ID, MatchDraftState } from '../../data/heroPools';
import { DIVISION_REGISTRY } from '../../divisions';
import { clamp } from '../../divisions/helpers';
import { DivisionId, OrgId } from '../../types/core';
import { MatchTacticId } from '../../types/division';
import { OrganizationEntity, WorldState } from '../../types/worldState';
import { DraftBoard } from './DraftBoard';
import { PlayerAvatar } from './PlayerAvatar';
import { KillFeedItem, TacticalArenaCanvas } from './TacticalArenaCanvas';
import { TeamCrest } from './TeamCrest';

interface MatchCenterViewProps {
  state: WorldState;
  org: OrganizationEntity;
  session: MatchSessionState | null;
  outcome: MatchOutcomeSummary | null;
  busy: boolean;
  isVisible?: boolean;
  onStartMatch: (divisionId: DivisionId, awayOrgId: OrgId, homeTactic: MatchTacticId, draft?: MatchDraftState) => void;
  onAdvancePhase: (overrideTactic?: MatchTacticId, liveModifiers?: MatchLiveModifiers) => void;
  onResetMatch: () => void;
}

const MENTALITIES: { id: TeamMentality; label: string; desc: string }[] = [
  { id: 'DEFENSIVE', label: 'Defensive', desc: 'Hemat stamina, kuat di Safe play' },
  { id: 'BALANCED', label: 'Balanced', desc: 'Seimbang tanpa penalti' },
  { id: 'ATTACKING', label: 'Attacking', desc: 'Dorong tempo, stamina -13' },
  { id: 'ALL_OUT', label: 'All-Out', desc: 'Agresi penuh, rentan counter (-15 STA)' },
];

const INSTRUCTIONS: { id: LiveInstruction; label: string }[] = [
  { id: 'STANDARD', label: 'Standard Shape' },
  { id: 'HIGH_TEMPO', label: 'High Tempo' },
  { id: 'PLAY_SAFE', label: 'Play Safe' },
  { id: 'TARGET_CARRY', label: 'Focus Carry' },
];

const EVENT_CHECKPOINTS = [14, 34, 54, 74, 92] as const;

export const MatchCenterView: React.FC<MatchCenterViewProps> = ({
  state,
  org,
  session,
  outcome,
  busy,
  isVisible = true,
  onStartMatch,
  onAdvancePhase,
  onResetMatch,
}) => {
  const [selectedDiv, setSelectedDiv] = useState<DivisionId>(org.activeDivisions[0] ?? 'moba');
  const mod = DIVISION_REGISTRY[selectedDiv];

  const opponents = Object.values(state.organizations).filter(
    (o) => o.id !== org.id && o.activeDivisions.includes(selectedDiv)
  );

  const [awayOrgId, setAwayOrgId] = useState<OrgId>(opponents[0]?.id ?? '');
  useEffect(() => {
    if (!opponents.some((o) => o.id === awayOrgId)) {
      setAwayOrgId(opponents[0]?.id ?? '');
    }
  }, [selectedDiv, opponents, awayOrgId]);
  const [selectedTactic, setSelectedTactic] = useState<MatchTacticId>(mod.tactics[0]);
  const [mentality, setMentality] = useState<TeamMentality>('BALANCED');
  const [instruction, setInstruction] = useState<LiveInstruction>('STANDARD');
  const [showDraftBoard, setShowDraftBoard] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  // Real-time FM27 Zone Mode state
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 2 | 4>(2);
  const [clockProgress, setClockProgress] = useState(0);
  const [zones, setZones] = useState<TacticalZoneState[]>(() => createInitialZones(selectedDiv));
  const [activeZoneIdx, setActiveZoneIdx] = useState<number | null>(1);
  const [pendingMomentumShift, setPendingMomentumShift] = useState(0);
  const [liveFeed, setLiveFeed] = useState<string[]>([]);
  const [killFeed, setKillFeed] = useState<KillFeedItem[]>([]);
  const [liveStats, setLiveStats] = useState({ homeKills: 0, awayKills: 0, econDiff: 0 });
  const [activePlayEvent, setActivePlayEvent] = useState<LivePlayEvent | null>(null);
  const [triggeredEventIdxs, setTriggeredEventIdxs] = useState<number[]>([]);
  const [shoutCooldown, setShoutCooldown] = useState(0);
  const [timeoutUsed, setTimeoutUsed] = useState(false);
  const [highlightPulse, setHighlightPulse] = useState(0);
  const [playerRatings, setPlayerRatings] = useState<Record<string, number>>({});

  const pendingMomRef = useRef(0);
  pendingMomRef.current = pendingMomentumShift;
  const microCounterRef = useRef(0);
  const [isDocVisible, setIsDocVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' ? !document.hidden : true
  );

  useEffect(() => {
    const onVisChange = () => setIsDocVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  const effectivelyVisible = isVisible && isDocVisible;

  const activeDivId = session?.divisionId ?? selectedDiv;
  const homeRoster = useMemo(
    () =>
      (org.rosters[activeDivId] ?? [])
        .map((id) => state.players[id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p) && !p.isRetired),
    [org, activeDivId, state.players]
  );

  const awayRoster = useMemo(() => {
    const targetId = session?.awayOrgId ?? awayOrgId;
    const awayOrg = targetId ? state.organizations[targetId] : null;
    if (!awayOrg) return [];
    return (awayOrg.rosters[activeDivId] ?? [])
      .map((id) => state.players[id])
      .filter((p): p is NonNullable<typeof p> => Boolean(p) && !p.isRetired);
  }, [session?.awayOrgId, awayOrgId, state.organizations, activeDivId, state.players]);

  // Reset live match HUD when a new match starts
  useEffect(() => {
    if (session && session.currentPhaseIndex === 0 && !session.isFinished) {
      microCounterRef.current = 0;
      setClockProgress(0);
      setIsPlaying(true);
      setZones(createInitialZones(session.divisionId));
      setActiveZoneIdx(1);
      setPendingMomentumShift(0);
      setActivePlayEvent(null);
      setTriggeredEventIdxs([]);
      setShoutCooldown(0);
      setTimeoutUsed(false);
      setKillFeed([]);
      setLiveStats({ homeKills: 0, awayKills: 0, econDiff: 0 });
      setLiveFeed([
        `[BROADCAST] Zone Mode aktif! Lawan memulai dengan taktik ${session.activeTactics.away}.`,
      ]);
      const initRatings: Record<string, number> = {};
      for (const p of homeRoster) {
        initRatings[p.id] = 6.5;
      }
      setPlayerRatings(initRatings);
    }
  }, [session?.matchId]);

  // 1.5 - 3 minute calibrated match clock + fair stat-based zone skirmishes
  useEffect(() => {
    if (!session || session.isFinished || !isPlaying || !effectivelyVisible || activePlayEvent || busy) return;
    const awayCode = state.organizations[session.awayOrgId]?.shortCode ?? 'OPP';

    const timer = window.setInterval(() => {
      const step = speed === 1 ? 0.38 : speed === 2 ? 0.68 : 1.45;
      setClockProgress((prev) => Math.min(100, prev + step));
      setShoutCooldown((cd) => Math.max(0, cd - 1));

      microCounterRef.current += 1;
      const currentTick = microCounterRef.current;
      const microInterval = speed === 1 ? 14 : speed === 2 ? 10 : 6;
      if (currentTick % microInterval === 0) {
        const currentMom = session.momentum + pendingMomRef.current;
        const micro = generateMicroCommentary(
          session.divisionId,
          homeRoster,
          awayRoster,
          awayCode,
          currentMom,
          mentality,
          session.draft,
          session.currentPhaseIndex,
          `${session.matchId}:m:${currentTick}`
        );
        setActiveZoneIdx(micro.zoneIndex);
        setZones((prev) =>
          prev.map((z, i) =>
            i === micro.zoneIndex ? { ...z, control: clamp(z.control + micro.zoneShift, 10, 90) } : z
          )
        );
        setLiveFeed((prev) => [`[LIVE] ${micro.text}`, ...prev].slice(0, 32));
        setLiveStats((st) => ({
          homeKills: st.homeKills + micro.homeKillDelta,
          awayKills: st.awayKills + micro.awayKillDelta,
          econDiff: st.econDiff + micro.econDelta,
        }));
        if (micro.killFeed) {
          setKillFeed((prev) =>
            [{ id: Date.now() + Math.random(), ...micro.killFeed! }, ...prev].slice(0, 4)
          );
        }
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [session, isPlaying, effectivelyVisible, activePlayEvent, speed, busy, homeRoster, awayRoster, state.organizations, mentality]);

  // Trigger 5 Live Play Events across the match
  useEffect(() => {
    if (!session || session.isFinished || activePlayEvent || busy) return;
    const awayName = state.organizations[session.awayOrgId]?.name ?? 'Rival';

    const nextIdx = EVENT_CHECKPOINTS.findIndex(
      (pct, idx) => clockProgress >= pct && !triggeredEventIdxs.includes(idx)
    );

    if (nextIdx !== -1) {
      setTriggeredEventIdxs((prev) => [...prev, nextIdx]);
      setIsPlaying(false);
      setHighlightPulse((p) => p + 1);
      const ev = buildLivePlayEventForIndex(session.divisionId, nextIdx, homeRoster, awayName);
      setActiveZoneIdx(ev.zoneIndex);
      setActivePlayEvent(ev);
    }
  }, [clockProgress, session, activePlayEvent, busy, triggeredEventIdxs, homeRoster, state.organizations]);

  const handleResolveLivePlay = (choice: LivePlayChoice) => {
    if (!session || !activePlayEvent) return;

    const targetZone = zones[activePlayEvent.zoneIndex];
    const fairChance = computeFairChoiceChance({
      choice,
      homeRoster,
      awayRoster,
      zoneControl: targetZone?.control ?? 50,
      mentality,
      instruction,
      draft: session.draft,
      phaseIndex: session.currentPhaseIndex,
    });

    const evSeed = `${session.matchId}:ev:${activePlayEvent.eventIndex}:${choice.id}`;
    const succeeded = deterministicUnitFloat(evSeed) < fairChance;
    const logMsg = succeeded ? choice.successLog : choice.failLog;
    const momShift = succeeded ? choice.successMomentum : choice.failMomentum;
    const zoneShift = succeeded ? choice.zoneShiftSuccess : choice.zoneShiftFail;
    const ratingShift = succeeded ? choice.successBonusRating : choice.failBonusRating;

    const updatedZones = zones.map((z, i) =>
      i === activePlayEvent.zoneIndex
        ? { ...z, control: clamp(z.control + zoneShift, 10, 90) }
        : z
    );
    setZones(updatedZones);

    const nextPendingMom = clamp(pendingMomentumShift + momShift, -30, 30);
    setLiveFeed((prev) => [
      `[${activePlayEvent.clockLabel}] (${Math.round(fairChance * 100)}% odds) ${logMsg}`,
      ...prev,
    ]);
    setLiveStats((st) => ({
      homeKills: st.homeKills + (succeeded ? 2 : 0),
      awayKills: st.awayKills + (succeeded ? 0 : 2),
      econDiff: st.econDiff + (succeeded ? 1150 : -950),
    }));
    setKillFeed((prev) =>
      [
        {
          id: Date.now(),
          killer: succeeded
            ? activePlayEvent.focalPlayerName
            : state.organizations[session.awayOrgId]?.shortCode ?? 'OPP',
          victim: succeeded ? targetZone?.label ?? 'ZONE' : activePlayEvent.focalPlayerName,
          homeScored: succeeded,
          badge: succeeded ? 'CTRL+' : 'LOST',
        },
        ...prev,
      ].slice(0, 4)
    );

    setPlayerRatings((prev) => {
      const updated = { ...prev };
      for (const p of homeRoster) {
        const cur = updated[p.id] ?? 6.5;
        updated[p.id] = Number(
          clamp(cur + ratingShift + (deterministicUnitFloat(`${evSeed}:${p.id}`) - 0.48) * 0.25, 4.5, 10.0).toFixed(1)
        );
      }
      return updated;
    });

    const activeMod = DIVISION_REGISTRY[session.divisionId];
    const nextTactic =
      choice.recommendTacticIndex !== undefined
        ? activeMod.tactics[choice.recommendTacticIndex] ?? selectedTactic
        : selectedTactic;
    setSelectedTactic(nextTactic);

    const evIndex = activePlayEvent.eventIndex;
    setActivePlayEvent(null);
    setHighlightPulse((p) => p + 1);

    // Sinkronkan ke Simulation Worker pada event index 1, 3, dan 4 dengan modifier NYATA
    if (evIndex === 1 || evIndex === 3 || evIndex === 4) {
      const avgZoneCtrl =
        updatedZones.reduce((sum, z) => sum + z.control, 0) / Math.max(1, updatedZones.length);
      // Net zone control (50% = 0, 80% = +0.045, 20% = -0.045)
      const homeZoneBonus = Number(clamp((avgZoneCtrl - 50) * 0.0015, -0.06, 0.06).toFixed(4));

      onAdvancePhase(nextTactic, {
        homeMomentumShift: nextPendingMom,
        homeZoneBonus,
        homeMentality: mentality,
        homeInstruction: instruction,
      });
      setPendingMomentumShift(0);
    } else {
      setPendingMomentumShift(nextPendingMom);
    }

    setIsPlaying(true);
  };

  const handleTouchlineShout = (shout: TouchlineShout) => {
    if (shoutCooldown > 0 || !session || session.isFinished) return;
    setShoutCooldown(16);

    const combinedMom = clamp(session.momentum + pendingMomentumShift, -100, 100);
    const evalRes = evaluateTouchlineShout(
      shout.id,
      homeRoster,
      session.homeScore,
      session.awayScore,
      combinedMom
    );

    setPendingMomentumShift((prev) => clamp(prev + evalRes.momentumDelta, -30, 30));
    setZones((prev) =>
      prev.map((z, i) =>
        i === (activeZoneIdx ?? 1)
          ? { ...z, control: clamp(z.control + evalRes.zoneShift, 10, 90) }
          : z
      )
    );
    setHighlightPulse((p) => p + 1);
    setLiveFeed((prev) => [
      `[COMMS] "${shout.label}" → ${evalRes.feedbackLog}`,
      ...prev,
    ]);
    setPlayerRatings((prev) => {
      const updated = { ...prev };
      for (const p of homeRoster) {
        updated[p.id] = Number(
          clamp((updated[p.id] ?? 6.5) + evalRes.ratingDelta, 4.5, 10.0).toFixed(1)
        );
      }
      return updated;
    });
  };

  const handleTacticalTimeout = () => {
    if (timeoutUsed || !session || session.isFinished) return;
    setTimeoutUsed(true);
    setIsPlaying(false);
    // Timeout memutus momentum negatif lawan & menstabilkan zona (+10 Momentum, tidak auto-win)
    setPendingMomentumShift((prev) => clamp(prev + 10, -30, 30));
    setHighlightPulse((p) => p + 1);
    setLiveFeed((prev) => [
      `[TIMEOUT] Tactical Timeout (1x) dipanggil! Momentum distabilkan (+10). Atur ulang taktik lalu klik Play.`,
      ...prev,
    ]);
  };

  // ==================== PRE-MATCH TACTICS & FAIR PREVIEW ====================
  if (!session) {
    const activeAwayId = opponents.some((o) => o.id === awayOrgId)
      ? awayOrgId
      : opponents[0]?.id ?? '';
    const previewAway = activeAwayId ? state.organizations[activeAwayId] : null;

    const homeOvr =
      homeRoster.length > 0
        ? Math.round(homeRoster.reduce((s, p) => s + getPlayerAverageStat(p), 0) / homeRoster.length)
        : 55;
    const awayOvr =
      awayRoster.length > 0
        ? Math.round(awayRoster.reduce((s, p) => s + getPlayerAverageStat(p), 0) / awayRoster.length)
        : 55;

    if (showDraftBoard) {
      return (
        <DraftBoard
          divisionId={selectedDiv}
          homeOrg={org}
          awayOrg={previewAway}
          homeRoster={homeRoster}
          awayRoster={awayRoster}
          busy={busy}
          onCancel={() => setShowDraftBoard(false)}
          onConfirmDraft={(lockedDraft) => {
            setShowDraftBoard(false);
            onStartMatch(selectedDiv, activeAwayId, selectedTactic, lockedDraft);
          }}
        />
      );
    }

    return (
      <div className="flex flex-col gap-5">
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <span className="text-[10px] font-bold tracking-widest text-cyan-400 uppercase">
                Pre-Match Briefing · Fair FM27 Zone Engine
              </span>
              <h2 className="mt-0.5 text-xl font-black text-white">
                Matchday Preparation & Power Comparison
              </h2>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950 px-4 py-2">
              <div className="flex items-center gap-2">
                <TeamCrest orgId={org.id} shortCode={org.shortCode} size={34} />
                <span className="font-mono text-xs font-black text-cyan-300">OVR {homeOvr}</span>
              </div>
              <span className="font-mono text-xs font-black text-slate-600">VS</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-black text-rose-400">OVR {awayOvr}</span>
                <TeamCrest
                  orgId={previewAway?.id}
                  shortCode={previewAway?.shortCode ?? 'OPP'}
                  size={34}
                />
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">Divisi</label>
              <select
                value={selectedDiv}
                onChange={(e) => {
                  const nextDiv = e.target.value as DivisionId;
                  setSelectedDiv(nextDiv);
                  setSelectedTactic(DIVISION_REGISTRY[nextDiv].tactics[0]);
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
              >
                {org.activeDivisions.map((d) => (
                  <option key={d} value={d}>
                    {DIVISION_REGISTRY[d].displayName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">
                Lawan Tanding
              </label>
              <select
                value={activeAwayId}
                onChange={(e) => setAwayOrgId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
              >
                {opponents.map((opp) => (
                  <option key={opp.id} value={opp.id}>
                    {opp.name} (Tier {opp.tier})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">
                Gameplan / Taktik ({state.divisionMeta[selectedDiv]?.activePatch})
              </label>
              <select
                value={selectedTactic}
                onChange={(e) => setSelectedTactic(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-sm text-white"
              >
                {mod.tactics.map((t) => {
                  const metaVal = state.divisionMeta[selectedDiv]?.metaModifiers[t] ?? 1;
                  return (
                    <option key={t} value={t}>
                      {t} (Meta {(metaVal * 100).toFixed(0)}%)
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-2 block text-xs font-semibold text-slate-400">
              Team Mentality (Memiliki Tradeoff Risiko & Stamina Realistis)
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {MENTALITIES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMentality(m.id)}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    mentality === m.id
                      ? 'border-cyan-400 bg-cyan-500/15 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold">{m.label}</div>
                  <div className="text-[10px] opacity-75">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <div className="mb-2 text-xs font-semibold text-slate-400">
              Starting Lineup ({homeRoster.length} Pemain)
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {homeRoster.slice(0, 5).map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col items-center rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-center"
                >
                  <PlayerAvatar player={p} size={58} showOvrBadge showFlag />
                  <div className="mt-2 w-full truncate text-xs font-bold text-white">{p.name}</div>
                  <div className="text-[10px] font-semibold text-cyan-400 uppercase">{p.role}</div>
                  <div className="mt-1.5 flex w-full justify-between font-mono text-[10px] text-slate-400">
                    <span>STA {p.stamina}%</span>
                    <span>OVR {getPlayerAverageStat(p)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={busy || !activeAwayId}
              onClick={() => setShowDraftBoard(true)}
              className="bs-btn-gold -skew-x-6 rounded-xl px-7 py-3 text-sm font-black italic uppercase disabled:opacity-50"
            >
              MASUK BAN & PICK DRAFT →
            </button>
          </div>
        </section>
      </div>
    );
  }

  // ==================== LIVE ZONE MATCH BROADCAST SCREEN ====================
  const activeMod = DIVISION_REGISTRY[session.divisionId];
  const awayOrg = state.organizations[session.awayOrgId];
  const combinedMomentum = clamp(session.momentum + pendingMomentumShift, -100, 100);
  const momentumPct = Math.round((combinedMomentum + 100) / 2);

  const formattedClock =
    session.divisionId === 'moba'
      ? `${String(Math.floor((clockProgress / 100) * 35)).padStart(2, '0')}:${String(
          Math.floor((clockProgress * 21) % 60)
        ).padStart(2, '0')}`
      : session.divisionId === 'fps'
        ? `Round ${Math.max(1, Math.min(24, Math.ceil((clockProgress / 100) * 24)))} / 24`
        : `Zone ${Math.max(1, Math.min(6, Math.ceil((clockProgress / 100) * 6)))} / 6`;

  return (
    <section className="relative flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
      {/* Broadcast Scorebug showing BOTH Home & Away Live Tactics */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <TeamCrest orgId={org.id} shortCode={org.shortCode} size={46} />
          <div>
            <div className="text-[10px] font-bold tracking-wider text-cyan-400 uppercase">
              HOME · {session.activeTactics.home} ({mentality})
            </div>
            <div className="text-base font-black text-white">{org.name}</div>
          </div>
        </div>

        <div className="text-center">
          <div className="inline-flex items-center gap-3 rounded-xl border border-slate-800 bg-black/60 px-5 py-1.5">
            <span className="font-mono text-3xl font-black text-cyan-400">
              {session.homeScore}
            </span>
            <span className="text-sm font-bold text-slate-600">:</span>
            <span className="font-mono text-3xl font-black text-rose-400">
              {session.awayScore}
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] font-bold text-amber-300">
            {session.isFinished
              ? 'FULL TIME'
              : `${formattedClock} · Event ${triggeredEventIdxs.length}/5`}
          </div>
        </div>

        <div className="flex items-center gap-3 text-right">
          <div>
            <div className="text-[10px] font-bold tracking-wider text-rose-400 uppercase">
              AWAY · {session.activeTactics.away}
            </div>
            <div className="text-base font-black text-white">{awayOrg?.name ?? 'Rival'}</div>
          </div>
          <TeamCrest orgId={awayOrg?.id} shortCode={awayOrg?.shortCode ?? 'OPP'} size={46} />
        </div>
      </div>

      {/* Live Telemetry Strip */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-950/75 px-4 py-2 text-center font-mono text-xs">
        <div>
          <span className="text-[10px] text-slate-500 uppercase">Elims / Kills: </span>
          <span className="font-bold text-cyan-300">{liveStats.homeKills}</span>
          <span className="text-slate-600"> - </span>
          <span className="font-bold text-rose-400">{liveStats.awayKills}</span>
        </div>
        <div>
          <span className="text-[10px] text-slate-500 uppercase">
            {session.divisionId === 'moba' ? 'Gold Diff: ' : 'Econ Lead: '}
          </span>
          <span
            className={`font-bold ${
              liveStats.econDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {liveStats.econDiff >= 0 ? '+' : ''}
            {liveStats.econDiff.toLocaleString('en-US')}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-slate-500 uppercase">Match Progress: </span>
          <span className="font-bold text-amber-300">{Math.round(clockProgress)}%</span>
        </div>
      </div>

      {/* Speed, Timeout & Live Tactics Controls */}
      {!session.isFinished && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              disabled={Boolean(activePlayEvent)}
              className="rounded-lg bg-slate-800 px-3 py-1 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-40"
            >
              {isPlaying ? '⏸ Pause' : '▶ Play'}
            </button>
            {([1, 2, 4] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold ${
                  speed === sp
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {sp}x
              </button>
            ))}
            {confirmAbandon ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirmAbandon(false);
                    onResetMatch();
                  }}
                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500"
                >
                  Ya, Keluar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAbandon(false)}
                  className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-300"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmAbandon(true)}
                title="Keluar & batalkan sesi live match saat ini"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
              >
                ✕ Keluar Match
              </button>
            )}
            <button
              type="button"
              disabled={timeoutUsed || Boolean(activePlayEvent)}
              onClick={handleTacticalTimeout}
              className="ml-1 rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-35"
            >
              ⏱ {timeoutUsed ? 'Timeout Terpakai' : 'Tactical Timeout (1x)'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeMod.tactics.map((tactic) => (
              <button
                key={tactic}
                type="button"
                onClick={() => setSelectedTactic(tactic)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                  selectedTactic === tactic
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {tactic}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2D TACTICAL ZONE MODE CANVAS */}
      <TacticalArenaCanvas
        divisionId={session.divisionId}
        homeOrgId={session.homeOrgId}
        awayOrgId={session.awayOrgId}
        zones={zones}
        activeZoneIndex={activeZoneIdx}
        momentum={combinedMomentum}
        isPlaying={effectivelyVisible && isPlaying && !session.isFinished && !activePlayEvent}
        progressRatio={clockProgress / 100}
        speed={speed}
        highlightPulse={highlightPulse}
        killFeed={killFeed}
      />

      {/* Zone Control Breakdown Strip */}
      <div className="grid grid-cols-3 gap-2">
        {zones.map((z, i) => (
          <div
            key={z.id}
            className={`rounded-xl border px-3 py-2 text-xs ${
              activeZoneIdx === i
                ? 'border-amber-400/60 bg-slate-950'
                : 'border-slate-800 bg-slate-950/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold text-slate-300 uppercase">{z.label}</span>
              <span
                className={`font-mono font-black ${
                  z.control >= 56
                    ? 'text-cyan-400'
                    : z.control <= 44
                      ? 'text-rose-400'
                      : 'text-amber-300'
                }`}
              >
                {z.control}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-rose-950">
              <div
                className="h-full bg-cyan-400 transition-all duration-300"
                style={{ width: `${z.control}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Momentum Bar */}
      <div>
        <div className="mb-1 flex justify-between font-mono text-[11px] text-slate-400">
          <span>MOMENTUM {org.shortCode}</span>
          <span className="font-bold text-cyan-300">
            {combinedMomentum > 0 ? `+${combinedMomentum}` : combinedMomentum}
          </span>
          <span>MOMENTUM {awayOrg?.shortCode}</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-rose-950">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
            style={{ width: `${momentumPct}%` }}
          />
        </div>
      </div>

      {/* Live Touchline Shouts + Live Instructions */}
      {!session.isFinished && (
        <div className="grid gap-3 md:grid-cols-12">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 md:col-span-8">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className="font-bold tracking-wider text-slate-300 uppercase">
                Touchline Shouts (Kontekstual — Bisa Backfire)
              </span>
              <span className="font-mono text-slate-500">
                {shoutCooldown > 0 ? `Cooldown ${Math.ceil(shoutCooldown / 2)}s` : 'Siap Dipakai'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TOUCHLINE_SHOUTS.map((shout) => (
                <button
                  key={shout.id}
                  type="button"
                  disabled={shoutCooldown > 0 || Boolean(activePlayEvent)}
                  onClick={() => handleTouchlineShout(shout)}
                  title={shout.desc}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 transition hover:border-cyan-400 hover:bg-slate-800 disabled:opacity-40"
                >
                  🎙 {shout.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 md:col-span-4">
            <div className="mb-2 text-[11px] font-bold tracking-wider text-slate-300 uppercase">
              Live Instruction
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {INSTRUCTIONS.map((ins) => (
                <button
                  key={ins.id}
                  type="button"
                  onClick={() => setInstruction(ins.id)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                    instruction === ins.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {ins.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Live Player Match Ratings */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {homeRoster.slice(0, 5).map((p) => {
          const rating = playerRatings[p.id] ?? 6.5;
          const ratingColor =
            rating >= 8.0
              ? 'bg-emerald-500 text-slate-950'
              : rating >= 7.0
                ? 'bg-cyan-500 text-slate-950'
                : rating >= 6.0
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-rose-500 text-white';

          return (
            <div
              key={p.id}
              className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/80 p-2"
            >
              <PlayerAvatar player={p} size={38} showOvrBadge={false} animated={false} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-bold text-white">{p.name}</div>
                {(() => {
                  const pickedHero = session.draft ? HERO_BY_ID[session.draft.homePicks[p.id]] : null;
                  return pickedHero ? (
                    <div
                      className="truncate font-mono text-[9px] font-black"
                      style={{ color: pickedHero.accentColor }}
                      title={`${pickedHero.signatureSkill.name}: ${pickedHero.signatureSkill.desc}`}
                    >
                      {pickedHero.name} · {pickedHero.signatureSkill.name}
                    </div>
                  ) : (
                    <div className="text-[9px] text-slate-400 uppercase">{p.role}</div>
                  );
                })()}
              </div>
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-black ${ratingColor}`}
              >
                {rating.toFixed(1)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Finish Banner */}
      {session.isFinished && (() => {
        const isDraw = !outcome && session.homeScore === session.awayScore;
        const didWin = outcome
          ? outcome.winnerOrgId === org.id
          : session.homeScore > session.awayScore;
        const isExhibition = session.logs.some((l) => l.includes('[EXHIBITION]'));

        const bannerStyle = isDraw
          ? 'border-amber-500/40 bg-amber-950/30'
          : didWin
            ? 'border-emerald-500/40 bg-emerald-950/30'
            : 'border-rose-500/40 bg-rose-950/30';
        const titleColor = isDraw
          ? 'text-amber-300'
          : didWin
            ? 'text-emerald-300'
            : 'text-rose-300';
        const titleLabel = isDraw ? '⚖ DRAW' : didWin ? '🏆 VICTORY!' : 'DEFEAT';

        return (
          <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${bannerStyle}`}>
            <div>
              <div className={`text-base font-black ${titleColor}`}>
                {titleLabel} ({session.homeScore} – {session.awayScore})
              </div>
              <div className="text-xs text-slate-300">
                {isExhibition
                  ? 'Laga Exhibition selesai (tidak mengubah klasemen liga atau XP resmi).'
                  : `Hasil resmi tercatat ke Klasemen Liga + XP Potensi roster bertambah (Stamina -${outcome?.staminaCost ?? 11}).`}
              </div>
            </div>
            <button
              type="button"
              onClick={onResetMatch}
              className="rounded-xl bg-cyan-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
            >
              Selesai & Kembali ke Dashboard
            </button>
          </div>
        );
      })()}

      {session.latestMiaHint && (
        <div className="rounded-lg border border-cyan-500/40 bg-cyan-950/35 px-3.5 py-2.5 text-xs text-cyan-200">
          {session.latestMiaHint}
        </div>
      )}

      <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5">
        <h3 className="mb-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
          Live Broadcast Feed
        </h3>
        <ul className="space-y-1 font-mono text-[11px] text-slate-300">
          {[...liveFeed, ...session.logs.slice().reverse()].map((line, i) => (
            <li key={i}>• {line}</li>
          ))}
        </ul>
      </div>

      {/* INTERACTIVE FAIR LIVE PLAY EVENT MODAL */}
      {activePlayEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="bs-panel-gold bs-speedlines animate-pop-bounce max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 rounded-full bg-rose-500/20 px-3 py-1 text-[11px] font-black tracking-wider text-rose-300 uppercase">
                <span className="h-2 w-2 animate-ping rounded-full bg-rose-400" />
                ⚡ SUPER PLAY {activePlayEvent.eventIndex + 1}/5 · {activePlayEvent.clockLabel}
              </span>
              <span className="font-mono text-xs text-amber-300">
                Zona: {zones[activePlayEvent.zoneIndex]?.label} ({zones[activePlayEvent.zoneIndex]?.control}%)
              </span>
            </div>

            <h3 className="mt-3 text-xl font-black text-white">{activePlayEvent.title}</h3>
            <p className="mt-2 rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm leading-relaxed text-slate-200">
              {activePlayEvent.situation}
            </p>

            <div className="mt-4 space-y-2.5">
              {activePlayEvent.choices.map((ch) => {
                const fairOdds = Math.round(
                  computeFairChoiceChance({
                    choice: ch,
                    homeRoster,
                    awayRoster,
                    zoneControl: zones[activePlayEvent.zoneIndex]?.control ?? 50,
                    mentality,
                    instruction,
                    draft: session.draft,
                    phaseIndex: session.currentPhaseIndex,
                  }) * 100
                );

                return (
                  <button
                    key={ch.id}
                    type="button"
                    disabled={busy}
                    onClick={() => handleResolveLivePlay(ch)}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-800/80 p-3.5 text-left transition hover:border-cyan-400 hover:bg-slate-800"
                  >
                    <div>
                      <div className="text-sm font-bold text-white group-hover:text-cyan-300">
                        {ch.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Peluang Realistis (Stat + Zona):{' '}
                        <strong
                          className={
                            fairOdds >= 60
                              ? 'text-emerald-400'
                              : fairOdds <= 42
                                ? 'text-rose-400'
                                : 'text-amber-300'
                          }
                        >
                          {fairOdds}%
                        </strong>{' '}
                        · Zona {ch.zoneShiftSuccess > 0 ? `+${ch.zoneShiftSuccess}%` : ch.zoneShiftSuccess} / {ch.zoneShiftFail}%
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-black uppercase ${
                        ch.tag === 'AGGRESSIVE'
                          ? 'bg-rose-500/20 text-rose-300'
                          : ch.tag === 'TACTICAL'
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {ch.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
