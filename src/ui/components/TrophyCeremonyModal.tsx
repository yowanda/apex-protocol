import React, { useEffect, useRef, useState } from 'react';
import { DIVISION_REGISTRY } from '../../divisions';
import { DivisionId, OrgId, ProgressionTier } from '../../types/core';
import { PlayerEntity } from '../../types/division';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamCrest } from './TeamCrest';

export interface TrophyCeremonyData {
  season: number;
  division: DivisionId;
  tier: ProgressionTier;
  leagueName: string;
  orgId: OrgId;
  orgName: string;
  orgShortCode: string;
  prizeMoney: number;
  mvpPlayer?: PlayerEntity | null;
}

interface TrophyCeremonyModalProps {
  trophy: TrophyCeremonyData;
  onClose: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  w: number;
  h: number;
  color: string;
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

const CONFETTI_COLORS = ['#fde047', '#38bdf8', '#fb7185', '#4ade80', '#c084fc', '#ffffff', '#f59e0b'];
const CEREMONY_DURATION_SEC = 8.5;


function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function playVictoryFanfare(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    // Classic bright arcade brass fanfare triad (C5 - E5 - G5 - C6!)
    const notes: [number, number, number][] = [
      [523.25, 0.0, 0.16],
      [659.25, 0.17, 0.16],
      [783.99, 0.34, 0.16],
      [1046.5, 0.52, 0.55],
      [783.99, 1.12, 0.18],
      [1046.5, 1.32, 0.72],
    ];
    for (const [freq, start, dur] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.linearRampToValueAtTime(0.14, now + start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    }
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 2400);
  } catch {
    // Ignore autoplay restrictions safely
  }
}

export const TrophyCeremonyModal: React.FC<TrophyCeremonyModalProps> = ({
  trophy,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (soundEnabled) {
      playVictoryFanfare();
    }
  }, [replayKey, soundEnabled]);

  useEffect(() => {
    let rafId = 0;
    const startTs = performance.now();
    let lastFirework = 0;

    const confetti: ConfettiPiece[] = Array.from({ length: 135 }).map(() => ({
      x: Math.random() * 800,
      y: -Math.random() * 420,
      vx: (Math.random() - 0.5) * 1.8,
      vy: 1.4 + Math.random() * 2.6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.16,
      w: 5 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    }));

    const sparks: FireworkSpark[] = [];

    const spawnFirework = (cx: number, cy: number) => {
      const col = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      for (let i = 0; i < 34; i += 1) {
        const angle = (Math.PI * 2 * i) / 34 + (Math.random() - 0.5) * 0.15;
        const speed = 1.6 + Math.random() * 3.8;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 38 + Math.random() * 28,
          color: col,
        });
      }
    };

    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const t = (now - startTs) / 1000;
      setElapsedSec(Math.min(CEREMONY_DURATION_SEC, t));

      const W = 800;
      const H = 430;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Stadium Night Sky & Golden Horizon Glow
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#071235');
      bg.addColorStop(0.55, '#132a63');
      bg.addColorStop(1, '#091538');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Sweeping Stadium Spotlights (Act 1 -> ongoing)
      const sweep = Math.sin(t * 1.45) * 140;
      const drawBeam = (originX: number, targetX: number, color: string) => {
        const grad = ctx.createLinearGradient(originX, 0, targetX, H);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(originX - 18, 0);
        ctx.lineTo(originX + 18, 0);
        ctx.lineTo(targetX + 95, H);
        ctx.lineTo(targetX - 95, H);
        ctx.closePath();
        ctx.fill();
      };
      drawBeam(140, 380 + sweep, 'rgba(56, 189, 248, 0.24)');
      drawBeam(660, 420 - sweep, 'rgba(250, 204, 21, 0.26)');
      drawBeam(400, 400 + Math.sin(t * 2.1) * 40, 'rgba(254, 240, 138, 0.18)');

      // Comic Starburst Rays behind Podium (Act 2+)
      if (t > 1.2) {
        const rayAlpha = Math.min(0.22, (t - 1.2) * 0.15);
        ctx.save();
        ctx.translate(400, 205);
        ctx.rotate(t * 0.35);
        ctx.fillStyle = `rgba(250, 204, 21, ${rayAlpha.toFixed(3)})`;
        for (let r = 0; r < 14; r += 1) {
          ctx.rotate((Math.PI * 2) / 14);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-22, -320);
          ctx.lineTo(22, -320);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 2. Fireworks Bursts (starting at 1.4s)
      if (t > 1.4 && t - lastFirework > 0.72) {
        lastFirework = t;
        spawnFirework(120 + Math.random() * 560, 55 + Math.random() * 150);
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.045;
        sp.life += 1;
        const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 2.7, 0, Math.PI * 2);
        ctx.fill();
        if (sp.life >= sp.maxLife) sparks.splice(i, 1);
      }
      ctx.globalAlpha = 1;

      // 3. Championship Podium Stage
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(400, 362, 230, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.ellipse(400, 355, 165, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 4. Rising & 3D-Spinning Golden Championship Trophy (Act 2: 0.7s -> 2.4s rise)
      const riseProgress = Math.max(0, Math.min(1, (t - 0.5) / 1.5));
      const easedRise = 1 - Math.pow(1 - riseProgress, 3);
      const trophyY = 390 - easedRise * 185 + Math.sin(t * 3.2) * 5;
      const spinScaleX = 0.72 + Math.abs(Math.cos(t * 1.9)) * 0.28;

      if (riseProgress > 0) {
        ctx.save();
        ctx.translate(400, trophyY);
        ctx.scale(spinScaleX, 1);

        // Golden Halo Aura
        const aura = ctx.createRadialGradient(0, -10, 10, 0, -10, 115);
        aura.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
        aura.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, -10, 115, 0, Math.PI * 2);
        ctx.fill();

        const cupGrad = ctx.createLinearGradient(-56, -78, 56, 60);
        cupGrad.addColorStop(0, '#fef9c3');
        cupGrad.addColorStop(0.42, '#facc15');
        cupGrad.addColorStop(0.75, '#d97706');
        cupGrad.addColorStop(1, '#92400e');

        // Left & Right Trophy Handles
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-48, -56);
        ctx.bezierCurveTo(-92, -56, -92, 6, -42, 6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(48, -56);
        ctx.bezierCurveTo(92, -56, 92, 6, 42, 6);
        ctx.stroke();

        // Main Chalice Cup
        ctx.fillStyle = cupGrad;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-54, -74);
        ctx.lineTo(54, -74);
        ctx.lineTo(48, -12);
        ctx.bezierCurveTo(44, 34, 18, 48, 0, 48);
        ctx.bezierCurveTo(-18, 48, -44, 34, -48, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Specular metallic streak
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.beginPath();
        ctx.moveTo(-36, -66);
        ctx.lineTo(-16, -66);
        ctx.lineTo(-22, 18);
        ctx.lineTo(-34, 8);
        ctx.closePath();
        ctx.fill();

        // Stem & Pedestal Base
        ctx.fillStyle = '#d97706';
        ctx.fillRect(-13, 46, 26, 36);
        ctx.strokeRect(-13, 46, 26, 36);

        ctx.fillStyle = '#0f172a';
        drawRoundedRect(ctx, -52, 80, 104, 28, 7);
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Plaque on Base
        ctx.fillStyle = '#fde047';
        ctx.font = '900 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`SEASON ${trophy.season} CHAMP`, 0, 98);

        // Star Emblem on Cup
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 32px system-ui, sans-serif';
        ctx.fillText('★', 0, -14);

        ctx.restore();
      }

      // 5. Kinetic Arcade Broadcast Banner (Act 1 & Act 3)
      const bannerAlpha = Math.min(1, t * 1.4);
      ctx.save();
      ctx.globalAlpha = bannerAlpha;
      ctx.font = 'italic 900 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 7;
      ctx.strokeText('🏆 CHAMPIONS CROWNED! 🏆', 400, 56);
      const textGrad = ctx.createLinearGradient(220, 26, 580, 62);
      textGrad.addColorStop(0, '#fef08a');
      textGrad.addColorStop(0.5, '#facc15');
      textGrad.addColorStop(1, '#fb923c');
      ctx.fillStyle = textGrad;
      ctx.fillText('🏆 CHAMPIONS CROWNED! 🏆', 400, 56);

      ctx.font = '900 16px system-ui, sans-serif';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      const subText = `${trophy.orgName.toUpperCase()} · ${trophy.leagueName.toUpperCase()}`;
      ctx.strokeText(subText, 400, 84);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(subText, 400, 84);
      ctx.restore();

      // 6. Confetti Cannon Physics (Act 2 -> continuous celebration)
      if (t > 1.0) {
        for (const c of confetti) {
          c.x += c.vx + Math.sin(t * 3 + c.rot) * 0.6;
          c.y += c.vy;
          c.rot += c.vrot;
          if (c.y > H + 20) {
            c.y = -18;
            c.x = Math.random() * W;
          }
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.rotate(c.rot);
          ctx.fillStyle = c.color;
          ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [replayKey, trophy]);

  const progressPct = Math.min(100, Math.round((elapsedSec / CEREMONY_DURATION_SEC) * 100));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-5">
      <div className="bs-panel-gold animate-pop-bounce flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl">
        {/* Top Broadcast Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-yellow-400/40 bg-gradient-to-r from-[#132a63] via-[#1d3f8f] to-[#132a63] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="-skew-x-6 rounded bg-rose-500 px-2 py-0.5 font-mono text-[10px] font-black text-white uppercase">
              ● APEX TV LIVE CEREMONY
            </span>
            <span className="text-xs font-black text-yellow-300 uppercase">
              Season {trophy.season} · {DIVISION_REGISTRY[trophy.division].displayName} · Tier{' '}
              {trophy.tier === 4 ? 'LEGACY' : trophy.tier}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="rounded-lg border border-sky-400/40 bg-slate-950/80 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:border-yellow-300"
            >
              {soundEnabled ? '🔊 Fanfare ON' : '🔇 Muted'}
            </button>
            <button
              type="button"
              onClick={() => setReplayKey((k) => k + 1)}
              className="rounded-lg border border-yellow-400/50 bg-slate-950/80 px-2.5 py-1 text-[11px] font-bold text-yellow-300 hover:bg-blue-950"
            >
              ↺ Replay Video
            </button>
          </div>
        </div>

        {/* 60FPS Animated Ceremony Video Canvas */}
        <div className="relative bg-slate-950">
          <canvas
            ref={canvasRef}
            width={800}
            height={430}
            className="block aspect-[800/430] w-full"
          />
          {/* Video Timeline Bar */}
          <div className="h-1.5 w-full bg-slate-900">
            <div
              className="h-full bg-gradient-to-r from-yellow-300 via-amber-400 to-sky-400 transition-all duration-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Championship Summary & MVP Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 overflow-y-auto bg-blue-950/95 px-5 py-4">
          <div className="flex flex-wrap items-center gap-4">
            <TeamCrest orgId={trophy.orgId} shortCode={trophy.orgShortCode} size={54} />
            <div>
              <div className="text-base font-black text-white">{trophy.orgName}</div>
              <div className="text-xs font-bold text-yellow-300">{trophy.leagueName}</div>
              <div className="mt-0.5 font-mono text-xs font-black text-emerald-300">
                Prize Pool: +${trophy.prizeMoney.toLocaleString('en-US')}
              </div>
            </div>

            {trophy.mvpPlayer && (
              <div className="bs-subcard flex items-center gap-2.5 rounded-2xl px-3 py-2">
                <PlayerAvatar player={trophy.mvpPlayer} size={42} showOvrBadge showRarity />
                <div>
                  <span className="-skew-x-6 inline-block rounded bg-yellow-300 px-1.5 py-0.2 font-mono text-[9px] font-black text-slate-950">
                    FINALS MVP
                  </span>
                  <div className="text-xs font-black text-white">{trophy.mvpPlayer.name}</div>
                  <div className="text-[10px] font-semibold text-sky-300">
                    {trophy.mvpPlayer.role}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="bs-btn-gold -skew-x-6 rounded-xl px-6 py-2.5 text-xs font-black uppercase"
          >
            Lanjutkan →
          </button>
        </div>
      </div>
    </div>
  );
};
