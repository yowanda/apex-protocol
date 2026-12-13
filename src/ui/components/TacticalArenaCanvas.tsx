import React, { useEffect, useRef } from 'react';
import { TacticalZoneState } from '../../core/livePlayEvents';
import { DivisionId } from '../../types/core';
import { getOrgBrandTheme } from '../assets/orgBranding';

export interface KillFeedItem {
  id: number;
  killer: string;
  victim: string;
  homeScored: boolean;
  badge: string;
}

interface TacticalArenaCanvasProps {
  divisionId: DivisionId;
  homeOrgId: string;
  awayOrgId: string;
  zones: TacticalZoneState[];
  activeZoneIndex: number | null;
  momentum: number;
  isPlaying: boolean;
  progressRatio: number;
  speed: number;
  highlightPulse: number;
  killFeed: KillFeedItem[];
}

interface AgentDot {
  x: number;
  y: number;
  tx: number;
  ty: number;
  team: 'HOME' | 'AWAY';
  roleTag: string;
  zoneIdx: number;
}

interface ZoneRect {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function getZoneRects(W: number, H: number): ZoneRect[] {
  const pad = 16;
  const gap = 12;
  const zw = (W - pad * 2 - gap * 2) / 3;
  const zh = H - pad * 2;
  return [0, 1, 2].map((i) => {
    const x = pad + i * (zw + gap);
    const y = pad;
    return { x, y, w: zw, h: zh, cx: x + zw / 2, cy: y + zh / 2 };
  });
}

export const TacticalArenaCanvas: React.FC<TacticalArenaCanvasProps> = ({
  divisionId,
  homeOrgId,
  awayOrgId,
  zones,
  activeZoneIndex,
  momentum,
  isPlaying,
  progressRatio,
  speed,
  highlightPulse,
  killFeed,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const agentsRef = useRef<AgentDot[]>([]);
  const pulseRef = useRef(0);

  const homeTheme = getOrgBrandTheme(homeOrgId);
  const awayTheme = getOrgBrandTheme(awayOrgId);

  useEffect(() => {
    pulseRef.current = 1;
  }, [highlightPulse]);

  useEffect(() => {
    const roles =
      divisionId === 'battle_royale'
        ? ['IGL', 'FRG', 'SCT', 'SUP']
        : divisionId === 'fps'
          ? ['ENT', 'IGL', 'AWP', 'CTL', 'SNT']
          : ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];

    const rects = getZoneRects(580, 290);
    const initAgents: AgentDot[] = [];
    roles.forEach((role, idx) => {
      const zIdx = idx % 3;
      const zr = rects[zIdx];
      initAgents.push({
        x: zr.cx - 24,
        y: zr.cy + 36,
        tx: zr.cx - 18,
        ty: zr.cy + 20,
        team: 'HOME',
        roleTag: role,
        zoneIdx: zIdx,
      });
      initAgents.push({
        x: zr.cx + 24,
        y: zr.cy - 36,
        tx: zr.cx + 18,
        ty: zr.cy - 20,
        team: 'AWAY',
        roleTag: role,
        zoneIdx: zIdx,
      });
    });
    agentsRef.current = initAgents;
  }, [divisionId, homeOrgId, awayOrgId]);

  useEffect(() => {
    let rafId = 0;
    let tick = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const rects = getZoneRects(W, H);

      // Deep FM27 tactical board background
      ctx.fillStyle = '#030a16';
      ctx.fillRect(0, 0, W, H);

      // Subtle tactical grid
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy < H; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      if (isPlaying) {
        tick += speed;
      }

      // Draw 3 Tactical Control Zones (Mode Zone)
      rects.forEach((zr, idx) => {
        const zState = zones[idx] ?? { id: `z${idx}`, label: `Zone ${idx + 1}`, control: 50 };
        const ctrl = zState.control; // 0..100
        const isHot = activeZoneIndex === idx;

        // Zone territory fill split (Away top, Home bottom)
        const homeHeight = (ctrl / 100) * zr.h;
        const awayHeight = zr.h - homeHeight;

        ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
        ctx.fillRect(zr.x, zr.y, zr.w, awayHeight);

        ctx.fillStyle = 'rgba(6, 182, 212, 0.16)';
        ctx.fillRect(zr.x, zr.y + awayHeight, zr.w, homeHeight);

        // Frontline divider inside the zone
        const frontY = zr.y + awayHeight;
        ctx.strokeStyle =
          ctrl >= 56
            ? 'rgba(34, 211, 238, 0.85)'
            : ctrl <= 44
              ? 'rgba(244, 63, 94, 0.85)'
              : 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(zr.x + 6, frontY);
        ctx.lineTo(zr.x + zr.w - 6, frontY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Zone frame border
        ctx.strokeStyle = isHot
          ? '#fbbf24'
          : ctrl >= 58
            ? 'rgba(34, 211, 238, 0.65)'
            : ctrl <= 42
              ? 'rgba(244, 63, 94, 0.65)'
              : 'rgba(51, 65, 85, 0.9)';
        ctx.lineWidth = isHot ? 2.6 : 1.5;
        ctx.strokeRect(zr.x, zr.y, zr.w, zr.h);

        // Battle Royale shrinking ring cue on Center Zone
        if (divisionId === 'battle_royale' && idx === 2) {
          const r = Math.max(22, 64 - progressRatio * 38);
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(zr.cx, zr.cy, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Zone Header Pill
        ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
        ctx.fillRect(zr.x + 8, zr.y + 8, zr.w - 16, 34);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(zState.label.toUpperCase(), zr.cx, zr.y + 22);

        const statusText =
          ctrl >= 58 ? `HOME ${ctrl}%` : ctrl <= 42 ? `AWAY ${100 - ctrl}%` : `CONTESTED ${ctrl}%`;
        ctx.fillStyle = ctrl >= 58 ? '#22d3ee' : ctrl <= 42 ? '#fb7185' : '#fbbf24';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(statusText, zr.cx, zr.y + 36);
      });

      // Update & Draw Agents inside their Tactical Zones
      for (let i = 0; i < agentsRef.current.length; i += 1) {
        const ag = agentsRef.current[i];

        // Occasionally rotate an agent toward the contested active zone
        if (isPlaying && activeZoneIndex !== null && Math.random() < 0.006 * speed) {
          ag.zoneIdx = activeZoneIndex;
        } else if (isPlaying && Math.random() < 0.003 * speed) {
          ag.zoneIdx = Math.floor(Math.random() * 3);
        }

        const zr = rects[ag.zoneIdx] ?? rects[1];
        const zCtrl = zones[ag.zoneIdx]?.control ?? 50;
        const frontY = zr.y + ((100 - zCtrl) / 100) * zr.h;

        if (isPlaying) {
          const dist = Math.hypot(ag.tx - ag.x, ag.ty - ag.y);
          if (dist < 6) {
            const sideBias = ag.team === 'HOME' ? 24 : -24;
            ag.tx = Math.max(zr.x + 18, Math.min(zr.x + zr.w - 18, zr.cx + (Math.random() - 0.5) * (zr.w * 0.65)));
            ag.ty = Math.max(
              zr.y + 52,
              Math.min(zr.y + zr.h - 18, frontY + sideBias + (Math.random() - 0.5) * 28)
            );
          } else {
            const step = 0.95 * Math.min(2.4, speed);
            ag.x += ((ag.tx - ag.x) / dist) * step;
            ag.y += ((ag.ty - ag.y) / dist) * step;
          }
        }

        const color = ag.team === 'HOME' ? homeTheme.primary : awayTheme.primary;

        // Tactical presence ring
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.2;
        ctx.beginPath();
        ctx.arc(ag.x, ag.y, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Agent dot
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(ag.x, ag.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(ag.roleTag, ag.x, ag.y - 9);
      }

      // Subtle clash tracer in contested zone
      if (isPlaying && Math.sin(tick * 0.14) > 0.55) {
        const focusIdx = activeZoneIndex ?? 1;
        const hAg = agentsRef.current.find((a) => a.team === 'HOME' && a.zoneIdx === focusIdx);
        const aAg = agentsRef.current.find((a) => a.team === 'AWAY' && a.zoneIdx === focusIdx);
        if (hAg && aAg) {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(hAg.x, hAg.y);
          ctx.lineTo(aAg.x, aAg.y);
          ctx.stroke();
        }
      }

      // Event / Shout Pulse Shockwave on Active Zone
      if (pulseRef.current > 0.02) {
        const targetZr = rects[activeZoneIndex ?? 1] ?? rects[1];
        ctx.strokeStyle = `rgba(34, 211, 238, ${pulseRef.current.toFixed(2)})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(targetZr.cx, targetZr.cy, (1 - pulseRef.current) * 68 + 14, 0, Math.PI * 2);
        ctx.stroke();
        pulseRef.current *= 0.92;
      }

      if (isPlaying || pulseRef.current > 0.02) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    divisionId,
    homeTheme.primary,
    awayTheme.primary,
    zones,
    activeZoneIndex,
    momentum,
    isPlaying,
    progressRatio,
    speed,
  ]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-3 py-1.5 font-mono text-[10px] text-slate-400">
        <span className="flex items-center gap-1.5 font-bold text-cyan-400">
          <span
            className={`h-2 w-2 rounded-full ${isPlaying ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'}`}
          />
          TACTICAL ZONE MODE · {divisionId.toUpperCase()}
        </span>
        <span>{isPlaying ? `LIVE ${speed}x` : 'PAUSED'}</span>
      </div>

      <div className="relative">
        <canvas
          ref={canvasRef}
          width={580}
          height={290}
          className="block h-[250px] w-full object-cover sm:h-[290px]"
        />

        {/* Animated Kill Feed */}
        {killFeed.length > 0 && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 flex flex-col gap-1.5">
            {killFeed.slice(0, 3).map((kf) => (
              <div
                key={kf.id}
                className={`animate-kill-slide flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[10px] shadow-lg backdrop-blur-md ${
                  kf.homeScored
                    ? 'border-cyan-500/50 bg-slate-950/85 text-cyan-200'
                    : 'border-rose-500/50 bg-slate-950/85 text-rose-200'
                }`}
              >
                <span className="max-w-[78px] truncate font-bold">{kf.killer}</span>
                <span
                  className={`rounded px-1 text-[8px] font-black ${
                    kf.homeScored ? 'bg-cyan-500 text-slate-950' : 'bg-rose-500 text-white'
                  }`}
                >
                  {kf.badge}
                </span>
                <span className="max-w-[78px] truncate opacity-80">{kf.victim}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
