// APEX PROTOCOL — penyimpanan lokal (localStorage) & ekspor/impor JSON
import { CURRENT_SCHEMA_VERSION, type WorldState } from './types';

const SAVE_KEY = 'apex-protocol-save';

export function saveGame(state: WorldState): void {
  state.saveMeta.updatedAtIso = new Date().toISOString();
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Penyimpanan penuh/tidak tersedia — abaikan agar game tetap jalan.
  }
}

export function loadGame(): WorldState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return importJson(raw);
  } catch {
    return null;
  }
}

export function deleteSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // abaikan
  }
}

export function exportJson(state: WorldState): string {
  return JSON.stringify(state, null, 2);
}

export function importJson(json: string): WorldState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Berkas save tidak valid: bukan JSON yang benar.');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Berkas save tidak valid: struktur tidak dikenal.');
  }
  const state = parsed as Partial<WorldState>;
  if (state.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Versi save tidak cocok (save: ${String(state.schemaVersion)}, game: ${CURRENT_SCHEMA_VERSION}). Save lama tidak bisa dimuat.`,
    );
  }
  if (!state.organizations || !state.players || !state.date || !state.mia) {
    throw new Error('Berkas save tidak lengkap: data dunia hilang.');
  }
  return state as WorldState;
}
