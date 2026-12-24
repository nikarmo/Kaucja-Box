import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { exportTextFile } from '../utils/fileExport';

interface DamagedDataNoticeProps {
  data: string[];
  onDiscard: () => void;
}

/** Shown when stored vouchers could not be read, so the raw data can be rescued. */
export const DamagedDataNotice: React.FC<DamagedDataNoticeProps> = ({ data, onDiscard }) => {
  const [exported, setExported] = useState(false);
  const [error, setError] = useState('');

  const handleExport = async () => {
    setError('');
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const outcome = await exportTextFile(
        data.join('\n\n'),
        `kauciabox-uszkodzone-dane-${stamp}.txt`,
        'text/plain;charset=utf-8;'
      );
      if (outcome !== 'cancelled') setExported(true);
    } catch {
      setError('Nie udało się wyeksportować pliku. Spróbuj ponownie.');
    }
  };

  return (
    <section
      role="alert"
      className="flex items-start gap-3 p-4 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]"
    >
      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
      <div className="text-sm space-y-2">
        <p className="font-semibold">Części zapisanych kuponów nie udało się odczytać</p>
        <p className="text-xs leading-relaxed">
          {exported
            ? 'Sprawdź, czy plik jest zapisany. Dopiero wtedy usuń uszkodzone dane z aplikacji.'
            : 'Dane nie zostały skasowane. Zapisz je do pliku, żeby dało się odzyskać z nich numery kuponów.'}
        </p>
        {error && <p className="text-xs font-medium text-[#991B1B]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#FDE68A] bg-white text-xs font-semibold"
          >
            Zapisz do pliku
          </button>
          {exported && (
            <button
              type="button"
              onClick={onDiscard}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[#991B1B]"
            >
              Usuń uszkodzone dane
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
