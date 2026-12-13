import React from 'react';
import { getPlayerAverageStat } from '../../core/orgOperations';
import { getNationalityInfo } from '../../core/playerGenerator';
import { PlayerEntity } from '../../types/division';
import { getOrgBrandTheme, hashString } from '../assets/orgBranding';

interface PlayerAvatarProps {
  player: PlayerEntity;
  size?: number;
  showOvrBadge?: boolean;
  showFlag?: boolean;
  animated?: boolean;
  className?: string;
}

const SKIN_TONES = ['#fde0c4', '#f1c29b', '#e0a97f', '#c68658', '#8d5524', '#6b3e26'];
const HAIR_COLORS = ['#0f172a', '#27272a', '#451a03', '#713f12', '#1e3a8a', '#991b1b', '#e2e8f0'];

function getOvrTierStyle(ovr: number, potential: number): {
  ring: string;
  bgFrom: string;
  bgTo: string;
  badge: string;
  isHolo: boolean;
} {
  if (ovr >= 82) {
    return {
      ring: '#fbbf24',
      bgFrom: '#451a03',
      bgTo: '#0f172a',
      badge: 'bg-amber-400 text-slate-950',
      isHolo: true,
    };
  }
  if (ovr >= 72 || potential >= 90) {
    return {
      ring: '#22d3ee',
      bgFrom: '#083344',
      bgTo: '#0f172a',
      badge: 'bg-cyan-400 text-slate-950',
      isHolo: potential >= 90,
    };
  }
  if (ovr >= 60) {
    return {
      ring: '#34d399',
      bgFrom: '#064e3b',
      bgTo: '#0f172a',
      badge: 'bg-emerald-400 text-slate-950',
      isHolo: false,
    };
  }
  return {
    ring: '#64748b',
    bgFrom: '#1e293b',
    bgTo: '#020617',
    badge: 'bg-slate-600 text-white',
    isHolo: false,
  };
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  player,
  size = 56,
  showOvrBadge = true,
  showFlag = false,
  animated = true,
  className = '',
}) => {
  const seed = hashString(player.id + player.name);
  const skin = SKIN_TONES[seed % SKIN_TONES.length];
  const hairColor = HAIR_COLORS[(seed >> 3) % HAIR_COLORS.length];
  const hairStyle = (seed >> 6) % 6;
  const hasGlasses = ((seed >> 9) % 5) === 0;
  const hasVisor = ((seed >> 11) % 8) === 0;

  const orgTheme = getOrgBrandTheme(player.orgId);
  const ovr = getPlayerAverageStat(player);
  const tierStyle = getOvrTierStyle(ovr, player.potential);
  const bgId = `av_bg_${player.id.replace(/[^a-zA-Z0-9]/g, '')}_${size}`;
  const nat = getNationalityInfo(player.nationality);

  const renderHair = () => {
    switch (hairStyle) {
      case 0:
        return (
          <path
            d="M27,46 C26,24 38,16 50,17 C62,16 74,24 73,46 L70,34 L62,28 L55,34 L48,25 L40,33 L32,30 Z"
            fill={hairColor}
          />
        );
      case 1:
        return (
          <path
            d="M27,48 C26,22 40,16 54,18 C68,20 74,30 73,48 C68,36 58,31 44,33 C36,34 31,40 27,48 Z"
            fill={hairColor}
          />
        );
      case 2:
        return (
          <path
            d="M24,62 C23,28 34,17 50,17 C66,17 77,28 76,62 L71,62 L70,35 C62,29 54,28 50,33 C46,28 38,29 30,35 L29,62 Z"
            fill={hairColor}
          />
        );
      case 3:
        return (
          <path
            d="M29,42 C29,24 38,19 50,19 C62,19 71,24 71,42 C66,31 58,28 50,28 C42,28 34,31 29,42 Z"
            fill={hairColor}
          />
        );
      case 4:
        return (
          <path
            d="M26,47 C26,23 36,16 50,16 C64,16 74,23 74,47 C68,37 63,36 58,39 C53,35 47,35 42,39 C37,36 32,37 26,47 Z"
            fill={hairColor}
          />
        );
      default:
        return (
          <path
            d="M28,45 C27,26 35,14 52,15 C67,16 73,26 72,45 C68,34 62,27 50,27 C38,27 32,34 28,45 Z"
            fill={hairColor}
          />
        );
    }
  };

  const mouthPath =
    player.morale >= 68
      ? 'M43,63 Q50,68 57,63'
      : player.morale <= 40
        ? 'M44,66 Q50,62 56,66'
        : 'M44,64 L56,64';

  return (
    <div
      className={`relative inline-flex shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <div
        className="relative h-full w-full overflow-hidden rounded-xl border-2 shadow-lg"
        style={{ borderColor: tierStyle.ring }}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 100 100"
          className="h-full w-full"
        >
          <defs>
            <radialGradient id={bgId} cx="50%" cy="35%" r="70%">
              <stop offset="0%" stopColor={tierStyle.bgFrom} />
              <stop offset="100%" stopColor={tierStyle.bgTo} />
            </radialGradient>
          </defs>

          <rect width="100" height="100" fill={`url(#${bgId})`} />
          <path d="M0,78 L100,62 L100,100 L0,100 Z" fill={orgTheme.primary} opacity="0.14" />

          {/* Character Group with subtle idle breathing */}
          <g className={animated ? 'animate-float-idle' : ''}>
            <path d="M12,100 C16,78 30,74 50,74 C70,74 84,78 88,100 Z" fill={orgTheme.secondary} />
            <path d="M24,100 L35,76 L50,83 L65,76 L76,100 Z" fill={orgTheme.primary} opacity="0.92" />
            <path d="M38,75 L50,86 L62,75" fill="none" stroke={orgTheme.accent} strokeWidth="2.5" />

            <rect x="43" y="66" width="14" height="13" rx="5" fill={skin} />

            <path
              d="M23,50 C23,18 77,18 77,50"
              fill="none"
              stroke="#1e293b"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M26,48 C26,22 74,22 74,48"
              fill="none"
              stroke={orgTheme.primary}
              strokeWidth="1.6"
              opacity="0.85"
            />

            <rect x="30" y="27" width="40" height="44" rx="18" fill={skin} />
            {renderHair()}

            <g fill="#0f172a">
              <rect x="37" y="43" width="8" height="2" rx="1" />
              <rect x="55" y="43" width="8" height="2" rx="1" />
              <circle cx="41" cy="50" r="2.6" />
              <circle cx="59" cy="50" r="2.6" />
              <circle cx="42" cy="49" r="0.85" fill="#ffffff" />
              <circle cx="60" cy="49" r="0.85" fill="#ffffff" />
            </g>

            {hasVisor ? (
              <rect
                x="33"
                y="45"
                width="34"
                height="9"
                rx="4"
                fill={orgTheme.primary}
                opacity="0.45"
                stroke={orgTheme.accent}
                strokeWidth="1.2"
              />
            ) : hasGlasses ? (
              <g fill="none" stroke="#e2e8f0" strokeWidth="1.6" opacity="0.85">
                <rect x="35" y="46" width="12" height="8" rx="2" />
                <rect x="53" y="46" width="12" height="8" rx="2" />
                <line x1="47" y1="50" x2="53" y2="50" />
              </g>
            ) : null}

            <path d={mouthPath} fill="none" stroke="#7c2d12" strokeWidth="2.2" strokeLinecap="round" />

            {/* Headset Earcups + Pulsing LED Strips */}
            <rect x="20" y="42" width="10" height="20" rx="4" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
            <rect x="70" y="42" width="10" height="20" rx="4" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
            <rect
              x="22"
              y="47"
              width="3"
              height="10"
              rx="1.5"
              fill={orgTheme.primary}
              className={animated ? 'animate-led-pulse' : ''}
            />
            <rect
              x="75"
              y="47"
              width="3"
              height="10"
              rx="1.5"
              fill={orgTheme.primary}
              className={animated ? 'animate-led-pulse' : ''}
            />
            <path d="M25,58 Q30,68 42,66" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
            <circle cx="43" cy="66" r="2" fill={orgTheme.accent} />
          </g>
        </svg>

        {/* Holographic Foil Sweep for Elite / Wonderkid Players */}
        {animated && tierStyle.isHolo && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="animate-holo-shine h-full w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          </div>
        )}
      </div>

      {showFlag && (
        <span
          title={nat.label}
          className="absolute -top-1.5 -left-1.5 rounded-md border border-slate-700 bg-slate-950 px-1 text-[10px] leading-tight shadow"
        >
          {nat.flag}
        </span>
      )}

      {showOvrBadge && (
        <span
          className={`absolute -right-1.5 -bottom-1.5 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-black shadow ${tierStyle.badge}`}
        >
          {ovr}
        </span>
      )}
    </div>
  );
};
