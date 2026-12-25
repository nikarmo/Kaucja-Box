import React from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { useKeepAwake } from '../hooks/useKeepAwake';
import { useShortHold } from '../hooks/useShortHold';
import type { Voucher } from '../types/voucher';
import { formatPLN } from '../utils/voucherParser';
import { BarcodeCanvas } from './BarcodeCanvas';

interface TillViewProps {
  voucher: Voucher;
  onClose: () => void;
  onRedeem: () => void;
}

/** Full-screen code for the till; always white for the scanner, and the screen stays on. */
export const TillView: React.FC<TillViewProps> = ({ voucher, onClose, onRedeem }) => {
  useKeepAwake();
  const holdProps = useShortHold(onClose);

  return (
    <div
      {...holdProps}
      role="dialog"
      data-theme="light"
      aria-modal="true"
      aria-label={`Kod do kasy: ${voucher.store}`}
      className="fixed inset-0 z-50 bg-surface text-ink flex flex-col select-none"
      style={{
        paddingTop: 'var(--inset-top)',
        paddingBottom: 'max(1rem, var(--inset-bottom))',
      }}
    >
      <div className="flex items-center justify-between gap-3 pl-5 pr-3 py-3">
        <div className="min-w-0">
          <p className="text-base font-semibold truncate">{voucher.store}</p>
          <p className="font-display text-2xl font-bold tabular-nums">{formatPLN(voucher.amount)}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zamknij kod"
          className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl text-muted hover:bg-surface-hover"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-3">
        <BarcodeCanvas
          code={voucher.code}
          format={voucher.format}
          height={Math.min(220, Math.round(window.innerHeight * 0.3))}
          qrSize="min(92vw, 58vh)"
          displayValue={false}
        />
        <p className="px-5 text-center font-mono text-sm break-all">{voucher.code}</p>
        <p className="px-5 text-center text-xs text-muted">Przytrzymaj chwilę ekran, aby zamknąć</p>
      </div>

      {voucher.status === 'active' && (
        <div className="px-5 pt-3">
          <button
            type="button"
            onClick={onRedeem}
            className="w-full sm:max-w-md mx-auto flex items-center justify-center gap-2 min-h-[52px] rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-hover"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Oznacz jako zrealizowany</span>
          </button>
        </div>
      )}
    </div>
  );
};
