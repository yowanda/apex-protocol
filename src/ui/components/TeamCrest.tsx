import React from 'react';
import { getOrgBrandTheme } from '../assets/orgBranding';

interface TeamCrestProps {
  orgId?: string | null;
  shortCode?: string;
  size?: number;
  className?: string;
}

export const TeamCrest: React.FC<TeamCrestProps> = ({
  orgId,
  shortCode = 'FA',
  size = 44,
  className = '',
}) => {
  const theme = getOrgBrandTheme(orgId);
  const gradId = `bs_crest_${(orgId ?? 'fa').replace(/[^a-zA-Z0-9]/g, '')}_${size}`;

  const renderShape = () => {
    switch (theme.crestShape) {
      case 'HEX':
        return (
          <polygon
            points="50,5 91,27 91,73 50,95 9,73 9,27"
            fill={`url(#${gradId})`}
            stroke="#facc15"
            strokeWidth="4.5"
          />
        );
      case 'DIAMOND':
        return (
          <polygon
            points="50,4 94,50 50,96 6,50"
            fill={`url(#${gradId})`}
            stroke="#facc15"
            strokeWidth="4.5"
          />
        );
      case 'WING':
        return (
          <path
            d="M10,18 L50,7 L90,18 L83,64 L50,95 L17,64 Z"
            fill={`url(#${gradId})`}
            stroke="#facc15"
            strokeWidth="4.5"
          />
        );
      default:
        return (
          <path
            d="M15,11 H85 V54 C85,75 50,95 50,95 C50,95 15,75 15,54 Z"
            fill={`url(#${gradId})`}
            stroke="#facc15"
            strokeWidth="4.5"
          />
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 drop-shadow-[0_3px_6px_rgba(2,6,23,0.7)] ${className}`}
      aria-label={`Team crest ${shortCode}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={theme.primary} />
          <stop offset="100%" stopColor={theme.secondary} />
        </linearGradient>
      </defs>
      {renderShape()}
      {/* Specular arcade gloss highlight */}
      <path d="M22,22 L78,22 L66,46 L22,46 Z" fill="#ffffff" opacity="0.16" />
      <text
        x="50"
        y="59"
        textAnchor="middle"
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth="3.5"
        paintOrder="stroke"
        fontSize="24"
        fontWeight="900"
        fontStyle="italic"
        fontFamily="system-ui, sans-serif"
        letterSpacing="0.5"
      >
        {shortCode.slice(0, 4)}
      </text>
    </svg>
  );
};
