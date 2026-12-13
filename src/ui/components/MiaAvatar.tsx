import React from 'react';
import { MiaMood } from '../../types/mia';

interface MiaAvatarProps {
  mood?: MiaMood;
  size?: number;
}

const MOOD_COLORS: Record<MiaMood, { primary: string; glow: string }> = {
  CRISIS: { primary: '#f43f5e', glow: '#881337' },
  WARNING: { primary: '#f59e0b', glow: '#78350f' },
  STRATEGIC: { primary: '#22d3ee', glow: '#164e63' },
  ANALYTICAL: { primary: '#818cf8', glow: '#312e81' },
  CONFIDENT: { primary: '#34d399', glow: '#064e3b' },
};

export const MiaAvatar: React.FC<MiaAvatarProps> = ({ mood = 'STRATEGIC', size = 42 }) => {
  const c = MOOD_COLORS[mood];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="shrink-0"
      aria-label="MIA AI Core"
    >
      <circle cx="50" cy="50" r="46" fill="#020617" stroke={c.primary} strokeWidth="2.5" opacity="0.9" />
      <circle cx="50" cy="50" r="36" fill={c.glow} opacity="0.45" />
      <polygon
        points="50,16 78,32 78,68 50,84 22,68 22,32"
        fill="none"
        stroke={c.primary}
        strokeWidth="2"
        strokeDasharray="8 4"
      />
      <circle cx="50" cy="50" r="16" fill={c.primary} opacity="0.25" />
      <circle cx="50" cy="50" r="9" fill={c.primary} />
      <circle cx="50" cy="50" r="3.5" fill="#ffffff" />
    </svg>
  );
};
