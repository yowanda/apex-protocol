import { SeededRng } from '../core/prng';
import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { GameDate, ProgressionTier } from '../types/core';
import {
  HydratedEventInstance,
  RandomEventTemplate,
  SlotResolverType,
} from '../types/event';
import { WorldState } from '../types/worldState';

const WEEKS_PER_SEASON = 14;

export function getAbsoluteWeek(date: GameDate): number {
  return (date.season - 1) * WEEKS_PER_SEASON + date.week;
}

function tierRank(tier: ProgressionTier): number {
  // 3=Amateur(1), 2=Regional(2), 1=Global(3), 4=Legacy(4)
  if (tier === 3) return 1;
  if (tier === 2) return 2;
  if (tier === 1) return 3;
  return 4;
}

function resolveSlotValue(
  slotType: SlotResolverType,
  state: WorldState,
  rng: SeededRng
): string | number {
  const org = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const roster = org
    ? Array.from(new Set(Object.values(org.rosters).flat().filter((id): id is string => Boolean(id))))
        .map((id) => state.players[id])
        .filter((p): p is NonNullable<typeof p> => p !== undefined && !p.isRetired && p.orgId === org.id)
    : [];

  switch (slotType) {
    case 'RANDOM_STAR_PLAYER': {
      const sorted = [...roster].sort((a, b) => b.stats.mechanics - a.stats.mechanics);
      return sorted[0]?.name ?? 'Bintang Utama';
    }
    case 'RANDOM_ROSTER_PLAYER': {
      return rng.pick(roster)?.name ?? 'Pemain Inti';
    }
    case 'RANDOM_RIVAL_ORG': {
      const rivals = Object.values(state.organizations).filter((o) => o.id !== org?.id);
      return rng.pick(rivals)?.name ?? 'Tim Rival';
    }
    case 'RANDOM_HIGHER_TIER_ORG': {
      const myRank = org ? tierRank(org.tier) : 1;
      const higher = Object.values(state.organizations).filter(
        (o) => o.id !== org?.id && tierRank(o.tier) >= myRank
      );
      const fallback = Object.values(state.organizations).filter((o) => o.id !== org?.id);
      return (rng.pick(higher) ?? rng.pick(fallback))?.name ?? 'Organisasi Elit';
    }
    case 'ACTIVE_DIVISION': {
      const div = org ? rng.pick(org.activeDivisions) ?? 'moba' : 'moba';
      return DIVISION_REGISTRY[div].displayName;
    }
    case 'CALC_BUDGET_15PCT': {
      const base = org ? Math.max(1500, Math.round(Math.abs(org.budget) * 0.15)) : 2500;
      return Math.min(18000, base);
    }
    case 'CALC_SALARY_X2': {
      const avgSal =
        roster.length > 0
          ? roster.reduce((s, p) => s + p.weeklySalary, 0) / roster.length
          : 1000;
      return Math.max(1200, Math.round(avgSal * 2));
    }
  }
}

function evaluateDynamicAmount(
  expr: number | string,
  resolvedSlots: Record<string, string | number>
): number {
  if (typeof expr === 'number') return expr;
  const trimmed = expr.trim();
  const sign = trimmed.startsWith('-') ? -1 : 1;
  const clean = trimmed.replace(/^[-+]/, '');
  const [slotKey, multRaw] = clean.split('*');
  const baseVal = Number(resolvedSlots[slotKey] ?? 0);
  const mult = multRaw ? Number(multRaw) : 1;
  if (!Number.isFinite(baseVal) || !Number.isFinite(mult)) return 0;
  return Math.round(sign * baseVal * mult);
}

const MIN_WEEKS_BETWEEN_PROGRESSION_EVENTS = 5;

export function rollWeeklyEvent(
  state: WorldState,
  templates: readonly RandomEventTemplate[],
  rng: SeededRng
): HydratedEventInstance | null {
  if (state.pendingEvent || state.board.isUnemployed) return state.pendingEvent;
  // Event progresi langka tidak mengganggu fase Off-Season
  if (state.date.phase === 'OFF_SEASON') return null;

  const mia = state.mia;
  mia.weeksSinceLastEvent += 1;

  // Jeda minimal 5 minggu agar event tetap terasa langka, berkesan, dan tidak spam
  if (mia.weeksSinceLastEvent < MIN_WEEKS_BETWEEN_PROGRESSION_EVENTS) {
    mia.tensionScore = clamp(mia.tensionScore + 2, 0, 100);
    return null;
  }

  // Kurva peluang langka & fair (~1-2 event progresi penting per musim 14 minggu)
  const weeksOverMin = mia.weeksSinceLastEvent - MIN_WEEKS_BETWEEN_PROGRESSION_EVENTS;
  const triggerChance = clamp(
    0.08 + weeksOverMin * 0.055 + (mia.tensionScore / 100) * 0.06,
    0.06,
    0.42
  );

  if (rng.next() > triggerChance) {
    mia.tensionScore = clamp(mia.tensionScore + 2, 0, 100);
    return null;
  }

  const absWeek = getAbsoluteWeek(state.date);
  const org = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const myTierRank = org ? tierRank(org.tier) : 1;

  const roster = org
    ? Array.from(new Set(Object.values(org.rosters).flat().filter((id): id is string => Boolean(id))))
        .map((id) => state.players[id])
        .filter((p): p is NonNullable<typeof p> => p !== undefined && !p.isRetired && p.orgId === org.id)
    : [];
  const avgMorale =
    roster.length > 0 ? roster.reduce((s, p) => s + p.morale, 0) / roster.length : 70;
  const avgStamina =
    roster.length > 0 ? roster.reduce((s, p) => s + p.stamina, 0) / roster.length : 80;

  const eligible = templates.filter((tpl) => {
    if (!tpl.modes.includes(state.activeMode)) return false;
    if (tpl.conditions?.unique && mia.completedUniqueEvents.includes(tpl.id)) return false;
    if (tpl.conditions?.minTier && myTierRank < tierRank(tpl.conditions.minTier)) return false;
    if (
      tpl.conditions?.requiredFlag &&
      !mia.activeFlags.some((f) => f.flag === tpl.conditions?.requiredFlag)
    ) {
      return false;
    }
    const cdUntil = mia.eventCooldowns[tpl.id] ?? 0;
    return absWeek >= cdUntil;
  });

  if (eligible.length === 0) return null;

  const winRates = Object.values(mia.playerProfile.recentWinRateByDiv).filter(
    (v): v is number => v !== undefined
  );
  const avgWr =
    winRates.length > 0 ? winRates.reduce((s, v) => s + v, 0) / winRates.length : 0.5;
  const isStruggling = avgWr < 0.38 || Boolean(org && org.budget < 8000);

  const weighted = eligible.map((tpl) => {
    let w = tpl.baseWeight;

    // Prioritaskan event progresi langka (unique / opportunity) agar terasa bermakna
    if (tpl.conditions?.unique || tpl.category === 'OPPORTUNITY') {
      w *= 1.35;
    }

    // Fair-play guard: saat pemain sedang terpuruk, kurangi spam krisis negatif & buka peluang bangkit
    if (isStruggling) {
      if (tpl.category === 'FRICTION' || tpl.category === 'HEALTH_BURNOUT') {
        w *= 0.45;
      } else if (tpl.category === 'OPPORTUNITY') {
        w *= 1.4;
      }
    }

    for (const mod of tpl.dynamicModifiers ?? []) {
      if (mod.condition === 'BUDGET_LOW' && org && org.budget < 12000) w *= mod.multiplyWeight;
      if (mod.condition === 'MORALE_LOW' && avgMorale < 50) w *= mod.multiplyWeight;
      if (mod.condition === 'STAMINA_LOW' && avgStamina < 50) w *= mod.multiplyWeight;
    }
    return { tpl, weight: Math.max(1, w) };
  });

  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
  let roll = rng.next() * totalWeight;
  let picked = weighted[0].tpl;
  for (const item of weighted) {
    roll -= item.weight;
    if (roll <= 0) {
      picked = item.tpl;
      break;
    }
  }

  const resolvedSlots: Record<string, string | number> = {};
  for (const [key, resolver] of Object.entries(picked.slots)) {
    resolvedSlots[key] = resolveSlotValue(resolver, state, rng);
  }

  const rawText =
    picked.textTemplate[state.activeMode] ??
    Object.values(picked.textTemplate)[0] ??
    picked.title;

  const resolvedText = rawText.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const val = resolvedSlots[key];
    if (typeof val === 'number') return `$${val.toLocaleString('en-US')}`;
    return val !== undefined ? String(val) : key;
  });

  const instance: HydratedEventInstance = {
    instanceId: `ev_${state.date.season}_${state.date.week}_${picked.id}`,
    templateId: picked.id,
    title: picked.title,
    category: picked.category,
    resolvedText,
    resolvedSlots,
    choices: picked.choices,
    triggeredAtSeason: state.date.season,
    triggeredAtWeek: state.date.week,
  };

  state.pendingEvent = instance;
  mia.weeksSinceLastEvent = 0;
  mia.eventCooldowns[picked.id] = absWeek + picked.cooldownWeeks;
  mia.tensionScore = clamp(mia.tensionScore - 12, 10, 100);
  if (picked.conditions?.unique && !mia.completedUniqueEvents.includes(picked.id)) {
    mia.completedUniqueEvents.push(picked.id);
  }

  return instance;
}

export function applyEventChoice(
  state: WorldState,
  choiceId: string,
  _templates?: readonly RandomEventTemplate[]
): void {
  const event = state.pendingEvent;
  if (!event) return;

  const choice = event.choices.find((c) => c.id === choiceId);
  if (!choice) throw new Error(`Pilihan event tidak valid: ${choiceId}`);
  const eff = choice.effects;
  const org = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const roster = org
    ? Array.from(new Set(Object.values(org.rosters).flat().filter((id): id is string => Boolean(id))))
        .map((id) => state.players[id])
        .filter((p): p is NonNullable<typeof p> => p !== undefined && !p.isRetired && p.orgId === org.id)
    : [];

  if (eff.budgetDelta !== undefined) {
    const rawAmount = evaluateDynamicAmount(eff.budgetDelta, event.resolvedSlots);
    if (state.activeMode === 'MANAGER_CAREER' && org) {
      org.budget += rawAmount;
    } else if (state.activeMode === 'PLAYER_CAREER') {
      const scaledPersonal = clamp(Math.round(rawAmount * 0.25), -3500, 4500);
      state.playerCareer.personalWealth = Math.max(
        0,
        state.playerCareer.personalWealth + scaledPersonal
      );
    }
  }

  if (eff.reputationDelta !== undefined) {
    if (org) {
      org.brandReputation = clamp(org.brandReputation + eff.reputationDelta, 0, 100);
    }
    if (state.controlledPlayerId && state.players[state.controlledPlayerId]) {
      const plr = state.players[state.controlledPlayerId];
      plr.reputation = clamp(plr.reputation + eff.reputationDelta, 0, 100);
    }
  }

  const targetPlayerName = event.resolvedSlots['target'];
  const targetedRoster =
    typeof targetPlayerName === 'string'
      ? roster.filter((p) => p.name === targetPlayerName)
      : [];
  const affectedPlayers = targetedRoster.length > 0 ? targetedRoster : roster;

  if (eff.moraleDelta || eff.staminaDelta) {
    for (const p of affectedPlayers) {
      if (eff.moraleDelta) p.morale = clamp(p.morale + eff.moraleDelta, 0, 100);
      if (eff.staminaDelta) {
        p.stamina = clamp(p.stamina + eff.staminaDelta, 0, 100);
        if (eff.staminaDelta < 0 && p.stamina <= 15) {
          state.mia.playerProfile.burnoutIncidents += 1;
        }
      }
    }
  }

  // Eksekusi rivalRelationDelta dan tandai otomatis sebagai Nemesis jika relasi <= -40
  if (org && eff.rivalRelationDelta) {
    const rivalName = String(event.resolvedSlots['rival'] ?? '');
    const rivalOrg = Object.values(state.organizations).find(
      (o) => o.id !== org.id && o.name === rivalName
    );
    if (rivalOrg) {
      const nextRel = clamp(
        (org.rivalRelations[rivalOrg.id] ?? 0) + eff.rivalRelationDelta,
        -100,
        100
      );
      org.rivalRelations[rivalOrg.id] = nextRel;
      if (nextRel <= -40 && !state.mia.nemesisOrgs.includes(rivalOrg.id)) {
        state.mia.nemesisOrgs.push(rivalOrg.id);
      }
    }
  }

  // Eksekusi scrimEfficiencyDelta sebagai peningkatan makro/synergy nyata pada roster
  if (eff.scrimEfficiencyDelta && eff.scrimEfficiencyDelta !== 0) {
    const statStep = eff.scrimEfficiencyDelta > 0 ? 1 : -1;
    const slotDivDisplay = String(event.resolvedSlots['div'] ?? '');
    const matchedDiv = (Object.keys(DIVISION_REGISTRY) as Array<keyof typeof DIVISION_REGISTRY>).find(
      (d) => DIVISION_REGISTRY[d].displayName === slotDivDisplay
    );
    const activeDiv = matchedDiv ?? org?.activeDivisions[0];
    const scrimTargets =
      targetedRoster.length > 0
        ? targetedRoster
        : activeDiv
          ? roster.filter((p) => p.division === activeDiv)
          : roster;
    for (const player of scrimTargets) {
      player.stats.macro = clamp(player.stats.macro + statStep, 1, player.potential);
    }
  }

  if (eff.addFlag) {
    const expAbs = getAbsoluteWeek(state.date) + eff.addFlag.durationWeeks;
    const expSeason = Math.floor((expAbs - 1) / WEEKS_PER_SEASON) + 1;
    const expWeek = ((expAbs - 1) % WEEKS_PER_SEASON) + 1;
    state.mia.activeFlags.push({
      flag: eff.addFlag.flag,
      expiresAtSeason: expSeason,
      expiresAtWeek: expWeek,
    });
  }

  if (choice.profileShift) {
    const prof = state.mia.playerProfile;
    if (choice.profileShift.riskAppetite) {
      prof.riskAppetite = clamp(prof.riskAppetite + choice.profileShift.riskAppetite, 0, 1);
    }
    if (choice.profileShift.commercialFocus) {
      prof.commercialFocus = clamp(
        prof.commercialFocus + choice.profileShift.commercialFocus,
        0,
        1
      );
    }
    if (choice.profileShift.discipline) {
      prof.discipline = clamp(prof.discipline + choice.profileShift.discipline, 0, 1);
    }
  }

  state.pendingEvent = null;
}
