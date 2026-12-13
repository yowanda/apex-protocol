import React from 'react';
import { MiaMood } from '../../types/mia';

interface MiaAvatarProps {
  mood?: MiaMood;
  size?: number;
}

const MOOD_THEME: Record<MiaMood, { ring: string; bg: string; hair: string; visor: string }> = {
  CRISIS: { ring: '#fb7185', bg: '#4c0519', hair: '#f43f5e', visor: '#fda4af' },
  WARNING: { ring: '#facc15', bg: '#451a03', hair: '#f59e0b', visor: '#fde047' },
  STRATEGIC: { ring: '#38bdf8', bg: '#0c4a6e', hair: '#06b6d4', visor: '#7dd3fc' },
  ANALYTICAL: { ring: '#a78bfa', bg: '#2e1065', hair: '#8b5cf6', visor: '#ddd6fe' },
  CONFIDENT: { ring: '#4ade80', bg: '#052e16', hair: '#10b981', visor: '#86efac' },
};

export const MiaAvatar: React.FC<MiaAvatarProps> = ({ mood = 'STRATEGIC', size = 46 }) => {
  const c = MOOD_THEME[mood];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="shrink-0 overflow-hidden rounded-2xl border-2 shadow-[0_3px_0_rgba(2,6,23,0.6)]"
      style={{ borderColor: c.ring }}
      aria-label="MIA AI Trainer"
    >
      <rect width="100" height="100" fill={c.bg} />
      <polygon points="50,50 0,0 30,0" fill="#ffffff" opacity="0.1" />
      <polygon points="50,50 100,0 70,0" fill="#ffffff" opacity="0.1" />

      {/* Coach Jacket */}
      <path d="M14,100 C18,78 32,74 50,74 C68,74 82,78 86,100 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="2.5" />
      <path d="M36,75 L50,92 L64,75" fill="none" stroke={c.ring} strokeWidth="4" />

      {/* Anime Twin-Tail Hair Back */}
      <path d="M18,74 C10,56 14,34 26,28 L34,54 Z" fill={c.hair} stroke="#0f172a" strokeWidth="2.2" />
      <path d="M82,74 C90,56 86,34 74,28 L66,54 Z" fill={c.hair} stroke="#0f172a" strokeWidth="2.2" />

      {/* Face */}
      <rect x="29" y="27" width="42" height="43" rx="19" fill="#ffe4cc" stroke="#0f172a" strokeWidth="2.5" />
      <ellipse cx="36" cy="57" rx="4" ry="2" fill="#fb7185" opacity="0.5" />
      <ellipse cx="64" cy="57" rx="4" ry="2" fill="#fb7185" opacity="0.5" />

      {/* Big Anime Eyes */}
      <ellipse cx="40" cy="49" rx="4.5" ry="5.5" fill="#0f172a" />
      <circle cx="41.5" cy="47.2" r="1.8" fill="#ffffff" />
      <ellipse cx="60" cy="49" rx="4.5" ry="5.5" fill="#0f172a" />
      <circle cx="61.5" cy="47.2" r="1.8" fill="#ffffff" />

      {/* Cyber Visor Hairband */}
      <path
        d="M25,44 C26,22 38,14 50,15 C62,14 74,22 75,44 C68,33 59,30 50,35 C41,30 32,33 25,44 Z"
        fill={c.hair}
        stroke="#0f172a"
        strokeWidth="2.4"
      />
      <rect x="30" y="25" width="40" height="7" rx="3.5" fill={c.visor} stroke="#0f172a" strokeWidth="1.8" />

      {/* Smile */}
      <path
        d={mood === 'CRISIS' ? 'M45,63 Q50,59 55,63' : 'M43,61 Q50,67 57,61'}
        fill="none"
        stroke="#0f172a"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Headset */}
      <circle cx="24" cy="50" r="5" fill="#0f172a" stroke={c.ring} strokeWidth="2" />
      <circle cx="76" cy="50" r="5" fill="#0f172a" stroke={c.ring} strokeWidth="2" />
    </svg>
  );
};
