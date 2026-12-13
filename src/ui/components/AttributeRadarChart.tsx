import React from 'react';
import { PlayerStats } from '../../types/division';

interface AttributeRadarChartProps {
  stats: PlayerStats;
  size?: number;
}

const AXES: { key: keyof PlayerStats; label: string }[] = [
  { key: 'mechanics', label: 'MEK' },
  { key: 'macro', label: 'MAK' },
  { key: 'composure', label: 'CMP' },
  { key: 'synergy', label: 'SYN' },
  { key: 'consistency', label: 'CON' },
];

export const AttributeRadarChart: React.FC<AttributeRadarChartProps> = ({
  stats,
  size = 190,
}) => {
  const cx = 100;
  const cy = 100;
  const maxR = 68;

  const pointAt = (index: number, valueRatio: number) => {
    const angle = (Math.PI * 2 * index) / AXES.length - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * valueRatio,
      y: cy + Math.sin(angle) * maxR * valueRatio,
    };
  };

  const polygonPoints = (ratio: number) =>
    AXES.map((_, i) => {
      const pt = pointAt(i, ratio);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    }).join(' ');

  const statPolygon = AXES.map((axis, i) => {
    const val = Math.max(10, Math.min(100, stats[axis.key]));
    const pt = pointAt(i, val / 100);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');

  return (
    <svg width={size} height={size} viewBox="0 0 200 200" className="mx-auto">
      {[0.25, 0.5, 0.75, 1].map((ring) => (
        <polygon
          key={ring}
          points={polygonPoints(ring)}
          fill={ring === 1 ? 'rgba(15, 23, 42, 0.55)' : 'none'}
          stroke="rgba(96, 165, 250, 0.35)"
          strokeWidth="1.3"
        />
      ))}

      {AXES.map((axis, i) => {
        const edge = pointAt(i, 1);
        const labelPt = pointAt(i, 1.24);
        return (
          <g key={axis.key}>
            <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="rgba(96, 165, 250, 0.3)" strokeWidth="1" />
            <text
              x={labelPt.x}
              y={labelPt.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#fde047"
              fontSize="11"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
            >
              {axis.label}
            </text>
          </g>
        );
      })}

      <polygon
        points={statPolygon}
        fill="rgba(250, 204, 21, 0.32)"
        stroke="#facc15"
        strokeWidth="2.6"
      />

      {AXES.map((axis, i) => {
        const val = Math.max(10, Math.min(100, stats[axis.key]));
        const pt = pointAt(i, val / 100);
        return <circle key={axis.key} cx={pt.x} cy={pt.y} r="3.8" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.2" />;
      })}
    </svg>
  );
};
