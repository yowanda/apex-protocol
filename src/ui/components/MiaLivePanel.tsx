import React from 'react';
import { MiaAdviceItem, MiaMood } from '../../types/mia';
import { DelegationReport } from '../../types/staff';
import { MiaAvatar } from './MiaAvatar';

interface MiaLivePanelProps {
  briefing: MiaAdviceItem[];
  tensionScore: number;
  fairDifficultyLabel?: string;
  delegationLogs: DelegationReport[];
  onNavigate?: (tab: 'OVERVIEW' | 'SQUAD' | 'STAFF' | 'MATCH') => void;
}

const MOOD_STYLES: Record<MiaMood, string> = {
  CRISIS: 'border-rose-400/80 bg-rose-950/60 text-rose-100',
  WARNING: 'border-amber-400/80 bg-amber-950/55 text-amber-100',
  STRATEGIC: 'border-sky-400/70 bg-blue-950/75 text-sky-100',
  ANALYTICAL: 'border-indigo-400/70 bg-indigo-950/70 text-indigo-100',
  CONFIDENT: 'border-emerald-400/70 bg-emerald-950/60 text-emerald-100',
};

export const MiaLivePanel: React.FC<MiaLivePanelProps> = ({
  briefing,
  tensionScore,
  fairDifficultyLabel = 'BALANCED',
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
    <aside className="bs-panel flex h-full flex-col gap-4 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-3 border-b-2 border-blue-400/30 pb-3">
        <div className="flex items-center gap-3">
          <MiaAvatar mood={topMood} size={48} />
          <div>
            <span className="-skew-x-6 inline-block rounded bg-yellow-300 px-1.5 py-0.2 text-[9px] font-black text-slate-950 uppercase">
              AI TRAINER
            </span>
            <h2 className="mt-0.5 text-sm font-black tracking-wide text-white uppercase">
              COACH MIA
            </h2>
          </div>
        </div>
        <div className="rounded-xl border border-sky-400/40 bg-slate-950/80 px-2.5 py-1 text-right">
          <span className="block text-[9px] font-bold text-sky-300 uppercase">
            {fairDifficultyLabel.replace('_', ' ')}
          </span>
          <span className="font-mono text-xs font-black text-yellow-300">Hype {tensionScore}</span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {briefing.map((item) => (
          <div
            key={item.id}
            className={`rounded-2xl border-2 p-3 shadow-sm transition ${MOOD_STYLES[item.mood]}`}
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="-skew-x-6 rounded bg-black/35 px-1.5 py-0.5 text-[9px] font-black tracking-wider uppercase">
                {item.category} · {item.mood}
              </span>
              <span className="font-mono text-[10px] font-bold opacity-85">
                P{(item.utilityScore * 100).toFixed(0)}
              </span>
            </div>
            <h3 className="text-xs font-black text-white">{item.title}</h3>
            <p className="mt-1 text-[11px] leading-relaxed opacity-95">{item.message}</p>
            {item.suggestedActionRoute && onNavigate && (
              <button
                type="button"
                onClick={() => handleQuickRoute(item.suggestedActionRoute)}
                className="mt-2 rounded-lg bg-yellow-300 px-2.5 py-1 text-[10px] font-black text-slate-950 uppercase hover:bg-yellow-200"
              >
                Go Now →
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="mt-auto border-t border-blue-400/30 pt-3">
        <h3 className="mb-2 text-[10px] font-black tracking-wider text-yellow-300 uppercase">
          📋 Assistant Reports
        </h3>
        {delegationLogs.length === 0 ? (
          <p className="text-xs text-blue-300/75">Belum ada tugas rutin yang didelegasikan.</p>
        ) : (
          <ul className="space-y-2">
            {delegationLogs.map((log, idx) => (
              <li
                key={`${log.staffId}_${log.task}_${idx}`}
                className="bs-subcard rounded-xl p-2.5 text-[11px] text-blue-100"
              >
                <span className="font-black text-yellow-300">[{log.division.toUpperCase()}]</span>{' '}
                {log.summary}
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
};
