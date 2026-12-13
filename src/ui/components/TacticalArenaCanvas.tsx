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

interface Pt {
  x: number;
  y: number;
}

const W = 580;
const H = 290;

/**
 * Returns the dynamic frontline point (cx, cy) and movement spread for a given division & zone
 * so agents realistically push along lanes, sites, or shrinking circles.
 */
function getZoneAnchor(
  divisionId: DivisionId,
  zoneIdx: number,
  control: number,
  progressRatio: number
): { cx: number; cy: number; rx: number; ry: number } {
  const push = (control - 50) / 50; // -1 (Away dominates) .. 0 (Neutral) .. +1 (Home dominates)

  if (divisionId === 'moba') {
    if (zoneIdx === 0) {
      // Top Lane & Herald (top-left corner + upper lane)
      return {
        cx: 130 + push * 75,
        cy: 52 - push * 10,
        rx: 48,
        ry: 24,
      };
    }
    if (zoneIdx === 1) {
      // Mid Lane & River (diagonal center)
      return {
        cx: 290 + push * 70,
        cy: 145 - push * 34,
        rx: 46,
        ry: 28,
      };
    }
    // Bot Lane & Dragon (bottom-right corner + lower lane)
    return {
      cx: 445 + push * 32,
      cy: 232 - push * 52,
      rx: 48,
      ry: 24,
    };
  }

  if (divisionId === 'fps') {
    const baseY = 148 - push * 52;
    if (zoneIdx === 0) return { cx: 112, cy: baseY, rx: 46, ry: 34 }; // Site A
    if (zoneIdx === 1) return { cx: 290, cy: baseY, rx: 44, ry: 34 }; // Mid
    return { cx: 468, cy: baseY, rx: 46, ry: 34 }; // Site B
  }

  // Battle Royale: pull inward as safe circle shrinks
  const shrink = Math.min(0.65, progressRatio * 0.65);
  if (zoneIdx === 0) {
    // Outer Edge (left/coastal compound pulling inward)
    return {
      cx: 135 + shrink * 95 + push * 22,
      cy: 148 - push * 18,
      rx: 38,
      ry: 32,
    };
  }
  if (zoneIdx === 1) {
    // High Ground (upper-right ridge)
    return {
      cx: 415 - shrink * 85 - push * 18,
      cy: 108 + shrink * 24 - push * 16,
      rx: 38,
      ry: 26,
    };
  }
  // Center Compound
  return {
    cx: 290 + push * 26,
    cy: 150 - push * 18,
    rx: 42,
    ry: 28,
  };
}

function drawZonePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  ctrl: number,
  isHot: boolean
): void {
  const pw = 104;
  const ph = 24;
  const px = x - pw / 2;
  const py = y - ph / 2;

  ctx.fillStyle = 'rgba(7, 17, 43, 0.88)';
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = isHot ? '#facc15' : ctrl >= 56 ? '#38bdf8' : ctrl <= 44 ? '#fb7185' : '#64748b';
  ctx.lineWidth = isHot ? 2 : 1.2;
  ctx.strokeRect(px, py, pw, ph);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 8.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label.toUpperCase(), x, py + 10);

  ctx.fillStyle = ctrl >= 56 ? '#38bdf8' : ctrl <= 44 ? '#fb7185' : '#fde047';
  ctx.font = '900 8.5px monospace';
  ctx.fillText(
    ctrl >= 56 ? `HOME ${ctrl}%` : ctrl <= 44 ? `AWAY ${100 - ctrl}%` : `CLASH ${ctrl}%`,
    x,
    py + 20
  );
}

function drawTurret(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  team: 'HOME' | 'AWAY',
  standing: boolean
): void {
  ctx.save();
  if (!standing) {
    // Destroyed turret rubble marker
    ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    return;
  }

  const col = team === 'HOME' ? '#38bdf8' : '#fb7185';
  ctx.fillStyle = team === 'HOME' ? 'rgba(56, 189, 248, 0.22)' : 'rgba(251, 113, 133, 0.22)';
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = col;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(x - 5.5, y - 5.5, 11, 11);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(x, y, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMobaMap(
  ctx: CanvasRenderingContext2D,
  zones: TacticalZoneState[],
  activeZoneIndex: number | null
): void {
  const topCtrl = zones[0]?.control ?? 50;
  const midCtrl = zones[1]?.control ?? 50;
  const botCtrl = zones[2]?.control ?? 50;

  // 1. Deep Jungle Base Background
  const bg = ctx.createLinearGradient(0, H, W, 0);
  bg.addColorStop(0, '#0c2f3a');
  bg.addColorStop(0.5, '#0f3d2e');
  bg.addColorStop(1, '#2a182d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 2. Jungle Quadrants (Darker forest patches between lanes)
  ctx.fillStyle = 'rgba(6, 46, 32, 0.65)';
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.22)';
  ctx.lineWidth = 1.4;
  // Upper-left jungle
  ctx.beginPath();
  ctx.moveTo(76, 60);
  ctx.lineTo(255, 60);
  ctx.lineTo(195, 118);
  ctx.lineTo(76, 178);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lower-left jungle
  ctx.beginPath();
  ctx.moveTo(126, 232);
  ctx.lineTo(240, 175);
  ctx.lineTo(325, 232);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Upper-right jungle
  ctx.beginPath();
  ctx.moveTo(270, 58);
  ctx.lineTo(450, 58);
  ctx.lineTo(352, 118);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lower-right jungle
  ctx.beginPath();
  ctx.moveTo(504, 112);
  ctx.lineTo(504, 230);
  ctx.lineTo(335, 230);
  ctx.lineTo(385, 172);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle Jungle Camp Markers
  const camps: Pt[] = [
    { x: 145, y: 98 },
    { x: 215, y: 205 },
    { x: 365, y: 84 },
    { x: 438, y: 192 },
  ];
  for (const c of camps) {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Diagonal River (Top-Left to Bottom-Right)
  ctx.strokeStyle = 'rgba(14, 165, 233, 0.42)';
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(105, 42);
  ctx.lineTo(475, 248);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(105, 42);
  ctx.lineTo(475, 248);
  ctx.stroke();
  ctx.setLineDash([]);

  // Herald/Baron Pit (Upper-Left River) & Dragon Pit (Lower-Right River)
  const drawPit = (px: number, py: number, label: string, col: string) => {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.font = '900 7.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, px, py + 2.5);
  };
  drawPit(204, 96, 'BARON', '#c084fc');
  drawPit(376, 194, 'DRG', '#fb923c');

  // 4. Three Core Lanes (Top, Mid, Bot)
  const laneStroke = (ctrl: number, isHot: boolean) =>
    isHot
      ? 'rgba(250, 204, 21, 0.38)'
      : ctrl >= 56
        ? 'rgba(56, 189, 248, 0.28)'
        : ctrl <= 44
          ? 'rgba(244, 63, 94, 0.28)'
          : 'rgba(148, 163, 184, 0.24)';

  // Base stone road under-layer
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const drawLanePath = (pts: Pt[], ctrl: number, isHot: boolean) => {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 30;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    ctx.strokeStyle = laneStroke(ctrl, isHot);
    ctx.lineWidth = 24;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    ctx.strokeStyle = isHot ? 'rgba(250, 204, 21, 0.85)' : 'rgba(226, 232, 240, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);
  };

  // Top Lane: Home Base -> Top-Left -> Away Base
  drawLanePath(
    [{ x: 46, y: 244 }, { x: 46, y: 34 }, { x: 534, y: 34 }],
    topCtrl,
    activeZoneIndex === 0
  );
  // Mid Lane: Home Base -> Center -> Away Base
  drawLanePath(
    [{ x: 52, y: 242 }, { x: 290, y: 145 }, { x: 528, y: 48 }],
    midCtrl,
    activeZoneIndex === 1
  );
  // Bot Lane: Home Base -> Bottom-Right -> Away Base
  drawLanePath(
    [{ x: 46, y: 256 }, { x: 534, y: 256 }, { x: 534, y: 46 }],
    botCtrl,
    activeZoneIndex === 2
  );

  // 5. Home Base (Bottom-Left) & Away Base (Top-Right)
  const drawBase = (x: number, y: number, label: string, color: string) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(x, y, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '900 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 3);
  };
  drawBase(48, 246, 'HOME', '#38bdf8');
  drawBase(532, 44, 'AWAY', '#fb7185');

  // 6. Lane Turrets (outer turrets fall visually if lane control >= 72% or <= 28%)
  // Top turrets
  drawTurret(ctx, 46, 125, 'HOME', topCtrl > 26);
  drawTurret(ctx, 345, 34, 'AWAY', topCtrl < 74);
  // Mid turrets
  drawTurret(ctx, 188, 188, 'HOME', midCtrl > 26);
  drawTurret(ctx, 392, 102, 'AWAY', midCtrl < 74);
  // Bot turrets
  drawTurret(ctx, 240, 256, 'HOME', botCtrl > 26);
  drawTurret(ctx, 534, 165, 'AWAY', botCtrl < 74);

  // 7. Zone Control Pills
  drawZonePill(ctx, 152, 22, zones[0]?.label ?? 'Top', topCtrl, activeZoneIndex === 0);
  drawZonePill(ctx, 290, 145, zones[1]?.label ?? 'Mid', midCtrl, activeZoneIndex === 1);
  drawZonePill(ctx, 428, 268, zones[2]?.label ?? 'Bot', botCtrl, activeZoneIndex === 2);
}

function drawFpsMap(
  ctx: CanvasRenderingContext2D,
  zones: TacticalZoneState[],
  activeZoneIndex: number | null
): void {
  const aCtrl = zones[0]?.control ?? 50;
  const mCtrl = zones[1]?.control ?? 50;
  const bCtrl = zones[2]?.control ?? 50;

  // 1. Tactical Blueprint Floor
  ctx.fillStyle = '#091933';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 29) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy < H; gy += 29) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  // 2. Spawns (Away Top, Home Bottom)
  ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
  ctx.fillRect(195, 10, 190, 30);
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(195, 10, 190, 30);
  ctx.fillStyle = '#fecdd3';
  ctx.font = '900 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('DEFENDER / AWAY SPAWN', 290, 28);

  ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.fillRect(195, H - 40, 190, 30);
  ctx.strokeStyle = '#38bdf8';
  ctx.strokeRect(195, H - 40, 190, 30);
  ctx.fillStyle = '#bae6fd';
  ctx.fillText('ATTACKER / HOME SPAWN', 290, H - 22);

  // 3. Connectors (Corridors linking Spawns -> Site A, Mid, Site B)
  ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
  // Horizontal top & bottom connector lanes
  ctx.fillRect(92, 42, 396, 22);
  ctx.fillRect(92, H - 64, 396, 22);
  // Cross connectors between Mid and Sites
  ctx.fillRect(178, 128, 224, 34);

  // 4. Three Tactical Zones: Site A (Left), Mid (Center), Site B (Right)
  const drawSiteBox = (
    x: number,
    y: number,
    w: number,
    h: number,
    code: string,
    ctrl: number,
    isHot: boolean,
    isPlantSite: boolean
  ) => {
    const awayH = ((100 - ctrl) / 100) * h;
    ctx.fillStyle = 'rgba(244, 63, 94, 0.2)';
    ctx.fillRect(x, y, w, awayH);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.fillRect(x, y + awayH, w, h - awayH);

    // Frontline chalk
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(x + 4, y + awayH);
    ctx.lineTo(x + w - 4, y + awayH);
    ctx.stroke();
    ctx.setLineDash([]);

    // Walls
    ctx.strokeStyle = isHot ? '#facc15' : '#94a3b8';
    ctx.lineWidth = isHot ? 3 : 2;
    ctx.strokeRect(x, y, w, h);

    if (isPlantSite) {
      // Plant Zone Box
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(x + w * 0.25, y + h * 0.34, w * 0.5, h * 0.32);
      ctx.setLineDash([]);
    }

    // Minimalist Cover Crates
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.fillRect(x + 16, y + 32, 22, 16);
    ctx.strokeRect(x + 16, y + 32, 22, 16);
    ctx.fillRect(x + w - 38, y + h - 48, 22, 16);
    ctx.strokeRect(x + w - 38, y + h - 48, 22, 16);

    // Big Site Watermark
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(code, x + w / 2, y + h / 2 + 13);
  };

  drawSiteBox(32, 64, 160, 162, 'A', aCtrl, activeZoneIndex === 0, true);
  drawSiteBox(222, 64, 136, 162, 'MID', mCtrl, activeZoneIndex === 1, false);
  drawSiteBox(388, 64, 160, 162, 'B', bCtrl, activeZoneIndex === 2, true);

  // Zone Pills
  drawZonePill(ctx, 112, 54, zones[0]?.label ?? 'Site A', aCtrl, activeZoneIndex === 0);
  drawZonePill(ctx, 290, 54, zones[1]?.label ?? 'Mid', mCtrl, activeZoneIndex === 1);
  drawZonePill(ctx, 468, 54, zones[2]?.label ?? 'Site B', bCtrl, activeZoneIndex === 2);
}

function drawBattleRoyaleMap(
  ctx: CanvasRenderingContext2D,
  zones: TacticalZoneState[],
  activeZoneIndex: number | null,
  progressRatio: number
): void {
  const edgeCtrl = zones[0]?.control ?? 50;
  const highCtrl = zones[1]?.control ?? 50;
  const centerCtrl = zones[2]?.control ?? 50;

  // 1. Ocean Water Backdrop
  const sea = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 340);
  sea.addColorStop(0, '#0369a1');
  sea.addColorStop(1, '#08203e');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, W, H);

  // 2. Island Landmass Silhouette
  ctx.fillStyle = '#14532d';
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(88, 110);
  ctx.quadraticCurveTo(180, 26, 330, 36);
  ctx.quadraticCurveTo(490, 44, 520, 140);
  ctx.quadraticCurveTo(506, 245, 360, 262);
  ctx.quadraticCurveTo(175, 272, 82, 200);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 3. High Ground Ridge Contour (Upper-Right)
  ctx.fillStyle = 'rgba(120, 113, 108, 0.45)';
  ctx.strokeStyle = activeZoneIndex === 1 ? '#facc15' : 'rgba(214, 211, 209, 0.5)';
  ctx.lineWidth = activeZoneIndex === 1 ? 2.5 : 1.5;
  ctx.beginPath();
  ctx.ellipse(408, 112, 68, 38, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 4. Minimalist Compounds (Outer Edge, High Ground, Center)
  const drawCompound = (x: number, y: number, col: string) => {
    ctx.fillStyle = col;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.fillRect(x - 14, y - 9, 13, 10);
    ctx.strokeRect(x - 14, y - 9, 13, 10);
    ctx.fillRect(x + 2, y - 4, 14, 12);
    ctx.strokeRect(x + 2, y - 4, 14, 12);
  };
  drawCompound(138, 154, '#38bdf8');
  drawCompound(410, 112, '#fbbf24');
  drawCompound(290, 150, '#f472b6');

  // Roads across island
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(138, 154);
  ctx.lineTo(290, 150);
  ctx.lineTo(410, 112);
  ctx.stroke();

  // 5. Shrinking Blue Storm Circle & Next Safe Zone
  const safeR = Math.max(46, 230 - progressRatio * 155);
  const nextR = Math.max(30, safeR * 0.62);

  // Blue Storm Tint outside safe circle
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.arc(290, 148, safeR, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(29, 78, 216, 0.36)';
  ctx.fill();
  ctx.restore();

  // Safe Circle Ring
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(290, 148, safeR, 0, Math.PI * 2);
  ctx.stroke();

  // Next Zone Dashed Ring
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.arc(290, 148, nextR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Zone Pills
  drawZonePill(ctx, 132, 210, zones[0]?.label ?? 'Outer Edge', edgeCtrl, activeZoneIndex === 0);
  drawZonePill(ctx, 418, 62, zones[1]?.label ?? 'High Ground', highCtrl, activeZoneIndex === 1);
  drawZonePill(ctx, 290, 250, zones[2]?.label ?? 'Center Zone', centerCtrl, activeZoneIndex === 2);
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

    // Assign MOBA roles naturally to lanes (TOP->0, JGL->1, MID->1, ADC->2, SUP->2)
    const getInitialZoneIdx = (idx: number) => {
      if (divisionId === 'moba') {
        if (idx === 0) return 0;
        if (idx === 1 || idx === 2) return 1;
        return 2;
      }
      return idx % 3;
    };

    const initAgents: AgentDot[] = [];
    roles.forEach((role, idx) => {
      const zIdx = getInitialZoneIdx(idx);
      const anchor = getZoneAnchor(divisionId, zIdx, 50, 0);
      initAgents.push({
        x: anchor.cx - 18,
        y: anchor.cy + 18,
        tx: anchor.cx - 12,
        ty: anchor.cy + 12,
        team: 'HOME',
        roleTag: role,
        zoneIdx: zIdx,
      });
      initAgents.push({
        x: anchor.cx + 18,
        y: anchor.cy - 18,
        tx: anchor.cx + 12,
        ty: anchor.cy - 12,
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

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (isPlaying) {
        tick += speed;
      }

      // 1. Draw Division-Authentic Core Map
      if (divisionId === 'moba') {
        drawMobaMap(ctx, zones, activeZoneIndex);
      } else if (divisionId === 'fps') {
        drawFpsMap(ctx, zones, activeZoneIndex);
      } else {
        drawBattleRoyaleMap(ctx, zones, activeZoneIndex, progressRatio);
      }

      // 2. Update & Draw Chibi Arcade Agent Tokens on the Map
      for (let i = 0; i < agentsRef.current.length; i += 1) {
        const ag = agentsRef.current[i];

        if (isPlaying && activeZoneIndex !== null && Math.random() < 0.007 * speed) {
          ag.zoneIdx = activeZoneIndex;
        } else if (isPlaying && Math.random() < 0.0025 * speed) {
          ag.zoneIdx = Math.floor(Math.random() * 3);
        }

        const zCtrl = zones[ag.zoneIdx]?.control ?? 50;
        const anchor = getZoneAnchor(divisionId, ag.zoneIdx, zCtrl, progressRatio);

        if (isPlaying) {
          const dist = Math.hypot(ag.tx - ag.x, ag.ty - ag.y);
          if (dist < 6) {
            const sideBiasX = divisionId === 'moba' ? (ag.team === 'HOME' ? -14 : 14) : 0;
            const sideBiasY = ag.team === 'HOME' ? 14 : -14;
            ag.tx = Math.max(
              22,
              Math.min(W - 22, anchor.cx + sideBiasX + (Math.random() - 0.5) * anchor.rx)
            );
            ag.ty = Math.max(
              24,
              Math.min(H - 22, anchor.cy + sideBiasY + (Math.random() - 0.5) * anchor.ry)
            );
          } else {
            const step = 1.0 * Math.min(2.4, speed);
            ag.x += ((ag.tx - ag.x) / dist) * step;
            ag.y += ((ag.ty - ag.y) / dist) * step;
          }
        }

        const fillCol = ag.team === 'HOME' ? homeTheme.primary : awayTheme.primary;

        // Ground shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
        ctx.beginPath();
        ctx.ellipse(ag.x, ag.y + 6.5, 7.5, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Comic token circle
        ctx.fillStyle = fillCol;
        ctx.beginPath();
        ctx.arc(ag.x, ag.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Specular gloss dot
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(ag.x - 2, ag.y - 2, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Role nameplate
        ctx.font = '900 8px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.6;
        ctx.strokeText(ag.roleTag, ag.x, ag.y - 10);
        ctx.fillStyle = ag.team === 'HOME' ? '#fef08a' : '#fecdd3';
        ctx.fillText(ag.roleTag, ag.x, ag.y - 10);
      }

      // 3. Comic Clash Lightning Tracer in Active Zone
      if (isPlaying && Math.sin(tick * 0.14) > 0.55) {
        const focusIdx = activeZoneIndex ?? 1;
        const hAg = agentsRef.current.find((a) => a.team === 'HOME' && a.zoneIdx === focusIdx);
        const aAg = agentsRef.current.find((a) => a.team === 'AWAY' && a.zoneIdx === focusIdx);
        if (hAg && aAg) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(hAg.x, hAg.y);
          ctx.lineTo((hAg.x + aAg.x) / 2 + 5, (hAg.y + aAg.y) / 2 - 4);
          ctx.lineTo(aAg.x, aAg.y);
          ctx.stroke();
        }
      }

      // 4. Event / Shout Pulse Shockwave on Active Zone Anchor
      if (pulseRef.current > 0.02) {
        const focusIdx = activeZoneIndex ?? 1;
        const anchor = getZoneAnchor(
          divisionId,
          focusIdx,
          zones[focusIdx]?.control ?? 50,
          progressRatio
        );
        ctx.strokeStyle = `rgba(250, 204, 21, ${pulseRef.current.toFixed(2)})`;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(anchor.cx, anchor.cy, (1 - pulseRef.current) * 65 + 14, 0, Math.PI * 2);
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

  const mapTitle =
    divisionId === 'moba'
      ? 'MOBA 3-LANE & JUNGLE ARENA'
      : divisionId === 'fps'
        ? 'TACTICAL FPS SITE A · MID · SITE B'
        : 'BATTLE ROYALE ISLAND & SAFE ZONE';

  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-sky-400/55 bg-slate-950 shadow-[0_6px_0_rgba(5,12,34,0.7)]">
      <div className="flex items-center justify-between border-b-2 border-blue-500/40 bg-gradient-to-r from-blue-950 via-indigo-900 to-blue-950 px-3.5 py-1.5 text-[11px] font-black tracking-wide uppercase">
        <span className="flex items-center gap-2 text-yellow-300">
          <span
            className={`h-2.5 w-2.5 rounded-full border border-slate-950 ${
              isPlaying ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
            }`}
          />
          {mapTitle}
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
