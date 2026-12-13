// MIA Progress Director — patch meta off-season + directive COUNTER_META
import { Prng } from '../core/prng';
import type { DivisionId, WorldState } from '../types';

const DIVISION_NAMES: Record<DivisionId, string> = {
  moba: 'MOBA', fps: 'Tactical FPS', battle_royale: 'Battle Royale',
};

function bumpPatch(patch: string): string {
  const m = patch.match(/^v(\d+)\.(\d+)$/i);
  if (!m) return 'v1.1';
  const major = parseInt(m[1], 10);
  const minor = parseInt(m[2], 10) + 1;
  return minor >= 10 ? `v${major + 1}.0` : `v${major}.${minor}`;
}

export function applyOffSeasonPatch(state: WorldState, prng: Prng): string[] {
  const notes: string[] = [];
  const profile = state.mia.playerProfile;

  for (const div of Object.keys(state.divisionMeta) as DivisionId[]) {
    const meta = state.divisionMeta[div];
    const oldPatch = meta.activePatch;
    meta.activePatch = bumpPatch(oldPatch);
    meta.lastPatchSeason = state.date.season;

    const tactics = Object.keys(meta.metaModifiers);
    for (const tactic of tactics) {
      meta.metaModifiers[tactic] = Math.round((0.8 + prng.next() * 0.4) * 100) / 100;
    }
    notes.push(`Patch ${DIVISION_NAMES[div]} ${oldPatch} → ${meta.activePatch}: meta diacak ulang.`);

    const winRate = profile.recentWinRateByDiv[div];
    const fav = profile.preferredStyleByDiv[div];
    if (winRate !== undefined && winRate > 0.75 && fav && fav in meta.metaModifiers) {
      const nerfed = Math.round((0.75 + prng.next() * 0.1) * 100) / 100;
      meta.metaModifiers[fav] = nerfed;
      const buffed: string[] = [];
      for (const tactic of tactics) {
        if (tactic === fav) continue;
        meta.metaModifiers[tactic] = Math.round(
          Math.min(1.25, meta.metaModifiers[tactic] + 0.05 + prng.next() * 0.1) * 100) / 100;
        buffed.push(tactic);
      }
      state.mia.activeDirectives.push({
        id: `directive-counter-meta-${div}-s${state.date.season}`,
        type: 'COUNTER_META', targetDivision: div,
        reason: `Win rate ${(winRate * 100).toFixed(0)}% di ${DIVISION_NAMES[div]} dengan taktik "${fav}" memicu penyeimbangan meta.`,
        triggerSeason: state.date.season, triggerWeek: state.date.week, status: 'EXECUTED',
      });
      notes.push(
        `MIA mendeteksi dominasi: taktik "${fav}" di ${DIVISION_NAMES[div]} di-nerf ke modifier ${nerfed.toFixed(2)}, `
        + `taktik lain (${buffed.join(', ')}) di-buff. Saatnya gaya cadangan.`);
    } else {
      const best = tactics.sort((a, b) => meta.metaModifiers[b] - meta.metaModifiers[a])[0];
      if (best) {
        notes.push(`Taktik terkuat patch ini di ${DIVISION_NAMES[div]}: "${best}" (modifier ${meta.metaModifiers[best].toFixed(2)}).`);
      }
    }
  }

  state.mia.patchNotes = notes;
  return notes;
}
