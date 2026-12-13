// MIA Contextual Event Director — roll event mingguan kontekstual + terapkan pilihan
import { EVENT_PACK } from '../data/events';
import { Prng } from '../core/prng';
import type {
  DivisionId, HydratedEventInstance, OrganizationEntity, PlayerEntity,
  ProgressionTier, RandomEventTemplate, SlotResolverType, WorldState,
} from '../types';

const DIVISION_NAMES: Record<DivisionId, string> = {
  moba: 'MOBA', fps: 'Tactical FPS', battle_royale: 'Battle Royale',
};

export function absoluteWeek(state: WorldState): number {
  return (state.date.season - 1) * 14 + state.date.week;
}

function userOrg(state: WorldState): OrganizationEntity | null {
  return state.controlledOrgId ? state.organizations[state.controlledOrgId] ?? null : null;
}

function userRoster(state: WorldState, org: OrganizationEntity | null): PlayerEntity[] {
  if (!org) return [];
  const ids = new Set<string>();
  for (const div of org.activeDivisions) for (const id of org.rosters[div] ?? []) ids.add(id);
  if (state.controlledPlayerId) ids.add(state.controlledPlayerId);
  return [...ids].map((id) => state.players[id]).filter((p): p is PlayerEntity => !!p && !p.isRetired);
}

function tierRank(tier: ProgressionTier): number {
  return tier === 4 ? 4 : 4 - tier; // Legacy 4 > Global 1 > Regional 2 > Amateur 3
}

function conditionsMet(state: WorldState, org: OrganizationEntity | null,
  roster: PlayerEntity[], tpl: RandomEventTemplate): boolean {
  const c = tpl.conditions;
  if (org) {
    if (c.minTier !== undefined && tierRank(org.tier) < tierRank(c.minTier)) return false;
    if (c.maxTier !== undefined && tierRank(org.tier) > tierRank(c.maxTier)) return false;
    if (c.minDivisions !== undefined && org.activeDivisions.length < c.minDivisions) return false;
    if (c.minOrgReputation !== undefined && org.brandReputation < c.minOrgReputation) return false;
  } else if (c.minDivisions !== undefined || c.minOrgReputation !== undefined) return false;
  if (c.maxStaminaBelow !== undefined) {
    if (roster.length === 0) return false;
    if (Math.min(...roster.map((p) => p.stamina)) >= c.maxStaminaBelow) return false;
  }
  const flags = new Set(state.mia.activeFlags.map((f) => f.flag));
  if (c.requiredFlags?.some((f) => !flags.has(f))) return false;
  if (c.excludedFlags?.some((f) => flags.has(f))) return false;
  return true;
}

function dynamicConditionMet(state: WorldState, org: OrganizationEntity | null,
  roster: PlayerEntity[], condition: string): boolean {
  switch (condition) {
    case 'BUDGET_LOW': return !!org && org.budget < 10000;
    case 'MORALE_LOW':
      return roster.length > 0 && roster.reduce((s, p) => s + p.morale, 0) / roster.length < 45;
    case 'WIN_STREAK': case 'LOSS_STREAK': {
      const rates = Object.values(state.mia.playerProfile.recentWinRateByDiv)
        .filter((v): v is number => typeof v === 'number');
      if (rates.length === 0) return false;
      const avg = rates.reduce((s, v) => s + v, 0) / rates.length;
      return condition === 'WIN_STREAK' ? avg > 0.65 : avg < 0.35;
    }
    case 'HIGH_TENSION': return state.mia.tensionScore > 0.65;
    default: return false;
  }
}

function resolveSlot(state: WorldState, org: OrganizationEntity | null, roster: PlayerEntity[],
  type: SlotResolverType, prng: Prng): string | number {
  const star = roster.length
    ? [...roster].sort((a, b) => b.reputation - a.reputation)[0] : null;
  const others = Object.values(state.organizations).filter((o) => o.id !== org?.id);
  switch (type) {
    case 'RANDOM_STAR_PLAYER': return star?.name ?? 'bintang tim';
    case 'RANDOM_ROSTER_PLAYER':
      return roster.length ? prng.pick(roster).name : 'salah satu pemain';
    case 'RANDOM_RIVAL_ORG':
      return others.length ? prng.pick(others).name : 'organisasi rival';
    case 'RANDOM_HIGHER_TIER_ORG': {
      const higher = org ? others.filter((o) => tierRank(o.tier) > tierRank(org.tier)) : others;
      const pool = higher.length ? higher : others;
      return pool.length ? prng.pick(pool).name : 'tim tier atas';
    }
    case 'ACTIVE_DIVISION': {
      const divs = org?.activeDivisions ?? [];
      return divs.length ? DIVISION_NAMES[prng.pick(divs)] : 'MOBA';
    }
    case 'CALC_BUDGET_15PCT': return Math.round((org?.budget ?? 0) * 0.15);
    case 'CALC_SALARY_X2': return (star?.weeklySalary ?? 0) * 2;
  }
}

function interpolate(text: string, slots: Record<string, string | number>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
    name in slots ? String(slots[name]) : `{{${name}}}`);
}

export function rollWeeklyEvent(state: WorldState, prng: Prng): HydratedEventInstance | null {
  const mia = state.mia;
  if (state.pendingEvent) return null;
  const chance = mia.weeksSinceLastEvent >= 3 ? 1 : mia.weeksSinceLastEvent >= 2 ? 0.7 : 0.35;
  const org = userOrg(state);
  const roster = userRoster(state, org);
  const now = absoluteWeek(state);

  const eligible = EVENT_PACK.filter((tpl) =>
    tpl.modes.includes(state.activeMode)
    && !(tpl.isUnique && mia.completedUniqueEvents.includes(tpl.id))
    && (mia.eventCooldowns[tpl.id] === undefined || now - mia.eventCooldowns[tpl.id] >= tpl.cooldownWeeks)
    && conditionsMet(state, org, roster, tpl));

  if (eligible.length === 0 || !prng.chance(chance)) {
    mia.weeksSinceLastEvent++;
    return null;
  }

  const tension = Math.min(1, Math.max(0, mia.tensionScore));
  const weights = eligible.map((tpl) => {
    let w = tpl.baseWeight;
    for (const mod of tpl.dynamicModifiers ?? []) {
      if (dynamicConditionMet(state, org, roster, mod.condition)) w *= mod.multiplyWeight;
    }
    if (tpl.category === 'FRICTION' || tpl.category === 'HEALTH_BURNOUT') w *= 0.7 + tension;
    else if (tpl.category === 'OPPORTUNITY') w *= Math.max(0.2, 1.3 - tension * 0.6);
    return Math.max(0.01, w);
  });

  const tpl = prng.weightedPick(eligible, weights);
  const resolvedSlots: Record<string, string | number> = {};
  for (const [name, type] of Object.entries(tpl.slots)) {
    resolvedSlots[name] = resolveSlot(state, org, roster, type, prng);
  }
  const rawText = tpl.textTemplate[state.activeMode]
    ?? tpl.textTemplate.PLAYER_CAREER ?? tpl.textTemplate.MANAGER_CAREER ?? tpl.title;

  const instance: HydratedEventInstance = {
    instanceId: `${tpl.id}-s${state.date.season}w${state.date.week}`,
    templateId: tpl.id, category: tpl.category, title: tpl.title,
    resolvedText: interpolate(rawText, resolvedSlots),
    resolvedSlots, choices: tpl.choices,
    triggeredAtSeason: state.date.season, triggeredAtWeek: state.date.week,
  };
  state.pendingEvent = instance;
  mia.weeksSinceLastEvent = 0;
  mia.eventCooldowns[tpl.id] = now;
  return instance;
}

/** Evaluasi ekspresi budgetDelta aman tanpa eval: [-]slotName[*|/angka] atau angka murni. */
export function evaluateBudgetDelta(
  delta: number | string, slots: Record<string, string | number>): number {
  if (typeof delta === 'number') return delta;
  const m = delta.trim().match(/^(-)?(\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*)(?:\s*([*/])\s*(\d+(?:\.\d+)?))?$/);
  if (!m) return 0;
  const [, sign, base, op, operand] = m;
  let value: number;
  if (/^\d/.test(base)) value = parseFloat(base);
  else {
    const slot = slots[base];
    value = typeof slot === 'number' ? slot : 0;
  }
  if (op && operand) value = op === '*' ? value * parseFloat(operand) : value / parseFloat(operand);
  return Math.round(sign ? -value : value);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function applyEventChoice(state: WorldState, choiceId: string): string {
  const pending = state.pendingEvent;
  if (!pending) return 'Tidak ada event yang menunggu keputusan.';
  const choice = pending.choices.find((c) => c.id === choiceId) ?? pending.choices[0];
  const fx = choice.effects;
  const org = userOrg(state);
  const roster = userRoster(state, org);
  const changes: string[] = [];

  if (fx.budgetDelta !== undefined && org) {
    const delta = evaluateBudgetDelta(fx.budgetDelta, pending.resolvedSlots);
    if (delta !== 0) {
      org.budget += delta;
      changes.push(`anggaran ${delta > 0 ? '+' : ''}${delta.toLocaleString('id-ID')} kredit`);
    }
  }
  if (fx.reputationDelta && org) {
    org.brandReputation = clamp(org.brandReputation + fx.reputationDelta, 0, 100);
    changes.push(`reputasi brand ${fx.reputationDelta > 0 ? '+' : ''}${fx.reputationDelta}`);
  }
  if (fx.moraleDelta) {
    for (const p of roster) p.morale = clamp(p.morale + fx.moraleDelta, 0, 100);
    changes.push(`moral tim ${fx.moraleDelta > 0 ? '+' : ''}${fx.moraleDelta}`);
  }
  if (fx.staminaDelta) {
    for (const p of roster) p.stamina = clamp(p.stamina + fx.staminaDelta, 0, 100);
    changes.push(`stamina tim ${fx.staminaDelta > 0 ? '+' : ''}${fx.staminaDelta}`);
  }
  if (fx.rivalRelationDelta && org) {
    const rivalName = Object.values(pending.resolvedSlots)
      .find((v): v is string => typeof v === 'string'
        && Object.values(state.organizations).some((o) => o.name === v && o.id !== org.id));
    const rival = rivalName
      ? Object.values(state.organizations).find((o) => o.name === rivalName) : undefined;
    if (rival) {
      org.rivalRelations[rival.id] = clamp(
        (org.rivalRelations[rival.id] ?? 0) + fx.rivalRelationDelta, -100, 100);
      changes.push(`hubungan dengan ${rival.name} ${fx.rivalRelationDelta > 0 ? '+' : ''}${fx.rivalRelationDelta}`);
    }
  }
  if (choice.profileShift) {
    const profile = state.mia.playerProfile;
    for (const key of ['riskAppetite', 'commercialFocus', 'discipline'] as const) {
      const shift = choice.profileShift[key];
      if (shift !== undefined) profile[key] = clamp(profile[key] + shift, 0, 1);
    }
  }
  if (choice.spawnFlag) {
    const flag = interpolate(choice.spawnFlag.flagTemplate, pending.resolvedSlots);
    const totalWeeks = absoluteWeek(state) + choice.spawnFlag.durationWeeks;
    state.mia.activeFlags.push({
      flag,
      expiresAtSeason: Math.floor((totalWeeks - 1) / 14) + 1,
      expiresAtWeek: ((totalWeeks - 1) % 14) + 1,
    });
  }
  const tensionDelta = pending.category === 'FRICTION' || pending.category === 'HEALTH_BURNOUT' ? 0.08
    : pending.category === 'OPPORTUNITY' ? -0.06
    : pending.category === 'ECONOMY' ? 0.03 : 0.02;
  state.mia.tensionScore = clamp(state.mia.tensionScore + tensionDelta, 0, 1);

  const tpl = EVENT_PACK.find((t) => t.id === pending.templateId);
  if (tpl?.isUnique && !state.mia.completedUniqueEvents.includes(tpl.id)) {
    state.mia.completedUniqueEvents.push(tpl.id);
  }
  state.pendingEvent = null;

  const summary = changes.length
    ? `${pending.title}: kamu memilih "${choice.label}". Dampak: ${changes.join(', ')}.`
    : `${pending.title}: kamu memilih "${choice.label}". Tidak ada dampak langsung.`;
  state.log.push(summary);
  return summary;
}
