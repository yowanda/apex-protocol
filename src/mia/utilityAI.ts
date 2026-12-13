// MIA Utility AI — briefing mingguan: evaluator isu, skor utility, top 3
import type {
  DivisionId, MiaAdviceItem, OrganizationEntity, PlayerEntity, WorldState,
} from '../types';

const DIVISION_NAMES: Record<DivisionId, string> = {
  moba: 'MOBA', fps: 'Tactical FPS', battle_royale: 'Battle Royale',
};
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function buildBriefing(state: WorldState): MiaAdviceItem[] {
  const org: OrganizationEntity | null = state.controlledOrgId
    ? state.organizations[state.controlledOrgId] ?? null : null;
  const items: MiaAdviceItem[] = [];
  if (!org) {
    return [{
      id: 'briefing-no-org', utilityScore: 0.5, mood: 'ANALYTICAL', category: 'CAREER',
      title: 'Belum ada organisasi', message: 'Kamu belum terikat organisasi mana pun. Pilih tawaran kerja untuk memulai.',
      suggestedActionRoute: 'job-market',
    }];
  }

  const rosterIds = new Set<string>();
  for (const div of org.activeDivisions) for (const id of org.rosters[div] ?? []) rosterIds.add(id);
  if (state.controlledPlayerId) rosterIds.add(state.controlledPlayerId);
  const roster = [...rosterIds].map((id) => state.players[id])
    .filter((p): p is PlayerEntity => !!p && !p.isRetired);

  // Burnout: stamina terendah
  const tired = roster.filter((p) => p.stamina < 40).sort((a, b) => a.stamina - b.stamina);
  if (tired.length > 0) {
    const worst = tired[0];
    items.push({
      id: 'briefing-burnout', utilityScore: clamp01(0.55 + (40 - worst.stamina) / 60),
      mood: worst.stamina < 25 ? 'CRISIS' : 'WARNING', category: 'BURNOUT',
      title: 'Risiko burnout',
      message: `${worst.name} stamina tinggal ${Math.round(worst.stamina)}`
        + (tired.length > 1 ? ` dan ${tired.length - 1} pemain lain di bawah 40.` : '.')
        + ' Istirahatkan atau rotasi sebelum cedera datang.',
      suggestedActionRoute: 'roster',
    });
  }

  // Finance runway
  const weeklySalaries = roster.reduce((s, p) => s + p.weeklySalary, 0)
    + org.staffIds.reduce((s, id) => s + (state.staff[id]?.weeklySalary ?? 0), 0);
  const sponsorIncome = org.sponsors.reduce((s, sp) => s + sp.weeklyPayout, 0);
  const netBurn = weeklySalaries - sponsorIncome;
  if (netBurn > 0) {
    const runway = org.budget / netBurn;
    if (runway < 8) {
      items.push({
        id: 'briefing-finance', utilityScore: clamp01(1 - runway / 10),
        mood: runway < 3 ? 'CRISIS' : 'WARNING', category: 'FINANCE',
        title: 'Arus kas menipis',
        message: `Anggaran ${org.budget.toLocaleString('id-ID')} kredit, gaji mingguan `
          + `${weeklySalaries.toLocaleString('id-ID')} kredit melawan sponsor `
          + `${sponsorIncome.toLocaleString('id-ID')} kredit. Kas cukup ±${runway.toFixed(1)} minggu.`,
        suggestedActionRoute: 'finance',
      });
    }
  }

  // Staff gap
  const staffedDivisions = new Set(
    org.staffIds.map((id) => state.staff[id]?.assignedDivision).filter(Boolean));
  const unstaffed = org.activeDivisions.filter((d) => !staffedDivisions.has(d));
  if (unstaffed.length > 0 && state.activeMode === 'MANAGER_CAREER') {
    items.push({
      id: 'briefing-staff', utilityScore: 0.45 + unstaffed.length * 0.1,
      mood: 'STRATEGIC', category: 'STAFF', title: 'Divisi tanpa asisten',
      message: `Divisi ${unstaffed.map((d) => DIVISION_NAMES[d]).join(', ')} belum punya asisten manajer. `
        + 'Delegasi latihan dan scrim masih membebani kamu.',
      suggestedActionRoute: 'staff',
    });
  }

  // Meta mismatch
  for (const div of org.activeDivisions) {
    const fav = state.mia.playerProfile.preferredStyleByDiv[div];
    if (!fav) continue;
    const mod = state.divisionMeta[div]?.metaModifiers[fav];
    if (mod !== undefined && mod < 0.9) {
      items.push({
        id: `briefing-meta-${div}`, utilityScore: clamp01(0.4 + (0.9 - mod)),
        mood: 'WARNING', category: 'META', title: 'Meta melawan gaya favoritmu',
        message: `Taktik favoritmu "${fav}" di divisi ${DIVISION_NAMES[div]} kini bermodifier `
          + `${mod.toFixed(2)} pada patch ${state.divisionMeta[div].activePatch}. Pertimbangkan gaya cadangan.`,
        suggestedActionRoute: 'match',
      });
    }
  }

  // Morale rendah
  if (roster.length > 0) {
    const avgMorale = roster.reduce((s, p) => s + p.morale, 0) / roster.length;
    if (avgMorale < 45) {
      const lowest = [...roster].sort((a, b) => a.morale - b.morale)[0];
      items.push({
        id: 'briefing-morale', utilityScore: clamp01(0.5 + (45 - avgMorale) / 60),
        mood: 'WARNING', category: 'BURNOUT', title: 'Moral tim rendah',
        message: `Rata-rata moral ${avgMorale.toFixed(0)}, terendah ${lowest.name} (${Math.round(lowest.morale)}). `
          + 'Kemenangan atau hari libur bisa mengangkat suasana.',
        suggestedActionRoute: 'roster',
      });
    }
  }

  // Kontrak mau habis
  const expiring = roster.filter((p) => p.contractWeeksLeft <= 2)
    .sort((a, b) => a.contractWeeksLeft - b.contractWeeksLeft);
  if (expiring.length > 0) {
    items.push({
      id: 'briefing-contract', utilityScore: 0.6, mood: 'STRATEGIC', category: 'CAREER',
      title: 'Kontrak segera habis',
      message: expiring.map((p) => `${p.name} (${p.contractWeeksLeft} minggu lagi)`).join(', ')
        + '. Perpanjang sekarang sebelum diambil rival.',
      suggestedActionRoute: 'transfer',
    });
  }

  // CEO trust
  if (state.board.ceoTrust < 45 && state.activeMode === 'MANAGER_CAREER') {
    items.push({
      id: 'briefing-ceo', utilityScore: clamp01(0.6 + (45 - state.board.ceoTrust) / 80),
      mood: state.board.ceoTrust < 30 ? 'CRISIS' : 'WARNING', category: 'CAREER',
      title: 'Kepercayaan CEO menurun',
      message: `Kepercayaan CEO di ${Math.round(state.board.ceoTrust)}/100`
        + (state.board.ultimatum
          ? `. Ultimatum aktif: butuh ${state.board.ultimatum.winsNeeded - state.board.ultimatum.winsSoFar} kemenangan lagi dari ${state.board.ultimatum.matchesLeft} pertandingan.`
          : '. Hasil buruk berikutnya bisa memicu ultimatum.'),
      suggestedActionRoute: 'overview',
    });
  }

  // Nemesis
  const nemesis = state.mia.nemesisOrgs
    .map((id) => state.organizations[id]).find((o) => !!o);
  if (nemesis) {
    items.push({
      id: 'briefing-nemesis', utilityScore: 0.4, mood: 'ANALYTICAL', category: 'TACTICS',
      title: 'Nemesis mengintai',
      message: `${nemesis.name} terus mengalahkanmu di momen penting. MIA menyarankan analisis VOD khusus sebelum pertemuan berikutnya.`,
      suggestedActionRoute: 'league',
    });
  }

  if (items.length === 0) {
    return [{
      id: 'briefing-stable', utilityScore: 0.2, mood: 'CONFIDENT', category: 'TACTICS',
      title: 'Semua stabil',
      message: `Stamina, moral, dan kas ${org.name} sehat. Anggaran ${org.budget.toLocaleString('id-ID')} kredit, `
        + `${roster.length} pemain aktif di ${org.activeDivisions.length} divisi. Lanjutkan rencana minggu ini.`,
    }];
  }
  return items.sort((a, b) => b.utilityScore - a.utilityScore).slice(0, 3);
}
