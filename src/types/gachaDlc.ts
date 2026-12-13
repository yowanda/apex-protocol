import { DivisionId, PlayerId } from './core';

export type GachaRarity = 'UR' | 'SSR' | 'SR' | 'R';
export type GachaBannerId = 'TRAINER' | 'SCOUT';
export type StadiumThemeId = 'DEFAULT' | 'NEON_TOKYO' | 'WINTER_DOME';

export type DlcPackId =
  | 'dlc_theme_neon'
  | 'dlc_theme_winter'
  | 'dlc_story_worlds'
  | 'dlc_scenario_bankrupt'
  | 'dlc_scenario_rookie'
  | 'dlc_sandbox_editor';

export type TrainerBonusType = 'MECHANICS' | 'MACRO' | 'XP_BOOST' | 'RECOVERY' | 'MORALE';

export interface TrainerCardDefinition {
  id: string;
  name: string;
  title: string;
  rarity: GachaRarity;
  specialty: DivisionId | 'ALL';
  bonusType: TrainerBonusType;
  baseBonusValue: number; // e.g., 4 means +4% at Lv.1 (fair & bounded)
  accentColor: string;
  icon: string;
  bio: string;
}

export interface OwnedTrainerCard {
  trainerId: string;
  level: number; // 1..5 (Limit Break via duplicates)
  copies: number;
}

export interface DlcPackDefinition {
  id: DlcPackId;
  category: 'THEME' | 'STORY' | 'SCENARIO' | 'QOL';
  title: string;
  subtitle: string;
  description: string;
  costGems: number;
  icon: string;
  themeId?: StadiumThemeId;
}

export interface GachaPullResultItem {
  banner: GachaBannerId;
  rarity: GachaRarity;
  title: string;
  subtitle: string;
  isNew: boolean;
  isDuplicateUpgrade?: boolean;
  newLevel?: number;
  shardsGained?: number;
  trainerId?: string;
  playerId?: PlayerId;
  accentColor: string;
}

export interface GachaAndDlcState {
  apexGems: number;
  starShards: number;
  totalPulls: number;
  pityCounterUr: number;  // Guaranteed UR at 50
  pityCounterSsr: number; // Guaranteed SSR+ at 10
  ownedTrainers: Record<string, OwnedTrainerCard>;
  equippedTrainerIds: string[]; // Max 3 trainers in active deck
  scoutedPlayerIds: PlayerId[];
  unlockedDlcIds: DlcPackId[];
  activeStadiumTheme: StadiumThemeId;
}
