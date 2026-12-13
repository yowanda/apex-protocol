import React, { useState } from 'react';
import { getPlayerAverageStat } from '../../core/orgOperations';
import { DIVISION_REGISTRY } from '../../divisions';
import { getAbsoluteWeek } from '../../mia/eventDirector';
import { DivisionId, OrgId } from '../../types/core';
import { PlayerEntity } from '../../types/division';
import { OrganizationEntity, WorldState } from '../../types/worldState';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamCrest } from './TeamCrest';

export type CampusTargetTab =
  | 'OVERVIEW'
  | 'SQUAD'
  | 'LEAGUE'
  | 'STAFF'
  | 'MARKET'
  | 'MATCH'
  | 'MIA_PROFILE'
  | 'GACHA_DLC'
  | 'LEADERBOARD';

interface StadiumCampusHubProps {
  state: WorldState;
  org: OrganizationEntity;
  busy: boolean;
  onNavigate: (tab: CampusTargetTab) => void;
  onPlayFixture: (divisionId: DivisionId, opponentId: OrgId) => void;
}

interface BuildingMeta {
  id: string;
  name: string;
  subtitle: string;
  icon: string;
  badgeText: string;
  badgeHot?: boolean;
  targetTab: CampusTargetTab;
  accentBorder: string;
  // Percentage coordinates on the 16:9 Stadium Map
  leftPct: number;
  topPct: number;
}

export const StadiumCampusHub: React.FC<StadiumCampusHubProps> = ({
  state,
  org,
  busy,
  onNavigate,
  onPlayFixture,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const activeTheme = state.gachaDlc?.activeStadiumTheme ?? 'DEFAULT';
  const themeColors =
    activeTheme === 'NEON_TOKYO'
      ? {
          skyTop: '#1e1b4b',
          skyMid: '#701a75',
          skyBot: '#0f172a',
          turf1: '#1e1b4b',
          turf2: '#312e81',
          turf3: '#0f172a',
          roadDash: '#e879f9',
        }
      : activeTheme === 'WINTER_DOME'
        ? {
            skyTop: '#0c4a6e',
            skyMid: '#38bdf8',
            skyBot: '#bae6fd',
            turf1: '#cbd5e1',
            turf2: '#94a3b8',
            turf3: '#64748b',
            roadDash: '#38bdf8',
          }
        : {
            skyTop: '#1e40af',
            skyMid: '#0284c7',
            skyBot: '#0f766e',
            turf1: '#15803d',
            turf2: '#166534',
            turf3: '#14532d',
            roadDash: '#fde047',
          };
  const isManager = state.activeMode === 'MANAGER_CAREER';
  const absWeek = getAbsoluteWeek(state.date);

  const controlledPlayer: PlayerEntity | null =
    state.controlledPlayerId ? state.players[state.controlledPlayerId] ?? null : null;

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

  const primaryDiv = org.activeDivisions[0] ?? 'moba';
  const trainingReady = isManager
    ? org.lastManualTrainingAbsWeek?.[primaryDiv] !== absWeek
    : state.playerCareer.remainingEnergy > 0;

  const rosterCount = Object.values(org.rosters)
    .flat()
    .filter((id): id is string => Boolean(id)).length;

  const buildings: BuildingMeta[] = [
    {
      id: 'venue',
      name: 'APEX MAIN ARENA',
      subtitle:
        nextFixture && nextOpponent
          ? `Matchday vs ${nextOpponent.shortCode} (${DIVISION_REGISTRY[nextFixture.division].displayName})`
          : 'Ban & Pick Draft · Live Zone Match',
      icon: '🏟️',
      badgeText: nextFixture ? 'MATCHDAY!' : 'DRAFT & PLAY',
      badgeHot: Boolean(nextFixture),
      targetTab: 'MATCH',
      accentBorder: 'border-yellow-300',
      leftPct: 50,
      topPct: 24,
    },
    {
      id: 'gh',
      name: 'GAMING HOUSE (GH)',
      subtitle: isManager
        ? `Latihan Manual & Recovery · GH Lv.${org.facilities.gamingHouseLevel}`
        : `My Player Training & Life · Energi ${state.playerCareer.remainingEnergy}/${state.playerCareer.maxWeeklyEnergy}`,
      icon: '🏠',
      badgeText: isManager
        ? trainingReady
          ? 'DRILL READY!'
          : `GH LV.${org.facilities.gamingHouseLevel}`
        : `⚡ ${state.playerCareer.remainingEnergy}/${state.playerCareer.maxWeeklyEnergy} SLOT`,
      badgeHot: trainingReady,
      targetTab: 'OVERVIEW',
      accentBorder: 'border-emerald-400',
      leftPct: 19,
      topPct: 48,
    },
    {
      id: 'league',
      name: 'LEAGUE COLOSSEUM',
      subtitle: `Klasemen, Jadwal & Playoff · ${org.tier === 4 ? 'LEGACY' : `Tier ${org.tier}`}`,
      icon: '🏆',
      badgeText: `${state.date.phase.replace('_', ' ')} W${state.date.week}`,
      badgeHot: state.date.phase === 'PLAYOFFS',
      targetTab: 'LEAGUE',
      accentBorder: 'border-amber-400',
      leftPct: 81,
      topPct: 42,
    },
    {
      id: 'squad',
      name: isManager ? 'SUPERSTAR DORMS' : 'MY PRO LOCKER',
      subtitle: isManager
        ? `Kartu Roster UR/SSR · ${rosterCount} Pemain Aktif`
        : controlledPlayer
          ? `OVR ${getPlayerAverageStat(controlledPlayer)} / PA ${controlledPlayer.potential}`
          : 'Profil & Rekan Setim',
      icon: '⭐',
      badgeText: isManager ? `${rosterCount} STARS` : 'MY PROFILE',
      targetTab: isManager ? 'SQUAD' : 'OVERVIEW',
      accentBorder: 'border-sky-400',
      leftPct: 23,
      topPct: 79,
    },
    {
      id: 'market',
      name: isManager ? 'TRANSFER & SPONSOR' : 'AGENT PLAZA',
      subtitle: isManager
        ? `Bursa Pemain, Sponsor (${org.sponsors.length}/3) & Fasilitas`
        : 'Tawaran Kontrak Tim Lain & Pensiun',
      icon: '🏢',
      badgeText: isManager ? `${org.sponsors.length}/3 SPONSORS` : 'CONTRACTS',
      targetTab: isManager ? 'MARKET' : 'OVERVIEW',
      accentBorder: 'border-cyan-400',
      leftPct: 78,
      topPct: 74,
    },
    {
      id: 'mia_hq',
      name: isManager ? 'COACH HQ & MIA LAB' : 'MIA TROPHY HALL',
      subtitle: isManager
        ? `Staf Asisten (${org.staffIds.length}) & Delegasi · Trofi (${state.careerHistory.trophies.length})`
        : `Memori MIA, Rival & Ruang Trofi (${state.careerHistory.trophies.length})`,
      icon: '🔬',
      badgeText: isManager
        ? `${org.staffIds.length} STAFF`
        : `${state.careerHistory.trophies.length} TROPHIES`,
      targetTab: isManager ? 'STAFF' : 'MIA_PROFILE',
      accentBorder: 'border-fuchsia-400',
      leftPct: 50,
      topPct: 76,
    },
  ];

  const activePreview = buildings.find((b) => b.id === hoveredId) ?? buildings[0];

  const handleBuildingClick = (b: BuildingMeta) => {
    if (b.id === 'venue' && nextFixture && nextOpponent) {
      onPlayFixture(nextFixture.division, nextOpponent.id);
      return;
    }
    onNavigate(b.targetTab);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Campus Welcome Banner */}
      <section className="bs-panel-gold bs-speedlines flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4">
        <div className="flex items-center gap-3.5">
          {controlledPlayer && !isManager ? (
            <PlayerAvatar player={controlledPlayer} size={58} showOvrBadge showRarity />
          ) : (
            <TeamCrest orgId={org.id} shortCode={org.shortCode} size={58} />
          )}
          <div>
            <span className="-skew-x-6 inline-block rounded bg-yellow-300 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950 uppercase">
              🏟️ ESPORTS STADIUM CAMPUS · S{state.date.season} W{state.date.week}
            </span>
            <h1 className="mt-1 text-xl font-black italic tracking-tight text-white drop-shadow">
              {org.name} — Interactive Complex
            </h1>
            <p className="text-xs font-medium text-sky-200">
              Klik gedung di peta stadion untuk mulai bertanding, latihan di GH, rekrut superstar, atau cek liga!
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onNavigate('LEADERBOARD')}
            className="bs-btn-cyan -skew-x-6 rounded-xl px-4 py-2.5 text-xs font-black uppercase disabled:opacity-50"
          >
            🌐 Global Leaderboard
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onNavigate('GACHA_DLC')}
            className="bs-btn-rose -skew-x-6 rounded-xl px-4 py-2.5 text-xs font-black uppercase disabled:opacity-50"
          >
            🎰 Gacha & DLC (💎 {(state.gachaDlc?.apexGems ?? 0).toLocaleString('en-US')})
          </button>
          {nextFixture && nextOpponent ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPlayFixture(nextFixture.division, nextOpponent.id)}
              className="bs-btn-gold -skew-x-6 rounded-xl px-5 py-2.5 text-xs font-black uppercase disabled:opacity-50"
            >
              ⚡ PLAY MATCHDAY vs {nextOpponent.shortCode} ▶
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onNavigate('MATCH')}
              className="bs-btn-cyan -skew-x-6 rounded-xl px-4 py-2.5 text-xs font-black uppercase disabled:opacity-50"
            >
              🏟️ Masuk Arena Match
            </button>
          )}
        </div>
      </section>

      {/* INTERACTIVE 2D ISOMETRIC STADIUM CAMPUS MAP */}
      <section className="bs-panel relative overflow-hidden rounded-3xl p-3 sm:p-4">
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border-2 border-sky-400/50 bg-[#0b2545] shadow-inner sm:aspect-[16/9]">
          {/* Illustrated Esports Campus Landscape & Buildings SVG */}
          <svg
            viewBox="0 0 1000 562"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full select-none"
            aria-label="Interactive Esports Stadium Campus Map"
          >
            <defs>
              <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={themeColors.skyTop} />
                <stop offset="42%" stopColor={themeColors.skyMid} />
                <stop offset="100%" stopColor={themeColors.skyBot} />
              </linearGradient>
              <linearGradient id="turfGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={themeColors.turf1} />
                <stop offset="50%" stopColor={themeColors.turf2} />
                <stop offset="100%" stopColor={themeColors.turf3} />
              </linearGradient>
              <linearGradient id="stadiumRoof" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f8fafc" />
                <stop offset="100%" stopColor="#94a3b8" />
              </linearGradient>
              <linearGradient id="goldRoof" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
              <radialGradient id="spotlight" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fef08a" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#fef08a" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Vibrant Sky & Horizon */}
            <rect width="1000" height="562" fill="url(#skyGrad)" />
            <ellipse cx="500" cy="360" rx="580" ry="260" fill="url(#turfGrad)" />

            {/* Stadium Turf Mowed Stripes */}
            <g opacity="0.12" fill="#ffffff">
              <polygon points="0,280 1000,190 1000,230 0,320" />
              <polygon points="0,370 1000,280 1000,320 0,410" />
              <polygon points="0,460 1000,370 1000,410 0,500" />
            </g>

            {/* Distant City Silhouette */}
            <g fill="#0c2454" opacity="0.55">
              <rect x="20" y="95" width="42" height="90" />
              <rect x="70" y="70" width="35" height="115" />
              <rect x="120" y="105" width="50" height="80" />
              <rect x="830" y="80" width="46" height="105" />
              <rect x="885" y="60" width="40" height="125" />
              <rect x="935" y="95" width="48" height="90" />
            </g>

            {/* Floating Arcade Blimp */}
            <g className="animate-float-idle">
              <ellipse cx="215" cy="72" rx="46" ry="18" fill="#facc15" stroke="#0f172a" strokeWidth="3" />
              <path d="M169,72 L154,60 L158,84 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="2.5" />
              <rect x="200" y="88" width="28" height="8" rx="3" fill="#0f172a" />
              <text x="216" y="77" textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="900">
                APEX TV
              </text>
            </g>

            {/* Connecting Campus Plaza Roads */}
            <g stroke="#cbd5e1" strokeWidth="18" strokeLinecap="round" fill="none" opacity="0.72">
              <path d="M500,200 L500,420" />
              <path d="M500,310 L200,295" />
              <path d="M500,310 L800,265" />
              <path d="M500,360 L240,440" />
              <path d="M500,360 L775,415" />
            </g>
            <g stroke={themeColors.roadDash} strokeWidth="2.5" strokeDasharray="10 8" fill="none" opacity="0.85">
              <path d="M500,200 L500,420" />
              <path d="M500,310 L200,295" />
              <path d="M500,310 L800,265" />
              <path d="M500,360 L240,440" />
              <path d="M500,360 L775,415" />
            </g>

            {/* Central Fountain Plaza */}
            <ellipse cx="500" cy="325" rx="58" ry="26" fill="#334155" stroke="#facc15" strokeWidth="3" />
            <ellipse cx="500" cy="325" rx="36" ry="15" fill="#38bdf8" />
            <ellipse cx="500" cy="323" rx="14" ry="6" fill="#e0f2fe" />

            {/* Decorative Campus Trees */}
            {[
              [345, 225], [655, 220], [375, 390], [630, 385], [95, 385], [910, 355],
            ].map(([tx, ty], i) => (
              <g key={i}>
                <ellipse cx={tx} cy={ty + 14} rx="14" ry="6" fill="#052e16" opacity="0.5" />
                <circle cx={tx} cy={ty} r="15" fill="#22c55e" stroke="#0f172a" strokeWidth="2.5" />
                <circle cx={tx - 5} cy={ty - 4} r="5" fill="#86efac" opacity="0.65" />
              </g>
            ))}

            {/* ===== BUILDING 1: MAIN MATCH VENUE (CENTER TOP) ===== */}
            <g>
              <circle cx="385" cy="86" r="56" fill="url(#spotlight)" />
              <circle cx="615" cy="86" r="56" fill="url(#spotlight)" />
              {/* Floodlight Towers */}
              <path d="M398,145 L385,82 M602,145 L615,82" stroke="#1e293b" strokeWidth="6" />
              <rect x="370" y="72" width="30" height="14" rx="4" fill="#fef08a" stroke="#0f172a" strokeWidth="2.5" />
              <rect x="600" y="72" width="30" height="14" rx="4" fill="#fef08a" stroke="#0f172a" strokeWidth="2.5" />

              {/* Stadium Base & Dome */}
              <ellipse cx="500" cy="184" rx="138" ry="48" fill="#0f172a" opacity="0.45" />
              <path
                d="M366,172 L366,136 C366,92 634,92 634,136 L634,172 C634,205 366,205 366,172 Z"
                fill="#1d4ed8"
                stroke="#0f172a"
                strokeWidth="4"
              />
              <ellipse cx="500" cy="134" rx="132" ry="42" fill="url(#stadiumRoof)" stroke="#0f172a" strokeWidth="4" />
              <ellipse cx="500" cy="134" rx="84" ry="24" fill="#0ea5e9" stroke="#facc15" strokeWidth="3.5" />
              {/* Stadium Entrance LED */}
              <rect x="454" y="168" width="92" height="24" rx="6" fill="#0f172a" stroke="#facc15" strokeWidth="2.5" />
              <text x="500" y="184" textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="900">
                APEX ARENA
              </text>
            </g>

            {/* ===== BUILDING 2: GAMING HOUSE (GH) - LEFT MIDDLE ===== */}
            <g>
              <ellipse cx="190" cy="304" rx="88" ry="28" fill="#0f172a" opacity="0.4" />
              <rect x="115" y="232" width="150" height="70" rx="10" fill="#0f766e" stroke="#0f172a" strokeWidth="4" />
              <polygon points="105,236 190,192 275,236" fill="#34d399" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" />
              {/* Glowing Gaming Windows */}
              <rect x="132" y="250" width="34" height="22" rx="4" fill="#38bdf8" stroke="#0f172a" strokeWidth="2.5" />
              <rect x="214" y="250" width="34" height="22" rx="4" fill="#38bdf8" stroke="#0f172a" strokeWidth="2.5" />
              <rect x="176" y="262" width="28" height="40" rx="4" fill="#fde047" stroke="#0f172a" strokeWidth="2.5" />
              {/* Roof Neon Sign */}
              <rect x="155" y="208" width="70" height="18" rx="5" fill="#0f172a" stroke="#4ade80" strokeWidth="2" />
              <text x="190" y="221" textAnchor="middle" fill="#4ade80" fontSize="10" fontWeight="900">
                GH · DRILL
              </text>
            </g>

            {/* ===== BUILDING 3: LEAGUE COLOSSEUM - RIGHT TOP ===== */}
            <g>
              <ellipse cx="810" cy="268" rx="86" ry="26" fill="#0f172a" opacity="0.4" />
              <rect x="738" y="200" width="144" height="68" rx="12" fill="#b45309" stroke="#0f172a" strokeWidth="4" />
              <path d="M730,204 C730,152 890,152 890,204 Z" fill="url(#goldRoof)" stroke="#0f172a" strokeWidth="4" />
              <rect x="762" y="220" width="18" height="44" rx="4" fill="#fef08a" stroke="#0f172a" strokeWidth="2" />
              <rect x="801" y="220" width="18" height="44" rx="4" fill="#fef08a" stroke="#0f172a" strokeWidth="2" />
              <rect x="840" y="220" width="18" height="44" rx="4" fill="#fef08a" stroke="#0f172a" strokeWidth="2" />
            </g>

            {/* ===== BUILDING 4: SUPERSTAR DORMS - BOTTOM LEFT ===== */}
            <g>
              <ellipse cx="230" cy="466" rx="82" ry="24" fill="#0f172a" opacity="0.42" />
              <rect x="162" y="388" width="136" height="78" rx="10" fill="#1e3a8a" stroke="#0f172a" strokeWidth="4" />
              <rect x="154" y="378" width="152" height="18" rx="6" fill="#38bdf8" stroke="#0f172a" strokeWidth="3.5" />
              <rect x="178" y="408" width="26" height="18" rx="3" fill="#bae6fd" stroke="#0f172a" strokeWidth="2" />
              <rect x="217" y="408" width="26" height="18" rx="3" fill="#bae6fd" stroke="#0f172a" strokeWidth="2" />
              <rect x="256" y="408" width="26" height="18" rx="3" fill="#bae6fd" stroke="#0f172a" strokeWidth="2" />
              <rect x="212" y="436" width="36" height="30" rx="4" fill="#facc15" stroke="#0f172a" strokeWidth="2.5" />
            </g>

            {/* ===== BUILDING 5: COACH HQ & MIA LAB - BOTTOM CENTER ===== */}
            <g>
              <ellipse cx="500" cy="458" rx="86" ry="24" fill="#0f172a" opacity="0.42" />
              <rect x="428" y="386" width="144" height="70" rx="14" fill="#581c87" stroke="#0f172a" strokeWidth="4" />
              <ellipse cx="500" cy="386" rx="68" ry="22" fill="#c084fc" stroke="#0f172a" strokeWidth="3.5" />
              <line x1="500" y1="364" x2="500" y2="338" stroke="#facc15" strokeWidth="4" />
              <circle cx="500" cy="336" r="7" fill="#38bdf8" stroke="#0f172a" strokeWidth="2.5" />
              <rect x="454" y="408" width="92" height="22" rx="6" fill="#0f172a" stroke="#e879f9" strokeWidth="2" />
              <text x="500" y="423" textAnchor="middle" fill="#f0abfc" fontSize="10" fontWeight="900">
                MIA LAB · HQ
              </text>
            </g>

            {/* ===== BUILDING 6: TRANSFER PLAZA TOWER - BOTTOM RIGHT ===== */}
            <g>
              <ellipse cx="780" cy="444" rx="84" ry="24" fill="#0f172a" opacity="0.42" />
              <rect x="720" y="346" width="120" height="98" rx="10" fill="#0369a1" stroke="#0f172a" strokeWidth="4" />
              <rect x="738" y="328" width="84" height="22" rx="6" fill="#facc15" stroke="#0f172a" strokeWidth="3.5" />
              <g fill="#7dd3fc" stroke="#0f172a" strokeWidth="2">
                <rect x="736" y="362" width="24" height="16" rx="3" />
                <rect x="768" y="362" width="24" height="16" rx="3" />
                <rect x="800" y="362" width="24" height="16" rx="3" />
                <rect x="736" y="388" width="24" height="16" rx="3" />
                <rect x="768" y="388" width="24" height="16" rx="3" />
                <rect x="800" y="388" width="24" height="16" rx="3" />
              </g>
              <rect x="762" y="414" width="36" height="30" rx="4" fill="#0f172a" stroke="#facc15" strokeWidth="2.5" />
            </g>
          </svg>

          {/* CLICKABLE ARCADE BUILDING PINS OVERLAID ON MAP */}
          {buildings.map((b) => {
            const isHovered = hoveredId === b.id;
            return (
              <button
                key={b.id}
                type="button"
                disabled={busy}
                onMouseEnter={() => setHoveredId(b.id)}
                onFocus={() => setHoveredId(b.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => handleBuildingClick(b)}
                style={{ left: `${b.leftPct}%`, top: `${b.topPct}%` }}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition duration-150 focus:outline-none ${
                  isHovered ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                }`}
              >
                <div
                  className={`flex flex-col items-center rounded-2xl border-2 bg-slate-950/92 px-2.5 py-1.5 shadow-[0_5px_0_rgba(2,6,23,0.85)] backdrop-blur-sm sm:px-3.5 sm:py-2 ${b.accentBorder}`}
                >
                  {b.badgeHot && (
                    <span className="mb-0.5 animate-bounce -skew-x-6 rounded bg-gradient-to-r from-yellow-300 to-amber-500 px-1.5 py-0.2 font-mono text-[8px] font-black text-slate-950 uppercase sm:text-[9px]">
                      {b.badgeText}
                    </span>
                  )}
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm sm:text-base">{b.icon}</span>
                    <span className="whitespace-nowrap text-[10px] font-black tracking-wide text-white group-hover:text-yellow-300 sm:text-xs">
                      {b.name}
                    </span>
                  </div>
                  {!b.badgeHot && (
                    <span className="mt-0.5 hidden font-mono text-[9px] font-bold text-sky-300 sm:block">
                      {b.badgeText}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Live Selected / Hovered Building Info Strip */}
        <div className="bs-subcard mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">{activePreview.icon}</span>
            <div>
              <span className="font-black text-yellow-300 uppercase">{activePreview.name}</span>
              <p className="text-[11px] text-blue-100">{activePreview.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleBuildingClick(activePreview)}
            className="bs-btn-gold -skew-x-6 rounded-xl px-4 py-1.5 text-[11px] font-black uppercase"
          >
            Masuk Gedung →
          </button>
        </div>
      </section>

      {/* MOBILE-FRIENDLY QUICK BUILDING DIRECTORY CARDS */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {buildings.map((b) => (
          <button
            key={b.id}
            type="button"
            disabled={busy}
            onMouseEnter={() => setHoveredId(b.id)}
            onClick={() => handleBuildingClick(b)}
            className={`bs-panel group flex items-center justify-between gap-3 rounded-2xl border-2 p-3.5 text-left transition hover:-translate-y-0.5 ${b.accentBorder}`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-400/40 bg-slate-950/90 text-xl shadow-inner">
                {b.icon}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-black text-white group-hover:text-yellow-300">
                    {b.name}
                  </span>
                </div>
                <div className="mt-0.5 line-clamp-1 text-[11px] text-blue-200/85">{b.subtitle}</div>
              </div>
            </div>
            <span
              className={`shrink-0 -skew-x-6 rounded px-2 py-0.5 font-mono text-[9px] font-black uppercase ${
                b.badgeHot
                  ? 'bg-yellow-300 text-slate-950'
                  : 'bg-blue-950 text-sky-300 border border-sky-400/40'
              }`}
            >
              {b.badgeText}
            </span>
          </button>
        ))}
      </section>
    </div>
  );
};
