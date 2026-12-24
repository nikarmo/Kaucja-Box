import type { Voucher } from '../types/voucher';
import { getVoucherExpiryInfo } from './voucherParser';

export type StatusFilter = 'active' | 'redeemed' | 'all';

const time = (iso?: string) => new Date(iso ?? '').getTime() || 0;

/** Usable vouchers by nearest expiry, then unlimited ones, then expired ones. */
function activeSortKey(v: Voucher): number {
  const { state, daysLeft } = getVoucherExpiryInfo(v);
  if (state === 'unlimited') return 1e6;
  if (state === 'expired') return 2e6 - daysLeft!;
  return daysLeft!;
}

export function listVouchers(vouchers: Voucher[], status: StatusFilter): Voucher[] {
  if (status === 'active') {
    return vouchers
      .filter((v) => v.status === 'active')
      .map((v) => ({ v, key: activeSortKey(v) }))
      .sort((a, b) => a.key - b.key || time(b.v.scannedAt) - time(a.v.scannedAt))
      .map(({ v }) => v);
  }
  if (status === 'redeemed') {
    return vouchers
      .filter((v) => v.status === 'redeemed')
      .sort((a, b) => time(b.redeemedAt ?? b.scannedAt) - time(a.redeemedAt ?? a.scannedAt));
  }
  return [...vouchers].sort((a, b) => time(b.scannedAt) - time(a.scannedAt));
}

export function summarizeVouchers(vouchers: Voucher[]) {
  const summary = {
    count: vouchers.length,
    activeCount: 0,
    redeemedCount: 0,
    usableCount: 0,
    usableAmount: 0,
    expiredAmount: 0,
    redeemedAmount: 0,
  };
  for (const v of vouchers) {
    if (v.status === 'redeemed') {
      summary.redeemedCount += 1;
      summary.redeemedAmount += v.amount;
      continue;
    }
    summary.activeCount += 1;
    if (getVoucherExpiryInfo(v).state === 'expired') {
      summary.expiredAmount += v.amount;
    } else {
      summary.usableCount += 1;
      summary.usableAmount += v.amount;
    }
  }
  return summary;
}
