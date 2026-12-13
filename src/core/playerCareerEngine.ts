// APEX PROTOCOL — Player Career: alokasi energi mingguan & pensiun jadi manajer
import type { StaffEntity, WorldState } from '../types';

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
const round2 = (v: number): number => Math.round(v * 100) / 100;
const fmt = (n: number): string => n.toLocaleString('id-ID');

export function applyWeeklyAllocation(state: WorldState): string[] {
  const messages: string[] = [];
  if (state.activeMode !== 'PLAYER_CAREER' || !state.controlledPlayerId) return messages;
  const player = state.players[state.controlledPlayerId];
  if (!player || player.isRetired) return messages;
  const career = state.playerCareer;

  // Batasi total alokasi ke slot energi yang tersedia.
  let remaining = career.energySlots;
  const take = (wanted: number): number => {
    const used = clamp(Math.floor(wanted), 0, remaining);
    remaining -= used;
    return used;
  };
  const mechanicsSlots = take(career.allocation.mechanicsTraining);
  const vodSlots = take(career.allocation.vodReview);
  const streamingSlots = take(career.allocation.streaming);
  const restSlots = take(career.allocation.rest);

  // Latihan mekanik: naik mendekati potential, makin dekat makin lambat.
  if (mechanicsSlots > 0) {
    const gain = mechanicsSlots * Math.max(0.15, (player.potential - player.stats.mechanics) / 22);
    player.stats.mechanics = round2(clamp(player.stats.mechanics + gain, 1, 99));
    messages.push(`Latihan mekanik ${mechanicsSlots} slot: Mechanics naik ke ${player.stats.mechanics}.`);
  }
  // Review VOD: macro + sedikit composure.
  if (vodSlots > 0) {
    const gain = vodSlots * Math.max(0.15, (player.potential - player.stats.macro) / 22);
    player.stats.macro = round2(clamp(player.stats.macro + gain, 1, 99));
    player.stats.composure = round2(clamp(player.stats.composure + vodSlots * 0.2, 1, 99));
    messages.push(`Review VOD ${vodSlots} slot: Macro naik ke ${player.stats.macro}.`);
  }
  // Streaming: brand pribadi + pemasukan.
  let streamingIncome = 0;
  if (streamingSlots > 0) {
    career.personalBrand = clamp(
      career.personalBrand + streamingSlots * (1 + player.reputation / 40), 0, 100,
    );
    streamingIncome = streamingSlots * Math.round(50 + career.personalBrand * 4);
    messages.push(
      `Streaming ${streamingSlots} slot: brand pribadi ${Math.round(career.personalBrand)}, pemasukan ${fmt(streamingIncome)}.`,
    );
  }
  // Istirahat & stamina.
  player.stamina = clamp(player.stamina - 4 + restSlots * 9, 0, 100);
  if (restSlots === 0) {
    player.stamina = clamp(player.stamina - 12, 0, 100);
    player.morale = clamp(player.morale - 5, 0, 100);
    messages.push('Kamu tidak istirahat sama sekali minggu ini — stamina dan morale anjlok. MIA memperingatkan risiko burnout.');
  } else if (player.stamina < 35) {
    messages.push(`Stamina tinggal ${Math.round(player.stamina)}. Pertimbangkan slot istirahat lebih banyak.`);
  }

  // Pemasukan mingguan: gaji org + streaming.
  career.weeklyIncome = player.weeklySalary + streamingIncome;
  messages.push(`Pemasukan minggu ini: gaji ${fmt(player.weeklySalary)} + streaming ${fmt(streamingIncome)} = ${fmt(career.weeklyIncome)}.`);
  return messages;
}

export function retireToManager(state: WorldState): string {
  if (!state.controlledPlayerId) return 'Tidak ada pemain yang kamu kendalikan.';
  const player = state.players[state.controlledPlayerId];
  if (!player) return 'Pemain tidak ditemukan.';
  if (player.isRetired) return `${player.name} sudah pensiun.`;

  player.isRetired = true;
  const org = player.orgId ? state.organizations[player.orgId] : undefined;
  if (org) {
    const roster = org.rosters[player.division];
    if (roster) org.rosters[player.division] = roster.filter((id) => id !== player.id);
    // Organisasi tempat ia bermain kini jadi organisasi yang kamu manajeri.
    state.controlledOrgId = org.id;
  }
  player.orgId = null;
  player.contractWeeksLeft = 0;

  state.activeMode = 'MANAGER_CAREER';
  state.board = {
    ceoTrust: 60,
    graceWeeksLeft: 8,
    ultimatum: null,
    seasonWins: 0,
    seasonMatches: 0,
    fired: false,
  };
  state.jobOffers = [];

  let extra = '';
  if (Math.random() < 0.5) {
    const toStaffStat = (v: number): number => clamp(Math.round(v / 5), 1, 20);
    const staff: StaffEntity = {
      id: `staff-retired-${player.id}`,
      name: player.name,
      age: player.age,
      role: 'ASSISTANT_MANAGER',
      orgId: null,
      assignedDivision: null,
      specialty: player.division,
      weeklySalary: 400,
      contractWeeksLeft: 0,
      stats: {
        administration: toStaffStat(player.stats.macro),
        manManagement: toStaffStat(player.stats.synergy),
        tacticalExecution: toStaffStat(player.stats.mechanics),
      },
      traits: ['CALM_UNDER_PRESSURE'],
      formerPlayerId: player.id,
    };
    state.staff[staff.id] = staff;
    extra = ' Namamu juga masuk bursa asisten manajer — pengalamanmu dihargai pasar.';
  }

  const orgName = org ? org.name : 'organisasimu';
  const message = `${player.name} resmi pensiun sebagai pemain dan beralih menjadi manajer ${orgName}. CEO memberi masa tenggang 8 minggu.${extra}`;
  state.log.push(message);
  return message;
}
