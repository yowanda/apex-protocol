import { EventId, GameMode, ProgressionTier } from './core';
import { PlayerBehaviorProfile } from './mia';

export type EventCategory =
  | 'OPPORTUNITY'
  | 'FRICTION'
  | 'HEALTH_BURNOUT'
  | 'ECONOMY'
  | 'WILDCARD';

export type SlotResolverType =
  | 'RANDOM_STAR_PLAYER'
  | 'RANDOM_ROSTER_PLAYER'
  | 'RANDOM_RIVAL_ORG'
  | 'RANDOM_HIGHER_TIER_ORG'
  | 'ACTIVE_DIVISION'
  | 'CALC_BUDGET_15PCT'
  | 'CALC_SALARY_X2';

export interface EventChoiceEffect {
  budgetDelta?: number | string;
  moraleDelta?: number;
  staminaDelta?: number;
  reputationDelta?: number;
  rivalRelationDelta?: number;
  scrimEfficiencyDelta?: number;
  addFlag?: { flag: string; durationWeeks: number };
}

export interface EventChoice {
  id: string;
  label: string;
  effects: EventChoiceEffect;
  profileShift?: Partial<
    Pick<PlayerBehaviorProfile, 'riskAppetite' | 'commercialFocus' | 'discipline'>
  >;
}

export interface EventCondition {
  minTier?: ProgressionTier;
  requiredFlag?: string;
  unique?: boolean;
}

export interface DynamicWeightModifier {
  condition: 'BUDGET_LOW' | 'MORALE_LOW' | 'STAMINA_LOW' | 'WIN_STREAK';
  multiplyWeight: number;
}

export interface RandomEventTemplate {
  id: EventId;
  title: string;
  category: EventCategory;
  modes: GameMode[];
  cooldownWeeks: number;
  baseWeight: number;
  conditions?: EventCondition;
  dynamicModifiers?: DynamicWeightModifier[];
  slots: Record<string, SlotResolverType>;
  textTemplate: Partial<Record<GameMode, string>>;
  choices: EventChoice[];
}

export interface HydratedEventInstance {
  instanceId: string;
  templateId: EventId;
  title: string;
  category: EventCategory;
  resolvedText: string;
  resolvedSlots: Record<string, string | number>;
  choices: EventChoice[];
  triggeredAtSeason: number;
  triggeredAtWeek: number;
}
