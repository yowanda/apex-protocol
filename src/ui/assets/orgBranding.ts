export interface OrgBrandTheme {
  primary: string;
  secondary: string;
  accent: string;
  crestShape: 'SHIELD' | 'HEX' | 'DIAMOND' | 'WING';
  emblem: 'BOLT' | 'CROWN' | 'STAR' | 'SWORD' | 'EYE' | 'WING';
}

const PRESET_THEMES: Record<string, OrgBrandTheme> = {
  org_user: {
    primary: '#06b6d4',
    secondary: '#0f172a',
    accent: '#34d399',
    crestShape: 'HEX',
    emblem: 'BOLT',
  },
  org_ai_1: {
    primary: '#f43f5e',
    secondary: '#1e1b4b',
    accent: '#fbbf24',
    crestShape: 'WING',
    emblem: 'WING',
  },
  org_ai_2: {
    primary: '#f97316',
    secondary: '#18181b',
    accent: '#fde047',
    crestShape: 'SHIELD',
    emblem: 'SWORD',
  },
  org_ai_3: {
    primary: '#a855f7',
    secondary: '#0f172a',
    accent: '#38bdf8',
    crestShape: 'DIAMOND',
    emblem: 'STAR',
  },
  org_ai_4: {
    primary: '#10b981',
    secondary: '#064e3b',
    accent: '#a7f3d0',
    crestShape: 'HEX',
    emblem: 'EYE',
  },
  org_ai_5: {
    primary: '#eab308',
    secondary: '#1c1917',
    accent: '#fef08a',
    crestShape: 'SHIELD',
    emblem: 'CROWN',
  },
};

const PALETTE_POOL: OrgBrandTheme[] = [
  { primary: '#3b82f6', secondary: '#0f172a', accent: '#93c5fd', crestShape: 'SHIELD', emblem: 'BOLT' },
  { primary: '#ec4899', secondary: '#1e1b4b', accent: '#f9a8d4', crestShape: 'HEX', emblem: 'STAR' },
  { primary: '#14b8a6', secondary: '#042f2e', accent: '#5eead4', crestShape: 'DIAMOND', emblem: 'EYE' },
  { primary: '#ef4444', secondary: '#1c1917', accent: '#fca5a5', crestShape: 'WING', emblem: 'SWORD' },
  { primary: '#8b5cf6', secondary: '#1e1b4b', accent: '#ddd6fe', crestShape: 'SHIELD', emblem: 'CROWN' },
];

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getOrgBrandTheme(orgId?: string | null): OrgBrandTheme {
  if (!orgId) {
    return {
      primary: '#64748b',
      secondary: '#0f172a',
      accent: '#cbd5e1',
      crestShape: 'SHIELD',
      emblem: 'STAR',
    };
  }
  if (PRESET_THEMES[orgId]) return PRESET_THEMES[orgId];
  return PALETTE_POOL[hashString(orgId) % PALETTE_POOL.length];
}
