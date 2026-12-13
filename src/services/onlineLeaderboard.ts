import { getPlayerAverageStat } from '../core/orgOperations';
import {
  LeaderboardEntry,
  LeaderboardFetchResult,
  LeaderboardModeFilter,
  LeaderboardSortKey,
  LeaderboardSubmitPayload,
} from '../types/leaderboard';
import { WorldState } from '../types/worldState';

const LS_SERVER_URL_KEY = 'apex_online_server_url';
const LS_PLAYER_HANDLE_KEY = 'apex_online_player_handle';
const LS_LOCAL_BOARD_KEY = 'apex_local_leaderboard_v1';

const DEFAULT_API_URL =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_ONLINE_API_URL || 'http://localhost:8787';

export function getSavedServerUrl(): string {
  try {
    return window.localStorage.getItem(LS_SERVER_URL_KEY) || DEFAULT_API_URL;
  } catch {
    return DEFAULT_API_URL;
  }
}

export function saveServerUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  try {
    if (cleaned) window.localStorage.setItem(LS_SERVER_URL_KEY, cleaned);
    else window.localStorage.removeItem(LS_SERVER_URL_KEY);
  } catch {
    // ignore storage errors
  }
  return cleaned || DEFAULT_API_URL;
}

export function getSavedPlayerHandle(fallback = 'Manager'): string {
  try {
    return window.localStorage.getItem(LS_PLAYER_HANDLE_KEY) || fallback;
  } catch {
    return fallback;
  }
}

export function savePlayerHandle(handle: string): string {
  const cleaned = handle.trim().slice(0, 24) || 'Manager';
  try {
    window.localStorage.setItem(LS_PLAYER_HANDLE_KEY, cleaned);
  } catch {
    // ignore
  }
  return cleaned;
}

/**
 * Menghitung Apex Power Rating secara deterministik & transparan (identik antara client & server).
 */
export function computeApexRating(p: {
  trophies: number;
  totalWins: number;
  totalLosses: number;
  tier: number;
  topStarOvr: number;
  totalPrizeEarned: number;
}): { apexRating: number; winRate: number } {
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

export function buildLeaderboardPayload(
  state: WorldState,
  playerHandle: string
): LeaderboardSubmitPayload {
  const org = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const primaryDiv = org?.activeDivisions[0] ?? 'moba';

  const rosterIds = org
    ? Object.values(org.rosters)
        .flat()
        .filter((id): id is string => Boolean(id))
    : [];

  const sortedStars = rosterIds
    .map((id) => state.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && !p.isRetired)
    .sort((a, b) => getPlayerAverageStat(b) - getPlayerAverageStat(a));

  const controlledPlayer = state.controlledPlayerId
    ? state.players[state.controlledPlayerId]
    : null;
  const topStar =
    state.activeMode === 'PLAYER_CAREER' && controlledPlayer
      ? controlledPlayer
      : sortedStars[0] ?? null;

  return {
    entryId: state.saveMeta.saveId,
    playerHandle: playerHandle.trim().slice(0, 24) || state.saveMeta.saveName.slice(0, 24),
    orgName: org?.name ?? 'Solo Career',
    orgShortCode: org?.shortCode ?? 'APX',
    mode: state.activeMode,
    primaryDivision: primaryDiv,
    tier: org?.tier ?? 3,
    season: state.date.season,
    week: state.date.week,
    trophies: state.careerHistory.trophies.length,
    totalWins: state.careerHistory.totalWins,
    totalLosses: state.careerHistory.totalLosses,
    totalPrizeEarned: state.careerHistory.totalPrizeEarned,
    topStarName: topStar?.name ?? 'Rookie Star',
    topStarOvr: topStar ? getPlayerAverageStat(topStar) : 55,
  };
}

function loadLocalEntries(): LeaderboardEntry[] {
  try {
    const raw = window.localStorage.getItem(LS_LOCAL_BOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LeaderboardEntry[]) : [];
  } catch {
    return [];
  }
}

function saveLocalEntry(payload: LeaderboardSubmitPayload): LeaderboardEntry {
  const { apexRating, winRate } = computeApexRating(payload);
  const entry: LeaderboardEntry = {
    ...payload,
    winRate,
    apexRating,
    updatedAtIso: new Date().toISOString(),
    isLocalOnly: true,
  };

  const existing = loadLocalEntries().filter((e) => e.entryId !== entry.entryId);
  const next = [entry, ...existing].slice(0, 100);
  try {
    window.localStorage.setItem(LS_LOCAL_BOARD_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return entry;
}

function sortAndFilter(
  entries: LeaderboardEntry[],
  mode: LeaderboardModeFilter,
  sort: LeaderboardSortKey
): LeaderboardEntry[] {
  const filtered = mode === 'ALL' ? entries : entries.filter((e) => e.mode === mode);
  return [...filtered].sort((a, b) => {
    if (sort === 'trophies') return b.trophies - a.trophies || b.apexRating - a.apexRating;
    if (sort === 'winRate') return b.winRate - a.winRate || b.totalWins - a.totalWins;
    if (sort === 'prize') return b.totalPrizeEarned - a.totalPrizeEarned || b.apexRating - a.apexRating;
    return b.apexRating - a.apexRating || b.trophies - a.trophies;
  });
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchGlobalLeaderboard(
  mode: LeaderboardModeFilter = 'ALL',
  sort: LeaderboardSortKey = 'rating',
  overrideUrl?: string
): Promise<LeaderboardFetchResult> {
  const serverUrl = (overrideUrl ?? getSavedServerUrl()).replace(/\/+$/, '');
  const query = new URLSearchParams({ mode, sort, limit: '50' }).toString();

  try {
    const res = await fetchWithTimeout(`${serverUrl}/api/leaderboard?${query}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as { entries: LeaderboardEntry[]; totalPlayers?: number };
    return {
      source: 'ONLINE',
      serverUrl,
      entries: Array.isArray(data.entries) ? data.entries : [],
      totalPlayers: data.totalPlayers ?? data.entries?.length ?? 0,
    };
  } catch (err) {
    const local = sortAndFilter(loadLocalEntries(), mode, sort);
    return {
      source: 'OFFLINE_LOCAL',
      serverUrl,
      entries: local,
      totalPlayers: local.length,
      error:
        err instanceof Error
          ? `Server online belum terhubung (${err.message}). Menampilkan papan lokal.`
          : 'Server online tidak terjangkau. Menampilkan papan lokal.',
    };
  }
}

export async function submitCareerToLeaderboard(
  state: WorldState,
  playerHandle: string,
  overrideUrl?: string
): Promise<{
  source: 'ONLINE' | 'OFFLINE_LOCAL';
  entry: LeaderboardEntry;
  rank: number | null;
  message: string;
}> {
  const serverUrl = (overrideUrl ?? getSavedServerUrl()).replace(/\/+$/, '');
  const payload = buildLeaderboardPayload(state, playerHandle);
  savePlayerHandle(payload.playerHandle);

  // Always keep a local copy so user never loses rank offline
  const localEntry = saveLocalEntry(payload);

  try {
    const res = await fetchWithTimeout(`${serverUrl}/api/leaderboard/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error((errBody as { error?: string }).error || `HTTP ${res.status}`);
    }

    const data = (await res.json()) as { entry: LeaderboardEntry; rank: number };
    return {
      source: 'ONLINE',
      entry: data.entry,
      rank: data.rank,
      message: `Berhasil sinkronisasi ke Global Leaderboard! Peringkat saat ini: #${data.rank} (Rating ${data.entry.apexRating}).`,
    };
  } catch {
    return {
      source: 'OFFLINE_LOCAL',
      entry: localEntry,
      rank: null,
      message: `Tersimpan di Leaderboard Lokal (Rating ${localEntry.apexRating}). Jalankan server online untuk sinkronisasi global.`,
    };
  }
}
