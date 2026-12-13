import React from 'react';
import { getPlayerAverageStat } from '../../core/orgOperations';
import { getNationalityInfo } from '../../core/playerGenerator';
import { PlayerEntity } from '../../types/division';
import { getPlayerRarity, getStatGrade } from '../assets/arcadeGrades';
import { getOrgBrandTheme, hashString } from '../assets/orgBranding';

interface PlayerAvatarProps {
  player: PlayerEntity;
  size?: number;
  showOvrBadge?: boolean;
  showFlag?: boolean;
  showRarity?: boolean;
  animated?: boolean;
  className?: string;
}

const SKIN_TONES = ['#ffe4cc', '#ffd1ad', '#f0b68a', '#d69566', '#a4643c', '#7c4728'];
const ANIME_HAIR_COLORS = [
  '#1e293b',
  '#b91c1c',
  '#1d4ed8',
  '#7e22ce',
  '#d97706',
  '#0f766e',
  '#e2e8f0',
  '#db2777',
];
const EYE_COLORS = ['#2563eb', '#dc2626', '#059669', '#9333ea', '#d97706', '#0284c7'];

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  player,
  size = 56,
  showOvrBadge = true,
  showFlag = false,
  showRarity = false,
  animated = true,
  className = '',
}) => {
  const seed = hashString(player.id + player.name);
  const skin = SKIN_TONES[seed % SKIN_TONES.length];
  const hairColor = ANIME_HAIR_COLORS[(seed >>> 3) % ANIME_HAIR_COLORS.length];
  const eyeColor = EYE_COLORS[(seed >>> 6) % EYE_COLORS.length];
  const hairStyle = (seed >>> 9) % 6;
  const hasGlasses = ((seed >>> 12) % 6) === 0;
  const hasVisor = ((seed >>> 14) % 7) === 0;
  const hasHeadband = ((seed >>> 16) % 4) === 0;

  const orgTheme = getOrgBrandTheme(player.orgId);
  const ovr = getPlayerAverageStat(player);
  const rarity = getPlayerRarity(ovr, player.potential);
  const ovrGrade = getStatGrade(ovr);
  const bgId = `bs_av_${player.id.replace(/[^a-zA-Z0-9]/g, '')}_${size}`;
  const nat = getNationalityInfo(player.nationality);

  const renderAnimeHair = () => {
    switch (hairStyle) {
      case 0: // Shonen spiky hero hair
        return (
          <path
            d="M22,50 C19,25 32,12 50,13 C68,12 81,25 78,50 L73,37 L67,29 L60,39 L53,24 L44,38 L36,28 L27,38 Z"
            fill={hairColor}
            stroke="#0f172a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        );
      case 1: // Swept ace bangs
        return (
          <path
            d="M23,52 C20,23 36,12 56,14 C72,16 80,29 77,52 C71,38 61,32 46,35 C37,37 30,42 23,52 Z"
            fill={hairColor}
            stroke="#0f172a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        );
      case 2: // Long stylish anime framing
        return (
          <path
            d="M20,66 C19,27 32,13 50,13 C68,13 81,27 80,66 L73,66 L71,36 C63,29 54,28 50,35 C46,28 37,29 29,36 L27,66 Z"
            fill={hairColor}
            stroke="#0f172a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        );
      case 3: // High twin-spike arcade hair
        return (
          <path
            d="M24,48 L18,28 L34,24 L48,10 L58,23 L76,18 L72,34 L77,48 C70,35 61,30 50,31 C39,30 30,35 24,48 Z"
            fill={hairColor}
            stroke="#0f172a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        );
      case 4: // Fluffy idol fringe
        return (
          <path
            d="M22,50 C22,22 34,13 50,13 C66,13 78,22 78,50 C71,38 64,37 59,41 C53,35 47,35 41,41 C36,37 29,38 22,50 Z"
            fill={hairColor}
            stroke="#0f172a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        );
      default: // Wild side-sweep
        return (
          <path
            d="M24,48 C23,24 35,12 54,13 C70,14 78,26 76,48 C70,35 62,28 49,29 C37,29 30,36 24,48 Z"
            fill={hairColor}
            stroke="#0f172a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        );
    }
  };

  // Expressive anime mouth based on morale
  const renderMouth = () => {
    if (player.morale >= 68) {
      return (
        <path
          d="M42,63 Q50,71 58,63 Z"
          fill="#ffffff"
          stroke="#0f172a"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      );
    }
    if (player.morale <= 40) {
      return (
        <path
          d="M44,67 Q50,62 56,67"
          fill="none"
          stroke="#0f172a"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      );
    }
    return (
      <path
        d="M44,65 Q50,67 56,64"
        fill="none"
        stroke="#0f172a"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    );
  };

  return (
    <div
      className={`relative inline-flex shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <div
        className="relative h-full w-full overflow-hidden rounded-2xl border-[2.5px] shadow-[0_4px_0_rgba(2,6,23,0.65)]"
        style={{ borderColor: rarity.ringHex }}
      >
        <svg width={size} height={size} viewBox="0 0 100 100" className="h-full w-full">
          <defs>
            <radialGradient id={bgId} cx="50%" cy="32%" r="72%">
              <stop offset="0%" stopColor={rarity.bgFrom} />
              <stop offset="100%" stopColor={rarity.bgTo} />
            </radialGradient>
          </defs>

          {/* Sunburst comic backdrop */}
          <rect width="100" height="100" fill={`url(#${bgId})`} />
          <polygon points="50,50 0,0 26,0" fill="#ffffff" opacity="0.08" />
          <polygon points="50,50 100,0 74,0" fill="#ffffff" opacity="0.08" />
          <polygon points="50,50 100,60 100,90" fill={orgTheme.primary} opacity="0.18" />
          <polygon points="50,50 0,60 0,90" fill={orgTheme.primary} opacity="0.18" />

          {/* Animated Anime Character */}
          <g className={animated ? 'animate-float-idle' : ''}>
            {/* Jersey & V-Collar */}
            <path
              d="M10,100 C14,77 29,73 50,73 C71,73 86,77 90,100 Z"
              fill={orgTheme.primary}
              stroke="#0f172a"
              strokeWidth="2.8"
            />
            <path d="M25,100 L35,76 L50,86 L65,76 L75,100 Z" fill={orgTheme.secondary} />
            <path
              d="M36,75 L50,88 L64,75"
              fill="none"
              stroke="#facc15"
              strokeWidth="3"
              strokeLinecap="round"
            />

            {/* Neck */}
            <rect x="43" y="65" width="14" height="13" rx="5" fill={skin} stroke="#0f172a" strokeWidth="2" />

            {/* Headset Arch */}
            <path
              d="M20,52 C20,16 80,16 80,52"
              fill="none"
              stroke="#0f172a"
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            <path
              d="M22,50 C22,20 78,20 78,50"
              fill="none"
              stroke={orgTheme.primary}
              strokeWidth="3"
              strokeLinecap="round"
            />

            {/* Chibi Anime Head */}
            <rect
              x="27"
              y="26"
              width="46"
              height="45"
              rx="20"
              fill={skin}
              stroke="#0f172a"
              strokeWidth="2.6"
            />

            {/* Rosy Anime Cheeks */}
            <ellipse cx="34" cy="58" rx="4.5" ry="2.2" fill="#fb7185" opacity="0.45" />
            <ellipse cx="66" cy="58" rx="4.5" ry="2.2" fill="#fb7185" opacity="0.45" />

            {/* Big Expressive Anime Eyes */}
            <g>
              {/* Left Eye */}
              <ellipse cx="39" cy="50" rx="5.2" ry="6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
              <circle cx="39.5" cy="50.5" r="3.6" fill={eyeColor} />
              <circle cx="39.5" cy="51" r="1.8" fill="#0f172a" />
              <circle cx="41.2" cy="48.2" r="1.6" fill="#ffffff" />
              <circle cx="37.8" cy="52.5" r="0.8" fill="#ffffff" />

              {/* Right Eye */}
              <ellipse cx="61" cy="50" rx="5.2" ry="6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
              <circle cx="60.5" cy="50.5" r="3.6" fill={eyeColor} />
              <circle cx="60.5" cy="51" r="1.8" fill="#0f172a" />
              <circle cx="62.2" cy="48.2" r="1.6" fill="#ffffff" />
              <circle cx="58.8" cy="52.5" r="0.8" fill="#ffffff" />
            </g>

            {/* Optional Cyber Visor / Glasses */}
            {hasVisor ? (
              <rect
                x="30"
                y="44"
                width="40"
                height="11"
                rx="5"
                fill={orgTheme.primary}
                opacity="0.42"
                stroke="#facc15"
                strokeWidth="1.8"
              />
            ) : hasGlasses ? (
              <g fill="none" stroke="#0f172a" strokeWidth="2.2">
                <rect x="32" y="44" width="14" height="11" rx="3" fill="rgba(255,255,255,0.18)" />
                <rect x="54" y="44" width="14" height="11" rx="3" fill="rgba(255,255,255,0.18)" />
                <line x1="46" y1="49" x2="54" y2="49" />
              </g>
            ) : null}

            {/* Hair on top */}
            {renderAnimeHair()}

            {/* Optional Sports Headband */}
            {hasHeadband && (
              <rect
                x="26"
                y="31"
                width="48"
                height="5.5"
                rx="2.5"
                fill="#facc15"
                stroke="#0f172a"
                strokeWidth="1.6"
              />
            )}

            {/* Mouth */}
            {renderMouth()}

            {/* Chunky Arcade Gaming Earcups + Mic */}
            <rect
              x="17"
              y="41"
              width="11"
              height="22"
              rx="5"
              fill="#1e293b"
              stroke="#0f172a"
              strokeWidth="2.2"
            />
            <rect
              x="72"
              y="41"
              width="11"
              height="22"
              rx="5"
              fill="#1e293b"
              stroke="#0f172a"
              strokeWidth="2.2"
            />
            <rect
              x="20"
              y="46"
              width="3.5"
              height="12"
              rx="1.8"
              fill="#38bdf8"
              className={animated ? 'animate-led-pulse' : ''}
            />
            <rect
              x="76.5"
              y="46"
              width="3.5"
              height="12"
              rx="1.8"
              fill="#38bdf8"
              className={animated ? 'animate-led-pulse' : ''}
            />
            <path d="M23,59 Q30,70 42,67" fill="none" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="43" cy="67" r="2.4" fill="#facc15" stroke="#0f172a" strokeWidth="1" />
          </g>
        </svg>

        {/* Holographic Foil Sweep for UR / SSR Players */}
        {animated && rarity.isHolo && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="animate-holo-shine h-full w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
          </div>
        )}
      </div>

      {showFlag && (
        <span
          title={nat.label}
          className="absolute -top-1.5 -left-1.5 rounded-md border border-blue-400/60 bg-slate-950 px-1 text-[10px] leading-tight shadow"
        >
          {nat.flag}
        </span>
      )}

      {showRarity && (
        <span
          className={`absolute -top-1.5 -right-1.5 -skew-x-6 rounded border px-1.5 py-0.2 font-mono text-[9px] font-black shadow ${rarity.badgeClass}`}
        >
          {rarity.tier}
        </span>
      )}

      {showOvrBadge && (
        <span
          className={`absolute -right-1.5 -bottom-1.5 -skew-x-6 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-black shadow ${ovrGrade.pillClass}`}
        >
          {ovr}
        </span>
      )}
    </div>
  );
};
