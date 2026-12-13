import { evaluateDraftMatchup, HERO_BY_ID, MatchDraftState } from '../data/heroPools';
import { clamp } from '../divisions/helpers';
import { DivisionId } from '../types/core';
import { PlayerEntity } from '../types/division';

export type TeamMentality = 'DEFENSIVE' | 'BALANCED' | 'ATTACKING' | 'ALL_OUT';
export type LiveInstruction = 'STANDARD' | 'HIGH_TEMPO' | 'PLAY_SAFE' | 'TARGET_CARRY';

export type TouchlineShoutId =
  | 'ENCOURAGE'
  | 'FOCUS'
  | 'DEMAND_MORE'
  | 'CALM_DOWN'
  | 'GO_AGGRESSIVE';

export interface TouchlineShout {
  id: TouchlineShoutId;
  label: string;
  desc: string;
}

export interface TacticalZoneState {
  id: string;
  label: string;
  control: number; // 0 (100% Away) .. 50 (Neutral) .. 100 (100% Home)
}

export function createInitialZones(division: DivisionId): TacticalZoneState[] {
  if (division === 'moba') {
    return [
      { id: 'top', label: 'Top & Herald', control: 50 },
      { id: 'mid', label: 'Mid & River', control: 50 },
      { id: 'bot', label: 'Bot & Dragon', control: 50 },
    ];
  }
  if (division === 'fps') {
    return [
      { id: 'site_a', label: 'Site A Zone', control: 50 },
      { id: 'mid', label: 'Mid Control', control: 50 },
      { id: 'site_b', label: 'Site B Zone', control: 50 },
    ];
  }
  return [
    { id: 'edge', label: 'Outer Edge', control: 50 },
    { id: 'high_ground', label: 'High Ground', control: 50 },
    { id: 'center', label: 'Center Zone', control: 50 },
  ];
}

export const TOUCHLINE_SHOUTS: readonly TouchlineShout[] = [
  { id: 'ENCOURAGE', label: 'Encourage', desc: 'Efektif saat tertinggal atau moral rendah' },
  { id: 'FOCUS', label: 'Focus!', desc: 'Efektif saat skor ketat atau sedang unggul tipis' },
  { id: 'DEMAND_MORE', label: 'Demand More', desc: 'Dorong tempo; bisa backfire jika skuad lelah' },
  { id: 'CALM_DOWN', label: 'Calm Down', desc: 'Stabilkan emosi saat momentum lawan tinggi' },
  { id: 'GO_AGGRESSIVE', label: 'Push Zone', desc: 'Tekan perebutan zona; berisiko jika stamina kritis' },
];

export interface ShoutEvaluationResult {
  positive: boolean;
  momentumDelta: number;
  zoneShift: number;
  ratingDelta: number;
  feedbackLog: string;
}

/**
 * Evaluasi Touchline Shout realistis ala FM27: tidak ada buff gratis.
 * Jika shout tidak cocok dengan kondisi stamina/moral/skor, bisa memicu reaksi negatif.
 */
export function evaluateTouchlineShout(
  shoutId: TouchlineShoutId,
  homeRoster: readonly PlayerEntity[],
  homeScore: number,
  awayScore: number,
  combinedMomentum: number
): ShoutEvaluationResult {
  const avgStamina =
    homeRoster.length > 0
      ? homeRoster.reduce((s, p) => s + p.stamina, 0) / homeRoster.length
      : 70;
  const avgMorale =
    homeRoster.length > 0
      ? homeRoster.reduce((s, p) => s + p.morale, 0) / homeRoster.length
      : 70;
  const isTrailing = homeScore < awayScore || combinedMomentum < -10;

  switch (shoutId) {
    case 'ENCOURAGE':
      if (isTrailing || avgMorale < 65) {
        return {
          positive: true,
          momentumDelta: 6,
          zoneShift: 4,
          ratingDelta: 0.2,
          feedbackLog: 'Skuad merespons positif dorongan semangatmu (+6 Momentum, +4% Zona).',
        };
      }
      return {
        positive: false,
        momentumDelta: -2,
        zoneShift: -1,
        ratingDelta: -0.05,
        feedbackLog: 'Pemain merasa sudah unggul dan sedikit kehilangan ketajaman (-2 Momentum).',
      };

    case 'FOCUS':
      if (!isTrailing || Math.abs(combinedMomentum) <= 18) {
        return {
          positive: true,
          momentumDelta: 5,
          zoneShift: 5,
          ratingDelta: 0.2,
          feedbackLog: 'Komunikasi disiplin! Rotasi antar-zona menjadi lebih rapi (+5% Kontrol Zona).',
        };
      }
      return {
        positive: false,
        momentumDelta: -3,
        zoneShift: -2,
        ratingDelta: -0.1,
        feedbackLog: 'Skuad sedang tertekan berat dan tampak tegang mendengar tuntutan fokus.',
      };

    case 'DEMAND_MORE':
      if (avgStamina < 48 || avgMorale < 45) {
        return {
          positive: false,
          momentumDelta: -6,
          zoneShift: -5,
          ratingDelta: -0.2,
          feedbackLog: 'BACKFIRE! Skuad terlalu lelah—tuntutan keras justru memicu frustrasi (-6 Momentum).',
        };
      }
      return {
        positive: true,
        momentumDelta: 8,
        zoneShift: 6,
        ratingDelta: 0.25,
        feedbackLog: 'Intensitas meningkat tajam! Pemain membalas dengan tekanan penuh (+8 Momentum).',
      };

    case 'CALM_DOWN':
      if (combinedMomentum < -8 || avgStamina < 55) {
        return {
          positive: true,
          momentumDelta: 6,
          zoneShift: 4,
          ratingDelta: 0.2,
          feedbackLog: 'Tempo kembali terkendali—blunder panik berhasil diredam (+6 Momentum).',
        };
      }
      return {
        positive: false,
        momentumDelta: -2,
        zoneShift: -2,
        ratingDelta: -0.05,
        feedbackLog: 'Tim menurunkan tempo terlalu cepat saat sebenarnya punya peluang menekan.',
      };

    case 'GO_AGGRESSIVE':
      if (avgStamina < 42) {
        return {
          positive: false,
          momentumDelta: -5,
          zoneShift: -6,
          ratingDelta: -0.15,
          feedbackLog: 'BACKFIRE! Stamina skuad terlalu tipis untuk memaksa push zona (-6% Zona).',
        };
      }
      return {
        positive: true,
        momentumDelta: 7,
        zoneShift: 8,
        ratingDelta: 0.2,
        feedbackLog: 'Skuad mendorong garis depan dan merebut ruang di zona utama (+8% Kontrol Zona).',
      };
  }
}

export interface LivePlayChoice {
  id: string;
  label: string;
  tag: 'AGGRESSIVE' | 'TACTICAL' | 'SAFE';
  baseChance: number; // Base neutral chance at equal team strength (0.45 - 0.68)
  successLog: string;
  failLog: string;
  successMomentum: number;
  failMomentum: number;
  zoneShiftSuccess: number;
  zoneShiftFail: number;
  successBonusRating: number;
  failBonusRating: number;
  recommendTacticIndex?: number;
}

export interface LivePlayEvent {
  id: string;
  division: DivisionId;
  eventIndex: number; // 0..4
  zoneIndex: 0 | 1 | 2;
  clockLabel: string;
  title: string;
  situation: string;
  focalPlayerName: string;
  choices: readonly LivePlayChoice[];
}

function avgStat(
  roster: readonly PlayerEntity[],
  key: 'mechanics' | 'macro' | 'composure' | 'synergy' | 'consistency'
): number {
  if (roster.length === 0) return 55;
  return roster.reduce((s, p) => s + p.stats[key], 0) / roster.length;
}

/**
 * Menghitung peluang sukses yang ADIL & REALISTIS (ala FM27):
 * Membandingkan stat Home vs Away + kontrol zona aktif + mentalitas + instruksi.
 */
export function computeFairChoiceChance(params: {
  choice: LivePlayChoice;
  homeRoster: readonly PlayerEntity[];
  awayRoster: readonly PlayerEntity[];
  zoneControl: number; // 0..100
  mentality: TeamMentality;
  instruction: LiveInstruction;
  draft?: MatchDraftState;
  phaseIndex?: number;
}): number {
  const { choice, homeRoster, awayRoster, zoneControl, mentality, instruction, draft, phaseIndex } = params;

  const statKey =
    choice.tag === 'AGGRESSIVE'
      ? 'mechanics'
      : choice.tag === 'TACTICAL'
        ? 'macro'
        : 'composure';

  const homeVal = avgStat(homeRoster, statKey);
  const awayVal = avgStat(awayRoster, statKey);
  const homeStamina =
    homeRoster.length > 0
      ? homeRoster.reduce((s, p) => s + p.stamina, 0) / homeRoster.length
      : 75;
  const awayStamina =
    awayRoster.length > 0
      ? awayRoster.reduce((s, p) => s + p.stamina, 0) / awayRoster.length
      : 75;

  // Selisih stat nyata (misal +15 OVR memberi sekitar +13% peluang)
  const statDiffBonus = (homeVal - awayVal) * 0.009;
  const staminaDiffBonus = (homeStamina - awayStamina) * 0.0015;
  // Kontrol zona aktif (50% = netral, 80% = +7.5%, 20% = -7.5%)
  const zoneBonus = (zoneControl - 50) * 0.0025;

  // Tradeoff mentalitas (ada plus & minus, tidak ada pilihan selalu menang)
  let mentalityMod = 0;
  if (mentality === 'ALL_OUT') {
    mentalityMod = choice.tag === 'AGGRESSIVE' ? 0.06 : choice.tag === 'SAFE' ? -0.05 : 0;
  } else if (mentality === 'ATTACKING') {
    mentalityMod = choice.tag === 'AGGRESSIVE' ? 0.03 : choice.tag === 'SAFE' ? -0.02 : 0.01;
  } else if (mentality === 'DEFENSIVE') {
    mentalityMod = choice.tag === 'SAFE' ? 0.06 : choice.tag === 'AGGRESSIVE' ? -0.06 : 0;
  }

  let instrMod = 0;
  if (instruction === 'HIGH_TEMPO' && choice.tag === 'AGGRESSIVE') instrMod = 0.03;
  else if (instruction === 'PLAY_SAFE' && choice.tag === 'SAFE') instrMod = 0.03;
  else if (instruction === 'TARGET_CARRY' && choice.tag === 'TACTICAL') instrMod = 0.03;

  let draftBonus = 0;
  if (draft) {
    const dEval = evaluateDraftMatchup({
      draft,
      homeRoster,
      awayRoster,
      phaseIndex: phaseIndex ?? 1,
    });
    draftBonus = clamp((dEval.homeDraftMult - dEval.awayDraftMult) * 0.55, -0.09, 0.09);
  }

  return clamp(
    choice.baseChance + statDiffBonus + staminaDiffBonus + zoneBonus + draftBonus + mentalityMod + instrMod,
    0.16,
    0.86
  );
}

export interface MicroCommentaryTick {
  text: string;
  zoneIndex: 0 | 1 | 2;
  zoneShift: number;
  killFeed?: { killer: string; victim: string; homeScored: boolean; badge: string };
  homeKillDelta: number;
  awayKillDelta: number;
  econDelta: number;
}

/**
 * Micro-skirmish & pergeseran kontrol zona berbasis perbandingan kekuatan asli Home vs Away.
 */

/**
 * Deterministic float in [0, 1) from string seed (eliminates Math.random() reroll exploit).
 */
export function deterministicUnitFloat(seedKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedKey.length; i += 1) {
    h ^= seedKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let t = (h + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function generateMicroCommentary(
  division: DivisionId,
  homeRoster: readonly PlayerEntity[],
  awayRoster: readonly PlayerEntity[],
  awayOrgCode: string,
  momentum: number,
  mentality: TeamMentality,
  draft?: MatchDraftState,
  phaseIndex = 1,
  seedKey = 'micro_0'
): MicroCommentaryTick {
  const homeActor = homeRoster[Math.floor(deterministicUnitFloat(seedKey + ':h') * Math.max(1, homeRoster.length))];
  const awayActor = awayRoster[Math.floor(deterministicUnitFloat(seedKey + ':a') * Math.max(1, awayRoster.length))];

  const homeHero = homeActor && draft ? HERO_BY_ID[draft.homePicks[homeActor.id]] : undefined;
  const awayHero = awayActor && draft ? HERO_BY_ID[draft.awayPicks[awayActor.id]] : undefined;

  const actor = homeActor
    ? homeHero
      ? `${homeActor.name} (${homeHero.name})`
      : homeActor.name
    : 'Star Player';
  const enemyTag = awayHero ? `${awayOrgCode} ${awayHero.name}` : `${awayOrgCode} Core`;

  const homeAvg =
    (avgStat(homeRoster, 'mechanics') + avgStat(homeRoster, 'macro') + avgStat(homeRoster, 'synergy')) /
    3;
  const awayAvg =
    (avgStat(awayRoster, 'mechanics') + avgStat(awayRoster, 'macro') + avgStat(awayRoster, 'synergy')) /
    3;

  let draftEdge = 0;
  if (draft) {
    const dEval = evaluateDraftMatchup({ draft, homeRoster, awayRoster, phaseIndex });
    draftEdge = (dEval.homeDraftMult - dEval.awayDraftMult) * 0.5;
  }

  const zoneIndex = Math.floor(deterministicUnitFloat(seedKey + ':z') * 3) as 0 | 1 | 2;
  const winProb = clamp(
    0.5 + (homeAvg - awayAvg) * 0.012 + draftEdge + momentum * 0.0022,
    0.2,
    0.8
  );
  const homeWins = deterministicUnitFloat(seedKey + ':w') < winProb;
  const tempoMult = mentality === 'ALL_OUT' ? 1.3 : mentality === 'DEFENSIVE' ? 0.75 : 1.0;
  const zoneShift = Math.round((homeWins ? 5 : -5) * tempoMult);

  const homeSkill = homeHero ? ` dengan ${homeHero.signatureSkill.name}` : '';
  const awaySkill = awayHero ? ` lewat ${awayHero.signatureSkill.name}` : '';

  if (division === 'moba') {
    const zLabels = ['Top & Herald', 'Mid & River', 'Bot & Dragon'];
    if (homeWins) {
      return {
        text: `${actor} menguasai ${zLabels[zoneIndex]}${homeSkill} & mengamankan +420 Gold!`,
        zoneIndex,
        zoneShift,
        killFeed: {
          killer: homeHero ? homeHero.name : actor,
          victim: enemyTag,
          homeScored: true,
          badge: homeHero ? 'SKILL' : 'ZONE+',
        },
        homeKillDelta: 1,
        awayKillDelta: 0,
        econDelta: 420,
      };
    }
    return {
      text: `${enemyTag} menekan ${zLabels[zoneIndex]}${awaySkill} dan merebut kontrol visi.`,
      zoneIndex,
      zoneShift,
      killFeed: {
        killer: enemyTag,
        victim: homeHero ? homeHero.name : actor,
        homeScored: false,
        badge: 'GANK',
      },
      homeKillDelta: 0,
      awayKillDelta: 1,
      econDelta: -390,
    };
  }

  if (division === 'fps') {
    const zLabels = ['Site A', 'Mid Control', 'Site B'];
    if (homeWins) {
      return {
        text: `${actor} membuka ${zLabels[zoneIndex]}${homeSkill} & meraih entry kill bersih!`,
        zoneIndex,
        zoneShift,
        killFeed: {
          killer: homeHero ? homeHero.name : actor,
          victim: enemyTag,
          homeScored: true,
          badge: 'HS',
        },
        homeKillDelta: 1,
        awayKillDelta: 0,
        econDelta: 300,
      };
    }
    return {
      text: `${enemyTag} menutup akses ${zLabels[zoneIndex]}${awaySkill} dengan crossfire rapi.`,
      zoneIndex,
      zoneShift,
      killFeed: {
        killer: enemyTag,
        victim: homeHero ? homeHero.name : actor,
        homeScored: false,
        badge: 'HOLD',
      },
      homeKillDelta: 0,
      awayKillDelta: 1,
      econDelta: -280,
    };
  }

  const zLabels = ['Outer Edge', 'High Ground', 'Center Zone'];
  if (homeWins) {
    return {
      text: `${actor} mengamankan ${zLabels[zoneIndex]}${homeSkill} & menjatuhkan ${enemyTag}!`,
      zoneIndex,
      zoneShift,
      killFeed: {
        killer: homeHero ? homeHero.name : actor,
        victim: enemyTag,
        homeScored: true,
        badge: 'KNOCK',
      },
      homeKillDelta: 1,
      awayKillDelta: 0,
      econDelta: 220,
    };
  }
  return {
    text: `${enemyTag} menekan ${zLabels[zoneIndex]}${awaySkill} dan memaksa skuad rotasi ulang.`,
    zoneIndex,
    zoneShift,
    killFeed: {
      killer: enemyTag,
      victim: homeHero ? homeHero.name : actor,
      homeScored: false,
      badge: 'PUSH',
    },
    homeKillDelta: 0,
    awayKillDelta: 1,
    econDelta: -190,
  };
}

export function buildLivePlayEventForIndex(
  division: DivisionId,
  eventIndex: number,
  homeRoster: readonly PlayerEntity[],
  awayOrgName: string
): LivePlayEvent {
  const star =
    [...homeRoster].sort((a, b) => b.stats.mechanics - a.stats.mechanics)[0]?.name ??
    'Carry Utama';
  const igl =
    [...homeRoster].sort((a, b) => b.stats.macro - a.stats.macro)[0]?.name ?? 'Kapten Tim';
  const clutch =
    [...homeRoster].sort((a, b) => b.stats.composure - a.stats.composure)[0]?.name ??
    'Playmaker';
  const support =
    [...homeRoster].sort((a, b) => b.stats.synergy - a.stats.synergy)[0]?.name ?? 'Support';

  if (division === 'moba') {
    const list: LivePlayEvent[] = [
      {
        id: 'lp_moba_0',
        division: 'moba',
        eventIndex: 0,
        zoneIndex: 1,
        clockLabel: '03:15',
        title: 'Kontes Mid & River — Invade Awal',
        situation: `${igl} mendeteksi Jungler ${awayOrgName} masuk area sungai tanpa kawalan penuh.`,
        focalPlayerName: igl,
        choices: [
          { id: 'm0_a', label: 'Paksa Duel 3v3 di River!', tag: 'AGGRESSIVE', baseChance: 0.48, successLog: `FIRST BLOOD! ${igl} memenangkan duel sungai dan menguasai Mid & River!`, failLog: `Rotasi ${awayOrgName} lebih rapi—tim kehilangan kendali sungai awal.`, successMomentum: 14, failMomentum: -12, zoneShiftSuccess: 18, zoneShiftFail: -15, successBonusRating: 0.7, failBonusRating: -0.4, recommendTacticIndex: 0 },
          { id: 'm0_b', label: 'Kontrol Visi & Vertical Jungling', tag: 'TACTICAL', baseChance: 0.56, successLog: `Visi sungai dikunci! ${igl} membatasi ruang gerak Jungler lawan.`, failLog: `Ward dibersihkan cepat, lawan mencuri Scuttle Crab.`, successMomentum: 10, failMomentum: -7, zoneShiftSuccess: 13, zoneShiftFail: -9, successBonusRating: 0.5, failBonusRating: -0.25, recommendTacticIndex: 1 },
          { id: 'm0_c', label: 'Jaga Wave & Farm Disiplin', tag: 'SAFE', baseChance: 0.66, successLog: `${star} unggul CS aman tanpa memberi celah gank.`, failLog: `Pasivitas membuat ${awayOrgName} bebas menguasai zona tengah.`, successMomentum: 5, failMomentum: -4, zoneShiftSuccess: 7, zoneShiftFail: -6, successBonusRating: 0.3, failBonusRating: -0.15, recommendTacticIndex: 2 },
        ],
      },
      {
        id: 'lp_moba_1',
        division: 'moba',
        eventIndex: 1,
        zoneIndex: 0,
        clockLabel: '09:40',
        title: 'Perebutan Zona Top & Rift Herald',
        situation: `${awayOrgName} menggeser kekuatan ke bawah. ${support} melihat celah mengambil kontrol Top & Herald.`,
        focalPlayerName: support,
        choices: [
          { id: 'm1_a', label: 'Ambil Herald & Tabrak Turret Top', tag: 'AGGRESSIVE', baseChance: 0.48, successLog: `${support} mengamankan Herald dan merobohkan First Turret di zona Top!`, failLog: `Kontes berbalik—Herald tercuri oleh ${awayOrgName}.`, successMomentum: 16, failMomentum: -13, zoneShiftSuccess: 20, zoneShiftFail: -16, successBonusRating: 0.8, failBonusRating: -0.45, recommendTacticIndex: 0 },
          { id: 'm1_b', label: 'Rotasi Teleport & Patahkan Setup Lawan', tag: 'TACTICAL', baseChance: 0.56, successLog: `${star} mendarat akurat! Dua eliminasi menggeser kontrol peta.`, failLog: `Lawan mundur tepat waktu dan tetap unggul objektif.`, successMomentum: 12, failMomentum: -8, zoneShiftSuccess: 14, zoneShiftFail: -10, successBonusRating: 0.6, failBonusRating: -0.3, recommendTacticIndex: 1 },
          { id: 'm1_c', label: 'Tukar Objektif dengan Platings Aman', tag: 'SAFE', baseChance: 0.66, successLog: `Pertukaran rapi: +2 turret plating tanpa korban jiwa.`, failLog: `Herald lawan menekan balik jalur atas.`, successMomentum: 6, failMomentum: -4, zoneShiftSuccess: 8, zoneShiftFail: -6, successBonusRating: 0.35, failBonusRating: -0.15, recommendTacticIndex: 2 },
        ],
      },
      {
        id: 'lp_moba_2',
        division: 'moba',
        eventIndex: 2,
        zoneIndex: 2,
        clockLabel: '18:20',
        title: 'Kontes Zona Bot & Dragon Soul',
        situation: `Dragon ke-3 muncul dalam 15 detik. Kedua tim berhadapan memperebutkan akses pit Bot.`,
        focalPlayerName: star,
        choices: [
          { id: 'm2_a', label: 'Flank Teamfight Penuh di Pit Dragon', tag: 'AGGRESSIVE', baseChance: 0.47, successLog: `WOMBO COMBO! ${star} menyapu backline ${awayOrgName} & mengunci Dragon!`, failLog: `Inisiasi terpatahkan—${awayOrgName} membalikkan teamfight di pit.`, successMomentum: 18, failMomentum: -15, zoneShiftSuccess: 22, zoneShiftFail: -18, successBonusRating: 0.9, failBonusRating: -0.55, recommendTacticIndex: 0 },
          { id: 'm2_b', label: 'Split Push & Tarik Formasi Lawan', tag: 'TACTICAL', baseChance: 0.56, successLog: `Formasi ${awayOrgName} terbelah; turret Tier 2 jatuh gratis!`, failLog: `Lawan mengabaikan split dan memenangkan engage 5v4.`, successMomentum: 12, failMomentum: -9, zoneShiftSuccess: 15, zoneShiftFail: -11, successBonusRating: 0.65, failBonusRating: -0.35, recommendTacticIndex: 1 },
          { id: 'm2_c', label: 'Lepas Dragon & Kunci Visi Atas', tag: 'SAFE', baseChance: 0.66, successLog: `${igl} mengamankan kontrol penuh area sungai atas.`, failLog: `Dragon jatuh gratis ke ${awayOrgName} dengan kerugian minimal.`, successMomentum: 6, failMomentum: -5, zoneShiftSuccess: 9, zoneShiftFail: -7, successBonusRating: 0.35, failBonusRating: -0.2, recommendTacticIndex: 2 },
        ],
      },
      {
        id: 'lp_moba_3',
        division: 'moba',
        eventIndex: 3,
        zoneIndex: 1,
        clockLabel: '25:10',
        title: 'Perebutan Kontrol Mid Lane',
        situation: `Wave Mid menjadi kunci akses Baron. ${clutch} melihat carry ${awayOrgName} sedikit terlalu maju.`,
        focalPlayerName: clutch,
        choices: [
          { id: 'm3_a', label: 'Pick-Off Instan & Dorong Mid!', tag: 'AGGRESSIVE', baseChance: 0.49, successLog: `SHUTDOWN! ${clutch} menumbangkan carry lawan dan membuka jalur Mid!`, failLog: `Jebakan balik! 4 pemain ${awayOrgName} membalas dari fog of war.`, successMomentum: 17, failMomentum: -14, zoneShiftSuccess: 20, zoneShiftFail: -16, successBonusRating: 0.9, failBonusRating: -0.5 },
          { id: 'm3_b', label: 'Zoning Area & Bersihkan Seluruh Ward', tag: 'TACTICAL', baseChance: 0.58, successLog: `Zona Mid & River sepenuhnya gelap bagi lawan.`, failLog: `Lawan mempertahankan posisi tengah dengan poke jarak jauh.`, successMomentum: 11, failMomentum: -7, zoneShiftSuccess: 14, zoneShiftFail: -9, successBonusRating: 0.55, failBonusRating: -0.25 },
          { id: 'm3_c', label: 'Reset Tempo & Lengkapi Item Akhir', tag: 'SAFE', baseChance: 0.68, successLog: `Seluruh 5 pemain keluar base dengan item lengkap.`, failLog: `Lawan memanfaatkan recall untuk mendorong wave Mid.`, successMomentum: 6, failMomentum: -4, zoneShiftSuccess: 8, zoneShiftFail: -6, successBonusRating: 0.3, failBonusRating: -0.15 },
        ],
      },
      {
        id: 'lp_moba_4',
        division: 'moba',
        eventIndex: 4,
        zoneIndex: 0,
        clockLabel: '32:05',
        title: 'Baron Nashor Decider!',
        situation: `Momen penentu di zona atas! ${awayOrgName} memukul Baron dengan HP 35%. ${clutch} menunggu panggilanmu.`,
        focalPlayerName: clutch,
        choices: [
          { id: 'm4_a', label: 'All-In Engage & Smite Steal!', tag: 'AGGRESSIVE', baseChance: 0.45, successLog: `LEGENDARY STEAL!! ${clutch} mencuri Baron dan memicu ACE menuju Nexus!`, failLog: `Smite meleset tipis—${awayOrgName} mendapat Baron buff.`, successMomentum: 22, failMomentum: -18, zoneShiftSuccess: 25, zoneShiftFail: -20, successBonusRating: 1.1, failBonusRating: -0.65 },
          { id: 'm4_b', label: 'Kunci Choke Point & Target Carry Lawan', tag: 'TACTICAL', baseChance: 0.55, successLog: `Choke point sempurna! Carry ${awayOrgName} tumbang, Baron diamankan!`, failLog: `Frontline lawan menyerap damage dan memukul balik.`, successMomentum: 15, failMomentum: -11, zoneShiftSuccess: 18, zoneShiftFail: -13, successBonusRating: 0.75, failBonusRating: -0.4 },
          { id: 'm4_c', label: 'Pertahankan High Ground & Counter-Siege', tag: 'SAFE', baseChance: 0.64, successLog: `Pertahanan base kokoh—memaksa lawan blunder di bawah turret!`, failLog: `Baron buff terlalu kuat, inhibitor runtuh.`, successMomentum: 9, failMomentum: -7, zoneShiftSuccess: 11, zoneShiftFail: -9, successBonusRating: 0.45, failBonusRating: -0.25 },
        ],
      },
    ];
    return list[Math.min(eventIndex, list.length - 1)];
  }

  if (division === 'fps') {
    const list: LivePlayEvent[] = [
      {
        id: 'lp_fps_0',
        division: 'fps',
        eventIndex: 0,
        zoneIndex: 0,
        clockLabel: 'Round 1',
        title: 'Pistol Round — Tekanan Site A',
        situation: `Ronde pembuka! ${igl} meminta panggilan eksekusi terhadap pertahanan Site A ${awayOrgName}.`,
        focalPlayerName: igl,
        choices: [
          { id: 'f0_a', label: 'Fast Execute Site A (5-Man Push)', tag: 'AGGRESSIVE', baseChance: 0.48, successLog: `${star} mencetak 3 headshot beruntun—Site A dikuasai penuh!`, failLog: `Crossfire lawan di Site A mematahkan rush cepat.`, successMomentum: 15, failMomentum: -12, zoneShiftSuccess: 18, zoneShiftFail: -15, successBonusRating: 0.75, failBonusRating: -0.4, recommendTacticIndex: 0 },
          { id: 'f0_b', label: 'Split Mid-to-A dengan Smoke', tag: 'TACTICAL', baseChance: 0.56, successLog: `Split rapi mengisolasi defender Site A dan bom terpasang bersih!`, failLog: `Lurker lawan mencuri first blood di Mid.`, successMomentum: 11, failMomentum: -7, zoneShiftSuccess: 14, zoneShiftFail: -9, successBonusRating: 0.55, failBonusRating: -0.25, recommendTacticIndex: 1 },
          { id: 'f0_c', label: 'Default Lambat & Cari Informasi', tag: 'SAFE', baseChance: 0.66, successLog: `Info stack lawan terbaca jelas, rotasi bersih berhasil.`, failLog: `Waktu ronde menipis sebelum eksekusi selesai.`, successMomentum: 6, failMomentum: -4, zoneShiftSuccess: 8, zoneShiftFail: -6, successBonusRating: 0.3, failBonusRating: -0.15, recommendTacticIndex: 2 },
        ],
      },
      {
        id: 'lp_fps_1',
        division: 'fps',
        eventIndex: 1,
        zoneIndex: 1,
        clockLabel: 'Round 6',
        title: 'Perebutan Mid Control & Duel AWP',
        situation: `Sniper ${awayOrgName} mengunci koridor tengah. Menguasai Mid akan membuka akses kedua site.`,
        focalPlayerName: star,
        choices: [
          { id: 'f1_a', label: 'Tantang Duel Sniper Langsung di Mid!', tag: 'AGGRESSIVE', baseChance: 0.49, successLog: `BOOM! ${star} memenangkan duel AWP kilat dan membuka Mid Control!`, failLog: `Sniper lawan lebih cepat sepersekian detik.`, successMomentum: 16, failMomentum: -13, zoneShiftSuccess: 20, zoneShiftFail: -15, successBonusRating: 0.8, failBonusRating: -0.45 },
          { id: 'f1_b', label: 'Double Flash & Smoke Off Sniper', tag: 'TACTICAL', baseChance: 0.58, successLog: `Utility sempurna memaksa sniper lawan mundur dari Mid.`, failLog: `Lawan membalas dengan counter-flash yang efektif.`, successMomentum: 12, failMomentum: -7, zoneShiftSuccess: 14, zoneShiftFail: -9, successBonusRating: 0.55, failBonusRating: -0.25 },
          { id: 'f1_c', label: 'Tahan Sudut Pasif & Hindari Mid', tag: 'SAFE', baseChance: 0.67, successLog: `Tidak ada korban awal, tim menjaga keunggulan ekonomi.`, failLog: `Lawan bebas mengambil informasi penuh di Mid.`, successMomentum: 6, failMomentum: -4, zoneShiftSuccess: 8, zoneShiftFail: -6, successBonusRating: 0.3, failBonusRating: -0.15 },
        ],
      },
      {
        id: 'lp_fps_2',
        division: 'fps',
        eventIndex: 2,
        zoneIndex: 2,
        clockLabel: 'Round 13',
        title: 'Second Half — Tekanan Site B',
        situation: `Paruh kedua dimulai! ${star} mengusulkan tekanan cepat ke Site B untuk menghancurkan ekonomi ${awayOrgName}.`,
        focalPlayerName: star,
        choices: [
          { id: 'f2_a', label: 'Force Buy & Crunch Site B!', tag: 'AGGRESSIVE', baseChance: 0.47, successLog: `UPSET ROUND! Site B jebol dan ekonomi ${awayOrgName} hancur!`, failLog: `Kalah adu senjata di chokepoint Site B.`, successMomentum: 18, failMomentum: -14, zoneShiftSuccess: 21, zoneShiftFail: -16, successBonusRating: 0.9, failBonusRating: -0.55 },
          { id: 'f2_b', label: 'Silent Contact Play ke Site B', tag: 'TACTICAL', baseChance: 0.57, successLog: `${star} menembus tanpa suara dan meraih 2 entry kill!`, failLog: `Lurker lawan mendeteksi pergerakan dan memanggil backup.`, successMomentum: 13, failMomentum: -8, zoneShiftSuccess: 15, zoneShiftFail: -10, successBonusRating: 0.65, failBonusRating: -0.35 },
          { id: 'f2_c', label: 'Disiplin Eco & Cari Trade Senjata', tag: 'SAFE', baseChance: 0.67, successLog: `2 rifle lawan dicuri untuk modal ronde berikutnya.`, failLog: `Ronde terlepas tanpa damage ekonomi berarti.`, successMomentum: 6, failMomentum: -4, zoneShiftSuccess: 8, zoneShiftFail: -6, successBonusRating: 0.3, failBonusRating: -0.15 },
        ],
      },
      {
        id: 'lp_fps_3',
        division: 'fps',
        eventIndex: 3,
        zoneIndex: 0,
        clockLabel: 'Round 18',
        title: '3v3 Site A Retake Execution',
        situation: `Bom terpasang di Site A! ${support} memegang 1 smoke dan 2 flash untuk retake.`,
        focalPlayerName: support,
        choices: [
          { id: 'f3_a', label: 'Retake Instan & Stick Defuse!', tag: 'AGGRESSIVE', baseChance: 0.48, successLog: `NINJA RETAKE! ${support} membutakan 2 lawan dan defuse di detik akhir!`, failLog: `Spam peluru menembus smoke menghentikan defuse.`, successMomentum: 18, failMomentum: -14, zoneShiftSuccess: 20, zoneShiftFail: -16, successBonusRating: 0.95, failBonusRating: -0.5 },
          { id: 'f3_b', label: 'Pinch Terkoordinasi 2 Arah', tag: 'TACTICAL', baseChance: 0.57, successLog: `Pinch rapi menyapu 3 pemain ${awayOrgName} di Site A!`, failLog: `Timing masuk meleset tipis sehingga lawan mendapat trade.`, successMomentum: 13, failMomentum: -8, zoneShiftSuccess: 15, zoneShiftFail: -10, successBonusRating: 0.65, failBonusRating: -0.3 },
          { id: 'f3_c', label: 'Save 3 Rifle untuk Ronde Penentu', tag: 'SAFE', baseChance: 0.68, successLog: `Ekonomi terlindungi—tim siap full buy di ronde krusial.`, failLog: `1 pemain terciduk saat mundur.`, successMomentum: 5, failMomentum: -4, zoneShiftSuccess: 7, zoneShiftFail: -6, successBonusRating: 0.3, failBonusRating: -0.15 },
        ],
      },
      {
        id: 'lp_fps_4',
        division: 'fps',
        eventIndex: 4,
        zoneIndex: 2,
        clockLabel: 'Round 22',
        title: 'Match Point — 1v2 Clutch di Site B!',
        situation: `Ronde penentu! ${clutch} tersisa sendirian melawan 2 pemain ${awayOrgName} dengan 18 detik tersisa.`,
        focalPlayerName: clutch,
        choices: [
          { id: 'f4_a', label: 'Peek Agresif Cari Duel 1v1 Terpisah!', tag: 'AGGRESSIVE', baseChance: 0.45, successLog: `INSANE CLUTCH!! ${clutch} flick-shot keduanya berturut-turut!`, failLog: `Trade kill lawan terlalu rapi di detik akhir.`, successMomentum: 22, failMomentum: -18, zoneShiftSuccess: 25, zoneShiftFail: -20, successBonusRating: 1.2, failBonusRating: -0.65 },
          { id: 'f4_b', label: 'Fake Defuse & Mindgame Smoke', tag: 'TACTICAL', baseChance: 0.56, successLog: `IQ 200! ${clutch} mengecoh lawan lewat smoke dan mengunci ronde!`, failLog: `Lawan tidak terpancing fake dan menyemprot smoke.`, successMomentum: 15, failMomentum: -11, zoneShiftSuccess: 18, zoneShiftFail: -13, successBonusRating: 0.8, failBonusRating: -0.4 },
          { id: 'f4_c', label: 'Mainkan Waktu & Kunci Sudut Post-Plant', tag: 'SAFE', baseChance: 0.64, successLog: `Manajemen waktu sempurna—lawan kehabisan detik defuse!`, failLog: `Utility lawan memaksa ${clutch} keluar dari cover.`, successMomentum: 10, failMomentum: -7, zoneShiftSuccess: 12, zoneShiftFail: -9, successBonusRating: 0.45, failBonusRating: -0.25 },
        ],
      },
    ];
    return list[Math.min(eventIndex, list.length - 1)];
  }

  // Battle Royale Squad
  const brList: LivePlayEvent[] = [
    {
      id: 'lp_br_0',
      division: 'battle_royale',
      eventIndex: 0,
      zoneIndex: 0,
      clockLabel: 'Zone 1',
      title: 'Kontes Outer Edge — Drop Awal',
      situation: `${awayOrgName} mendarat di blok seberang lokasi loot skuadmu di pinggiran zona!`,
      focalPlayerName: star,
      choices: [
        { id: 'b0_a', label: 'Push Cepat Sebelum Mereka Full Armor!', tag: 'AGGRESSIVE', baseChance: 0.49, successLog: `EARLY WIPE! ${star} menguasai kota awal dan merampas seluruh loot!`, failLog: `Shotgun lawan memaksa skuad mundur dengan HP tipis.`, successMomentum: 15, failMomentum: -12, zoneShiftSuccess: 18, zoneShiftFail: -15, successBonusRating: 0.8, failBonusRating: -0.45, recommendTacticIndex: 0 },
        { id: 'b0_b', label: 'Kuasai Atap & Gatekeep Jalur Keluar', tag: 'TACTICAL', baseChance: 0.57, successLog: `${igl} memotong jalur kendaraan lawan di Outer Edge.`, failLog: `Lawan menyelinap keluar lewat sisi lain.`, successMomentum: 11, failMomentum: -7, zoneShiftSuccess: 14, zoneShiftFail: -9, successBonusRating: 0.55, failBonusRating: -0.25, recommendTacticIndex: 1 },
        { id: 'b0_c', label: 'Ambil Kendaraan & Split Loot Aman', tag: 'SAFE', baseChance: 0.67, successLog: `Skuad lengkap dengan loadout solid tanpa korban.`, failLog: `Kualitas perlengkapan awal sedikit tertinggal.`, successMomentum: 6, failMomentum: -3, zoneShiftSuccess: 8, zoneShiftFail: -5, successBonusRating: 0.3, failBonusRating: -0.15, recommendTacticIndex: 2 },
      ],
    },
    {
      id: 'lp_br_1',
      division: 'battle_royale',
      eventIndex: 1,
      zoneIndex: 1,
      clockLabel: 'Zone 2',
      title: 'Perebutan High Ground & Supply Drop',
      situation: `Supply drop jatuh di bukit High Ground, dan ${awayOrgName} ikut memanjat dari sisi timur.`,
      focalPlayerName: star,
      choices: [
        { id: 'b1_a', label: 'Push Penuh & Rebut Senjata Crate!', tag: 'AGGRESSIVE', baseChance: 0.48, successLog: `CRATE SECURED! ${star} mengamankan High Ground + 2 eliminasi!`, failLog: `Third-party memecah armor skuad di lereng bukit.`, successMomentum: 17, failMomentum: -14, zoneShiftSuccess: 20, zoneShiftFail: -16, successBonusRating: 0.85, failBonusRating: -0.5 },
        { id: 'b1_b', label: 'Pasang Umpan & Tahan Garis Bukit', tag: 'TACTICAL', baseChance: 0.57, successLog: `2 knock bersih saat lawan memaksa naik ke High Ground!`, failLog: `Lawan menutup sudut pandang dengan tembok smoke.`, successMomentum: 12, failMomentum: -8, zoneShiftSuccess: 14, zoneShiftFail: -10, successBonusRating: 0.6, failBonusRating: -0.3 },
        { id: 'b1_c', label: 'Abaikan Crate & Rotasi Awal ke Center', tag: 'SAFE', baseChance: 0.67, successLog: `Posisi compound tengah lebih dulu diamankan.`, failLog: `Zona berikutnya bergeser kembali ke arah bukit.`, successMomentum: 6, failMomentum: -4, zoneShiftSuccess: 8, zoneShiftFail: -6, successBonusRating: 0.35, failBonusRating: -0.15 },
      ],
    },
    {
      id: 'lp_br_2',
      division: 'battle_royale',
      eventIndex: 2,
      zoneIndex: 2,
      clockLabel: 'Zone 4',
      title: 'Hard-Shift Menuju Center Zone',
      situation: `Zona 4 menyusut tajam ke Center Zone. ${awayOrgName} menjaga akses utama masuk compound.`,
      focalPlayerName: igl,
      choices: [
        { id: 'b2_a', label: 'Tabrak Compound Lawan dengan Kendaraan!', tag: 'AGGRESSIVE', baseChance: 0.47, successLog: `Crash sempurna! Skuad merebut gedung utama Center Zone!`, failLog: `Kendaraan hancur sebelum pagar, 1 anggota knock.`, successMomentum: 18, failMomentum: -15, zoneShiftSuccess: 22, zoneShiftFail: -17, successBonusRating: 0.9, failBonusRating: -0.55 },
        { id: 'b2_b', label: 'Rotasi Memutar Lewat Edge Play', tag: 'TACTICAL', baseChance: 0.57, successLog: `${igl} menembus celah tepi zona sambil menyapu 2 eliminasi.`, failLog: `Damage zona menguras persediaan medkit.`, successMomentum: 12, failMomentum: -8, zoneShiftSuccess: 15, zoneShiftFail: -10, successBonusRating: 0.65, failBonusRating: -0.35 },
        { id: 'b2_c', label: 'Tembok Smoke Berantai & Jalan Kaki', tag: 'SAFE', baseChance: 0.66, successLog: `Seluruh 4 pemain masuk zona dengan formasi utuh.`, failLog: `Granat lawan memecah barisan di tengah asap.`, successMomentum: 7, failMomentum: -5, zoneShiftSuccess: 9, zoneShiftFail: -7, successBonusRating: 0.35, failBonusRating: -0.2 },
      ],
    },
    {
      id: 'lp_br_3',
      division: 'battle_royale',
      eventIndex: 3,
      zoneIndex: 1,
      clockLabel: 'Zone 5',
      title: 'Siege High Ground — 4 Squad Tersisa',
      situation: `Dua tim saling bertempur di bawah. ${support} melihat peluang merebut High Ground terakhir.`,
      focalPlayerName: support,
      choices: [
        { id: 'b3_a', label: 'Third-Party Cepat & Sapu Kedua Tim!', tag: 'AGGRESSIVE', baseChance: 0.49, successLog: `CLEAN SWEEP! High Ground & 3 poin eliminasi diamankan!`, failLog: `Lawan langsung berbalik memfokuskan tembakan ke skuadmu.`, successMomentum: 17, failMomentum: -13, zoneShiftSuccess: 20, zoneShiftFail: -15, successBonusRating: 0.9, failBonusRating: -0.45 },
        { id: 'b3_b', label: 'Curi Eliminasi Jarak Jauh & Jaga Posisi', tag: 'TACTICAL', baseChance: 0.58, successLog: `2 eliminasi aman tanpa mengorbankan cover.`, failLog: `Lawan sempat revive di balik tebing.`, successMomentum: 11, failMomentum: -7, zoneShiftSuccess: 14, zoneShiftFail: -9, successBonusRating: 0.6, failBonusRating: -0.25 },
        { id: 'b3_c', label: 'Simpan Seluruh Granat untuk Final Circle', tag: 'SAFE', baseChance: 0.68, successLog: `Utility 100% utuh memasuki lingkaran penentuan!`, failLog: `Lawan mengambil posisi sedikit lebih tinggi.`, successMomentum: 6, failMomentum: -4, zoneShiftSuccess: 8, zoneShiftFail: -6, successBonusRating: 0.35, failBonusRating: -0.15 },
      ],
    },
    {
      id: 'lp_br_4',
      division: 'battle_royale',
      eventIndex: 4,
      zoneIndex: 2,
      clockLabel: 'Final Circle',
      title: 'Final Circle — 2 Squad di Center Zone!',
      situation: `Lingkaran terakhir menyusut! Skuadmu berhadapan langsung dengan ${awayOrgName}.`,
      focalPlayerName: clutch,
      choices: [
        { id: 'b4_a', label: 'Barrage Granat & Push Serentak!', tag: 'AGGRESSIVE', baseChance: 0.46, successLog: `WINNER WINNER!! Granat ${clutch} menjatuhkan 2 lawan dan mengunci kemenangan!`, failLog: `Lawan counter-smoke tepat waktu dan membalikkan duel.`, successMomentum: 22, failMomentum: -18, zoneShiftSuccess: 25, zoneShiftFail: -20, successBonusRating: 1.15, failBonusRating: -0.65 },
        { id: 'b4_b', label: 'Pecah Sudut 2-2 untuk Crossfire Akhir', tag: 'TACTICAL', baseChance: 0.57, successLog: `Crossfire mematikan! ${awayOrgName} terkepung tanpa cover!`, failLog: `Lawan fokus menumbangkan sisi kiri lebih dulu.`, successMomentum: 15, failMomentum: -11, zoneShiftSuccess: 18, zoneShiftFail: -13, successBonusRating: 0.8, failBonusRating: -0.4 },
        { id: 'b4_c', label: 'Pegang Cover & Menangkan Heal-Off Zona', tag: 'SAFE', baseChance: 0.64, successLog: `Ketahanan luar biasa—lawan tumbang oleh zona penutup!`, failLog: `Lawan nekat melompat ke cover terakhir di detik akhir.`, successMomentum: 10, failMomentum: -7, zoneShiftSuccess: 12, zoneShiftFail: -9, successBonusRating: 0.45, failBonusRating: -0.25 },
      ],
    },
  ];
  return brList[Math.min(eventIndex, brList.length - 1)];
}
