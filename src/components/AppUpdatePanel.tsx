import React from 'react';
import { Download } from 'lucide-react';
import type { AppUpdateState } from '../hooks/useAppUpdate';
import { APP_VERSION_INFO } from '../lib/appVersion';

const InstallButton: React.FC<{ state: AppUpdateState }> = ({ state }) => (
  <button
    type="button"
    onClick={() => void state.install()}
    disabled={state.busy}
    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-brand text-sm font-semibold text-white disabled:opacity-45 whitespace-nowrap"
  >
    <Download className="w-4 h-4 shrink-0" />
    <span>Aktualizuj</span>
  </button>
);

/** Shown above the current tab until the new version is installed or postponed. */
export const AppUpdateNotice: React.FC<{ state: AppUpdateState }> = ({ state }) => {
  if (!state.update || !state.showNotice) return null;
  return (
    <section
      aria-label="Aktualizacja"
      className="mb-4 p-4 rounded-2xl bg-surface border border-line space-y-3"
    >
      <div>
        <p className="text-sm font-semibold text-ink">Nowa wersja Kaucjusza: {state.update.version}</p>
        <p role="status" className="text-xs text-muted mt-0.5">
          {state.status || 'Zapisane kupony zostaną.'}
        </p>
      </div>
      <div className="flex gap-2">
        <InstallButton state={state} />
        <button
          type="button"
          onClick={state.dismiss}
          disabled={state.busy}
          className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-muted disabled:opacity-45"
        >
          Później
        </button>
      </div>
    </section>
  );
};

/** Installed version and a manual check in the "Aplikacja" tab. */
export const AppUpdateCard: React.FC<{ state: AppUpdateState }> = ({ state }) => (
  <section className="bg-surface border border-line rounded-2xl p-5 space-y-3">
    <div>
      <h2 className="font-display text-base font-semibold text-ink">Aktualizacje</h2>
      <p className="text-xs text-muted mt-1">Zainstalowana wersja: {APP_VERSION_INFO.label}</p>
      {state.update && <p className="text-xs text-muted mt-0.5">Dostępna wersja: {state.update.version}</p>}
      {state.status && (
        <p role="status" className="text-xs font-medium text-ink mt-1.5">
          {state.status}
        </p>
      )}
    </div>
    {state.update ? (
      <InstallButton state={state} />
    ) : (
      <button
        type="button"
        onClick={() => void state.check()}
        className="min-h-[44px] px-4 py-2 rounded-xl border border-line-strong text-sm font-medium text-ink hover:bg-surface-hover transition-colors"
      >
        Sprawdź aktualizacje
      </button>
    )}
  </section>
);
