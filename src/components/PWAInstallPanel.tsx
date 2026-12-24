import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Smartphone,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { Voucher } from '../types/voucher';
import { exportTextFile } from '../utils/fileExport';
import { exportVouchersToCSV } from '../utils/voucherParser';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[calc(5rem+var(--inset-bottom))] lg:bottom-5 left-4 z-40 flex items-center gap-2 rounded-xl bg-[#111814] px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
      <span>Tryb offline — zapis lokalny w telefonie aktywny</span>
    </div>
  );
};

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D6E4F] text-white font-semibold hover:bg-[#09573E] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3.5 py-2 text-xs' : 'min-h-[48px] px-5 py-2.5 text-sm w-full sm:w-auto'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Zainstaluj na telefonie</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DCD7] bg-white text-[#111814] font-medium hover:bg-[#F4F7F5] transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[40px] px-3 py-2 text-xs' : 'min-h-[44px] px-4 py-2 text-sm'
          }`}
        >
          <Smartphone className="w-4 h-4 text-[#0D6E4F] shrink-0" />
          <span>Dodaj na ekran główny</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4">
              <h3 className="font-display text-lg font-semibold text-[#111814]">
                Instalacja na iPhone / iPad
              </h3>
              <ol className="text-sm text-[#526058] space-y-2 list-decimal list-inside leading-relaxed">
                <li>Kliknij przycisk <strong>Udostępnij</strong> na dolnym pasku Safari.</li>
                <li>Przewiń w dół i wybierz <strong>Do ekranu początkowego</strong>.</li>
                <li>Potwierdź przyciskiem <strong>Dodaj</strong> — ikona KaucjaBox pojawi się jak zwykła aplikacja.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#0D6E4F] text-white text-sm font-semibold hover:bg-[#09573E] transition-colors"
              >
                Rozumiem
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

interface AppSettingsViewProps {
  vouchers: Voucher[];
  reminders: {
    supported: boolean;
    enabled: boolean;
    setEnabled: (enabled: boolean) => Promise<boolean>;
  };
  onImportJSON: (text: string) => { added: number; skipped: number; error?: string };
  onLoadSamples: () => boolean;
  onClearAll: () => boolean;
}

export const AppSettingsView: React.FC<AppSettingsViewProps> = ({
  vouchers,
  reminders,
  onImportJSON,
  onLoadSamples,
  onClearAll,
}) => {
  const { isInstalled, isInstallable } = usePWAInstall();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [reminderError, setReminderError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const runExport = async (content: string, filename: string, mime: string, downloadedText: string) => {
    setFeedback(null);
    try {
      const outcome = await exportTextFile(content, filename, mime);
      if (outcome === 'cancelled') {
        setFeedback({ type: 'err', text: 'Anulowano — plik nie został zapisany.' });
      } else {
        setFeedback({
          type: 'ok',
          text:
            outcome === 'shared'
              ? 'Przekazano plik do wybranej aplikacji. Sprawdź, czy jest tam zapisany.'
              : downloadedText,
        });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Nie udało się wyeksportować pliku. Spróbuj ponownie.' });
    }
  };

  const handleExportCSV = () => {
    const csv = '\uFEFF' + exportVouchersToCSV(vouchers);
    const dateStamp = new Date().toISOString().slice(0, 10);
    void runExport(
      csv,
      `kauciabox-kupony-${dateStamp}.csv`,
      'text/csv;charset=utf-8;',
      'Pobrano zestawienie w formacie CSV (Excel).'
    );
  };

  const handleExportJSON = () => {
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), vouchers }, null, 2);
    const dateStamp = new Date().toISOString().slice(0, 10);
    void runExport(
      payload,
      `kauciabox-kopia-${dateStamp}.json`,
      'application/json',
      'Zapisano kopię zapasową JSON na urządzeniu.'
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = onImportJSON(text);
    if (res.error) {
      setFeedback({ type: 'err', text: res.error });
    } else {
      setFeedback({
        type: 'ok',
        text:
          `Dodane kupony: ${res.added}.` +
          (res.skipped > 0 ? ` Pominięte, bo już są zapisane: ${res.skipped}.` : ''),
      });
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      {/* Install on Android / Mobile PWA section */}
      <section className="bg-white border border-[#E2E7E4] rounded-2xl p-5 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#EEF4F1] text-[#0D6E4F] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-[#111814]">
              Aplikacja na telefon Android (PWA / Offline)
            </h2>
            <p className="text-sm text-[#526058] leading-relaxed">
              KaucjaBox działa w trybie samodzielnej aplikacji bez przeglądarki i zapisuje wszystkie kupony lokalnie w pamięci telefonu — nawet bez dostępu do internetu w sklepie.
            </p>
          </div>
        </div>

        {isInstalled ? (
          <div className="flex items-center gap-2 text-sm font-medium text-[#0D6E4F] bg-[#EEF4F1] rounded-xl px-4 py-3">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Aplikacja jest już zainstalowana na tym urządzeniu.</span>
          </div>
        ) : (
          <div className="space-y-3">
            <PWAInstallButton />
            {!isInstallable && (
              <div className="rounded-xl bg-[#FAFBFB] border border-[#E7ECE9] p-4 text-xs text-[#526058] space-y-2 leading-relaxed">
                <p className="font-semibold text-[#111814]">
                  Jak zainstalować na Androidzie (Chrome):
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Otwórz adres aplikacji w przeglądarce Google Chrome na telefonie.</li>
                  <li>Dotknij ikony menu (trzy kropki w prawym górnym rogu).</li>
                  <li>Wybierz <strong>Zainstaluj aplikację</strong> lub <strong>Dodaj do ekranu głównego</strong>.</li>
                </ol>
              </div>
            )}
          </div>
        )}
      </section>

      {reminders.supported && (
        <section className="bg-white border border-[#E2E7E4] rounded-2xl p-5 space-y-2">
          <label className="flex items-center justify-between gap-4 min-h-[44px]">
            <span>
              <span className="block font-display text-base font-semibold text-[#111814]">
                Przypomnienia o terminie ważności
              </span>
              <span className="block text-xs text-[#526058] mt-0.5">
                Powiadomienie 3 dni przed końcem i w ostatnim dniu, około 10:00.
              </span>
            </span>
            <input
              type="checkbox"
              checked={reminders.enabled}
              onChange={async (e) => {
                setReminderError('');
                if (!(await reminders.setEnabled(e.target.checked))) {
                  setReminderError(
                    'Android blokuje powiadomienia. Włącz je dla KaucjaBox w ustawieniach telefonu.'
                  );
                }
              }}
              className="w-6 h-6 shrink-0 accent-[#0D6E4F]"
            />
          </label>
          {reminderError && <p className="text-xs font-medium text-[#991B1B]">{reminderError}</p>}
        </section>
      )}

      {/* Backup & Export */}
      <section className="bg-white border border-[#E2E7E4] rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#111814]">
            Eksport i kopia zapasowa danych
          </h2>
          <p className="text-xs text-[#526058] mt-1 tabular-nums">
            Aktualnie zapisane w telefonie: {vouchers.length}{' '}
            {vouchers.length === 1 ? 'kupon' : vouchers.length >= 2 && vouchers.length <= 4 ? 'kupony' : 'kuponów'}.
          </p>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFile}
          className="hidden"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            disabled={vouchers.length === 0}
            onClick={handleExportCSV}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D4DCD7] bg-white text-sm font-medium text-[#111814] hover:bg-[#F4F7F5] disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#0D6E4F] shrink-0" />
            <span>Eksport CSV</span>
          </button>

          <button
            type="button"
            disabled={vouchers.length === 0}
            onClick={handleExportJSON}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D4DCD7] bg-white text-sm font-medium text-[#111814] hover:bg-[#F4F7F5] disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#0D6E4F] shrink-0" />
            <span>Kopia JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D4DCD7] bg-white text-sm font-medium text-[#111814] hover:bg-[#F4F7F5] transition-colors whitespace-nowrap"
          >
            <FileUp className="w-4 h-4 text-[#0D6E4F] shrink-0" />
            <span>Import JSON</span>
          </button>
        </div>

        {feedback && (
          <p
            className={`text-xs font-medium rounded-xl px-3.5 py-2.5 ${
              feedback.type === 'ok'
                ? 'bg-[#EEF4F1] text-[#0D6E4F]'
                : 'bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </section>

      {/* Demo Data & Reset */}
      <section className="bg-white border border-[#E2E7E4] rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-[#111814]">
          Dane testowe i czyszczenie pamięci
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (onLoadSamples()) setFeedback({ type: 'ok', text: 'Dodano przykładowe kupony z bieżącego i poprzedniego miesiąca.' });
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EEF4F1] text-sm font-medium text-[#0D6E4F] hover:bg-[#E1ECE7] transition-colors whitespace-nowrap"
          >
            Wczytaj przykładowe kupony
          </button>

          {vouchers.length > 0 &&
            (!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#FECACA] text-sm font-medium text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Wyczyść wszystkie dane</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  if (onClearAll()) setFeedback({ type: 'ok', text: 'Wyczyszczono wszystkie zapisane kupony.' });
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] text-sm font-semibold text-white hover:bg-[#B91C1C] transition-colors whitespace-nowrap"
              >
                Potwierdź usunięcie wszystkiego
              </button>
            ))}
        </div>
      </section>
    </div>
  );
};
