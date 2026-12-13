export interface StatGradeInfo {
  grade: 'S+' | 'S' | 'A+' | 'A' | 'B' | 'C' | 'D';
  pillClass: string;
  textClass: string;
  barClass: string;
}

export function getStatGrade(value: number): StatGradeInfo {
  if (value >= 90) {
    return {
      grade: 'S+',
      pillClass: 'bg-gradient-to-b from-yellow-300 to-amber-500 text-slate-950 border-yellow-200',
      textClass: 'text-yellow-300',
      barClass: 'bg-gradient-to-r from-yellow-300 via-amber-400 to-orange-400',
    };
  }
  if (value >= 82) {
    return {
      grade: 'S',
      pillClass: 'bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 border-amber-200',
      textClass: 'text-amber-300',
      barClass: 'bg-gradient-to-r from-amber-400 to-orange-500',
    };
  }
  if (value >= 74) {
    return {
      grade: 'A+',
      pillClass: 'bg-gradient-to-b from-rose-400 to-pink-600 text-white border-rose-200',
      textClass: 'text-rose-300',
      barClass: 'bg-gradient-to-r from-rose-400 to-pink-500',
    };
  }
  if (value >= 66) {
    return {
      grade: 'A',
      pillClass: 'bg-gradient-to-b from-sky-400 to-blue-600 text-white border-sky-200',
      textClass: 'text-sky-300',
      barClass: 'bg-gradient-to-r from-sky-400 to-blue-500',
    };
  }
  if (value >= 56) {
    return {
      grade: 'B',
      pillClass: 'bg-gradient-to-b from-emerald-400 to-green-600 text-slate-950 border-emerald-200',
      textClass: 'text-emerald-300',
      barClass: 'bg-gradient-to-r from-emerald-400 to-green-500',
    };
  }
  if (value >= 46) {
    return {
      grade: 'C',
      pillClass: 'bg-gradient-to-b from-indigo-400 to-indigo-600 text-white border-indigo-300',
      textClass: 'text-indigo-200',
      barClass: 'bg-gradient-to-r from-indigo-400 to-indigo-500',
    };
  }
  return {
    grade: 'D',
    pillClass: 'bg-slate-600 text-white border-slate-400',
    textClass: 'text-slate-300',
    barClass: 'bg-slate-500',
  };
}

export interface PlayerRarityInfo {
  tier: 'UR' | 'SSR' | 'SR' | 'R';
  ringHex: string;
  bgFrom: string;
  bgTo: string;
  badgeClass: string;
  cardBorderClass: string;
  isHolo: boolean;
}

export function getPlayerRarity(ovr: number, potential: number): PlayerRarityInfo {
  if (ovr >= 82 || potential >= 94) {
    return {
      tier: 'UR',
      ringHex: '#facc15',
      bgFrom: '#7c2d12',
      bgTo: '#1e1b4b',
      badgeClass: 'bg-gradient-to-r from-yellow-300 via-amber-400 to-rose-400 text-slate-950 border-yellow-100',
      cardBorderClass: 'border-amber-400/80 shadow-[0_6px_0_rgba(120,53,15,0.65)]',
      isHolo: true,
    };
  }
  if (ovr >= 72 || potential >= 88) {
    return {
      tier: 'SSR',
      ringHex: '#f472b6',
      bgFrom: '#581c87',
      bgTo: '#0f172a',
      badgeClass: 'bg-gradient-to-r from-fuchsia-400 to-rose-500 text-white border-pink-200',
      cardBorderClass: 'border-fuchsia-400/70 shadow-[0_6px_0_rgba(88,28,135,0.65)]',
      isHolo: true,
    };
  }
  if (ovr >= 60) {
    return {
      tier: 'SR',
      ringHex: '#38bdf8',
      bgFrom: '#0c4a6e',
      bgTo: '#0f172a',
      badgeClass: 'bg-gradient-to-r from-sky-400 to-blue-600 text-white border-sky-200',
      cardBorderClass: 'border-sky-400/65 shadow-[0_6px_0_rgba(12,74,110,0.65)]',
      isHolo: false,
    };
  }
  return {
    tier: 'R',
    ringHex: '#4ade80',
    bgFrom: '#064e3b',
    bgTo: '#0f172a',
    badgeClass: 'bg-gradient-to-r from-emerald-400 to-green-600 text-slate-950 border-emerald-200',
    cardBorderClass: 'border-emerald-400/50 shadow-[0_5px_0_rgba(6,78,59,0.6)]',
    isHolo: false,
  };
}
