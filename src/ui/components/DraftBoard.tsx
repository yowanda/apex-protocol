import React, { useMemo, useState } from 'react';
import {
  autoCompleteDraft,
  evaluateDraftMatchup,
  getDefaultPoolForDivision,
  getHeroesByPool,
  getPlayerHeroMastery,
  HERO_BY_ID,
  HeroDefinition,
  HeroPoolPresetId,
  MatchDraftState,
  pickSmartAiBan,
  pickSmartAiHeroForPlayer,
} from '../../data/heroPools';
import { DivisionId } from '../../types/core';
import { PlayerEntity } from '../../types/division';
import { OrganizationEntity } from '../../types/worldState';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamCrest } from './TeamCrest';

interface DraftBoardProps {
  divisionId: DivisionId;
  homeOrg: OrganizationEntity;
  awayOrg: OrganizationEntity | null;
  homeRoster: readonly PlayerEntity[];
  awayRoster: readonly PlayerEntity[];
  busy: boolean;
  onCancel: () => void;
  onConfirmDraft: (draft: MatchDraftState) => void;
}

const MAX_BANS_TOTAL = 4; // 2 Home + 2 AI

export const DraftBoard: React.FC<DraftBoardProps> = ({
  divisionId,
  homeOrg,
  awayOrg,
  homeRoster,
  awayRoster,
  busy,
  onCancel,
  onConfirmDraft,
}) => {
  const [poolId, setPoolId] = useState<HeroPoolPresetId>(() =>
    getDefaultPoolForDivision(divisionId)
  );
  const [bannedHeroIds, setBannedHeroIds] = useState<string[]>([]);
  const [homePicks, setHomePicks] = useState<Record<string, string>>({});
  const [awayPicks, setAwayPicks] = useState<Record<string, string>>({});
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  const activeHomeRoster = useMemo(() => homeRoster.slice(0, 5), [homeRoster]);
  const activeAwayRoster = useMemo(() => awayRoster.slice(0, 5), [awayRoster]);

  const poolHeroes = useMemo(() => getHeroesByPool(poolId), [poolId]);

  const unavailableIds = useMemo(
    () =>
      new Set<string>([
        ...bannedHeroIds,
        ...Object.values(homePicks),
        ...Object.values(awayPicks),
      ]),
    [bannedHeroIds, homePicks, awayPicks]
  );

  // Tentukan fase draft saat ini
  const isBanPhase = bannedHeroIds.length < MAX_BANS_TOTAL;
  const nextHomePlayer = activeHomeRoster.find((p) => !homePicks[p.id]) ?? null;
  const isDraftComplete =
    !isBanPhase &&
    activeHomeRoster.every((p) => Boolean(homePicks[p.id])) &&
    activeAwayRoster.every((p) => Boolean(awayPicks[p.id]));

  const currentDraftState: MatchDraftState = {
    poolId,
    bannedHeroIds,
    homePicks,
    awayPicks,
  };

  // Evaluasi rata-rata draft di 3 fase (Early, Mid, Late) untuk indikator objektif
  const draftPreview = useMemo(
    () =>
      evaluateDraftMatchup({
        draft: currentDraftState,
        homeRoster: activeHomeRoster,
        awayRoster: activeAwayRoster,
        phaseIndex: 1,
      }),
    [currentDraftState, activeHomeRoster, activeAwayRoster]
  );

  const handleSwitchPool = (nextPool: HeroPoolPresetId) => {
    setPoolId(nextPool);
    setBannedHeroIds([]);
    setHomePicks({});
    setAwayPicks({});
    setRoleFilter('ALL');
  };

  const handleSelectHero = (hero: HeroDefinition) => {
    if (unavailableIds.has(hero.id) || isDraftComplete) return;

    // 1. BAN PHASE: Home Ban -> AI langsung membalas 1 Ban
    if (isBanPhase) {
      const nextBans = [...bannedHeroIds, hero.id];
      const nextUnavail = new Set<string>([...unavailableIds, hero.id]);

      if (nextBans.length < MAX_BANS_TOTAL) {
        const aiBan = pickSmartAiBan({
          homeRoster: activeHomeRoster,
          poolId,
          unavailableIds: nextUnavail,
        });
        if (aiBan) {
          nextBans.push(aiBan.id);
        }
      }
      setBannedHeroIds(nextBans);
      return;
    }

    // 2. PICK PHASE: Home Pick untuk nextHomePlayer -> AI langsung membalas 1 Pick
    if (nextHomePlayer) {
      const nextHome = { ...homePicks, [nextHomePlayer.id]: hero.id };
      const nextUnavail = new Set<string>([...unavailableIds, hero.id]);
      const nextAway = { ...awayPicks };

      const nextAwayPlayer = activeAwayRoster.find((p) => !nextAway[p.id]);
      if (nextAwayPlayer) {
        const aiHero = pickSmartAiHeroForPlayer({
          player: nextAwayPlayer,
          poolId,
          unavailableIds: nextUnavail,
          enemyPickedHeroIds: Object.values(nextHome),
        });
        if (aiHero) {
          nextAway[nextAwayPlayer.id] = aiHero.id;
          nextUnavail.add(aiHero.id);
        }
      }

      // Jika Home sudah selesai pick semua, lengkapi sisa pick AI jika roster AI masih ada
      const homeDone = activeHomeRoster.every((p) => Boolean(nextHome[p.id]));
      if (homeDone) {
        for (const ap of activeAwayRoster) {
          if (!nextAway[ap.id]) {
            const aiHero = pickSmartAiHeroForPlayer({
              player: ap,
              poolId,
              unavailableIds: nextUnavail,
              enemyPickedHeroIds: Object.values(nextHome),
            });
            if (aiHero) {
              nextAway[ap.id] = aiHero.id;
              nextUnavail.add(aiHero.id);
            }
          }
        }
      }

      setHomePicks(nextHome);
      setAwayPicks(nextAway);
    }
  };

  const handleAutoComplete = () => {
    const completed = autoCompleteDraft({
      poolId,
      homeRoster: activeHomeRoster,
      awayRoster: activeAwayRoster,
      existing: currentDraftState,
    });
    setBannedHeroIds(completed.bannedHeroIds);
    setHomePicks(completed.homePicks);
    setAwayPicks(completed.awayPicks);
  };

  const handleResetDraft = () => {
    setBannedHeroIds([]);
    setHomePicks({});
    setAwayPicks({});
  };

  const filteredHeroes = poolHeroes.filter((h) =>
    roleFilter === 'ALL' ? true : h.primaryRoles.includes(roleFilter)
  );

  const uniqueRoles = Array.from(new Set(poolHeroes.flatMap((h) => h.primaryRoles)));

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-cyan-500/40 bg-slate-900 p-5 shadow-2xl">
      {/* Top Draft Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono text-[10px] font-black text-cyan-300 uppercase">
              DRAFT PHASE · BAN & PICK
            </span>
            {divisionId === 'moba' && (
              <div className="flex gap-1 rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => handleSwitchPool('DOTA_POOL')}
                  className={`rounded px-2 py-0.5 font-bold ${
                    poolId === 'DOTA_POOL'
                      ? 'bg-rose-500 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Dota 2 Pool
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchPool('MLBB_POOL')}
                  className={`rounded px-2 py-0.5 font-bold ${
                    poolId === 'MLBB_POOL'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  MLBB Pool
                </button>
              </div>
            )}
          </div>
          <h2 className="mt-1 text-lg font-black text-white">
            {isDraftComplete
              ? 'Draft Selesai — Siap Masuk Live Arena!'
              : isBanPhase
                ? `Fase BAN (${bannedHeroIds.length}/${MAX_BANS_TOTAL}) — Pilih Hero untuk di-BAN`
                : `Fase PICK — Pilih Hero untuk ${nextHomePlayer?.name} (${nextHomePlayer?.role})`}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoComplete}
            disabled={isDraftComplete}
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-40"
          >
            ⚡ Auto-Complete Draft
          </button>
          <button
            type="button"
            onClick={handleResetDraft}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-white"
          >
            ← Kembali
          </button>
        </div>
      </div>

      {/* Banned Heroes Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] font-bold text-rose-400 uppercase">BANNED:</span>
          {bannedHeroIds.length === 0 ? (
            <span className="text-[11px] text-slate-500">Belum ada hero di-ban</span>
          ) : (
            bannedHeroIds.map((id) => (
              <span
                key={id}
                className="rounded border border-rose-500/40 bg-rose-950/40 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-300 line-through"
              >
                {HERO_BY_ID[id]?.name ?? id}
              </span>
            ))
          )}
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span className="text-cyan-300">
            Home Draft: <strong>{draftPreview.homeDraftRating}</strong> ({draftPreview.homeCompLabel})
          </span>
          <span className="text-slate-600">|</span>
          <span className="text-rose-400">
            Away Draft: <strong>{draftPreview.awayDraftRating}</strong> ({draftPreview.awayCompLabel})
          </span>
        </div>
      </div>

      {/* Counter-Pick Matchup Alerts */}
      {draftPreview.counterMatches.length > 0 && (
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-amber-500/30 bg-amber-950/20 px-3.5 py-2 text-[11px]">
          <span className="font-bold text-amber-300 uppercase">Counter Matchups:</span>
          {draftPreview.counterMatches.slice(0, 6).map((cm, idx) => (
            <span
              key={idx}
              className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                cm.winnerSide === 'HOME'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {cm.winnerSide === 'HOME' ? '▲' : '▼'} {cm.hero} counters {cm.countersHero}
            </span>
          ))}
        </div>
      )}

      {/* Main 3-Column Draft Layout: Home Picks | Hero Pool Grid | Away Picks */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Home Roster Picks */}
        <div className="space-y-2 lg:col-span-3">
          <div className="flex items-center gap-2 pb-1">
            <TeamCrest orgId={homeOrg.id} shortCode={homeOrg.shortCode} size={26} />
            <span className="text-xs font-black text-cyan-300 uppercase">
              {homeOrg.shortCode} (BLUE)
            </span>
          </div>
          {activeHomeRoster.map((p) => {
            const hId = homePicks[p.id];
            const hero = hId ? HERO_BY_ID[hId] : null;
            const isPickingNow = !isBanPhase && nextHomePlayer?.id === p.id;
            const mastery = hero ? getPlayerHeroMastery(p, hero.id) : null;

            return (
              <div
                key={p.id}
                className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-xs transition ${
                  isPickingNow
                    ? 'border-cyan-400 bg-cyan-950/35 shadow-[0_0_15px_rgba(34,211,238,0.2)]'
                    : 'border-slate-800 bg-slate-950/80'
                }`}
              >
                <PlayerAvatar player={p} size={38} showOvrBadge={false} animated={false} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold text-white">{p.name}</div>
                  <div className="text-[10px] text-slate-400 uppercase">{p.role}</div>
                  {hero ? (
                    <div className="mt-1 flex items-center justify-between gap-1">
                      <span
                        className="truncate font-mono text-[11px] font-black"
                        style={{ color: hero.accentColor }}
                      >
                        {hero.name}
                      </span>
                      <span
                        className={`rounded px-1 font-mono text-[9px] font-bold ${
                          (mastery ?? 0) >= 82
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        M:{mastery}%
                      </span>
                    </div>
                  ) : (
                    <div className="mt-1 text-[10px] italic text-slate-500">
                      {isPickingNow ? 'Sedang memilih...' : 'Menunggu pick'}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center: Hero / Agent Pool Grid */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setRoleFilter('ALL')}
                className={`rounded px-2 py-1 text-[10px] font-bold uppercase ${
                  roleFilter === 'ALL'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                All ({poolHeroes.length})
              </button>
              {uniqueRoles.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`rounded px-2 py-1 text-[10px] font-bold uppercase ${
                    roleFilter === r
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="grid max-h-[360px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filteredHeroes.map((hero) => {
              const isBanned = bannedHeroIds.includes(hero.id);
              const isPicked = unavailableIds.has(hero.id) && !isBanned;
              const disabled = isBanned || isPicked || isDraftComplete;

              const mastery =
                !isBanPhase && nextHomePlayer
                  ? getPlayerHeroMastery(nextHomePlayer, hero.id)
                  : null;
              const isRoleMatch =
                !isBanPhase && nextHomePlayer
                  ? hero.primaryRoles.includes(nextHomePlayer.role)
                  : false;

              const countersEnemyCount = Object.values(awayPicks).filter((eId) =>
                hero.counters.includes(eId)
              ).length;

              return (
                <button
                  key={hero.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectHero(hero)}
                  className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                    isBanned
                      ? 'border-rose-900/50 bg-rose-950/20 opacity-40'
                      : isPicked
                        ? 'border-slate-800 bg-slate-900/40 opacity-35'
                        : isBanPhase
                          ? 'border-slate-800 bg-slate-900 hover:border-rose-400 hover:bg-rose-950/20'
                          : 'border-slate-800 bg-slate-900 hover:border-cyan-400 hover:bg-slate-800/80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="text-xs font-black"
                        style={{ color: disabled ? '#64748b' : hero.accentColor }}
                      >
                        {hero.name}
                      </span>
                      <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                        {hero.primaryRoles.join('/')}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-slate-300">
                      <span className="font-bold text-amber-300">{hero.signatureSkill.name}</span> —{' '}
                      <span className="text-slate-400">{hero.signatureSkill.desc}</span>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-slate-800/80 pt-1.5 font-mono text-[9px]">
                    <span className="text-slate-400">
                      E:{Math.round(hero.powerCurve.early * 100)} M:{Math.round(hero.powerCurve.mid * 100)}{' '}
                      L:{Math.round(hero.powerCurve.late * 100)}
                    </span>
                    <div className="flex gap-1">
                      {countersEnemyCount > 0 && !disabled && (
                        <span className="rounded bg-emerald-500/20 px-1 font-bold text-emerald-300">
                          COUNTER +{countersEnemyCount}
                        </span>
                      )}
                      {mastery !== null && !disabled && (
                        <span
                          className={`rounded px-1 font-bold ${
                            mastery >= 82
                              ? 'bg-cyan-500/20 text-cyan-300'
                              : isRoleMatch
                                ? 'bg-slate-800 text-slate-200'
                                : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {mastery >= 82 ? `★ ${mastery}%` : `${mastery}%`}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Away Roster Picks */}
        <div className="space-y-2 lg:col-span-3">
          <div className="flex items-center justify-end gap-2 pb-1">
            <span className="text-xs font-black text-rose-400 uppercase">
              {awayOrg?.shortCode ?? 'OPP'} (RED)
            </span>
            <TeamCrest orgId={awayOrg?.id} shortCode={awayOrg?.shortCode ?? 'OPP'} size={26} />
          </div>
          {activeAwayRoster.map((p) => {
            const hId = awayPicks[p.id];
            const hero = hId ? HERO_BY_ID[hId] : null;
            const mastery = hero ? getPlayerHeroMastery(p, hero.id) : null;

            return (
              <div
                key={p.id}
                className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 text-xs"
              >
                <div className="min-w-0 flex-1 text-right">
                  <div className="truncate font-bold text-white">{p.name}</div>
                  <div className="text-[10px] text-slate-400 uppercase">{p.role}</div>
                  {hero ? (
                    <div className="mt-1 flex items-center justify-end gap-1.5">
                      <span className="rounded bg-slate-800 px-1 font-mono text-[9px] text-slate-300">
                        M:{mastery}%
                      </span>
                      <span
                        className="truncate font-mono text-[11px] font-black"
                        style={{ color: hero.accentColor }}
                      >
                        {hero.name}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-1 text-[10px] italic text-slate-500">Menunggu AI</div>
                  )}
                </div>
                <PlayerAvatar player={p} size={38} showOvrBadge={false} animated={false} />
              </div>
            );
          })}
        </div>
      </div>

      {/* Confirm Draft Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
        <div className="text-xs text-slate-400">
          Hasil match dihitung 100% adil dari <strong>Stat Pemain + Mastery Hero + Counter Draft + Power Curve (Early/Mid/Late) + Kontrol Zona</strong>.
        </div>
        <button
          type="button"
          disabled={busy || !isDraftComplete}
          onClick={() => onConfirmDraft(currentDraftState)}
          className="rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-7 py-3 text-sm font-black text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-40"
        >
          LOCK DRAFT & MASUK LIVE ARENA →
        </button>
      </div>
    </section>
  );
};
