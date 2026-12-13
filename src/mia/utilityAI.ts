import { MiaAdviceItem } from '../types/mia';
import { WorldState } from '../types/worldState';

type UtilityEvaluator = (state: WorldState) => MiaAdviceItem | null;

const evaluateCeoTrustRisk: UtilityEvaluator = (state) => {
  if (state.activeMode !== 'MANAGER_CAREER' || state.board.isUnemployed) return null;

  const { ceoTrust, activeUltimatum } = state.board;
  if (activeUltimatum) {
    return {
      id: 'mia_ceo_ultimatum',
      utilityScore: 0.99,
      mood: 'CRISIS',
      category: 'CAREER',
      title: `Ultimatum CEO Aktif (${activeUltimatum.winsAchieved}/${activeUltimatum.winsRequired} Menang)`,
      message: `Sisa ${activeUltimatum.matchesRemaining} pertandingan untuk menyelamatkan posisimu. Fokus penuh pada taktik divisi utama.`,
      suggestedActionRoute: '/tactics',
    };
  }

  if (ceoTrust >= 45) return null;

  return {
    id: 'mia_ceo_warning',
    utilityScore: Number(Math.min(0.92, (45 - ceoTrust) / 45 + 0.35).toFixed(2)),
    mood: 'WARNING',
    category: 'CAREER',
    title: `Kepercayaan CEO Menurun (${ceoTrust}%)`,
    message:
      'Progres tim mulai mengecewakan manajemen. Segera perbaiki win rate atau stabilkan kas sebelum ultimatum diterbitkan.',
    suggestedActionRoute: '/overview',
  };
};

const evaluateBudgetRunway: UtilityEvaluator = (state) => {
  if (state.activeMode !== 'MANAGER_CAREER' || !state.controlledOrgId) return null;
  const org = state.organizations[state.controlledOrgId];
  if (!org) return null;

  if (org.budget > 12000 && org.sponsors.length > 0) return null;

  return {
    id: 'mia_budget_risk',
    utilityScore: org.budget < 3000 ? 0.94 : 0.72,
    mood: org.budget < 3000 ? 'CRISIS' : 'WARNING',
    category: 'FINANCE',
    title:
      org.sponsors.length === 0
        ? 'Tidak Ada Sponsor Aktif'
        : `Kas Organisasi Menipis ($${org.budget.toLocaleString('en-US')})`,
    message:
      'Segera buka tab Market & Ops untuk mengontrak sponsor baru atau memangkas beban gaji cadangan.',
    suggestedActionRoute: '/overview',
  };
};

const evaluateStaminaBurnout: UtilityEvaluator = (state) => {
  const org = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  if (!org) return null;

  const roster = Object.values(org.rosters)
    .flat()
    .map((id) => (id ? state.players[id] : undefined))
    .filter((p): p is NonNullable<typeof p> => p !== undefined && !p.isRetired);

  const tired = roster.filter((p) => p.stamina < 45);
  if (tired.length === 0) return null;

  return {
    id: 'mia_stamina_warning',
    utilityScore: Number(Math.min(0.9, 0.55 + tired.length * 0.1).toFixed(2)),
    mood: tired.some((p) => p.stamina < 25) ? 'CRISIS' : 'WARNING',
    category: 'ROSTER',
    title: `${tired.length} Pemain Kelelahan (<45% Stamina)`,
    message: `${tired[0].name} berisiko mengalami burnout. Gunakan sesi Pemulihan atau upgrade Gaming House.`,
    suggestedActionRoute: '/overview',
  };
};

const evaluateStaffOpportunity: UtilityEvaluator = (state) => {
  if (state.activeMode !== 'MANAGER_CAREER' || !state.controlledOrgId) return null;
  const org = state.organizations[state.controlledOrgId];
  if (!org || org.staffIds.length > 0) return null;

  return {
    id: 'mia_hire_assistant',
    utilityScore: 0.58,
    mood: 'STRATEGIC',
    category: 'STAFF',
    title: 'Belum Ada Asisten Manajer',
    message:
      'Rekrut Asisten Manajer untuk mengotomatisasi jadwal latihan, scrim, dan media mingguan.',
    suggestedActionRoute: '/staff',
  };
};

const evaluateMetaBaseline: UtilityEvaluator = (state) => {
  const org = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const divId = org?.activeDivisions[0] ?? 'moba';
  const meta = state.divisionMeta[divId];
  const best = meta
    ? Object.entries(meta.metaModifiers).sort((a, b) => b[1] - a[1])[0]
    : null;

  return {
    id: 'mia_meta_insight',
    utilityScore: 0.42,
    mood: 'ANALYTICAL',
    category: 'TACTICS',
    title: `Analisis Patch ${meta?.activePatch ?? 'v1.0'} (${divId.toUpperCase()})`,
    message: best
      ? `Taktik paling efektif saat ini adalah ${best[0]} (${Math.round(best[1] * 100)}% efektivitas).`
      : 'Skuad dalam kondisi stabil. Siap menghadapi jadwal liga pekan ini.',
    suggestedActionRoute: '/tactics',
  };
};

const ALL_EVALUATORS: readonly UtilityEvaluator[] = [
  evaluateCeoTrustRisk,
  evaluateBudgetRunway,
  evaluateStaminaBurnout,
  evaluateStaffOpportunity,
  evaluateMetaBaseline,
];

export function evaluateMiaBriefing(state: WorldState): MiaAdviceItem[] {
  const items = ALL_EVALUATORS.map((fn) => fn(state))
    .filter((item): item is MiaAdviceItem => item !== null)
    .sort((a, b) => b.utilityScore - a.utilityScore)
    .slice(0, 3);

  state.mia.currentBriefing = items;
  return items;
}
