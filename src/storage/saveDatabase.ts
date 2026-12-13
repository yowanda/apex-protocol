import Dexie, { Table } from 'dexie';
import { createInitialCareerHistoryState } from '../core/leagueEngine';
import { createInitialPlayerCareerState } from '../core/playerCareerEngine';
import { CURRENT_SCHEMA_VERSION, SaveMetadata, WorldState } from '../types/worldState';

interface SaveSlotRecord {
  saveId: string;
  saveName: string;
  createdAtIso: string;
  updatedAtIso: string;
  payload: WorldState;
}

class ApexProtocolDatabase extends Dexie {
  saves!: Table<SaveSlotRecord, string>;

  constructor() {
    super('ApexProtocolEsportsDB');
    this.version(1).stores({
      saves: 'saveId, updatedAtIso',
    });
  }
}

const db = new ApexProtocolDatabase();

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
  if (!date || typeof date.season !== 'number' || typeof date.week !== 'number') {
    throw new Error('Backup rusak: data kalender tidak valid.');
  }
  if (!obj.organizations || typeof obj.organizations !== 'object' || Object.keys(obj.organizations as object).length === 0) {
    throw new Error('Backup rusak: daftar organisasi kosong/tidak valid.');
  }
  if (!obj.players || typeof obj.players !== 'object') {
    throw new Error('Backup rusak: data pemain tidak ditemukan.');
  }
  if (!obj.leagues || typeof obj.leagues !== 'object') {
    throw new Error('Backup rusak: data liga tidak ditemukan.');
  }
  if (!mia || typeof mia.tensionScore !== 'number' || !mia.playerProfile) {
    throw new Error('Backup rusak: data MIA tidak valid.');
  }
  if (!board || typeof board.ceoTrust !== 'number') {
    throw new Error('Backup rusak: data BoardConfidence tidak valid.');
  }
  if (!prng || typeof prng.state !== 'number') {
    throw new Error('Backup rusak: state PRNG tidak valid.');
  }
  if (typeof obj.schemaVersion === 'number' && obj.schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(`Versi save (v${obj.schemaVersion}) lebih baru dari aplikasi saat ini (v${CURRENT_SCHEMA_VERSION}).`);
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

  // Hindari menimpa slot saveId eksisting secara diam-diam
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
