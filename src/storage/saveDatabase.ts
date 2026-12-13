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
  const parsed = JSON.parse(jsonString) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || !parsed.saveMeta || !parsed.organizations) {
    throw new Error('Struktur JSON bukan file backup APEX PROTOCOL yang valid.');
  }
  const migrated = migrateWorldState(parsed);
  await saveWorldState(migrated);
  return migrated;
}
