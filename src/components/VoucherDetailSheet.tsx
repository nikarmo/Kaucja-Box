import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Clock, Copy, Maximize2, Pencil, RotateCcw, Share2, Trash2, X } from 'lucide-react';
import type { Voucher } from '../types/voucher';
import {
  formatBarcodeDisplay,
  formatFullDatePL,
  formatPLN,
  getStorePreset,
  getVoucherExpiryInfo,
} from '../utils/voucherParser';
import { BarcodeCanvas } from './BarcodeCanvas';

interface VoucherDetailSheetProps {
  voucher: Voucher | null;
  onClose: () => void;
  onToggleRedeemed: (id: string) => void;
  onShowAtTill: () => void;
  onShare: (voucher: Voucher) => Promise<void>;
  onEdit: (voucher: Voucher) => void;
  onDelete: (id: string) => void;
}

export const VoucherDetailSheet: React.FC<VoucherDetailSheetProps> = ({
  voucher,
  onClose,
  onToggleRedeemed,
  onShowAtTill,
  onShare,
  onEdit,
  onDelete,
}) => {
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sharing, setSharing] = useState(false);

  if (!voucher) return null;

  const preset = getStorePreset(voucher.store);
  const isRedeemed = voucher.status === 'redeemed';
  const expiry = getVoucherExpiryInfo(voucher);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(voucher.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voucher-detail-title"
    >
      <div className="w-full sm:max-w-md sheet-safe bg-surface rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-handle" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0"
              style={{ backgroundColor: preset.accentBg, color: preset.accentText }}
            >
              {preset.short}
            </div>
            <div className="min-w-0">
              <h2 id="voucher-detail-title" className="text-base font-semibold text-ink truncate">
                {voucher.store}
              </h2>
              <p className="text-xs text-muted truncate">
                {isRedeemed ? 'Zrealizowany' : 'Do wykorzystania przy kasie'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              onClose();
            }}
            aria-label="Zamknij"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-muted hover:bg-surface-hover transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Expiry alert for active expiring-soon or expired vouchers */}
          {!isRedeemed && (expiry.state === 'expired' || expiry.state === 'soon') && (
            <div
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                expiry.state === 'expired'
                  ? 'bg-danger-soft border-danger-line text-danger'
                  : 'bg-warn-soft border-warn-line text-warn'
              }`}
            >
              {expiry.state === 'expired' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <Clock className="w-4 h-4 shrink-0" />
              )}
              <span>
                {expiry.state === 'expired'
                  ? `Termin ważności minął (${expiry.shortDate})`
                  : `Kupon wkrótce wygasa: ${expiry.detailStatus}`}
              </span>
            </div>
          )}

          {/* Amount & Scannable Barcode Area */}
          <div className="text-center">
            <p className="text-xs font-medium text-muted">Kwota zwrotu</p>
            <p className="mt-1 font-display text-4xl font-bold tabular-nums text-ink">
              {formatPLN(voucher.amount)}
            </p>
          </div>

          <div
            className={`border border-line-strong rounded-2xl p-3 bg-surface ${
              isRedeemed ? 'opacity-65' : ''
            }`}
          >
            <BarcodeCanvas code={voucher.code} format={voucher.format} height={92} />
            {!isRedeemed && (
              <button
                type="button"
                onClick={onShowAtTill}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-brand-soft text-sm font-semibold text-brand-ink hover:bg-brand-soft-hover transition-colors"
              >
                <Maximize2 className="w-4 h-4 shrink-0" />
                <span>Pokaż przy kasie</span>
              </button>
            )}
          </div>

          {/* Clean unboxed details list */}
          <dl className="divide-y divide-line-soft text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-muted">Numer kodu</dt>
              <dd className="flex items-center gap-2 min-w-0">
                <span className="font-mono tabular-nums text-ink font-medium truncate">
                  {formatBarcodeDisplay(voucher.code)}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label="Kopiuj kod"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-muted hover:text-brand-ink hover:bg-brand-soft transition-colors shrink-0"
                >
                  {copied ? <Check className="w-4 h-4 text-brand-ink" /> : <Copy className="w-4 h-4" />}
                </button>
              </dd>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-muted">Data skanu</dt>
              <dd className="text-ink tabular-nums">{formatFullDatePL(voucher.scannedAt)}</dd>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-muted">Ważny do</dt>
              <dd
                className={`tabular-nums text-right font-medium ${
                  !isRedeemed && expiry.state === 'expired'
                    ? 'text-danger-strong'
                    : !isRedeemed && expiry.state === 'soon'
                    ? 'text-warn-strong'
                    : 'text-ink'
                }`}
              >
                {expiry.detailStatus}
              </dd>
            </div>

            {voucher.bottlesCount !== undefined && (
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-muted">Liczba opakowań</dt>
                <dd className="text-ink font-mono tabular-nums">{voucher.bottlesCount} szt.</dd>
              </div>
            )}

            {voucher.note && (
              <div className="py-2.5 flex items-start justify-between gap-4">
                <dt className="text-muted shrink-0">Notatka</dt>
                <dd className="text-ink text-right">{voucher.note}</dd>
              </div>
            )}
          </dl>

          {/* Primary Actions */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => onToggleRedeemed(voucher.id)}
              className={`w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                isRedeemed
                  ? 'bg-brand-soft text-brand-ink hover:bg-brand-soft-hover'
                  : 'bg-brand text-white hover:bg-brand-hover'
              }`}
            >
              {isRedeemed ? (
                <>
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Przywróć jako aktywny</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Oznacz jako zrealizowany</span>
                </>
              )}
            </button>

            {!isRedeemed && (
              <button
                type="button"
                disabled={sharing}
                onClick={() => {
                  setSharing(true);
                  void onShare(voucher).finally(() => setSharing(false));
                }}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-line-strong text-sm font-medium text-ink hover:bg-surface-hover transition-colors disabled:opacity-60"
              >
                <Share2 className="w-4 h-4 text-muted shrink-0" />
                <span>Udostępnij</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  onEdit(voucher);
                }}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-line-strong text-sm font-medium text-ink hover:bg-surface-hover transition-colors whitespace-nowrap"
              >
                <Pencil className="w-4 h-4 text-muted shrink-0" />
                <span>Edytuj</span>
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-danger-line text-sm font-medium text-danger-strong hover:bg-danger-soft transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>Usuń</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(voucher.id);
                    setConfirmDelete(false);
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] text-sm font-semibold text-white hover:bg-[#B91C1C] transition-colors whitespace-nowrap"
                >
                  <span>Potwierdź usunięcie</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
