import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Plus, X } from 'lucide-react';
import type { ParsedBarcodeResult, Voucher } from '../types/voucher';
import { STORE_PRESETS, formatBarcodeDisplay, formatDateTimePL } from '../utils/voucherParser';
import { BarcodeCanvas } from './BarcodeCanvas';

interface VoucherFormSheetProps {
  isOpen: boolean;
  initialScan?: ParsedBarcodeResult | null;
  editingVoucher?: Voucher | null;
  defaultStore: string;
  duplicateVoucher?: Voucher;
  onClose: () => void;
  onSave: (data: {
    code: string;
    format: string;
    store: string;
    amount: number;
    bottlesCount?: number;
    note?: string;
    scannedAt: string;
  }) => void;
}

function toDateTimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const VoucherFormSheet: React.FC<VoucherFormSheetProps> = ({
  isOpen,
  initialScan,
  editingVoucher,
  defaultStore,
  duplicateVoucher,
  onClose,
  onSave,
}) => {
  const [code, setCode] = useState('');
  const [format, setFormat] = useState('EAN_13');
  const [store, setStore] = useState(defaultStore);
  const [customStore, setCustomStore] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [bottlesInput, setBottlesInput] = useState('');
  const [note, setNote] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');

    if (editingVoucher) {
      setCode(editingVoucher.code);
      setFormat(editingVoucher.format);
      const isPreset = STORE_PRESETS.some((s) => s.name === editingVoucher.store);
      if (isPreset) {
        setStore(editingVoucher.store);
        setCustomStore('');
      } else {
        setStore('Inny sklep');
        setCustomStore(editingVoucher.store);
      }
      setAmountInput(editingVoucher.amount.toFixed(2).replace('.', ','));
      setBottlesInput(editingVoucher.bottlesCount ? String(editingVoucher.bottlesCount) : '');
      setNote(editingVoucher.note || '');
      setDateInput(toDateTimeLocalValue(editingVoucher.scannedAt));
      return;
    }

    if (initialScan) {
      setCode(initialScan.code);
      setFormat(initialScan.format || 'CODE_128');
      const suggestedStore = initialScan.detectedStore || defaultStore || 'Biedronka';
      const isPreset = STORE_PRESETS.some((s) => s.name === suggestedStore);
      setStore(isPreset ? suggestedStore : 'Inny sklep');
      setCustomStore(isPreset ? '' : suggestedStore);
      setAmountInput(
        initialScan.detectedAmount !== undefined
          ? initialScan.detectedAmount.toFixed(2).replace('.', ',')
          : ''
      );
      setBottlesInput(
        initialScan.detectedAmount !== undefined && initialScan.detectedAmount >= 0.5
          ? String(Math.round(initialScan.detectedAmount / 0.5))
          : initialScan.detectedAmount !== undefined && initialScan.detectedAmount > 0
          ? String(Math.round(initialScan.detectedAmount / 0.05))
          : ''
      );
      setNote('');
      setDateInput(toDateTimeLocalValue(new Date().toISOString()));
    }
  }, [isOpen, initialScan, editingVoucher, defaultStore]);

  if (!isOpen) return null;

  const parseAmount = (raw: string): number => {
    const cleaned = raw.replace(/\s+/g, '').replace(',', '.');
    const val = Number.parseFloat(cleaned);
    return Number.isFinite(val) ? val : 0;
  };

  const addQuickAmount = (delta: number) => {
    const current = parseAmount(amountInput);
    const next = Math.round((current + delta) * 100) / 100;
    setAmountInput(next.toFixed(2).replace('.', ','));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setFormError('Wpisz lub zeskanuj numer kodu kreskowego.');
      return;
    }

    const finalStore = store === 'Inny sklep' ? customStore.trim() || 'Inny sklep' : store;
    const parsedAmount = parseAmount(amountInput);
    if (parsedAmount <= 0 || parsedAmount > 5000) {
      setFormError('Podaj poprawną kwotę zwrotu kaucji (np. 4,50 zł).');
      return;
    }

    const parsedBottles = bottlesInput.trim() ? Number.parseInt(bottlesInput, 10) : undefined;
    const scannedAtIso = dateInput ? new Date(dateInput).toISOString() : new Date().toISOString();

    onSave({
      code: trimmedCode,
      format,
      store: finalStore,
      amount: Math.round(parsedAmount * 100) / 100,
      bottlesCount: parsedBottles && parsedBottles > 0 ? parsedBottles : undefined,
      note: note.trim() || undefined,
      scannedAt: scannedAtIso,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voucher-form-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Grab handle on mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#D5DDD8]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E7ECE9]">
          <h2 id="voucher-form-title" className="text-lg font-semibold text-[#111814]">
            {editingVoucher ? 'Edytuj kupon kaucyjny' : 'Zapisz zeskanowany kupon'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#526058] hover:bg-[#F2F5F3] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Barcode preview */}
          <div className="border border-[#E2E7E4] rounded-2xl p-3 bg-[#FAFBFB]">
            <BarcodeCanvas code={code} height={58} width={1.7} displayValue={false} />
            <div className="mt-2.5 flex items-center justify-between gap-2 px-1">
              <span className="font-mono tabular-nums text-sm font-medium text-[#111814] truncate">
                {formatBarcodeDisplay(code)}
              </span>
              <span className="text-xs text-[#526058] shrink-0">
                {format.replace('_', '-')}
              </span>
            </div>
          </div>

          {initialScan?.detectedHint && !editingVoucher && (
            <p className="text-xs text-[#0D6E4F] font-medium">
              {initialScan.detectedHint} — zweryfikuj kwotę przed zapisem.
            </p>
          )}

          {/* Duplicate warning */}
          {duplicateVoucher && !editingVoucher && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold">Ten kod został już wcześniej zapisany</p>
                <p className="mt-0.5">
                  {duplicateVoucher.store} · {duplicateVoucher.amount.toFixed(2).replace('.', ',')} zł ·{' '}
                  {formatDateTimePL(duplicateVoucher.scannedAt)}
                </p>
              </div>
            </div>
          )}

          {/* Amount input + Polish deposit quick buttons */}
          <div>
            <label htmlFor="voucher-amount" className="block text-sm font-medium text-[#111814] mb-1.5">
              Kwota zwrotu (PLN)
            </label>
            <div className="relative">
              <input
                id="voucher-amount"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0,00"
                className="w-full min-h-[52px] pl-4 pr-14 py-2.5 rounded-xl border border-[#D4DCD7] bg-white font-mono tabular-nums text-2xl font-semibold text-[#111814] placeholder:text-[#9CA8A1] focus:outline-none focus:ring-2 focus:ring-[#0D6E4F] focus:border-[#0D6E4F]"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-semibold text-[#526058]">
                zł
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2">
              {[
                { label: '+0,05 zł', val: 0.05 },
                { label: '+0,50 zł', val: 0.5 },
                { label: '+1,00 zł', val: 1.0 },
                { label: '+5,00 zł', val: 5.0 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => addQuickAmount(btn.val)}
                  className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D4DCD7] bg-[#FAFBFB] text-xs font-medium font-mono tabular-nums text-[#111814] hover:border-[#0D6E4F] hover:text-[#0D6E4F] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {btn.label.slice(1)}
                </button>
              ))}
              {amountInput && (
                <button
                  type="button"
                  onClick={() => setAmountInput('')}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-[#526058] hover:text-[#111814] transition-colors whitespace-nowrap"
                >
                  Wyczyść
                </button>
              )}
            </div>
          </div>

          {/* Store picker */}
          <div>
            <span className="block text-sm font-medium text-[#111814] mb-2">Sklep / sieć</span>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {STORE_PRESETS.map((preset) => {
                const selected = store === preset.name;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => setStore(preset.name)}
                    className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors truncate ${
                      selected
                        ? 'bg-[#0D6E4F] border-[#0D6E4F] text-white'
                        : 'bg-white border-[#DDE3DF] text-[#111814] hover:border-[#0D6E4F]/60'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>

            {store === 'Inny sklep' && (
              <input
                type="text"
                value={customStore}
                onChange={(e) => setCustomStore(e.target.value)}
                placeholder="Wpisz nazwę sklepu..."
                className="mt-2.5 w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D4DCD7] text-sm text-[#111814] focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
              />
            )}
          </div>

          {/* Optional metadata: date, bottles count, note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="voucher-date" className="block text-xs font-medium text-[#526058] mb-1">
                Data i godzina skanu
              </label>
              <input
                id="voucher-date"
                type="datetime-local"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D4DCD7] text-sm text-[#111814] focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
              />
            </div>

            <div>
              <label htmlFor="voucher-bottles" className="block text-xs font-medium text-[#526058] mb-1">
                Liczba opakowań (opcjonalnie)
              </label>
              <input
                id="voucher-bottles"
                type="number"
                min={1}
                max={999}
                inputMode="numeric"
                value={bottlesInput}
                onChange={(e) => setBottlesInput(e.target.value)}
                placeholder="np. 12"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D4DCD7] font-mono tabular-nums text-sm text-[#111814] focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="voucher-note" className="block text-xs font-medium text-[#526058] mb-1">
              Notatka (opcjonalnie)
            </label>
            <input
              id="voucher-note"
              type="text"
              maxLength={80}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="np. automat przy wejściu, butelki PET"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D4DCD7] text-sm text-[#111814] focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
            />
          </div>

          {formError && (
            <p className="text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5">
              {formError}
            </p>
          )}

          {/* Footer CTA inside form so Enter submits */}
          <div className="pt-1 pb-2 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#D4DCD7] text-sm font-medium text-[#526058] hover:text-[#111814] hover:bg-[#F4F7F5] transition-colors whitespace-nowrap"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0D6E4F] text-white text-sm font-semibold hover:bg-[#09573E] active:scale-[0.99] transition-all whitespace-nowrap"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{editingVoucher ? 'Zapisz zmiany' : 'Zapisz kupon'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
