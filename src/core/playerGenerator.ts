import { clamp } from '../divisions/helpers';
import { DivisionId, OrgId, ProgressionTier } from '../types/core';
import { PlayerEntity, PlayerStats } from '../types/division';
import { SeededRng } from './prng';

export const NATIONALITY_POOL = [
  { code: 'ID', label: 'Indonesia', flag: '🇮🇩' },
  { code: 'KR', label: 'Korea Selatan', flag: '🇰🇷' },
  { code: 'JP', label: 'Jepang', flag: '🇯🇵' },
  { code: 'PH', label: 'Filipina', flag: '🇵🇭' },
  { code: 'MY', label: 'Malaysia', flag: '🇲🇾' },
  { code: 'SG', label: 'Singapura', flag: '🇸🇬' },
  { code: 'CN', label: 'Tiongkok', flag: '🇨🇳' },
  { code: 'US', label: 'Amerika Serikat', flag: '🇺🇸' },
  { code: 'BR', label: 'Brasil', flag: '🇧🇷' },
  { code: 'SE', label: 'Swedia', flag: '🇸🇪' },
  { code: 'DK', label: 'Denmark', flag: '🇩🇰' },
  { code: 'DE', label: 'Jerman', flag: '🇩🇪' },
  { code: 'AU', label: 'Australia', flag: '🇦🇺' },
] as const;

export function getNationalityInfo(code?: string) {
  return NATIONALITY_POOL.find((n) => n.code === code) ?? NATIONALITY_POOL[0];
}

const FIRST_NAMES = [
  'Raka', 'Bima', 'Dimas', 'Fajar', 'Bagas', 'Reno', 'Zaki', 'Arjun', 'Dion', 'Naufal',
  'Kenji', 'Haruto', 'Sora', 'Yuki', 'Ren', 'Minho', 'Jisoo', 'Hyun', 'Taehyun', 'Jiwon',
  'Liam', 'Noah', 'Marcus', 'Lucas', 'Viktor', 'Niko', 'Soren', 'Emil', 'Mateo', 'Rafael',
  'Hana', 'Mika', 'Elena', 'Yuna', 'Aira', 'Kira', 'Toby', 'Kael', 'Darius', 'Ryu',
];

const GAMER_TAGS = [
  'Vex', 'Kuro', 'Zen', 'Frost', 'Blitz', 'Reign', 'Nyx', 'Volt', 'Kaze', 'Ash',
  'Rift', 'Pulse', 'Nova', 'Apex', 'Drift', 'Echo', 'Zero', 'Flux', 'Spark', 'Hex',
  'Kite', 'Pyro', 'Rune', 'Vibe', 'Fang', 'Aegis', 'Sable', 'Onyx', 'Astra', 'Valk',
  'Jinx', 'Ghost', 'Krypt', 'Zeph', 'Shade', 'Razor', 'Titan', 'Viper', 'Mirage', 'Solar',
  'Cinder', 'Nexus', 'Cipher', 'Lynx', 'Storm', 'Strife', 'Kobra', 'Aether', 'Lumen', 'Raze',
];

const PLAYER_TRAITS = [
  'CLUTCH_GENE',
  'SHOTCALLER',
  'LANE_DOMINANT',
  'BIG_STAGE_PLAYER',
  'IRON_MENTAL',
  'FAST_LEARNER',
  'AGGRESSIVE_ENTRY',
];

export function generateRandomEsportsName(rng: SeededRng): string {
  const first = rng.pick(FIRST_NAMES) ?? 'Raka';
  const tag = rng.pick(GAMER_TAGS) ?? 'Apex';
  return `${first} "${tag}"`;
}

export function getAbilityStars(value: number): number {
  // Mengonversi nilai 40-99 menjadi skala bintang 1.0 - 5.0 ala FM27
  const normalized = clamp((value - 42) / 48, 0, 1);
  return Math.round((1 + normalized * 4) * 2) / 2;
}

export function formatStarString(stars: number): string {
  const full = Math.floor(stars);
  const half = stars - full >= 0.5 ? 1 : 0;
  const empty = Math.max(0, 5 - full - half);
  return '★'.repeat(full) + (half ? '⯪' : '') + '☆'.repeat(empty);
}

function getBaseStatByTier(tier: ProgressionTier): [number, number] {
  if (tier === 1 || tier === 4) return [72, 88];
  if (tier === 2) return [60, 76];
  return [47, 64];
}

export function generateProceduralPlayer(params: {
  id: string;
  division: DivisionId;
  role: string;
  orgId: OrgId | null;
  tier: ProgressionTier;
  rng: SeededRng;
  overrideName?: string;
  isUserWonderkid?: boolean;
}): PlayerEntity {
  const { id, division, role, orgId, tier, rng, overrideName, isUserWonderkid } = params;
  const [minStat, maxStat] = getBaseStatByTier(tier);

  const roll = () => rng.nextInt(minStat, maxStat);
  const age = isUserWonderkid ? rng.nextInt(17, 19) : rng.nextInt(17, 25);
  const potentialCeiling = isUserWonderkid
    ? rng.nextInt(86, 97)
    : Math.min(99, maxStat + rng.nextInt(7, 22));

  const nat = rng.pick(NATIONALITY_POOL)?.code ?? 'ID';
  const trait = rng.pick(PLAYER_TRAITS);

  return {
    id,
    name: overrideName?.trim() || generateRandomEsportsName(rng),
    nationality: nat,
    age,
    peakAgeRange: division === 'fps' ? [18, 23] : [20, 26],
    division,
    role,
    orgId,
    weeklySalary:
      tier === 1 || tier === 4
        ? rng.nextInt(2500, 4200)
        : tier === 2
          ? rng.nextInt(1300, 2200)
          : rng.nextInt(500, 1000),
    contractWeeksLeft: orgId ? rng.nextInt(14, 28) : 0,
    stats: {
      mechanics: roll(),
      macro: roll(),
      composure: roll(),
      synergy: roll(),
      consistency: roll(),
    },
    potential: potentialCeiling,
    xp: rng.nextInt(10, 45),
    careerMatches: 0,
    lastStatGains: {},
    stamina: rng.nextInt(84, 100),
    morale: rng.nextInt(70, 88),
    reputation:
      tier === 1 || tier === 4
        ? rng.nextInt(65, 90)
        : tier === 2
          ? rng.nextInt(40, 65)
          : rng.nextInt(15, 38),
    isRetired: false,
    traits: trait ? [trait] : [],
  };
}

/**
 * Mengembangkan statistik pemain secara dinamis berdasarkan jarak terhadap `potential` dan usia.
 * Semakin muda & semakin besar headroom potensi, semakin cepat XP berubah menjadi kenaikan stat.
 */
export function applyPotentialDrivenGrowth(
  player: PlayerEntity,
  focusStats: (keyof PlayerStats)[],
  baseXpGain: number,
  rng: SeededRng
): Partial<PlayerStats> {
  const gains: Partial<PlayerStats> = {};
  const [peakMin, peakMax] = player.peakAgeRange;
  const ageMultiplier =
    player.age < peakMin ? 1.35 : player.age <= peakMax ? 1.05 : 0.65;
  const traitMultiplier = player.traits.includes('FAST_LEARNER') ? 1.2 : 1.0;

  let currentXp = (player.xp ?? 0) + Math.round(baseXpGain * ageMultiplier * traitMultiplier);

  while (currentXp >= 100) {
    currentXp -= 100;
    const growable = focusStats.filter((k) => player.stats[k] < player.potential);
    if (growable.length === 0) break;

    const pickedKey = rng.pick(growable) ?? growable[0];
    const headroom = player.potential - player.stats[pickedKey];
    const step = headroom >= 14 && rng.next() < 0.35 ? 2 : 1;

    player.stats[pickedKey] = clamp(player.stats[pickedKey] + step, 1, player.potential);
    gains[pickedKey] = (gains[pickedKey] ?? 0) + step;
  }

  player.xp = clamp(currentXp, 0, 99);
  if (Object.keys(gains).length > 0) {
    player.lastStatGains = gains;
  }
  return gains;
}
