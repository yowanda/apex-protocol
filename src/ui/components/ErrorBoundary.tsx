import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kesalahan render yang tidak terduga.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/50 bg-slate-900 p-6 shadow-2xl">
            <h1 className="text-lg font-black text-rose-400">APEX PROTOCOL — Recovery Mode</h1>
            <p className="mt-2 text-xs text-slate-300">
              Antarmuka mengalami error tak terduga. Jika disebabkan oleh slot save yang rusak,
              gunakan <strong>Mode Aman</strong> untuk melewati auto-load lalu hapus/pilih save lain.
            </p>
            <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-rose-300">
              {this.state.errorMessage}
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    window.sessionStorage.setItem('apex_skip_autoload', '1');
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="w-full rounded-xl bg-amber-400 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300"
              >
                Mode Aman (Lewati Auto-Load & Pilih Save)
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Muat Ulang Normal
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
