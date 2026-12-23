import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Voucher } from '../types/voucher';
import {
  formatMonthLabel,
  formatMonthShort,
  formatPLN,
  getMonthKey,
  getStorePreset,
  shiftMonthKey,
} from '../utils/voucherParser';

interface MonthlyStatsViewProps {
  vouchers: Voucher[];
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  onFilterStoreAndOpenVouchers?: (store: string) => void;
}

export const MonthlyStatsView: React.FC<MonthlyStatsViewProps> = ({
  vouchers,
  selectedMonth,
  onSelectMonth,
  onFilterStoreAndOpenVouchers,
}) => {
  const monthVouchers = useMemo(
    () => vouchers.filter((v) => getMonthKey(v.scannedAt) === selectedMonth),
    [vouchers, selectedMonth]
  );

  const monthStats = useMemo(() => {
    let totalAmount = 0;
    let activeAmount = 0;
    let redeemedAmount = 0;
    let bottles = 0;

    for (const v of monthVouchers) {
      totalAmount += v.amount;
      if (v.status === 'active') activeAmount += v.amount;
      else redeemedAmount += v.amount;
      if (v.bottlesCount) bottles += v.bottlesCount;
    }

    const avg = monthVouchers.length > 0 ? totalAmount / monthVouchers.length : 0;
    return {
      totalAmount,
      activeAmount,
      redeemedAmount,
      count: monthVouchers.length,
      bottles,
      avg,
    };
  }, [monthVouchers]);

  const storeBreakdown = useMemo(() => {
    const map = new Map<string, { store: string; amount: number; count: number }>();
    for (const v of monthVouchers) {
      const existing = map.get(v.store) || { store: v.store, amount: 0, count: 0 };
      existing.amount += v.amount;
      existing.count += 1;
      map.set(v.store, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [monthVouchers]);

  const sixMonthSeries = useMemo(() => {
    const keys: string[] = [];
    for (let i = 5; i >= 0; i--) {
      keys.push(shiftMonthKey(selectedMonth, -i));
    }
    const totals = new Map<string, { amount: number; count: number }>();
    for (const v of vouchers) {
      const mk = getMonthKey(v.scannedAt);
      const cur = totals.get(mk) || { amount: 0, count: 0 };
      cur.amount += v.amount;
      cur.count += 1;
      totals.set(mk, cur);
    }
    const items = keys.map((key) => ({
      key,
      short: formatMonthShort(key),
      amount: totals.get(key)?.amount || 0,
      count: totals.get(key)?.count || 0,
    }));
    const maxAmount = Math.max(...items.map((x) => x.amount), 1);
    return { items, maxAmount };
  }, [vouchers, selectedMonth]);

  const allTimeTotal = useMemo(
    () => vouchers.reduce((sum, v) => sum + v.amount, 0),
    [vouchers]
  );

  return (
    <div className="space-y-6">
      {/* Month Navigator */}
      <div className="flex items-center justify-between bg-white border border-[#E2E7E4] rounded-2xl px-3 py-2.5">
        <button
          type="button"
          onClick={() => onSelectMonth(shiftMonthKey(selectedMonth, -1))}
          aria-label="Poprzedni miesiąc"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#111814] hover:bg-[#F2F5F3] transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="text-center">
          <p className="font-display text-lg font-semibold text-[#111814]">
            {formatMonthLabel(selectedMonth)}
          </p>
          <p className="text-xs text-[#526058] tabular-nums">
            {monthStats.count}{' '}
            {monthStats.count === 1
              ? 'zeskanowany kupon'
              : monthStats.count >= 2 && monthStats.count <= 4
              ? 'zeskanowane kupony'
              : 'zeskanowanych kuponów'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelectMonth(shiftMonthKey(selectedMonth, 1))}
          aria-label="Następny miesiąc"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#111814] hover:bg-[#F2F5F3] transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#0D6E4F] text-white rounded-2xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-white/80">Suma w miesiącu</p>
          <p className="mt-1.5 font-display text-3xl font-bold tabular-nums">
            {formatPLN(monthStats.totalAmount)}
          </p>
          <p className="mt-2 text-xs text-white/75 tabular-nums">
            Łącznie od początku: {formatPLN(allTimeTotal)}
          </p>
        </div>

        <div className="bg-white border border-[#E2E7E4] rounded-2xl p-4">
          <p className="text-xs text-[#526058]">Do wykorzystania</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#111814]">
            {formatPLN(monthStats.activeAmount)}
          </p>
          <p className="mt-2 text-xs text-[#526058]">Aktywne kupony</p>
        </div>

        <div className="bg-white border border-[#E2E7E4] rounded-2xl p-4">
          <p className="text-xs text-[#526058]">Zrealizowane</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#111814]">
            {formatPLN(monthStats.redeemedAmount)}
          </p>
          <p className="mt-2 text-xs text-[#526058]">Odebrane w kasie</p>
        </div>

        <div className="bg-white border border-[#E2E7E4] rounded-2xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-[#526058]">Średni kupon</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#111814]">
            {formatPLN(monthStats.avg)}
          </p>
          <p className="mt-2 text-xs text-[#526058] tabular-nums">
            {monthStats.bottles > 0
              ? `Zapisano ${monthStats.bottles} opakowań`
              : `Na podstawie ${monthStats.count} skanów`}
          </p>
        </div>
      </div>

      {/* 6-Month Comparison Chart */}
      <div className="bg-white border border-[#E2E7E4] rounded-2xl p-5">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <div>
            <h3 className="font-display text-base font-semibold text-[#111814]">
              Zwroty w ostatnich 6 miesiącach
            </h3>
            <p className="text-xs text-[#526058] mt-0.5">
              Kliknij wybrany miesiąc, aby wyświetlić jego podsumowanie
            </p>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-44 pt-4">
          {sixMonthSeries.items.map((item) => {
            const pct = item.amount > 0 ? Math.max((item.amount / sixMonthSeries.maxAmount) * 100, 10) : 4;
            const isSelected = item.key === selectedMonth;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectMonth(item.key)}
                className="group flex flex-col items-center h-full justify-end focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E4F] rounded-xl"
              >
                <span
                  className={`text-[11px] font-mono tabular-nums mb-1.5 transition-colors ${
                    isSelected ? 'text-[#0D6E4F] font-semibold' : 'text-[#526058]'
                  }`}
                >
                  {item.amount > 0 ? `${item.amount.toFixed(0)} zł` : '0'}
                </span>
                <div className="w-full max-w-[44px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all duration-200 ${
                      isSelected
                        ? 'bg-[#0D6E4F]'
                        : item.amount > 0
                        ? 'bg-[#CFE0D8] group-hover:bg-[#9CC1B2]'
                        : 'bg-[#EEF2EF]'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span
                  className={`mt-2 text-xs whitespace-nowrap ${
                    isSelected ? 'font-semibold text-[#111814]' : 'text-[#526058]'
                  }`}
                >
                  {item.short}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Store Breakdown for Selected Month */}
      <div className="bg-white border border-[#E2E7E4] rounded-2xl p-5">
        <h3 className="font-display text-base font-semibold text-[#111814]">
          Podział według sklepów — {formatMonthLabel(selectedMonth)}
        </h3>

        {storeBreakdown.length === 0 ? (
          <p className="mt-4 text-sm text-[#526058]">
            Brak zapisanych skanów w tym miesiącu.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#EEF2EF]">
            {storeBreakdown.map((item) => {
              const preset = getStorePreset(item.store);
              const share =
                monthStats.totalAmount > 0
                  ? Math.round((item.amount / monthStats.totalAmount) * 100)
                  : 0;
              return (
                <button
                  key={item.store}
                  type="button"
                  onClick={() => onFilterStoreAndOpenVouchers?.(item.store)}
                  className="w-full py-3.5 text-left hover:bg-[#FAFBFB] transition-colors rounded-lg px-1 -mx-1"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0"
                        style={{ backgroundColor: preset.accentBg, color: preset.accentText }}
                      >
                        {preset.short}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111814] truncate">
                          {item.store}
                        </p>
                        <p className="text-xs text-[#526058] tabular-nums">
                          {item.count} {item.count === 1 ? 'kupon' : item.count <= 4 ? 'kupony' : 'kuponów'} · {share}%
                        </p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-semibold text-[#111814] shrink-0">
                      {formatPLN(item.amount)}
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#EEF2EF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0D6E4F]"
                      style={{ width: `${Math.max(share, 4)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
