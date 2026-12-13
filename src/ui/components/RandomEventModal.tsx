import React from 'react';
import { clamp } from '../../divisions/helpers';
import { GameMode } from '../../types/core';
import { HydratedEventInstance } from '../../types/event';
import { MiaAvatar } from './MiaAvatar';

interface RandomEventModalProps {
  event: HydratedEventInstance;
  activeMode: GameMode;
  busy: boolean;
  onResolve: (choiceId: string) => void;
}

const CATEGORY_BADGE: Record<HydratedEventInstance['category'], string> = {
  OPPORTUNITY: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  FRICTION: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  HEALTH_BURNOUT: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  ECONOMY: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  WILDCARD: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
};

function formatResolvedBudget(
  expr: number | string,
  slots: Record<string, string | number>,
  activeMode: GameMode
): string {
  let rawTotal = 0;
  if (typeof expr === 'number') {
    rawTotal = expr;
  } else {
    const trimmed = expr.trim();
    const sign = trimmed.startsWith('-') ? -1 : 1;
    const clean = trimmed.replace(/^[-+]/, '');
    const [slotKey, multRaw] = clean.split('*');
    const baseVal = Number(slots[slotKey] ?? 0);
    const mult = multRaw ? Number(multRaw) : 1;
    if (!Number.isFinite(baseVal) || !Number.isFinite(mult)) return String(expr);
    rawTotal = Math.round(sign * baseVal * mult);
  }

  const finalTotal =
    activeMode === 'PLAYER_CAREER'
      ? clamp(Math.round(rawTotal * 0.25), -3500, 4500)
      : rawTotal;
  return `${finalTotal >= 0 ? '+' : '-'}$${Math.abs(finalTotal).toLocaleString('en-US')}`;
}

export const RandomEventModal: React.FC<RandomEventModalProps> = ({
  event,
  activeMode,
  busy,
  onResolve,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4">
      <div className="bs-panel-gold bs-speedlines animate-pop-bounce flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl">
        <div className="overflow-y-auto p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <span
              className={`rounded-full border px-3 py-0.5 text-xs font-bold tracking-wider uppercase ${CATEGORY_BADGE[event.category]}`}
            >
              {event.category.replace('_', ' ')}
            </span>
            <span className="text-xs text-slate-400">
              Season {event.triggeredAtSeason} · Week {event.triggeredAtWeek}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <MiaAvatar mood={event.category === 'FRICTION' || event.category === 'HEALTH_BURNOUT' ? 'WARNING' : 'CONFIDENT'} size={50} />
            <h2 className="text-xl font-black italic tracking-tight text-yellow-300 drop-shadow">{event.title}</h2>
          </div>
          <p className="mt-3 rounded-lg border border-slate-800 bg-slate-950/80 p-4 text-sm leading-relaxed text-slate-200">
            {event.resolvedText}
          </p>

          <div className="mt-5 flex flex-col gap-3">
            {event.choices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                disabled={busy}
                onClick={() => onResolve(choice.id)}
                className="group flex flex-col rounded-2xl border-2 border-blue-400/50 bg-blue-950/85 p-3.5 text-left shadow-[0_4px_0_rgba(5,12,34,0.7)] transition hover:-translate-y-0.5 hover:border-yellow-300 disabled:opacity-50"
              >
                <span className="text-sm font-semibold text-white group-hover:text-cyan-300">
                  {choice.label}
                </span>
                <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-slate-400">
                  {choice.effects.budgetDelta !== undefined && (
                    <span className="rounded bg-slate-950 px-2 py-0.5 font-mono text-emerald-300">
                      {activeMode === 'PLAYER_CAREER' ? 'Tabungan' : 'Kas'}:{' '}
                      {formatResolvedBudget(
                        choice.effects.budgetDelta,
                        event.resolvedSlots,
                        activeMode
                      )}
                    </span>
                  )}
                  {choice.effects.moraleDelta !== undefined && (
                    <span className="rounded bg-slate-950 px-2 py-0.5">
                      Moral:{' '}
                      {choice.effects.moraleDelta > 0
                        ? `+${choice.effects.moraleDelta}`
                        : choice.effects.moraleDelta}
                    </span>
                  )}
                  {choice.effects.staminaDelta !== undefined && (
                    <span className="rounded bg-slate-950 px-2 py-0.5">
                      Stamina:{' '}
                      {choice.effects.staminaDelta > 0
                        ? `+${choice.effects.staminaDelta}`
                        : choice.effects.staminaDelta}
                    </span>
                  )}
                  {choice.effects.reputationDelta !== undefined && (
                    <span className="rounded bg-slate-950 px-2 py-0.5">
                      Reputasi:{' '}
                      {choice.effects.reputationDelta > 0
                        ? `+${choice.effects.reputationDelta}`
                        : choice.effects.reputationDelta}
                    </span>
                  )}
                  {choice.effects.scrimEfficiencyDelta !== undefined &&
                    choice.effects.scrimEfficiencyDelta !== 0 && (
                      <span className="rounded bg-slate-950 px-2 py-0.5 text-cyan-300">
                        Macro: {choice.effects.scrimEfficiencyDelta > 0 ? '+1' : '-1'}
                      </span>
                    )}
                  {choice.effects.rivalRelationDelta !== undefined &&
                    choice.effects.rivalRelationDelta !== 0 && (
                      <span className="rounded bg-slate-950 px-2 py-0.5 text-rose-300">
                        Relasi Rival:{' '}
                        {choice.effects.rivalRelationDelta > 0
                          ? `+${choice.effects.rivalRelationDelta}`
                          : choice.effects.rivalRelationDelta}
                      </span>
                    )}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
