import {
  DLC_PACK_CATALOG,
  GACHA_MULTI_COST,
  GACHA_SINGLE_COST,
  MAX_EQUIPPED_TRAINERS,
  TRAINER_BY_ID,
  TRAINER_CATALOG,
} from '../data/gachaDlcCatalog';
import { DIVISION_REGISTRY } from '../divisions';
import { clamp } from '../divisions/helpers';
import { DivisionId, PlayerId } from '../types/core';
import {
  DlcPackId,
  GachaAndDlcState,
  GachaBannerId,
  GachaPullResultItem,
  GachaRarity,
  StadiumThemeId,
} from '../types/gachaDlc';
import { WorldState } from '../types/worldState';
import { generateProceduralPlayer } from './playerGenerator';
import { SeededRng } from './prng';

export function createInitialGachaDlcState(): GachaAndDlcState {
  return {
    apexGems: 1200,
    starShards: 0,
    totalPulls: 0,
    pityCounterUr: 0,
    pityCounterSsr: 0,
    ownedTrainers: {},
    equippedTrainerIds: [],
    scoutedPlayerIds: [],
    unlockedDlcIds: [],
    activeStadiumTheme: 'DEFAULT',
  };
}

export function ensureGachaDlcState(state: WorldState): GachaAndDlcState {
  if (!state.gachaDlc) {
    state.gachaDlc = createInitialGachaDlcState();
  }
  return state.gachaDlc;
}

export function awardApexGems(state: WorldState, amount: number): void {
  const gd = ensureGachaDlcState(state);
  gd.apexGems = Math.max(0, gd.apexGems + Math.round(amount));
}

function rollRarityWithPity(gd: GachaAndDlcState, rng: SeededRng): GachaRarity {
  gd.totalPulls += 1;
  gd.pityCounterUr += 1;
  gd.pityCounterSsr += 1;

  // Hard Pity UR at 50 pulls
  if (gd.pityCounterUr >= 50) {
    gd.pityCounterUr = 0;
    gd.pityCounterSsr = 0;
    return 'UR';
  }
  // Soft/Hard Pity SSR+ every 10 pulls
  if (gd.pityCounterSsr >= 10) {
    gd.pityCounterSsr = 0;
    const hitUr = rng.next() < 0.15;
    if (hitUr) {
      gd.pityCounterUr = 0;
      return 'UR';
    }
    return 'SSR';
  }

  // Transparent Base Rates: UR 2%, SSR 8%, SR 30%, R 60%
  const r = rng.next();
  if (r < 0.02) {
    gd.pityCounterUr = 0;
    gd.pityCounterSsr = 0;
    return 'UR';
  }
  if (r < 0.1) {
    gd.pityCounterSsr = 0;
    return 'SSR';
  }
  if (r < 0.4) {
    return 'SR';
  }
  return 'R';
}

const RARITY_COLOR: Record<GachaRarity, string> = {
  UR: '#facc15',
  SSR: '#f472b6',
  SR: '#38bdf8',
  R: '#4ade80',
};

const SHARDS_BY_RARITY: Record<GachaRarity, number> = {
  UR: 100,
  SSR: 50,
  SR: 25,
  R: 10,
};

export function pullGachaBanner(
  state: WorldState,
  banner: GachaBannerId,
  count: 1 | 10,
  rng: SeededRng
): GachaPullResultItem[] {
  const gd = ensureGachaDlcState(state);
  const cost = count === 10 ? GACHA_MULTI_COST : GACHA_SINGLE_COST;

  if (gd.apexGems < cost) {
    throw new Error(
      `Apex Gems tidak cukup. Butuh ${cost.toLocaleString('en-US')} Gems (tersedia ${gd.apexGems.toLocaleString('en-US')}).`
    );
  }

  gd.apexGems -= cost;
  const results: GachaPullResultItem[] = [];
  const org = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const targetDivs: DivisionId[] =
    org && org.activeDivisions.length > 0
      ? org.activeDivisions
      : (Object.keys(DIVISION_REGISTRY) as DivisionId[]);

  for (let i = 0; i < count; i += 1) {
    const rarity = rollRarityWithPity(gd, rng);

    if (banner === 'TRAINER') {
      const pool = TRAINER_CATALOG.filter((t) => t.rarity === rarity);
      const picked = rng.pick(pool) ?? TRAINER_CATALOG[0];
      const existing = gd.ownedTrainers[picked.id];

      if (!existing) {
        gd.ownedTrainers[picked.id] = {
          trainerId: picked.id,
          level: 1,
          copies: 1,
        };
        // Auto-equip jika slot Training Deck masih ada ruang
        if (gd.equippedTrainerIds.length < MAX_EQUIPPED_TRAINERS) {
          gd.equippedTrainerIds.push(picked.id);
        }
        results.push({
          banner: 'TRAINER',
          rarity: picked.rarity,
          title: picked.name,
          subtitle: `${picked.title} · +${picked.baseBonusValue}% ${picked.bonusType}`,
          isNew: true,
          trainerId: picked.id,
          accentColor: picked.accentColor,
        });
      } else {
        existing.copies += 1;
        const leveledUp = existing.level < 5;
        if (leveledUp) existing.level += 1;
        const shards = SHARDS_BY_RARITY[picked.rarity];
        gd.starShards += shards;

        results.push({
          banner: 'TRAINER',
          rarity: picked.rarity,
          title: picked.name,
          subtitle: leveledUp
            ? `LIMIT BREAK → Lv.${existing.level} (+${shards} Shards)`
            : `MAX Lv.5 Duplicate (+${shards} Star Shards)`,
          isNew: false,
          isDuplicateUpgrade: leveledUp,
          newLevel: existing.level,
          shardsGained: shards,
          trainerId: picked.id,
          accentColor: picked.accentColor,
        });
      }
    } else {
      // Fair Academy Scout Gacha: produces 16-18yo prospects in Free Agent pool (subject to normal salary & roster rules!)
      const divId = rng.pick(targetDivs) ?? 'moba';
      const mod = DIVISION_REGISTRY[divId];
      const role = rng.pick(mod.roles) ?? mod.roles[0];
      const pId: PlayerId = `plr_gacha_s${state.date.season}_${gd.totalPulls}_${rng.nextInt(100, 999)}`;

      const prospect = generateProceduralPlayer({
        id: pId,
        division: divId,
        role,
        orgId: null,
        tier: rarity === 'UR' ? 2 : 3,
        rng,
        isUserWonderkid: rarity === 'UR' || rarity === 'SSR',
      });

      prospect.age = rng.nextInt(16, 18);
      if (rarity === 'UR') {
        prospect.potential = rng.nextInt(90, 96);
        prospect.traits = ['ACADEMY_UR', 'ROOKIE_PRODIGY'];
      } else if (rarity === 'SSR') {
        prospect.potential = rng.nextInt(84, 91);
        prospect.traits = ['ACADEMY_SSR', 'ROOKIE_PRODIGY'];
      } else if (rarity === 'SR') {
        prospect.potential = rng.nextInt(76, 85);
        prospect.traits = ['ACADEMY_SR'];
      } else {
        prospect.potential = rng.nextInt(68, 78);
        prospect.traits = ['ACADEMY_R'];
      }

      state.players[pId] = prospect;
      gd.scoutedPlayerIds = [pId, ...gd.scoutedPlayerIds].slice(0, 30);

      results.push({
        banner: 'SCOUT',
        rarity,
        title: prospect.name,
        subtitle: `${mod.displayName} · ${role} · Age ${prospect.age} · PA ${prospect.potential} (Free Agent)`,
        isNew: true,
        playerId: pId,
        accentColor: RARITY_COLOR[rarity],
      });
    }
  }

  return results;
}

export function toggleEquipTrainer(state: WorldState, trainerId: string): void {
  const gd = ensureGachaDlcState(state);
  if (!gd.ownedTrainers[trainerId]) {
    throw new Error('Kartu Trainer belum dimiliki.');
  }

  if (gd.equippedTrainerIds.includes(trainerId)) {
    gd.equippedTrainerIds = gd.equippedTrainerIds.filter((id) => id !== trainerId);
    return;
  }

  if (gd.equippedTrainerIds.length >= MAX_EQUIPPED_TRAINERS) {
    throw new Error(`Maksimal ${MAX_EQUIPPED_TRAINERS} Trainer aktif di Training Deck.`);
  }
  gd.equippedTrainerIds.push(trainerId);
}

export interface EquippedTrainerBonuses {
  trainingSuccessBonus: number; // 0 .. 0.18
  xpMultiplier: number;         // 1.0 .. 1.35
  recoveryBonus: number;        // 0 .. 12
  moraleBonus: number;          // 0 .. 8
}

export function getEquippedTrainerBonuses(state: WorldState): EquippedTrainerBonuses {
  const gd = state.gachaDlc;
  if (!gd || gd.equippedTrainerIds.length === 0) {
    return { trainingSuccessBonus: 0, xpMultiplier: 1.0, recoveryBonus: 0, moraleBonus: 0 };
  }

  let trainingSuccessPct = 0;
  let xpPct = 0;
  let recovery = 0;
  let morale = 0;

  for (const id of gd.equippedTrainerIds) {
    const owned = gd.ownedTrainers[id];
    const def = TRAINER_BY_ID[id];
    if (!owned || !def) continue;
    // Level 1..5 scales bonus gently (1.0x -> 1.6x)
    const lvScale = 1 + (owned.level - 1) * 0.15;
    const val = def.baseBonusValue * lvScale;

    if (def.bonusType === 'MECHANICS' || def.bonusType === 'MACRO') {
      trainingSuccessPct += val;
    } else if (def.bonusType === 'XP_BOOST') {
      xpPct += val;
    } else if (def.bonusType === 'RECOVERY') {
      recovery += Math.round(val);
    } else if (def.bonusType === 'MORALE') {
      morale += Math.round(val);
    }
  }

  return {
    trainingSuccessBonus: clamp(trainingSuccessPct / 100, 0, 0.18),
    xpMultiplier: clamp(1 + xpPct / 100, 1.0, 1.35),
    recoveryBonus: clamp(recovery, 0, 12),
    moraleBonus: clamp(morale, 0, 8),
  };
}

export function unlockDlcPack(state: WorldState, packId: DlcPackId): string {
  const gd = ensureGachaDlcState(state);
  const pack = DLC_PACK_CATALOG.find((p) => p.id === packId);
  if (!pack) throw new Error('Paket DLC tidak ditemukan.');

  if (gd.unlockedDlcIds.includes(packId)) {
    throw new Error(`${pack.title} sudah terbuka.`);
  }
  if (gd.apexGems < pack.costGems) {
    throw new Error(
      `Apex Gems tidak cukup untuk ${pack.title} (butuh ${pack.costGems} Gems).`
    );
  }

  gd.apexGems -= pack.costGems;
  gd.unlockedDlcIds.push(packId);

  if (pack.themeId) {
    gd.activeStadiumTheme = pack.themeId;
  }

  return `${pack.title} berhasil dibuka!`;
}

export function setActiveStadiumTheme(state: WorldState, themeId: StadiumThemeId): void {
  const gd = ensureGachaDlcState(state);
  if (themeId === 'NEON_TOKYO' && !gd.unlockedDlcIds.includes('dlc_theme_neon')) {
    throw new Error('Buka DLC Neon Tokyo Stadium terlebih dahulu.');
  }
  if (themeId === 'WINTER_DOME' && !gd.unlockedDlcIds.includes('dlc_theme_winter')) {
    throw new Error('Buka DLC Frost Peak Winter Dome terlebih dahulu.');
  }
  gd.activeStadiumTheme = themeId;
}

export interface SandboxEditPayload {
  orgName?: string;
  orgCode?: string;
  playerId?: PlayerId;
  playerName?: string;
}

export function applySandboxEdit(state: WorldState, payload: SandboxEditPayload): string {
  const gd = ensureGachaDlcState(state);
  if (!gd.unlockedDlcIds.includes('dlc_sandbox_editor')) {
    throw new Error('Buka DLC Commissioner Sandbox Editor terlebih dahulu.');
  }

  const org = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  if (org && payload.orgName?.trim()) {
    org.name = payload.orgName.trim().slice(0, 32);
  }
  if (org && payload.orgCode?.trim()) {
    org.shortCode = payload.orgCode.trim().toUpperCase().slice(0, 4);
  }
  if (payload.playerId && payload.playerName?.trim()) {
    const plr = state.players[payload.playerId];
    if (!plr) throw new Error('Pemain tidak ditemukan.');
    plr.name = payload.playerName.trim().slice(0, 32);
    return `Nama pemain diperbarui menjadi ${plr.name}.`;
  }

  return 'Perubahan Sandbox Editor tersimpan!';
}
