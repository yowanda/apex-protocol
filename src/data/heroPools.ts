import { SeededRng } from '../core/prng';
import { clamp } from '../divisions/helpers';
import { DivisionId, PlayerId } from '../types/core';
import { PlayerEntity } from '../types/division';

export type HeroPoolPresetId = 'DOTA_POOL' | 'MLBB_POOL' | 'FPS_AGENTS' | 'BR_LEGENDS';
export type HeroArchetype = 'TEAMFIGHT' | 'PICKOFF' | 'PUSH' | 'SUSTAIN' | 'MOBILITY';

export interface HeroDefinition {
  id: string;
  name: string;
  division: DivisionId;
  pool: HeroPoolPresetId;
  primaryRoles: readonly string[];
  archetype: HeroArchetype;
  powerCurve: { early: number; mid: number; late: number }; // ~0.90 - 1.12
  signatureSkill: {
    name: string;
    type: 'ULTIMATE' | 'TACTICAL';
    desc: string;
  };
  counters: readonly string[]; // Hero IDs countered by this hero
  accentColor: string;
}

export interface MatchDraftState {
  poolId: HeroPoolPresetId;
  bannedHeroIds: string[];
  homePicks: Record<PlayerId, string>; // playerId -> heroId
  awayPicks: Record<PlayerId, string>; // playerId -> heroId
}

export interface DraftEvaluationResult {
  homeDraftMult: number;
  awayDraftMult: number;
  homeDraftRating: number; // 0..100
  awayDraftRating: number; // 0..100
  homeAvgMastery: number;
  awayAvgMastery: number;
  counterMatches: { winnerSide: 'HOME' | 'AWAY'; hero: string; countersHero: string }[];
  homeCompLabel: string;
  awayCompLabel: string;
}

export const HERO_POOL_REGISTRY: readonly HeroDefinition[] = [
  // ==================== DOTA 2 HERO POOL (15) ====================
  {
    id: 'dota_axe',
    name: 'Axe',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Top', 'Jungle'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.04, mid: 1.07, late: 0.96 },
    signatureSkill: { name: "Berserker's Call", type: 'TACTICAL', desc: 'Taunt area menembus BKB & paksa teamfight' },
    counters: ['dota_pa', 'dota_jugg', 'dota_am'],
    accentColor: '#ef4444',
  },
  {
    id: 'dota_mars',
    name: 'Mars',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Top'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.0, mid: 1.08, late: 1.0 },
    signatureSkill: { name: 'Arena of Blood', type: 'ULTIMATE', desc: 'Kurung musuh di arena tombak & blokir proyektil' },
    counters: ['dota_qop', 'dota_cm', 'dota_invoker'],
    accentColor: '#f97316',
  },
  {
    id: 'dota_tide',
    name: 'Tidehunter',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Top', 'Support'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 0.98, mid: 1.05, late: 1.06 },
    signatureSkill: { name: 'Ravage', type: 'ULTIMATE', desc: 'Stun area raksasa membalikkan teamfight' },
    counters: ['dota_storm', 'dota_jugg', 'dota_sb'],
    accentColor: '#10b981',
  },
  {
    id: 'dota_sb',
    name: 'Spirit Breaker',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Jungle', 'Top'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.08, mid: 1.05, late: 0.94 },
    signatureSkill: { name: 'Charge of Darkness', type: 'TACTICAL', desc: 'Tabrak global menembus peta untuk pick-off' },
    counters: ['dota_am', 'dota_invoker', 'dota_cm'],
    accentColor: '#38bdf8',
  },
  {
    id: 'dota_enigma',
    name: 'Enigma',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Jungle', 'Top'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 0.94, mid: 1.04, late: 1.11 },
    signatureSkill: { name: 'Black Hole', type: 'ULTIMATE', desc: 'Tarik & kunci seluruh tim lawan di satu titik' },
    counters: ['dota_axe', 'dota_mars', 'dota_pa'],
    accentColor: '#8b5cf6',
  },
  {
    id: 'dota_es',
    name: 'Earthshaker',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Jungle', 'Support'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 0.96, mid: 1.06, late: 1.07 },
    signatureSkill: { name: 'Echo Slam', type: 'ULTIMATE', desc: 'Ledakan area dahsyat menghukum formasi rapat' },
    counters: ['dota_enigma', 'dota_pa', 'dota_jugg'],
    accentColor: '#eab308',
  },
  {
    id: 'dota_invoker',
    name: 'Invoker',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Mid'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 0.95, mid: 1.04, late: 1.1 },
    signatureSkill: { name: 'Cataclysm Sun Strike', type: 'ULTIMATE', desc: 'Kombinasi Tornado + EMP + Sun Strike global' },
    counters: ['dota_tide', 'dota_mars', 'dota_lion'],
    accentColor: '#f59e0b',
  },
  {
    id: 'dota_storm',
    name: 'Storm Spirit',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Mid'],
    archetype: 'MOBILITY',
    powerCurve: { early: 0.97, mid: 1.07, late: 1.06 },
    signatureSkill: { name: 'Ball Lightning', type: 'ULTIMATE', desc: 'Terbang kilat membunuh backline lawan' },
    counters: ['dota_cm', 'dota_rubick', 'dota_invoker'],
    accentColor: '#06b6d4',
  },
  {
    id: 'dota_qop',
    name: 'Queen of Pain',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Mid'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.09, mid: 1.05, late: 0.94 },
    signatureSkill: { name: 'Sonic Wave', type: 'ULTIMATE', desc: 'Pure damage area menembus garis pertahanan' },
    counters: ['dota_am', 'dota_cm', 'dota_es'],
    accentColor: '#ec4899',
  },
  {
    id: 'dota_am',
    name: 'Anti-Mage',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Carry'],
    archetype: 'PUSH',
    powerCurve: { early: 0.89, mid: 1.0, late: 1.13 },
    signatureSkill: { name: 'Mana Void', type: 'ULTIMATE', desc: 'Ledakan mana mematikan & split push tanpa henti' },
    counters: ['dota_storm', 'dota_invoker', 'dota_qop'],
    accentColor: '#a855f7',
  },
  {
    id: 'dota_jugg',
    name: 'Juggernaut',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Carry'],
    archetype: 'PUSH',
    powerCurve: { early: 1.03, mid: 1.05, late: 1.02 },
    signatureSkill: { name: 'Omnislash', type: 'ULTIMATE', desc: 'Tebasan kebal target tunggal yang mematikan' },
    counters: ['dota_cm', 'dota_lion', 'dota_mars'],
    accentColor: '#f43f5e',
  },
  {
    id: 'dota_pa',
    name: 'Phantom Assassin',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Carry'],
    archetype: 'PICKOFF',
    powerCurve: { early: 0.93, mid: 1.04, late: 1.11 },
    signatureSkill: { name: 'Coup de Grace', type: 'ULTIMATE', desc: 'Serangan kritikal instan melenyapkan carry lawan' },
    counters: ['dota_rubick', 'dota_invoker', 'dota_qop'],
    accentColor: '#14b8a6',
  },
  {
    id: 'dota_cm',
    name: 'Crystal Maiden',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Support'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.07, mid: 1.01, late: 0.96 },
    signatureSkill: { name: 'Freezing Field', type: 'ULTIMATE', desc: 'Badai es area + aura mana global untuk tim' },
    counters: ['dota_am', 'dota_pa'],
    accentColor: '#38bdf8',
  },
  {
    id: 'dota_rubick',
    name: 'Rubick',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Support', 'Mid'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 0.98, mid: 1.05, late: 1.08 },
    signatureSkill: { name: 'Spell Steal', type: 'ULTIMATE', desc: 'Mencuri ultimate lawan untuk membalikkan teamfight' },
    counters: ['dota_enigma', 'dota_tide', 'dota_es'],
    accentColor: '#22c55e',
  },
  {
    id: 'dota_lion',
    name: 'Lion',
    division: 'moba',
    pool: 'DOTA_POOL',
    primaryRoles: ['Support'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.03, mid: 1.06, late: 0.99 },
    signatureSkill: { name: 'Finger of Death', type: 'ULTIMATE', desc: 'Burst instan + Hex mengunci hero lincah' },
    counters: ['dota_storm', 'dota_am', 'dota_qop'],
    accentColor: '#fb7185',
  },

  // ==================== MOBILE LEGENDS (MLBB) HERO POOL (15) ====================
  {
    id: 'ml_chou',
    name: 'Chou',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Top', 'Support'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.05, mid: 1.06, late: 0.98 },
    signatureSkill: { name: 'The Way of Dragon', type: 'ULTIMATE', desc: 'Tendang carry lawan langsung ke tengah timmu' },
    counters: ['ml_pharsa', 'ml_beatrix', 'ml_brody'],
    accentColor: '#f59e0b',
  },
  {
    id: 'ml_yz',
    name: 'Yu Zhong',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Top'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 1.06, mid: 1.08, late: 0.96 },
    signatureSkill: { name: 'Black Dragon Form', type: 'ULTIMATE', desc: 'Terbang menembus garis depan & acak backline' },
    counters: ['ml_pharsa', 'ml_kagura', 'ml_terizla'],
    accentColor: '#a855f7',
  },
  {
    id: 'ml_terizla',
    name: 'Terizla',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Top'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.03, mid: 1.07, late: 1.01 },
    signatureSkill: { name: 'Penalty Zone', type: 'ULTIMATE', desc: 'Tarik paksa musuh dalam area palu raksasa' },
    counters: ['ml_chou', 'ml_claude', 'ml_tigreal'],
    accentColor: '#ef4444',
  },
  {
    id: 'ml_fanny',
    name: 'Fanny',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Jungle'],
    archetype: 'MOBILITY',
    powerCurve: { early: 1.12, mid: 1.05, late: 0.91 },
    signatureSkill: { name: 'Steel Cable Combo', type: 'TACTICAL', desc: 'Mobilitas kabel kilat menyapu backline lawan' },
    counters: ['ml_pharsa', 'ml_beatrix', 'ml_angela'],
    accentColor: '#38bdf8',
  },
  {
    id: 'ml_ling',
    name: 'Ling',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Jungle'],
    archetype: 'MOBILITY',
    powerCurve: { early: 0.95, mid: 1.05, late: 1.1 },
    signatureSkill: { name: 'Tempest of Blades', type: 'ULTIMATE', desc: 'Kebal sejenak & tebas 4 pedang di teamfight' },
    counters: ['ml_pharsa', 'ml_brody', 'ml_kagura'],
    accentColor: '#22d3ee',
  },
  {
    id: 'ml_lance',
    name: 'Lancelot',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Jungle'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.04, mid: 1.07, late: 1.0 },
    signatureSkill: { name: 'Phantom Execution', type: 'ULTIMATE', desc: 'Dash kebal skill + burst cepat di pit Lord' },
    counters: ['ml_kagura', 'ml_pharsa', 'ml_brody'],
    accentColor: '#eab308',
  },
  {
    id: 'ml_kagura',
    name: 'Kagura',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Mid'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.0, mid: 1.07, late: 1.04 },
    signatureSkill: { name: 'Yin Yang Overturn', type: 'ULTIMATE', desc: 'Tarik & ledakkan payung dengan purify bawaan' },
    counters: ['ml_tigreal', 'ml_khufra', 'ml_beatrix'],
    accentColor: '#60a5fa',
  },
  {
    id: 'ml_valentina',
    name: 'Valentina',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Mid'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.04, mid: 1.07, late: 1.03 },
    signatureSkill: { name: 'I Am You', type: 'ULTIMATE', desc: 'Salin ultimate terkuat milik tim lawan' },
    counters: ['ml_tigreal', 'ml_yz', 'ml_terizla'],
    accentColor: '#c084fc',
  },
  {
    id: 'ml_pharsa',
    name: 'Pharsa',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Mid'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.03, mid: 1.08, late: 1.01 },
    signatureSkill: { name: 'Feathered Air Strike', type: 'ULTIMATE', desc: 'Hujan meteor jarak jauh menguasai zona objektif' },
    counters: ['ml_terizla', 'ml_tigreal', 'ml_claude'],
    accentColor: '#ec4899',
  },
  {
    id: 'ml_beatrix',
    name: 'Beatrix',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Carry'],
    archetype: 'PUSH',
    powerCurve: { early: 1.02, mid: 1.05, late: 1.06 },
    signatureSkill: { name: "Renner's Apathy", type: 'ULTIMATE', desc: 'Tembakan sniper kritikal & clear wave super cepat' },
    counters: ['ml_brody', 'ml_terizla', 'ml_angela'],
    accentColor: '#f97316',
  },
  {
    id: 'ml_claude',
    name: 'Claude',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Carry'],
    archetype: 'MOBILITY',
    powerCurve: { early: 0.91, mid: 1.04, late: 1.13 },
    signatureSkill: { name: 'Blazing Duet', type: 'ULTIMATE', desc: 'Hujan peluru area melelehkan seluruh tim lawan' },
    counters: ['ml_tigreal', 'ml_yz', 'ml_brody'],
    accentColor: '#fbbf24',
  },
  {
    id: 'ml_brody',
    name: 'Brody',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Carry'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.09, mid: 1.04, late: 0.96 },
    signatureSkill: { name: 'Torn-Apart Memory', type: 'ULTIMATE', desc: 'Eksekusi burst tinggi mendominasi lane awal' },
    counters: ['ml_claude', 'ml_ling', 'ml_fanny'],
    accentColor: '#14b8a6',
  },
  {
    id: 'ml_tigreal',
    name: 'Tigreal',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Support'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.01, mid: 1.06, late: 1.06 },
    signatureSkill: { name: 'Implosion Flicker', type: 'ULTIMATE', desc: 'Kombo Flicker + Implosion mengunci 5 lawan' },
    counters: ['ml_beatrix', 'ml_brody', 'ml_lance'],
    accentColor: '#3b82f6',
  },
  {
    id: 'ml_khufra',
    name: 'Khufra',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Support'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.04, mid: 1.07, late: 1.02 },
    signatureSkill: { name: 'Bouncing Ball', type: 'TACTICAL', desc: 'Hentikan seluruh skill dash & kabel assassin lawan' },
    counters: ['ml_fanny', 'ml_ling', 'ml_lance', 'ml_claude'],
    accentColor: '#f43f5e',
  },
  {
    id: 'ml_angela',
    name: 'Angela',
    division: 'moba',
    pool: 'MLBB_POOL',
    primaryRoles: ['Support'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 1.02, mid: 1.06, late: 1.04 },
    signatureSkill: { name: 'Heartguard', type: 'ULTIMATE', desc: 'Shield global menempel pada hyper carry tim' },
    counters: ['ml_chou', 'ml_kagura'],
    accentColor: '#34d399',
  },

  // ==================== TACTICAL FPS AGENT POOL (12) ====================
  {
    id: 'fps_jett',
    name: 'Jett',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Entry', 'AWPer'],
    archetype: 'MOBILITY',
    powerCurve: { early: 1.06, mid: 1.05, late: 1.03 },
    signatureSkill: { name: 'Blade Storm', type: 'ULTIMATE', desc: 'Dash masuk site + pisau akurat di ronde eco' },
    counters: ['fps_sova', 'fps_sage', 'fps_viper'],
    accentColor: '#38bdf8',
  },
  {
    id: 'fps_raze',
    name: 'Raze',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Entry'],
    archetype: 'PUSH',
    powerCurve: { early: 1.05, mid: 1.06, late: 1.02 },
    signatureSkill: { name: 'Showstopper', type: 'ULTIMATE', desc: 'Roket peledak menghancurkan setup sentinel di site' },
    counters: ['fps_kj', 'fps_cypher', 'fps_sage'],
    accentColor: '#f97316',
  },
  {
    id: 'fps_reyna',
    name: 'Reyna',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Entry'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.07, mid: 1.04, late: 0.99 },
    signatureSkill: { name: 'Empress', type: 'ULTIMATE', desc: 'Snowball duel 1v1 dengan dismiss & heal instan' },
    counters: ['fps_brim', 'fps_omen'],
    accentColor: '#a855f7',
  },
  {
    id: 'fps_sova',
    name: 'Sova',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['IGL'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.01, mid: 1.06, late: 1.07 },
    signatureSkill: { name: "Hunter's Fury", type: 'ULTIMATE', desc: 'Recon dart + panah tembus tembok gagalkan plant' },
    counters: ['fps_kj', 'fps_viper', 'fps_cypher'],
    accentColor: '#3b82f6',
  },
  {
    id: 'fps_skye',
    name: 'Skye',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['IGL'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.04, mid: 1.05, late: 1.03 },
    signatureSkill: { name: 'Seekers', type: 'ULTIMATE', desc: 'Pop-flash info & pencari posisi lawan saat retake' },
    counters: ['fps_chamber', 'fps_jett', 'fps_reyna'],
    accentColor: '#22c55e',
  },
  {
    id: 'fps_chamber',
    name: 'Chamber',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['AWPer', 'Sentinel'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.03, mid: 1.08, late: 1.02 },
    signatureSkill: { name: 'Tour De Force', type: 'ULTIMATE', desc: 'Sniper kustom one-shot + teleport kabur instan' },
    counters: ['fps_raze', 'fps_reyna', 'fps_omen'],
    accentColor: '#eab308',
  },
  {
    id: 'fps_neon',
    name: 'Neon',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['AWPer', 'Entry'],
    archetype: 'MOBILITY',
    powerCurve: { early: 1.07, mid: 1.04, late: 1.0 },
    signatureSkill: { name: 'Overdrive', type: 'ULTIMATE', desc: 'Sprint kilat membelah rotasi Mid lawan' },
    counters: ['fps_sova', 'fps_brim'],
    accentColor: '#22d3ee',
  },
  {
    id: 'fps_omen',
    name: 'Omen',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Controller'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.02, mid: 1.05, late: 1.06 },
    signatureSkill: { name: 'Paranoia Flash', type: 'TACTICAL', desc: 'Smoke one-way & blind menembus tembok' },
    counters: ['fps_chamber', 'fps_jett'],
    accentColor: '#6366f1',
  },
  {
    id: 'fps_viper',
    name: 'Viper',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Controller'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 0.99, mid: 1.05, late: 1.09 },
    signatureSkill: { name: "Viper's Pit", type: 'ULTIMATE', desc: 'Tembok racun mengunci site & post-plant mustahil ditembus' },
    counters: ['fps_raze', 'fps_neon', 'fps_reyna'],
    accentColor: '#10b981',
  },
  {
    id: 'fps_brim',
    name: 'Brimstone',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Controller'],
    archetype: 'PUSH',
    powerCurve: { early: 1.04, mid: 1.05, late: 1.04 },
    signatureSkill: { name: 'Orbital Strike', type: 'ULTIMATE', desc: 'Laser satelit membersihkan site & hentikan defuse' },
    counters: ['fps_kj', 'fps_sage', 'fps_viper'],
    accentColor: '#f43f5e',
  },
  {
    id: 'fps_kj',
    name: 'Killjoy',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Sentinel'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 1.0, mid: 1.05, late: 1.08 },
    signatureSkill: { name: 'Lockdown', type: 'ULTIMATE', desc: 'Paksa seluruh tim lawan keluar dari site' },
    counters: ['fps_jett', 'fps_neon', 'fps_reyna'],
    accentColor: '#facc15',
  },
  {
    id: 'fps_sage',
    name: 'Sage',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Sentinel'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 1.03, mid: 1.03, late: 1.06 },
    signatureSkill: { name: 'Resurrection', type: 'ULTIMATE', desc: 'Hidupkan kembali carry tim di ronde krusial' },
    counters: ['fps_omen', 'fps_skye'],
    accentColor: '#2dd4bf',
  },
  {
    id: 'fps_cypher',
    name: 'Cypher',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Sentinel'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.02, mid: 1.06, late: 1.05 },
    signatureSkill: { name: 'Neural Theft', type: 'ULTIMATE', desc: 'Bongkar posisi seluruh lawan di peta dengan trapwire' },
    counters: ['fps_jett', 'fps_neon', 'fps_skye'],
    accentColor: '#94a3b8',
  },

  {
    id: 'fps_fade',
    name: 'Fade',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['IGL'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.04, mid: 1.06, late: 1.04 },
    signatureSkill: { name: 'Nightfall', type: 'ULTIMATE', desc: 'Tuli & decay area membuka eksekusi site cepat' },
    counters: ['fps_kj', 'fps_cypher', 'fps_chamber'],
    accentColor: '#64748b',
  },
  {
    id: 'fps_kayo',
    name: 'KAY/O',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['IGL', 'Entry'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.03, mid: 1.06, late: 1.05 },
    signatureSkill: { name: 'NULL/cmd', type: 'ULTIMATE', desc: 'Suppress seluruh skill sentinel & controller lawan' },
    counters: ['fps_kj', 'fps_viper', 'fps_chamber', 'fps_jett'],
    accentColor: '#38bdf8',
  },
  {
    id: 'fps_breach',
    name: 'Breach',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['IGL'],
    archetype: 'PUSH',
    powerCurve: { early: 1.05, mid: 1.06, late: 1.02 },
    signatureSkill: { name: 'Rolling Thunder', type: 'ULTIMATE', desc: 'Gempa stun area menembus tembok site' },
    counters: ['fps_sage', 'fps_cypher', 'fps_brim'],
    accentColor: '#ea580c',
  },
  {
    id: 'fps_harbor',
    name: 'Harbor',
    division: 'fps',
    pool: 'FPS_AGENTS',
    primaryRoles: ['Controller'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 1.01, mid: 1.05, late: 1.06 },
    signatureSkill: { name: 'Reckoning', type: 'ULTIMATE', desc: 'Tembok air + geyser stun untuk plant aman' },
    counters: ['fps_chamber', 'fps_sova'],
    accentColor: '#0ea5e9',
  },

  // ==================== BATTLE ROYALE LEGEND POOL (15) ====================
  {
    id: 'br_blood',
    name: 'Bloodhound',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['IGL', 'Scout'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.05, mid: 1.06, late: 1.02 },
    signatureSkill: { name: 'Beast of the Hunt', type: 'ULTIMATE', desc: 'Scan menembus smoke & lacak rotasi musuh' },
    counters: ['br_wraith', 'br_bang', 'br_gibby'],
    accentColor: '#ef4444',
  },
  {
    id: 'br_seer',
    name: 'Seer',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['IGL'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.02, mid: 1.07, late: 1.05 },
    signatureSkill: { name: 'Exhibit', type: 'ULTIMATE', desc: 'Kubah sensor detak jantung membuka semua compound' },
    counters: ['br_lifeline', 'br_wraith', 'br_octane'],
    accentColor: '#38bdf8',
  },
  {
    id: 'br_wraith',
    name: 'Wraith',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Fragger', 'IGL'],
    archetype: 'MOBILITY',
    powerCurve: { early: 1.04, mid: 1.05, late: 1.07 },
    signatureSkill: { name: 'Dimensional Rift', type: 'ULTIMATE', desc: 'Portal aman menembus zona akhir tanpa damage' },
    counters: ['br_gibby', 'br_newcastle'],
    accentColor: '#a855f7',
  },
  {
    id: 'br_horizon',
    name: 'Horizon',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Fragger'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.04, mid: 1.08, late: 1.05 },
    signatureSkill: { name: 'Black Hole Lift', type: 'ULTIMATE', desc: 'Rebut high ground instan + tarik skuad lawan untuk granat' },
    counters: ['br_gibby', 'br_lifeline', 'br_newcastle'],
    accentColor: '#22d3ee',
  },
  {
    id: 'br_octane',
    name: 'Octane',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Fragger', 'Scout'],
    archetype: 'PUSH',
    powerCurve: { early: 1.08, mid: 1.05, late: 0.98 },
    signatureSkill: { name: 'Launch Pad Rush', type: 'ULTIMATE', desc: 'Terjun serentak menabrak compound lawan' },
    counters: ['br_seer', 'br_lifeline'],
    accentColor: '#22c55e',
  },
  {
    id: 'br_valk',
    name: 'Valkyrie',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Scout', 'IGL'],
    archetype: 'MOBILITY',
    powerCurve: { early: 1.01, mid: 1.09, late: 1.04 },
    signatureSkill: { name: 'Skyward Dive', type: 'ULTIMATE', desc: 'Terbang ulang melompati gatekeep ke tengah zona' },
    counters: ['br_gibby', 'br_bang'],
    accentColor: '#f59e0b',
  },
  {
    id: 'br_path',
    name: 'Pathfinder',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Scout'],
    archetype: 'MOBILITY',
    powerCurve: { early: 1.04, mid: 1.06, late: 1.03 },
    signatureSkill: { name: 'Zipline Rotation', type: 'ULTIMATE', desc: 'Akses cepat ke atap & high ground strategis' },
    counters: ['br_octane', 'br_blood'],
    accentColor: '#60a5fa',
  },
  {
    id: 'br_gibby',
    name: 'Gibraltar',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Support'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 0.99, mid: 1.04, late: 1.1 },
    signatureSkill: { name: 'Dome + Defensive Bombardment', type: 'ULTIMATE', desc: 'Kubah pelindung + hujan artileri di final circle' },
    counters: ['br_octane', 'br_path', 'br_blood'],
    accentColor: '#f97316',
  },
  {
    id: 'br_lifeline',
    name: 'Lifeline',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Support'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 1.03, mid: 1.04, late: 1.06 },
    signatureSkill: { name: 'Combat Revive Drone', type: 'TACTICAL', desc: 'Revive otomatis sambil terus menembak' },
    counters: ['br_bang', 'br_path'],
    accentColor: '#2dd4bf',
  },
  {
    id: 'br_bang',
    name: 'Bangalore',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Scout', 'Support'],
    archetype: 'TEAMFIGHT',
    powerCurve: { early: 1.03, mid: 1.06, late: 1.05 },
    signatureSkill: { name: 'Rolling Thunder', type: 'ULTIMATE', desc: 'Tembok smoke + rentetan misil membubarkan lawan' },
    counters: ['br_horizon', 'br_seer'],
    accentColor: '#f43f5e',
  },
  {
    id: 'br_newcastle',
    name: 'Newcastle',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Support'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 1.0, mid: 1.05, late: 1.09 },
    signatureSkill: { name: 'Castle Wall', type: 'ULTIMATE', desc: 'Benteng bergerak melindungi skuad di area terbuka' },
    counters: ['br_bang', 'br_valk'],
    accentColor: '#818cf8',
  },
  {
    id: 'br_caustic',
    name: 'Caustic',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Support', 'IGL'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 0.98, mid: 1.04, late: 1.11 },
    signatureSkill: { name: 'Nox Gas Grenade', type: 'ULTIMATE', desc: 'Kunci compound & dominasi final circle tertutup' },
    counters: ['br_octane', 'br_wraith', 'br_horizon'],
    accentColor: '#84cc16',
  },
  {
    id: 'br_wattson',
    name: 'Wattson',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Support'],
    archetype: 'SUSTAIN',
    powerCurve: { early: 0.97, mid: 1.05, late: 1.1 },
    signatureSkill: { name: 'Interception Pylon', type: 'ULTIMATE', desc: 'Hancurkan semua granat & recharge shield tim' },
    counters: ['br_gibby', 'br_bang', 'br_horizon'],
    accentColor: '#38bdf8',
  },
  {
    id: 'br_ash',
    name: 'Ash',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Fragger', 'IGL'],
    archetype: 'PICKOFF',
    powerCurve: { early: 1.05, mid: 1.06, late: 1.03 },
    signatureSkill: { name: 'Phase Breach', type: 'ULTIMATE', desc: 'Portal satu arah untuk third-party cepat' },
    counters: ['br_lifeline', 'br_newcastle', 'br_caustic'],
    accentColor: '#cbd5e1',
  },
  {
    id: 'br_loba',
    name: 'Loba',
    division: 'battle_royale',
    pool: 'BR_LEGENDS',
    primaryRoles: ['Scout', 'Support'],
    archetype: 'MOBILITY',
    powerCurve: { early: 1.06, mid: 1.05, late: 1.02 },
    signatureSkill: { name: 'Black Market Boutique', type: 'ULTIMATE', desc: 'Suplai amunisi & armor swap tanpa keluar cover' },
    counters: ['br_wattson', 'br_caustic'],
    accentColor: '#f472b6',
  },
];

export const HERO_BY_ID: Record<string, HeroDefinition> = Object.fromEntries(
  HERO_POOL_REGISTRY.map((h) => [h.id, h])
);

export function getDefaultPoolForDivision(division: DivisionId): HeroPoolPresetId {
  if (division === 'moba') return 'DOTA_POOL';
  if (division === 'fps') return 'FPS_AGENTS';
  return 'BR_LEGENDS';
}

export function getHeroesByPool(poolId: HeroPoolPresetId): HeroDefinition[] {
  return HERO_POOL_REGISTRY.filter((h) => h.pool === poolId);
}

function hashPair(a: string, b: string): number {
  const s = `${a}::${b}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Menghitung penguasaan (Mastery 55..98) seorang pemain pada hero/agent tertentu secara deterministik.
 * Pemain punya hero "Signature/Comfort" (84+) dan hero yang kurang dikuasai (<68).
 */
export function getPlayerHeroMastery(player: PlayerEntity, heroId: string): number {
  const hero = HERO_BY_ID[heroId];
  if (!hero) return 65;

  const h = hashPair(player.id, heroId);
  const roleFitBonus = hero.primaryRoles.includes(player.role) ? 10 : -12;
  const skillFactor = Math.round((player.stats.mechanics + player.stats.macro) / 14);
  const affinity = (h % 31) - 10; // -10 .. +20

  return clamp(64 + roleFitBonus + skillFactor + affinity, 45, 98);
}

/**
 * Evaluasi Draft 100% ADIL & SIMETRIS (Home vs Away):
 * Mengukur: (1) Mastery pemain di hero yang dipilih, (2) Role Fit,
 * (3) Counter-Pick langsung antar draft, (4) Power Curve fase (Early/Mid/Late),
 * dan (5) Sinergi komposisi tim.
 */
export function evaluateDraftMatchup(params: {
  draft?: MatchDraftState;
  homeRoster: readonly PlayerEntity[];
  awayRoster: readonly PlayerEntity[];
  phaseIndex: number; // 0=Early, 1=Mid, 2=Late
}): DraftEvaluationResult {
  const { draft, homeRoster, awayRoster, phaseIndex } = params;
  const neutral: DraftEvaluationResult = {
    homeDraftMult: 1.0,
    awayDraftMult: 1.0,
    homeDraftRating: 70,
    awayDraftRating: 70,
    homeAvgMastery: 75,
    awayAvgMastery: 75,
    counterMatches: [],
    homeCompLabel: 'Balanced Draft',
    awayCompLabel: 'Balanced Draft',
  };

  if (!draft) return neutral;

  const curveKey = phaseIndex === 0 ? 'early' : phaseIndex === 1 ? 'mid' : 'late';

  const evaluateSide = (
    roster: readonly PlayerEntity[],
    picks: Record<PlayerId, string>,
    enemyHeroIds: string[]
  ) => {
    let masterySum = 0;
    let curveSum = 0;
    let roleFitSum = 0;
    let count = 0;
    const archCounts: Record<string, number> = {};
    const heroIds: string[] = [];

    for (const p of roster) {
      const hId = picks[p.id];
      const hero = hId ? HERO_BY_ID[hId] : undefined;
      if (!hero) continue;
      heroIds.push(hero.id);
      masterySum += getPlayerHeroMastery(p, hero.id);
      curveSum += hero.powerCurve[curveKey];
      roleFitSum += hero.primaryRoles.includes(p.role) ? 1.0 : 0.92;
      archCounts[hero.archetype] = (archCounts[hero.archetype] ?? 0) + 1;
      count += 1;
    }

    if (count === 0) {
      return { mult: 1.0, rating: 70, avgMastery: 75, compLabel: 'Standard', countersFound: [] as { hero: string; countersHero: string }[] };
    }

    const avgMastery = Math.round(masterySum / count);
    const avgCurve = curveSum / count;
    const avgRoleFit = roleFitSum / count;

    // Counter-pick check vs enemy draft
    const countersFound: { hero: string; countersHero: string }[] = [];
    for (const hId of heroIds) {
      const hero = HERO_BY_ID[hId];
      if (!hero) continue;
      for (const eId of enemyHeroIds) {
        if (hero.counters.includes(eId)) {
          countersFound.push({
            hero: hero.name,
            countersHero: HERO_BY_ID[eId]?.name ?? eId,
          });
        }
      }
    }

    // Synergy bonus: having 2-3 heroes sharing an archetype gives cohesive identity (+2.5%)
    const topArch = Object.entries(archCounts).sort((a, b) => b[1] - a[1])[0];
    const synergyMult = topArch && topArch[1] >= 2 ? 1.025 : 1.0;
    const masteryMult = 1 + (avgMastery - 72) * 0.0022; // 90 mastery => +4%, 55 mastery => -3.7%
    const counterMult = 1 + Math.min(0.09, countersFound.length * 0.025);

    const rawMult = avgCurve * avgRoleFit * synergyMult * masteryMult * counterMult;
    const mult = Number(clamp(rawMult, 0.86, 1.15).toFixed(4));
    const rating = Math.round(clamp(55 + (mult - 0.9) * 180, 45, 99));

    const compLabel =
      topArch && topArch[1] >= 2 ? `${topArch[0]} Comp` : 'Flex / Balanced';

    return { mult, rating, avgMastery, compLabel, countersFound };
  };

  const homeHeroIds = Object.values(draft.homePicks);
  const awayHeroIds = Object.values(draft.awayPicks);

  const homeEval = evaluateSide(homeRoster, draft.homePicks, awayHeroIds);
  const awayEval = evaluateSide(awayRoster, draft.awayPicks, homeHeroIds);

  const counterMatches: DraftEvaluationResult['counterMatches'] = [
    ...homeEval.countersFound.map((c) => ({ winnerSide: 'HOME' as const, ...c })),
    ...awayEval.countersFound.map((c) => ({ winnerSide: 'AWAY' as const, ...c })),
  ];

  return {
    homeDraftMult: homeEval.mult,
    awayDraftMult: awayEval.mult,
    homeDraftRating: homeEval.rating,
    awayDraftRating: awayEval.rating,
    homeAvgMastery: homeEval.avgMastery,
    awayAvgMastery: awayEval.avgMastery,
    counterMatches,
    homeCompLabel: homeEval.compLabel,
    awayCompLabel: awayEval.compLabel,
  };
}

/**
 * AI Draft Picker cerdas & adil:
 * Memilih hero yang belum di-ban/pick dengan skor terbaik berdasarkan:
 * (1) Role fit pemain AI, (2) Mastery pemain AI, dan (3) Counter terhadap hero Home yang sudah dipilih.
 */
export function pickSmartAiHeroForPlayer(params: {
  player: PlayerEntity;
  poolId: HeroPoolPresetId;
  unavailableIds: Set<string>;
  enemyPickedHeroIds: string[];
}): HeroDefinition | null {
  const { player, poolId, unavailableIds, enemyPickedHeroIds } = params;
  const available = getHeroesByPool(poolId).filter((h) => !unavailableIds.has(h.id));
  if (available.length === 0) return null;

  const scored = available.map((h) => {
    const roleBonus = h.primaryRoles.includes(player.role) ? 28 : 0;
    const mastery = getPlayerHeroMastery(player, h.id);
    const counterHits = enemyPickedHeroIds.filter((eId) => h.counters.includes(eId)).length;
    return { hero: h, score: roleBonus + mastery + counterHits * 14 };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.hero ?? available[0];
}

/**
 * AI Ban Picker: mengincar hero dengan mastery tertinggi milik bintang Home.
 */
export function pickSmartAiBan(params: {
  homeRoster: readonly PlayerEntity[];
  poolId: HeroPoolPresetId;
  unavailableIds: Set<string>;
}): HeroDefinition | null {
  const { homeRoster, poolId, unavailableIds } = params;
  const available = getHeroesByPool(poolId).filter((h) => !unavailableIds.has(h.id));
  if (available.length === 0) return null;

  const scored = available.map((h) => {
    let threat = 0;
    for (const p of homeRoster) {
      if (h.primaryRoles.includes(p.role)) {
        threat = Math.max(threat, getPlayerHeroMastery(p, h.id));
      }
    }
    return { hero: h, threat };
  });
  scored.sort((a, b) => b.threat - a.threat);
  return scored[0]?.hero ?? available[0];
}

/**
 * Membuat draft otomatis penuh (dipakai untuk tombol Auto-Draft atau simulasi cepat).
 */
export function autoCompleteDraft(params: {
  poolId: HeroPoolPresetId;
  homeRoster: readonly PlayerEntity[];
  awayRoster: readonly PlayerEntity[];
  existing?: Partial<MatchDraftState>;
  rng?: SeededRng;
}): MatchDraftState {
  const { poolId, homeRoster, awayRoster, existing } = params;
  const bannedHeroIds = [...(existing?.bannedHeroIds ?? [])];
  const homePicks: Record<PlayerId, string> = { ...(existing?.homePicks ?? {}) };
  const awayPicks: Record<PlayerId, string> = { ...(existing?.awayPicks ?? {}) };

  const unavailable = new Set<string>([
    ...bannedHeroIds,
    ...Object.values(homePicks),
    ...Object.values(awayPicks),
  ]);

  // Fill up to 4 bans if not yet banned
  while (bannedHeroIds.length < 4) {
    const targetRoster = bannedHeroIds.length % 2 === 0 ? awayRoster : homeRoster;
    const ban = pickSmartAiBan({ homeRoster: targetRoster, poolId, unavailableIds: unavailable });
    if (!ban) break;
    bannedHeroIds.push(ban.id);
    unavailable.add(ban.id);
  }

  for (const p of homeRoster) {
    if (!homePicks[p.id]) {
      const picked = pickSmartAiHeroForPlayer({
        player: p,
        poolId,
        unavailableIds: unavailable,
        enemyPickedHeroIds: Object.values(awayPicks),
      });
      if (picked) {
        homePicks[p.id] = picked.id;
        unavailable.add(picked.id);
      }
    }
  }

  for (const p of awayRoster) {
    if (!awayPicks[p.id]) {
      const picked = pickSmartAiHeroForPlayer({
        player: p,
        poolId,
        unavailableIds: unavailable,
        enemyPickedHeroIds: Object.values(homePicks),
      });
      if (picked) {
        awayPicks[p.id] = picked.id;
        unavailable.add(picked.id);
      }
    }
  }

  return { poolId, bannedHeroIds, homePicks, awayPicks };
}
