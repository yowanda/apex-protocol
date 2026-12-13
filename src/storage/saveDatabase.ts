import Dexie, { Table } from 'dexie';
import { createInitialGachaDlcState } from '../core/gachaDlcEngine';
import { createInitialCareerHistoryState } from '../core/leagueEngine';
import { createInitialPlayerCareerState } from '../core/playerCareerEngine';
import { GachaAndDlcState } from '../types/gachaDlc';
import { CURRENT_SCHEMA_VERSION, SaveMetadata, WorldState } from '../types/worldState';

interface SaveSlotRecord {
  saveId: string;
  saveName: string;
  createdAtIso: string;
  updatedAtIso: string;
  payload: WorldState;
}

interface MetaRecord {
  key: string;
  value: unknown;
}

class ApexProtocolDatabase extends Dexie {
  saves!: Table<SaveSlotRecord, string>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super('ApexProtocolEsportsDB');
    this.version(1).stores({
      saves: 'saveId, updatedAtIso',
    });
    this.version(2).stores({
      saves: 'saveId, updatedAtIso',
      meta: 'key',
    });
  }
}

const db = new ApexProtocolDatabase();

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function validateWorldStateShape(raw: unknown): asserts raw is Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Format JSON tidak valid (bukan objek).');
  }
  const obj = raw as Record<string, unknown>;
  const saveMeta = obj.saveMeta as Record<string, unknown> | undefined;
  const date = obj.date as Record<string, unknown> | undefined;
  const mia = obj.mia as Record<string, unknown> | undefined;
  const board = obj.board as Record<string, unknown> | undefined;
  const prng = obj.prng as Record<string, unknown> | undefined;

  if (!saveMeta || typeof saveMeta.saveId !== 'string' || typeof saveMeta.saveName !== 'string') {
    throw new Error('Backup rusak: saveMeta tidak valid.');
  }
  if (!date || !isFiniteNum(date.season) || !isFiniteNum(date.week) || date.season < 1 || date.week < 1) {
    throw new Error('Backup rusak: data kalender tidak valid.');
  }
  if (obj.activeMode !== 'MANAGER_CAREER' && obj.activeMode !== 'PLAYER_CAREER') {
    throw new Error('Backup rusak: activeMode tidak dikenali.');
  }
  if (!obj.organizations || typeof obj.organizations !== 'object' || Array.isArray(obj.organizations)) {
    throw new Error('Backup rusak: daftar organisasi tidak valid.');
  }
  const orgEntries = Object.values(obj.organizations as Record<string, unknown>);
  if (orgEntries.length === 0) {
    throw new Error('Backup rusak: daftar organisasi kosong.');
  }
  for (const o of orgEntries) {
    const org = o as Record<string, unknown>;
    if (
      !org ||
      typeof org.id !== 'string' ||
      typeof org.name !== 'string' ||
      !isFiniteNum(org.budget) ||
      !Array.isArray(org.activeDivisions) ||
      !org.facilities ||
      !Array.isArray(org.sponsors) ||
      !org.rosters ||
      typeof org.rosters !== 'object' ||
      !Array.isArray(org.staffIds)
    ) {
      throw new Error('Backup rusak: struktur salah satu organisasi korup.');
    }
    for (const rList of Object.values(org.rosters as Record<string, unknown>)) {
      if (rList !== undefined && (!Array.isArray(rList) || rList.some((id) => typeof id !== 'string'))) {
        throw new Error('Backup rusak: isi roster organisasi tidak valid.');
      }
    }
  }

  if (!obj.players || typeof obj.players !== 'object' || Array.isArray(obj.players)) {
    throw new Error('Backup rusak: data pemain tidak ditemukan.');
  }
  for (const pRaw of Object.values(obj.players as Record<string, unknown>)) {
    const p = pRaw as Record<string, unknown>;
    const st = p?.stats as Record<string, unknown> | undefined;
    if (
      !p ||
      typeof p.id !== 'string' ||
      !st ||
      !isFiniteNum(st.mechanics) ||
      !isFiniteNum(st.macro) ||
      !isFiniteNum(p.stamina) ||
      !isFiniteNum(p.morale)
    ) {
      throw new Error('Backup rusak: atribut pemain korup atau mengandung NaN.');
    }
  }

  if (!obj.leagues || typeof obj.leagues !== 'object' || Array.isArray(obj.leagues)) {
    throw new Error('Backup rusak: data liga tidak ditemukan.');
  }
  for (const lRaw of Object.values(obj.leagues as Record<string, unknown>)) {
    const lg = lRaw as Record<string, unknown>;
    if (!lg || !Array.isArray(lg.participatingOrgs) || !Array.isArray(lg.schedule)) {
      throw new Error('Backup rusak: struktur liga tidak valid.');
    }
  }

  if (!mia || !isFiniteNum(mia.tensionScore) || !mia.playerProfile || !Array.isArray(mia.currentBriefing)) {
    throw new Error('Backup rusak: data MIA tidak valid.');
  }
  if (!board || !isFiniteNum(board.ceoTrust) || !isFiniteNum(board.managerReputation)) {
    throw new Error('Backup rusak: data BoardConfidence tidak valid.');
  }
  if (!prng || !isFiniteNum(prng.state)) {
    throw new Error('Backup rusak: state PRNG tidak valid.');
  }
  if (!obj.staff || typeof obj.staff !== 'object' || Array.isArray(obj.staff)) {
    throw new Error('Backup rusak: data staf tidak valid.');
  }
  if (obj.playerCareer !== undefined) {
    const pc = obj.playerCareer as Record<string, unknown>;
    if (!pc || typeof pc !== 'object' || !isFiniteNum(pc.personalWealth) || !isFiniteNum(pc.remainingEnergy)) {
      throw new Error('Backup rusak: data playerCareer tidak valid.');
    }
  }
  if (obj.careerHistory !== undefined) {
    const ch = obj.careerHistory as Record<string, unknown>;
    if (!ch || typeof ch !== 'object' || !Array.isArray(ch.trophies) || !Array.isArray(ch.seasons)) {
      throw new Error('Backup rusak: data careerHistory tidak valid.');
    }
  }
  if (typeof obj.schemaVersion === 'number' && obj.schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Versi save (v${obj.schemaVersion}) lebih baru dari aplikasi saat ini (v${CURRENT_SCHEMA_VERSION}).`
    );
  }
}

export function migrateWorldState(raw: Record<string, unknown>): WorldState {
  const working = { ...raw };
  let version = typeof working.schemaVersion === 'number' ? working.schemaVersion : 1;

  if (version < 2) {
    if (!working.careerHistory) {
      working.careerHistory = createInitialCareerHistoryState();
    }
    if (!working.playerCareer) {
      working.playerCareer = createInitialPlayerCareerState();
    }
    version = 2;
  }

  if (!working.gachaDlc) {
    working.gachaDlc = createInitialGachaDlcState();
  }
  working.schemaVersion = CURRENT_SCHEMA_VERSION;
  return working as unknown as WorldState;
}

export async function saveWorldState(state: WorldState): Promise<void> {
  state.saveMeta.updatedAtIso = new Date().toISOString();
  await db.saves.put({
    saveId: state.saveMeta.saveId,
    saveName: state.saveMeta.saveName,
    createdAtIso: state.saveMeta.createdAtIso,
    updatedAtIso: state.saveMeta.updatedAtIso,
    payload: state,
  });
}

export async function loadWorldState(saveId: string): Promise<WorldState | null> {
  const record = await db.saves.get(saveId);
  if (!record) return null;
  validateWorldStateShape(record.payload);
  return migrateWorldState(record.payload as unknown as Record<string, unknown>);
}

export async function listSaveSlots(): Promise<SaveMetadata[]> {
  const records = await db.saves.orderBy('updatedAtIso').reverse().toArray();
  return records.map((r) => ({
    saveId: r.saveId,
    saveName: r.saveName,
    createdAtIso: r.createdAtIso,
    updatedAtIso: r.updatedAtIso,
  }));
}

export async function deleteSaveSlot(saveId: string): Promise<void> {
  await db.saves.delete(saveId);
}

export function exportSaveToJson(state: WorldState): string {
  return JSON.stringify(state, null, 2);
}

export async function importSaveFromJson(jsonString: string): Promise<WorldState> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('File bukan JSON yang valid.');
  }

  validateWorldStateShape(parsed);
  const migrated = migrateWorldState(parsed);

  const existing = await db.saves.get(migrated.saveMeta.saveId);
  if (existing) {
    migrated.saveMeta = {
      ...migrated.saveMeta,
      saveId: `save_imp_${Date.now()}_${Math.floor(Math.random() * 9000 + 1000)}`,
      saveName: `${migrated.saveMeta.saveName} (Imported)`,
    };
  }

  await saveWorldState(migrated);
  return migrated;
}

const GLOBAL_DLC_META_KEY = 'global_gacha_dlc_v1';

export async function loadAccountGachaDlc(): Promise<GachaAndDlcState> {
  try {
    const rec = await db.meta.get(GLOBAL_DLC_META_KEY);
    if (rec && rec.value && typeof rec.value === 'object') {
      const base = createInitialGachaDlcState();
      const stored = rec.value as Partial<GachaAndDlcState>;
      return {
        ...base,
        ...stored,
        ownedTrainers: stored.ownedTrainers ?? {},
        equippedTrainerIds: Array.isArray(stored.equippedTrainerIds) ? stored.equippedTrainerIds : [],
        unlockedDlcIds: Array.isArray(stored.unlockedDlcIds) ? stored.unlockedDlcIds : [],
        scoutedPlayerIds: [],
      };
    }
  } catch {
    // Fallback cleanly if meta table not yet initialized
  }
  return createInitialGachaDlcState();
}

export async function saveAccountGachaDlc(gachaDlc: GachaAndDlcState): Promise<void> {
  const accountScoped: GachaAndDlcState = {
    ...gachaDlc,
    scoutedPlayerIds: [], // Scouted player IDs are specific to each career world
  };
  await db.meta.put({
    key: GLOBAL_DLC_META_KEY,
    value: accountScoped,
  });
}

export function mergeAccountGachaIntoState(
  state: WorldState,
  account: GachaAndDlcState
): void {
  const localScouted = state.gachaDlc?.scoutedPlayerIds ?? [];
  state.gachaDlc = {
    ...account,
    scoutedPlayerIds: localScouted,
  };
}
