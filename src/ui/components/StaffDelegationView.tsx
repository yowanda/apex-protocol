import React, { useState } from 'react';
import { DivisionId, StaffId } from '../../types/core';
import { DivisionDelegationConfig, StaffEntity } from '../../types/staff';
import { OrganizationEntity, WorldState } from '../../types/worldState';

interface StaffDelegationViewProps {
  state: WorldState;
  org: OrganizationEntity;
  busy: boolean;
  onHireStaff: (staffId: StaffId, assignDivision: DivisionId | null) => void;
  onFireStaff: (staffId: StaffId) => void;
  onUpdateDelegation: (
    divisionId: DivisionId,
    patch: Partial<DivisionDelegationConfig>
  ) => void;
}

const TASK_LABELS: { key: keyof DivisionDelegationConfig; label: string }[] = [
  { key: 'trainingSchedule', label: 'Jadwal Latihan & Istirahat' },
  { key: 'scrimBooking', label: 'Booking & Manajemen Scrim' },
  { key: 'mediaResponses', label: 'Konferensi Pers & Media' },
  { key: 'minorContracts', label: 'Kontrak Pemain Minor' },
  { key: 'matchControl', label: 'Kontrol Pertandingan (Auto-Manage)' },
];

export const StaffDelegationView: React.FC<StaffDelegationViewProps> = ({
  state,
  org,
  busy,
  onHireStaff,
  onFireStaff,
  onUpdateDelegation,
}) => {
  const [selectedDiv, setSelectedDiv] = useState<DivisionId>(org.activeDivisions[0] ?? 'moba');
  const [confirmFireId, setConfirmFireId] = useState<string | null>(null);

  const hiredStaff: StaffEntity[] = org.staffIds
    .map((id) => state.staff[id])
    .filter((s): s is StaffEntity => Boolean(s));

  const marketStaff: StaffEntity[] = Object.values(state.staff).filter((s) => s.orgId === null);

  const currentDelegation: DivisionDelegationConfig = org.delegation[selectedDiv] ?? {
    trainingSchedule: 'PLAYER',
    scrimBooking: 'PLAYER',
    mediaResponses: 'PLAYER',
    minorContracts: 'PLAYER',
    matchControl: 'PLAYER',
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Delegasi Tugas Asisten Manajer</h2>
            <p className="text-xs text-slate-400">
              Serahkan operasional rutin ke staf agar kamu fokus pada keputusan strategis.
            </p>
          </div>
          <div className="flex gap-2">
            {org.activeDivisions.map((div) => (
              <button
                key={div}
                type="button"
                onClick={() => setSelectedDiv(div)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase ${
                  selectedDiv === div
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {div.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-800 rounded-lg border border-slate-800 bg-slate-950/60">
          {TASK_LABELS.map(({ key, label }) => (
            <div key={key} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <span className="text-sm text-slate-200">{label}</span>
              <select
                disabled={busy}
                value={currentDelegation[key]}
                onChange={(e) => onUpdateDelegation(selectedDiv, { [key]: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="PLAYER">Dipegang Sendiri (Manual)</option>
                {hiredStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.specialty.toUpperCase()} · Adm {s.stats.administration})
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="mb-1 text-base font-bold text-white">Staf Aktif Organisasi ({hiredStaff.length})</h2>
        <p className="mb-3 text-xs text-slate-400">
          Kontrak staf berakhir otomatis saat sisa minggu mencapai 0, atau bisa diakhiri kapan saja.
        </p>
        {hiredStaff.length === 0 ? (
          <p className="text-xs text-slate-500">Belum ada asisten manajer yang direkrut.</p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {hiredStaff.map((st) => (
              <div
                key={st.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs"
              >
                <div>
                  <div className="font-bold text-white">{st.name}</div>
                  <div className="text-[11px] text-slate-400">
                    ${st.weeklySalary.toLocaleString('en-US')}/mg · Sisa {st.contractWeeksLeft} mg · Adm {st.stats.administration}/20
                  </div>
                </div>
                {confirmFireId === st.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setConfirmFireId(null);
                        onFireStaff(st.id);
                      }}
                      className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500"
                    >
                      Ya, Lepas
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmFireId(null)}
                      className="rounded-lg bg-slate-800 px-2 py-1.5 text-[11px] text-slate-300"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmFireId(st.id)}
                    className="rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/30 disabled:opacity-40"
                  >
                    Lepas Staf
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="mb-1 text-base font-bold text-white">Bursa Asisten Manajer</h2>
        <p className="mb-4 text-xs text-slate-400">
          Biaya kontrak awal = 2x gaji mingguan. Mantan pro player yang pensiun otomatis muncul di sini.
        </p>

        <div className="grid gap-3 md:grid-cols-2">
          {marketStaff.map((candidate) => {
            const signingCost = candidate.weeklySalary * 2;
            const canAfford = org.budget >= signingCost;

            return (
              <div
                key={candidate.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">{candidate.name}</h3>
                      <p className="text-xs text-slate-400">
                        Usia {candidate.age} · Spesialis:{' '}
                        <span className="text-cyan-400 uppercase">{candidate.specialty}</span>
                        {candidate.formerPlayerId && (
                          <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                            Eks Pro Player
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-emerald-400">
                      ${candidate.weeklySalary}/mg
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded bg-slate-900 p-1.5">
                      <div className="text-[10px] text-slate-400">Admin</div>
                      <div className="font-bold text-white">{candidate.stats.administration}/20</div>
                    </div>
                    <div className="rounded bg-slate-900 p-1.5">
                      <div className="text-[10px] text-slate-400">Man. Mgmt</div>
                      <div className="font-bold text-white">{candidate.stats.manManagement}/20</div>
                    </div>
                    <div className="rounded bg-slate-900 p-1.5">
                      <div className="text-[10px] text-slate-400">Taktik</div>
                      <div className="font-bold text-white">
                        {candidate.stats.tacticalExecution}/20
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy || !canAfford}
                  onClick={() => onHireStaff(candidate.id, selectedDiv)}
                  className="mt-4 w-full rounded-lg bg-cyan-500 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  {canAfford
                    ? `Rekrut untuk ${selectedDiv.toUpperCase()} (Biaya $${signingCost.toLocaleString('en-US')})`
                    : `Kas Kurang ($${signingCost.toLocaleString('en-US')})`}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
