// APEX PROTOCOL — CEO / Board confidence (Manager Career)
import type { JobOffer, OrganizationEntity, ProgressionTier, WorldState } from '../types';
import { Prng } from './prng';

const WIN_RATE_TARGET: Record<ProgressionTier, number> = {
  3: 0.35, // Amateur
  2: 0.45, // Regional
  1: 0.55, // Global
  4: 0.65, // Legacy
};

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

function controlledOrg(state: WorldState): OrganizationEntity | null {
  if (!state.controlledOrgId) return null;
  return state.organizations[state.controlledOrgId] ?? null;
}

function averageMorale(state: WorldState, org: OrganizationEntity): number {
  const ids = Object.values(org.rosters).flatMap((r) => r ?? []);
  if (ids.length === 0) return 60;
  const total = ids.reduce((sum, id) => sum + (state.players[id]?.morale ?? 60), 0);
  return total / ids.length;
}

export function generateJobOffers(state: WorldState, prng: Prng): JobOffer[] {
  const org = controlledOrg(state);
  const userTier: ProgressionTier = org?.tier ?? 3;
  // Tier sama atau lebih rendah = angka tier >= tier user (1 Global tertinggi, 4 Legacy di atasnya).
  const candidates = Object.values(state.organizations).filter(
    (o) => o.id !== state.controlledOrgId && (userTier === 4 || o.tier >= userTier),
  );
  const pool = [...candidates];
  const offers: JobOffer[] = [];
  const count = Math.min(pool.length, 2 + prng.nextInt(0, 1)); // 2-3 tawaran
  for (let i = 0; i < count; i++) {
    const idx = prng.nextInt(0, pool.length - 1);
    const target = pool.splice(idx, 1)[0];
    if (!target) break;
    offers.push({
      id: `offer-${target.id}-${state.date.season}-${state.date.week}-${i}`,
      orgId: target.id,
      orgName: target.name,
      tier: target.tier,
      budget: target.budget,
      message: `${target.name} menawarkan kursi manajer dengan budget ${target.budget.toLocaleString('id-ID')}. Mereka butuh sosok yang bisa membalikkan keadaan.`,
    });
  }
  return offers;
}

export function acceptJobOffer(state: WorldState, offerId: string): void {
  const offer = state.jobOffers.find((o) => o.id === offerId);
  if (!offer || !state.organizations[offer.orgId]) return;
  state.controlledOrgId = offer.orgId;
  state.board = {
    ceoTrust: 60,
    graceWeeksLeft: 8,
    ultimatum: null,
    seasonWins: 0,
    seasonMatches: 0,
    fired: false,
  };
  state.jobOffers = [];
  state.log.push(`Kamu menerima tawaran ${offer.orgName}. CEO memberi masa tenggang 8 minggu untuk membuktikan diri.`);
}

export function evaluateBoard(state: WorldState, lastMatchWon: boolean | null): string[] {
  const messages: string[] = [];
  if (state.activeMode !== 'MANAGER_CAREER') return messages;
  const org = controlledOrg(state);
  if (!org) return messages;
  const board = state.board;
  if (board.fired) return messages;

  // --- Ultimatum berjalan: hitung hasil match terakhir ---
  if (board.ultimatum && lastMatchWon !== null) {
    board.ultimatum.matchesLeft -= 1;
    if (lastMatchWon) board.ultimatum.winsSoFar += 1;
    const u = board.ultimatum;
    if (u.winsSoFar >= u.winsNeeded) {
      board.ultimatum = null;
      board.ceoTrust = Math.max(board.ceoTrust, 45);
      messages.push('Ultimatum CEO terpenuhi! Kepercayaan dewan pulih, posisimu aman untuk saat ini.');
    } else if (u.matchesLeft <= 0 || u.winsSoFar + u.matchesLeft < u.winsNeeded) {
      board.ultimatum = null;
      board.fired = true;
      state.jobOffers = generateJobOffers(state, new Prng(state.prng));
      messages.push(
        `Ultimatum gagal. CEO ${org.name} resmi memecatmu. ${state.jobOffers.length} organisasi lain mengirim tawaran kerja.`,
      );
      return messages;
    } else {
      messages.push(
        `Ultimatum CEO: butuh ${u.winsNeeded - u.winsSoFar} kemenangan lagi dari ${u.matchesLeft} match tersisa.`,
      );
    }
  }

  // --- Skor kepercayaan ---
  const target = WIN_RATE_TARGET[org.tier];
  let performanceScore = 55;
  if (board.seasonMatches > 0) {
    const winRate = board.seasonWins / board.seasonMatches;
    performanceScore = clamp(50 + (winRate - target) * 220, 0, 100);
  }
  const budgetScore = org.budget < 0 ? 8 : clamp(50 + org.budget / 1200, 50, 92);
  const moraleScore = clamp(averageMorale(state, org), 0, 100);
  const score = performanceScore * 0.6 + budgetScore * 0.2 + moraleScore * 0.2;

  let delta = clamp((score - board.ceoTrust) * 0.25, -6, 6);
  if (lastMatchWon === true) delta += 1.5;
  if (lastMatchWon === false) delta -= 1.5;
  board.ceoTrust = clamp(board.ceoTrust + delta, 0, 100);

  // --- Masa tenggang: kepercayaan tidak jatuh di bawah 40 ---
  if (board.graceWeeksLeft > 0) {
    board.graceWeeksLeft -= 1;
    if (board.ceoTrust < 40) board.ceoTrust = 40;
  }

  board.ceoTrust = Math.round(board.ceoTrust * 10) / 10;

  // --- Peringatan & ultimatum baru ---
  if (!board.ultimatum && board.graceWeeksLeft <= 0 && board.ceoTrust <= 25) {
    board.ultimatum = { winsNeeded: 2, matchesLeft: 4, winsSoFar: 0 };
    messages.push(
      `ULTIMATUM CEO: kepercayaan tinggal ${board.ceoTrust}. Menangkan minimal 2 dari 4 match berikutnya atau kamu dipecat.`,
    );
  } else if (board.ceoTrust < 45) {
    const winRateText =
      board.seasonMatches > 0
        ? `Win rate musim ini ${Math.round((board.seasonWins / board.seasonMatches) * 100)}% (target ${Math.round(target * 100)}%).`
        : 'Belum ada match musim ini.';
    messages.push(`Peringatan dewan: kepercayaan CEO ${board.ceoTrust}. ${winRateText} Perbaiki hasil sebelum terlambat.`);
  }

  return messages;
}
