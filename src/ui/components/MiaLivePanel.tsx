import React from 'react';
import { MiaAdviceItem, MiaMood } from '../../types/mia';
import { DelegationReport } from '../../types/staff';
import { MiaAvatar } from './MiaAvatar';

interface MiaLivePanelProps {
  briefing: MiaAdviceItem[];
  tensionScore: number;
  delegationLogs: DelegationReport[];
  onNavigate?: (tab: 'OVERVIEW' | 'SQUAD' | 'STAFF' | 'MATCH') => void;
}

const MOOD_STYLES: Record<MiaMood, string> = {
  CRISIS: 'border-rose-500/70 bg-rose-950/40 text-rose-200',
  WARNING: 'border-amber-500/70 bg-amber-950/40 text-amber-200',
  STRATEGIC: 'border-cyan-500/70 bg-cyan-950/40 text-cyan-200',
  ANALYTICAL: 'border-indigo-500/70 bg-indigo-950/40 text-indigo-200',
  CONFIDENT: 'border-emerald-500/70 bg-emerald-950/40 text-emerald-200',
};

export const MiaLivePanel: React.FC<MiaLivePanelProps> = ({
  briefing,
  tensionScore,
  delegationLogs,
  onNavigate,
}) => {
  const topMood: MiaMood = briefing[0]?.mood ?? 'STRATEGIC';

  const handleQuickRoute = (route?: string) => {
    if (!route || !onNavigate) return;
    if (route.includes('staff')) onNavigate('STAFF');
    else if (route.includes('tactics')) onNavigate('MATCH');
    else onNavigate('OVERVIEW');
  };

  return (
    <aside className="flex h-full flex-col gap-4 rounded-2xl border border-slate-800/90 bg-slate-900/90 p-4 backdrop-blur">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <MiaAvatar mood={topMood} size={42} />
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-black tracking-wider text-cyan-400 uppercase">
              MIA CO-PILOT
            </h2>
            <p className="text-[11px] text-slate-400">Live Tactical & Utility AI</p>
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-right">
          <span className="block text-[9px] text-slate-500 uppercase">Tension</span>
          <span className="font-mono text-xs font-bold text-cyan-300">{tensionScore}/100</span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {briefing.map((item) => (
          <div
            key={item.id}
            className={`rounded-xl border p-3 transition ${MOOD_STYLES[item.mood]}`}
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold tracking-wider uppercase opacity-80">
                {item.category} · {item.mood}
              </span>
              <span className="rounded bg-black/35 px-1.5 py-0.5 text-[10px] font-mono">
                P{(item.utilityScore * 100).toFixed(0)}
              </span>
            </div>
            <h3 className="text-xs font-bold">{item.title}</h3>
            <p className="mt-1 text-[11px] leading-relaxed opacity-90">{item.message}</p>
            {item.suggestedActionRoute && onNavigate && (
              <button
                type="button"
                onClick={() => handleQuickRoute(item.suggestedActionRoute)}
                className="mt-2 rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20"
              >
                Tindak Lanjuti →
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="mt-auto border-t border-slate-800 pt-3">
        <h3 className="mb-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
          Laporan Asisten Minggu Ini
        </h3>
        {delegationLogs.length === 0 ? (
          <p className="text-xs text-slate-500">Belum ada tugas rutin yang didelegasikan.</p>
        ) : (
          <ul className="space-y-2">
            {delegationLogs.map((log, idx) => (
              <li
                key={`${log.staffId}_${log.task}_${idx}`}
                className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-slate-300"
              >
                <span className="font-bold text-cyan-300">[{log.division.toUpperCase()}]</span>{' '}
                {log.summary}
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
};
