import { describe, expect, it } from 'vitest';
import { acceptManagerJobOffer } from '../core/boardEngine';
import { createNewGameWorldState } from '../core/newGameFactory';
import {
  MAX_ACTIVE_SPONSORS,
  renewPlayerContract,
  signSponsorContract,
  SPONSOR_CATALOG,
} from '../core/orgOperations';
import { advanceWeek } from '../core/timeEngine';
import { EVENT_TEMPLATES_99 } from '../data/events/eventPack99';
import { DIVISION_REGISTRY } from '../divisions';
import { applyEventChoice } from '../mia/eventDirector';
import { DivisionId } from '../types/core';
import { WorldState } from '../types/worldState';

const WEEKS_PER_SEASON = 14;
const TARGET_SEASONS = 5;
const TOTAL_WEEKS = WEEKS_PER_SEASON * TARGET_SEASONS;

function assertWorldInvariants(state: WorldState): void {
  expect(Number.isFinite(state.board.ceoTrust)).toBe(true);
  expect(state.board.ceoTrust).toBeGreaterThanOrEqual(0);
  expect(state.board.ceoTrust).toBeLessThanOrEqual(100);

  expect(Number.isFinite(state.mia.tensionScore)).toBe(true);
  expect(state.mia.tensionScore).toBeGreaterThanOrEqual(0);
  expect(state.mia.tensionScore).toBeLessThanOrEqual(100);

  for (const org of Object.values(state.organizations)) {
    expect(Number.isFinite(org.budget)).toBe(true);
    expect(Number.isFinite(org.brandReputation)).toBe(true);
    expect(org.brandReputation).toBeGreaterThanOrEqual(0);
    expect(org.brandReputation).toBeLessThanOrEqual(100);
  }

  for (const p of Object.values(state.players)) {
    expect(Number.isFinite(p.stamina)).toBe(true);
    expect(Number.isFinite(p.morale)).toBe(true);
    expect(p.stamina).toBeGreaterThanOrEqual(0);
    expect(p.stamina).toBeLessThanOrEqual(100);
    expect(p.morale).toBeGreaterThanOrEqual(0);
    expect(p.morale).toBeLessThanOrEqual(100);

    for (const statVal of Object.values(p.stats)) {
      expect(Number.isFinite(statVal)).toBe(true);
      expect(statVal).toBeGreaterThanOrEqual(1);
      expect(statVal).toBeLessThanOrEqual(100);
    }
  }

  for (const league of Object.values(state.leagues)) {
    const uniqueOrgs = new Set(league.participatingOrgs);
    expect(uniqueOrgs.size).toBe(league.participatingOrgs.length);
  }
}

function runAutoManagerMaintenance(state: WorldState): void {
  if (state.board.isUnemployed && state.board.availableJobOffers.length > 0) {
    const accepted = acceptManagerJobOffer(state, state.board.availableJobOffers[0].offerId);
    expect(accepted).toBe(true);
  }

  if (!state.controlledOrgId) return;
  const org = state.organizations[state.controlledOrgId];
  if (!org) return;

  if (org.sponsors.length < MAX_ACTIVE_SPONSORS) {
    const eligibleSponsors = [...SPONSOR_CATALOG]
      .filter(
        (sp) =>
          org.brandReputation >= sp.minReputationRequired &&
          !org.sponsors.some((active) => active.name === sp.name)
      )
      .sort((a, b) => b.weeklyPayout - a.weeklyPayout);

    if (eligibleSponsors.length > 0) {
      signSponsorContract(state, eligibleSponsors[0].id);
    }
  }

  const rosterIds = Object.values(org.rosters).flat().filter((id): id is string => Boolean(id));
  for (const pId of rosterIds) {
    const player = state.players[pId];
    if (!player || player.isRetired) continue;
    if (player.contractWeeksLeft <= 2 && org.budget > player.weeklySalary * 3) {
      renewPlayerContract(state, player.id);
    }
  }
}

describe('APEX PROTOCOL — Headless Engine Verification', () => {
  it('memvalidasi integritas seluruh 99 template Random Event', () => {
    expect(EVENT_TEMPLATES_99).toHaveLength(99);

    const seenIds = new Set<string>();
    for (const tpl of EVENT_TEMPLATES_99) {
      expect(seenIds.has(tpl.id)).toBe(false);
      seenIds.add(tpl.id);
      expect(tpl.choices.length).toBeGreaterThanOrEqual(2);
      expect(tpl.baseWeight).toBeGreaterThan(0);

      const slotKeys = new Set(Object.keys(tpl.slots));
      for (const text of Object.values(tpl.textTemplate)) {
        if (!text) continue;
        const placeholders = [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
        for (const key of placeholders) {
          expect(slotKeys.has(key)).toBe(true);
        }
      }
    }
  });

  it('menyimulasikan 5 musim penuh (70 minggu) tanpa crash, NaN, atau celah siklus', () => {
    const state = createNewGameWorldState({
      saveName: 'Headless 5-Season Stress Test',
      mode: 'MANAGER_CAREER',
      startingDivision: 'moba',
      customOrgName: 'Apex Test Squad',
      customOrgCode: 'ATS',
    });

    const initialPlayerCount = Object.keys(state.players).length;
    let totalEventsTriggered = 0;
    let totalPrizesDistributed = 0;
    let totalTierMovements = 0;
    let totalPatchesReleased = 0;
    let totalRegensSpawned = 0;
    const triggeredEventIds = new Set<string>();

    for (let step = 0; step < TOTAL_WEEKS; step += 1) {
      runAutoManagerMaintenance(state);
      const tick = advanceWeek(state, EVENT_TEMPLATES_99);
      expect(tick.blockedByEvent).toBe(false);

      if (tick.newEvent) {
        totalEventsTriggered += 1;
        triggeredEventIds.add(tick.newEvent.templateId);
        expect(tick.newEvent.resolvedText).not.toMatch(/\{\{\w+\}\}/);

        const choiceIndex = totalEventsTriggered % tick.newEvent.choices.length;
        applyEventChoice(state, tick.newEvent.choices[choiceIndex].id, EVENT_TEMPLATES_99);
        expect(state.pendingEvent).toBeNull();
      }

      totalPrizesDistributed += tick.seasonPrizes.length;
      totalTierMovements += tick.tierMovements.length;
      totalPatchesReleased += tick.seasonalPatches.length;
      totalRegensSpawned += tick.newRegenCount;

      if (state.date.week === 13) {
        for (const org of Object.values(state.organizations)) {
          if (org.id === state.controlledOrgId) continue;
          for (const divId of org.activeDivisions) {
            const rosterSize = (org.rosters[divId] ?? []).length;
            expect(rosterSize).toBeGreaterThanOrEqual(DIVISION_REGISTRY[divId].rosterSize);
          }
        }
      }

      assertWorldInvariants(state);
    }

    expect(state.date.season).toBe(TARGET_SEASONS + 1);
    expect(state.date.week).toBe(1);
    expect(state.careerHistory.seasons).toHaveLength(TARGET_SEASONS);
    expect(totalPrizesDistributed).toBeGreaterThan(0);
    expect(totalTierMovements).toBeGreaterThan(0);
    expect(totalPatchesReleased).toBe(TARGET_SEASONS * Object.keys(DIVISION_REGISTRY).length);
    for (const divId of Object.keys(DIVISION_REGISTRY) as DivisionId[]) {
      expect(state.divisionMeta[divId].activePatch).toBe(`v${TARGET_SEASONS + 1}.0`);
    }
    expect(totalRegensSpawned).toBeGreaterThanOrEqual(TARGET_SEASONS * Object.keys(DIVISION_REGISTRY).length * 2);
    expect(Object.keys(state.players).length).toBe(initialPlayerCount + totalRegensSpawned);
    expect(totalEventsTriggered).toBeGreaterThanOrEqual(4);
    expect(triggeredEventIds.size).toBeGreaterThanOrEqual(3);
  });

  it('menjaga determinisme penuh dengan Seeded PRNG yang sama selama 1 musim', () => {
    const baseState = createNewGameWorldState({
      saveName: 'Determinism Check',
      mode: 'MANAGER_CAREER',
      startingDivision: 'fps',
      customOrgName: 'Mirror Ops',
    });

    const cloneA: WorldState = structuredClone(baseState);
    const cloneB: WorldState = structuredClone(baseState);
    const eventsA: string[] = [];
    const eventsB: string[] = [];

    for (let w = 0; w < WEEKS_PER_SEASON; w += 1) {
      const tickA = advanceWeek(cloneA, EVENT_TEMPLATES_99);
      const tickB = advanceWeek(cloneB, EVENT_TEMPLATES_99);

      if (tickA.newEvent) {
        eventsA.push(tickA.newEvent.templateId);
        applyEventChoice(cloneA, tickA.newEvent.choices[0].id, EVENT_TEMPLATES_99);
      }
      if (tickB.newEvent) {
        eventsB.push(tickB.newEvent.templateId);
        applyEventChoice(cloneB, tickB.newEvent.choices[0].id, EVENT_TEMPLATES_99);
      }
    }

    expect(eventsA).toEqual(eventsB);
    expect(cloneA.organizations['org_user'].budget).toBe(cloneB.organizations['org_user'].budget);
    expect(cloneA.prng.callCount).toBe(cloneB.prng.callCount);
    expect(cloneA.divisionMeta.fps.metaModifiers).toEqual(cloneB.divisionMeta.fps.metaModifiers);
  });
});
