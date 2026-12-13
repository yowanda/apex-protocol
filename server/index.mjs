import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'leaderboard.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

/** @type {Map<string, any>} */
const entriesMap = new Map();

function loadFromDisk() {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (item && typeof item.entryId === 'string') {
          entriesMap.set(item.entryId, item);
        }
      }
    }
  } catch (err) {
    console.error('[Leaderboard] Failed to load data:', err);
  }
}

function saveToDisk() {
  const tmpFile = `${DATA_FILE}.tmp`;
  const list = Array.from(entriesMap.values());
  fs.writeFileSync(tmpFile, JSON.stringify(list, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
}

loadFromDisk();

// Simple in-memory rate limit per IP (max 30 submissions / minute)
const rateBuckets = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const rec = rateBuckets.get(ip) || { count: 0, resetAt: now + 60_000 };
  if (now > rec.resetAt) {
    rec.count = 0;
    rec.resetAt = now + 60_000;
  }
  rec.count += 1;
  rateBuckets.set(ip, rec);
  return rec.count > 30;
}

function clampNum(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeText(v, maxLen, fallback) {
  if (typeof v !== 'string') return fallback;
  const cleaned = v.replace(/[<>]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function computeApexRating(p) {
  const games = p.totalWins + p.totalLosses;
  const winRate = games > 0 ? Math.round((p.totalWins / games) * 100) : 0;
  const tierBonus = p.tier === 4 ? 500 : p.tier === 1 ? 320 : p.tier === 2 ? 160 : 50;
  const prizeScore = Math.min(400, Math.floor(p.totalPrizeEarned / 2500));
  const apexRating = Math.round(
    p.trophies * 450 +
      p.totalWins * 18 +
      winRate * 4 +
      tierBonus +
      p.topStarOvr * 5 +
      prizeScore
  );
  return { apexRating, winRate };
}

function getSortedEntries(mode = 'ALL', sort = 'rating') {
  const all = Array.from(entriesMap.values());
  const filtered =
    mode === 'MANAGER_CAREER' || mode === 'PLAYER_CAREER'
      ? all.filter((e) => e.mode === mode)
      : all;

  return filtered.sort((a, b) => {
    if (sort === 'trophies') return b.trophies - a.trophies || b.apexRating - a.apexRating;
    if (sort === 'winRate') return b.winRate - a.winRate || b.totalWins - a.totalWins;
    if (sort === 'prize') return b.totalPrizeEarned - a.totalPrizeEarned || b.apexRating - a.apexRating;
    return b.apexRating - a.apexRating || b.trophies - a.trophies;
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 16_384) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload terlalu besar.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
      } catch {
        reject(new Error('Body bukan JSON valid.'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept',
    });
    res.end();
    return;
  }

  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && urlObj.pathname === '/api/health') {
    sendJson(res, 200, { ok: true, players: entriesMap.size, uptimeSec: Math.round(process.uptime()) });
    return;
  }

  if (req.method === 'GET' && urlObj.pathname === '/api/leaderboard') {
    const mode = urlObj.searchParams.get('mode') || 'ALL';
    const sort = urlObj.searchParams.get('sort') || 'rating';
    const limit = clampNum(urlObj.searchParams.get('limit') || 50, 1, 100);
    const sorted = getSortedEntries(mode, sort);
    sendJson(res, 200, {
      totalPlayers: entriesMap.size,
      entries: sorted.slice(0, limit),
    });
    return;
  }

  if (req.method === 'POST' && urlObj.pathname === '/api/leaderboard/submit') {
    const ip = req.socket.remoteAddress || 'unknown';
    if (isRateLimited(ip)) {
      sendJson(res, 429, { error: 'Terlalu banyak permintaan. Coba lagi sebentar.' });
      return;
    }

    try {
      const body = await readJsonBody(req);
      const entryId = sanitizeText(body.entryId, 64, '');
      if (!entryId) {
        sendJson(res, 400, { error: 'entryId wajib diisi.' });
        return;
      }

      const mode = body.mode === 'PLAYER_CAREER' ? 'PLAYER_CAREER' : 'MANAGER_CAREER';
      const primaryDivision = ['moba', 'fps', 'battle_royale'].includes(body.primaryDivision)
        ? body.primaryDivision
        : 'moba';
      const tier = [1, 2, 3, 4].includes(Number(body.tier)) ? Number(body.tier) : 3;

      // Anti-cheat sanity caps
      const season = clampNum(body.season, 1, 500);
      const week = clampNum(body.week, 1, 14);
      const trophies = clampNum(body.trophies, 0, season * 3);
      const totalWins = clampNum(body.totalWins, 0, season * 45);
      const totalLosses = clampNum(body.totalLosses, 0, season * 45);
      const totalPrizeEarned = clampNum(body.totalPrizeEarned, 0, season * 400_000);
      const topStarOvr = clampNum(body.topStarOvr, 30, 99);

      const clean = {
        entryId,
        playerHandle: sanitizeText(body.playerHandle, 24, 'Manager'),
        orgName: sanitizeText(body.orgName, 32, 'Apex Club'),
        orgShortCode: sanitizeText(body.orgShortCode, 4, 'APX').toUpperCase(),
        mode,
        primaryDivision,
        tier,
        season,
        week,
        trophies,
        totalWins,
        totalLosses,
        totalPrizeEarned,
        topStarName: sanitizeText(body.topStarName, 32, 'Star Player'),
        topStarOvr,
      };

      const { apexRating, winRate } = computeApexRating(clean);
      const record = {
        ...clean,
        winRate,
        apexRating,
        updatedAtIso: new Date().toISOString(),
      };

      entriesMap.set(entryId, record);
      saveToDisk();

      const sorted = getSortedEntries('ALL', 'rating');
      const rank = sorted.findIndex((e) => e.entryId === entryId) + 1;
      sendJson(res, 200, { ok: true, entry: record, rank });
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Request tidak valid.' });
    }
    return;
  }

  sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
});

server.listen(PORT, () => {
  console.log(`[APEX PROTOCOL Leaderboard] Server running on http://0.0.0.0:${PORT}`);
});
