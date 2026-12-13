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
  const pad = 14;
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

      const W = 580;
      const H = 290;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const rects = getZoneRects(W, H);

      // Vibrant Baseball Superstars Stadium Turf / Cyber-Field Background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#0d3b66');
      bgGrad.addColorStop(0.5, '#0b5351');
      bgGrad.addColorStop(1, '#0c2d57');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Mowed stadium turf diagonal stripes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      for (let sx = -H; sx < W + H; sx += 36) {
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 18, 0);
        ctx.lineTo(sx + 18 - H * 0.35, H);
        ctx.lineTo(sx - H * 0.35, H);
        ctx.closePath();
        ctx.fill();
      }

      if (isPlaying) {
        tick += speed;
      }

      // Draw 3 Arcade Tactical Control Zones
      rects.forEach((zr, idx) => {
        const zState = zones[idx] ?? { id: `z${idx}`, label: `Zone ${idx + 1}`, control: 50 };
        const ctrl = zState.control;
        const isHot = activeZoneIndex === idx;

        const homeHeight = (ctrl / 100) * zr.h;
        const awayHeight = zr.h - homeHeight;

        // Away (Coral Red) vs Home (Electric Sky Blue) turf fill
        ctx.fillStyle = 'rgba(244, 63, 94, 0.24)';
        ctx.fillRect(zr.x, zr.y, zr.w, awayHeight);

        ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
        ctx.fillRect(zr.x, zr.y + awayHeight, zr.w, homeHeight);

        // Bright chalk frontline divider
        const frontY = zr.y + awayHeight;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(zr.x + 6, frontY);
        ctx.lineTo(zr.x + zr.w - 6, frontY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Chunky Comic Zone Border
        ctx.strokeStyle = isHot ? '#facc15' : '#ffffff';
        ctx.globalAlpha = isHot ? 1 : 0.45;
        ctx.lineWidth = isHot ? 3.2 : 1.8;
        ctx.strokeRect(zr.x, zr.y, zr.w, zr.h);
        ctx.globalAlpha = 1;

        if (divisionId === 'battle_royale' && idx === 2) {
          const r = Math.max(22, 64 - progressRatio * 38);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(zr.cx, zr.cy, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Skewed Arcade Zone Banner Pill
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(zr.x + 8, zr.y + 8, zr.w - 16, 36);
        ctx.strokeStyle = isHot ? '#facc15' : '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(zr.x + 8, zr.y + 8, zr.w - 16, 36);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(zState.label.toUpperCase(), zr.cx, zr.y + 22);

        const statusText =
          ctrl >= 58 ? `HOME ${ctrl}%` : ctrl <= 42 ? `AWAY ${100 - ctrl}%` : `CLASH ${ctrl}%`;
        ctx.fillStyle = ctrl >= 58 ? '#38bdf8' : ctrl <= 42 ? '#fb7185' : '#fde047';
        ctx.font = '900 9.5px monospace';
        ctx.fillText(statusText, zr.cx, zr.y + 37);
      });

      // Draw Chibi Arcade Agent Tokens
      for (let i = 0; i < agentsRef.current.length; i += 1) {
        const ag = agentsRef.current[i];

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
            ag.tx = Math.max(
              zr.x + 20,
              Math.min(zr.x + zr.w - 20, zr.cx + (Math.random() - 0.5) * (zr.w * 0.65))
            );
            ag.ty = Math.max(
              zr.y + 54,
              Math.min(zr.y + zr.h - 18, frontY + sideBias + (Math.random() - 0.5) * 28)
            );
          } else {
            const step = 0.95 * Math.min(2.4, speed);
            ag.x += ((ag.tx - ag.x) / dist) * step;
            ag.y += ((ag.ty - ag.y) / dist) * step;
          }
        }

        const fillCol = ag.team === 'HOME' ? homeTheme.primary : awayTheme.primary;

        // Ground shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
        ctx.beginPath();
        ctx.ellipse(ag.x, ag.y + 7, 8, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Outer comic ring
        ctx.fillStyle = fillCol;
        ctx.beginPath();
        ctx.arc(ag.x, ag.y, 8.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Inner glossy dot
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(ag.x - 2.3, ag.y - 2.3, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Bold role nameplate
        ctx.font = '900 8.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.8;
        ctx.strokeText(ag.roleTag, ag.x, ag.y - 11);
        ctx.fillStyle = ag.team === 'HOME' ? '#fef08a' : '#fecdd3';
        ctx.fillText(ag.roleTag, ag.x, ag.y - 11);
      }

      // Comic Clash Lightning Bolt
      if (isPlaying && Math.sin(tick * 0.14) > 0.55) {
        const focusIdx = activeZoneIndex ?? 1;
        const hAg = agentsRef.current.find((a) => a.team === 'HOME' && a.zoneIdx === focusIdx);
        const aAg = agentsRef.current.find((a) => a.team === 'AWAY' && a.zoneIdx === focusIdx);
        if (hAg && aAg) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(hAg.x, hAg.y);
          ctx.lineTo((hAg.x + aAg.x) / 2 + 6, (hAg.y + aAg.y) / 2 - 4);
          ctx.lineTo(aAg.x, aAg.y);
          ctx.stroke();
        }
      }

      // Starburst Shockwave on Event / Shout
      if (pulseRef.current > 0.02) {
        const targetZr = rects[activeZoneIndex ?? 1] ?? rects[1];
        ctx.strokeStyle = `rgba(250, 204, 21, ${pulseRef.current.toFixed(2)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(targetZr.cx, targetZr.cy, (1 - pulseRef.current) * 72 + 16, 0, Math.PI * 2);
        ctx.stroke();
        pulseRef.current *= 0.91;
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
    <div className="relative overflow-hidden rounded-2xl border-2 border-sky-400/55 bg-slate-950 shadow-[0_6px_0_rgba(5,12,34,0.7)]">
      <div className="flex items-center justify-between border-b-2 border-blue-500/40 bg-gradient-to-r from-blue-950 via-indigo-900 to-blue-950 px-3.5 py-1.5 text-[11px] font-black tracking-wide uppercase">
        <span className="flex items-center gap-2 text-yellow-300">
          <span
            className={`h-2.5 w-2.5 rounded-full border border-slate-950 ${
              isPlaying ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
            }`}
          />
          STADIUM ZONE ARENA · {divisionId.toUpperCase()}
        </span>
        <span className="-skew-x-6 rounded bg-sky-500 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
          {isPlaying ? `LIVE ${speed}x` : 'PAUSED'}
        </span>
      </div>

      <div className="relative">
        <canvas ref={canvasRef} width={580} height={290} className="block aspect-[2/1] w-full" />

        {killFeed.length > 0 && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 flex flex-col gap-1.5">
            {killFeed.slice(0, 3).map((kf) => (
              <div
                key={kf.id}
                className={`animate-kill-slide flex -skew-x-6 items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 font-mono text-[10px] font-black shadow-lg ${
                  kf.homeScored
                    ? 'border-sky-300 bg-blue-950/90 text-white'
                    : 'border-rose-300 bg-rose-950/90 text-white'
                }`}
              >
                <span className="max-w-[78px] truncate">{kf.killer}</span>
                <span
                  className={`rounded px-1 text-[8px] font-black ${
                    kf.homeScored ? 'bg-yellow-300 text-slate-950' : 'bg-rose-500 text-white'
                  }`}
                >
                  {kf.badge}
                </span>
                <span className="max-w-[78px] truncate opacity-85">{kf.victim}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
