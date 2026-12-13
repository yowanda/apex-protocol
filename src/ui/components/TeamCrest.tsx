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
  const gradId = `crest_g_${(orgId ?? 'fa').replace(/[^a-zA-Z0-9]/g, '')}_${size}`;

  const renderShape = () => {
    switch (theme.crestShape) {
      case 'HEX':
        return (
          <polygon
            points="50,6 90,28 90,72 50,94 10,72 10,28"
            fill={`url(#${gradId})`}
            stroke={theme.primary}
            strokeWidth="4"
          />
        );
      case 'DIAMOND':
        return (
          <polygon
            points="50,5 93,50 50,95 7,50"
            fill={`url(#${gradId})`}
            stroke={theme.primary}
            strokeWidth="4"
          />
        );
      case 'WING':
        return (
          <path
            d="M12,18 L50,8 L88,18 L82,64 L50,94 L18,64 Z"
            fill={`url(#${gradId})`}
            stroke={theme.primary}
            strokeWidth="4"
          />
        );
      default:
        return (
          <path
            d="M16,12 H84 V54 C84,74 50,94 50,94 C50,94 16,74 16,54 Z"
            fill={`url(#${gradId})`}
            stroke={theme.primary}
            strokeWidth="4"
          />
        );
    }
  };

  const renderEmblem = () => {
    switch (theme.emblem) {
      case 'BOLT':
        return <polygon points="54,18 34,52 48,52 44,78 66,44 52,44" fill={theme.accent} opacity="0.28" />;
      case 'CROWN':
        return <polygon points="28,60 32,32 44,44 50,24 56,44 68,32 72,60" fill={theme.accent} opacity="0.28" />;
      case 'SWORD':
        return <path d="M50,18 L55,54 L64,58 L53,62 L50,80 L47,62 L36,58 L45,54 Z" fill={theme.accent} opacity="0.28" />;
      case 'EYE':
        return (
          <g opacity="0.28" fill={theme.accent}>
            <path d="M22,50 Q50,24 78,50 Q50,76 22,50 Z" />
            <circle cx="50" cy="50" r="9" fill={theme.secondary} />
          </g>
        );
      case 'WING':
        return <path d="M22,34 L48,46 L78,34 L68,58 L50,66 L32,58 Z" fill={theme.accent} opacity="0.28" />;
      default:
        return (
          <polygon
            points="50,20 57,40 78,40 61,52 67,72 50,60 33,72 39,52 22,40 43,40"
            fill={theme.accent}
            opacity="0.28"
          />
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)] ${className}`}
      aria-label={`Team crest ${shortCode}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={theme.secondary} />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
      </defs>
      {renderShape()}
      {renderEmblem()}
      <text
        x="50"
        y="57"
        textAnchor="middle"
        fill="#f8fafc"
        fontSize="24"
        fontWeight="900"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        letterSpacing="1"
      >
        {shortCode.slice(0, 4)}
      </text>
    </svg>
  );
};
