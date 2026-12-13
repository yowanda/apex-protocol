import React, { useEffect, useRef, useState } from 'react';
import { SaveMetadata, WorldState } from '../../types/worldState';
import { simBridge } from '../../worker/workerBridge';

interface SaveManagerModalProps {
  activeSaveId: string | null;
  onLoaded: (state: WorldState) => void;
  onActiveDeleted: () => void;
  onClose: () => void;
}

function formatDateId(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function triggerJsonDownload(fileName: string, jsonContent: string): void {
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export const SaveManagerModal: React.FC<SaveManagerModalProps> = ({
  activeSaveId,
  onLoaded,
  onActiveDeleted,
  onClose,
}) => {
  const [saves, setSaves] = useState<SaveMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshSaves = async () => {
    setLoading(true);
    try {
      const list = await simBridge.listSaves();
      setSaves(list);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat daftar save.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshSaves();
  }, []);

  const handleLoad = async (saveId: string) => {
    setBusyId(saveId);
    setFeedback(null);
    try {
      const loaded = await simBridge.loadSave(saveId);
      if (!loaded) {
        setFeedback({ type: 'err', text: 'Data save tidak ditemukan di IndexedDB.' });
        return;
      }
      onLoaded(loaded);
      onClose();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat save.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async (saveId: string) => {
    setBusyId(saveId);
    setFeedback(null);
    try {
      const { fileName, json } = await simBridge.exportSave(saveId);
      triggerJsonDownload(fileName, json);
      setFeedback({ type: 'ok', text: `Backup berhasil diunduh: ${fileName}` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengekspor save.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (saveId: string) => {
    setBusyId(saveId);
    setFeedback(null);
    try {
      const updated = await simBridge.deleteSave(saveId);
      setSaves(updated);
      setConfirmDeleteId(null);
      if (saveId === activeSaveId) {
        onActiveDeleted();
      }
      setFeedback({ type: 'ok', text: 'Slot save berhasil dihapus.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus save.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleFileImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setBusyId('IMPORT');
    setFeedback(null);
    try {
      const jsonString = await file.text();
      const { importedState, saves: updatedSaves } = await simBridge.importSave(
        jsonString,
        true
      );
      setSaves(updatedSaves);
      onLoaded(importedState);
      onClose();
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? `Impor gagal: ${err.message}`
            : 'File JSON tidak valid atau rusak.',
      });
    } finally {
      setBusyId(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-white">Save & Backup Manager</h2>
            <p className="text-xs text-slate-400">
              Penyimpanan lokal IndexedDB (auto-save tiap aksi) · Export/Import JSON
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            Tutup
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-6 py-3">
          <span className="text-xs text-slate-400">
            Total Slot Tersimpan: <strong className="text-white">{saves.length}</strong>
          </span>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileImport}
              className="hidden"
            />
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-bold text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-50"
            >
              {busyId === 'IMPORT' ? 'Mengimpor...' : 'Import Backup (.json)'}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mx-6 mt-4 rounded-lg border px-3.5 py-2 text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                : 'border-rose-500/40 bg-rose-950/40 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Membaca slot save dari IndexedDB...
            </div>
          ) : saves.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-500">
              Belum ada slot save tersimpan. Mulai karier baru atau impor file backup JSON.
            </div>
          ) : (
            <div className="space-y-3">
              {saves.map((slot) => {
                const isActive = slot.saveId === activeSaveId;
                const isBusy = busyId === slot.saveId;
                const isConfirmingDelete = confirmDeleteId === slot.saveId;

                return (
                  <div
                    key={slot.saveId}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
                      isActive
                        ? 'border-cyan-500/60 bg-cyan-950/20'
                        : 'border-slate-800 bg-slate-950/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-white">
                          {slot.saveName}
                        </h3>
                        {isActive && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300 uppercase">
                            Aktif
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-400">
                        <span>Diperbarui: {formatDateId(slot.updatedAtIso)}</span>
                        <span className="font-mono text-slate-500">{slot.saveId}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isActive && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => handleLoad(slot.saveId)}
                          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                          {isBusy ? 'Memuat...' : 'Load'}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => handleExport(slot.saveId)}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                      >
                        Export JSON
                      </button>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleDelete(slot.saveId)}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => setConfirmDeleteId(slot.saveId)}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
