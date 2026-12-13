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
    const pt = pointAt(i, Math.max(0.1, stats[axis.key] / 100));
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');

  return (
    <svg width={size} height={size} viewBox="0 0 200 200" className="mx-auto">
      {[0.25, 0.5, 0.75, 1].map((ring) => (
        <polygon
          key={ring}
          points={polygonPoints(ring)}
          fill="none"
          stroke="#1e293b"
          strokeWidth="1.2"
        />
      ))}

      {AXES.map((axis, i) => {
        const edge = pointAt(i, 1);
        const labelPt = pointAt(i, 1.24);
        return (
          <g key={axis.key}>
            <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="#1e293b" strokeWidth="1" />
            <text
              x={labelPt.x}
              y={labelPt.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#94a3b8"
              fontSize="10"
              fontWeight="700"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {axis.label}
            </text>
          </g>
        );
      })}

      <polygon
        points={statPolygon}
        fill="rgba(34, 211, 238, 0.28)"
        stroke="#22d3ee"
        strokeWidth="2.2"
      />

      {AXES.map((axis, i) => {
        const pt = pointAt(i, Math.max(0.1, stats[axis.key] / 100));
        return <circle key={axis.key} cx={pt.x} cy={pt.y} r="3.2" fill="#34d399" />;
      })}
    </svg>
  );
};
