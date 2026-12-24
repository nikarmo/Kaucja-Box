import type { Voucher } from '../types/voucher';
import { formatPLN, getVoucherExpiryInfo } from './voucherParser';

export interface Reminder {
  id: number;
  title: string;
  body: string;
  at: Date;
}

const REMINDER_HOUR = 10;
const DAYS_BEFORE = [
  { days: 3, one: 'Za 3 dni wygasa kupon', many: 'Za 3 dni wygasają kupony' },
  { days: 0, one: 'Dziś ostatni dzień ważności kuponu', many: 'Dziś ostatni dzień ważności kuponów' },
];
/** Android limits pending alarms; the list is refreshed on every app start. */
const MAX_REMINDERS = 60;

/** One reminder per day and kind, listing all vouchers that expire together. */
export function planReminders(vouchers: Voucher[], now: Date): Reminder[] {
  const groups = new Map<string, { one: string; many: string; at: Date; items: Voucher[] }>();
  for (const voucher of vouchers) {
    if (voucher.status !== 'active') continue;
    const { dateIso } = getVoucherExpiryInfo(voucher);
    if (!dateIso) continue;
    const [y, m, d] = dateIso.split('-').map(Number);
    for (const { days, one, many } of DAYS_BEFORE) {
      const at = new Date(y, m - 1, d - days, REMINDER_HOUR);
      if (at <= now) continue;
      const key = `${dateIso}|${days}`;
      const group = groups.get(key) ?? { one, many, at, items: [] };
      group.items.push(voucher);
      groups.set(key, group);
    }
  }
  return [...groups.values()]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_REMINDERS)
    .map(({ one, many, at, items }, i) => ({
      id: i + 1,
      title: items.length === 1 ? one : `${many} (${items.length})`,
      body: items.map((v) => `${v.store} ${formatPLN(v.amount)}`).join(', '),
      at,
    }));
}
