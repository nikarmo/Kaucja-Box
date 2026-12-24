import { describe, expect, it } from 'vitest';
import type { Voucher } from '../types/voucher';
import { planReminders } from './expiryReminders';

const v = (store: string, expiresAt: string | null, patch: Partial<Voucher> = {}): Voucher => ({
  id: store,
  code: '1',
  format: 'CODE_128',
  store,
  amount: 2.5,
  scannedAt: '2026-12-20T10:00:00.000Z',
  expiresAt,
  status: 'active',
  ...patch,
});
const now = new Date(2026, 11, 24, 12);

describe('planReminders', () => {
  it('reminds 3 days before and on the last day', () => {
    const plan = planReminders([v('Lidl', '2027-01-02')], now);
    expect(plan.map((r) => r.at)).toEqual([new Date(2026, 11, 30, 10), new Date(2027, 0, 2, 10)]);
    expect(plan[0].title).toBe('Za 3 dni wygasa kupon');
    expect(plan[0].body).toMatch(/^Lidl 2,50\szł$/);
  });

  it('groups vouchers that expire on the same day', () => {
    const plan = planReminders([v('Lidl', '2027-01-02'), v('Netto', '2027-01-02')], now);
    expect(plan).toHaveLength(2);
    expect(plan[0].title).toBe('Za 3 dni wygasają kupony (2)');
    expect(plan[0].body).toMatch(/Lidl.*Netto/);
  });

  it('skips past moments, redeemed and unlimited vouchers', () => {
    const plan = planReminders(
      [
        v('jutro', '2026-12-25'),
        v('dziś po 10', '2026-12-24'),
        v('Dino', null),
        v('użyty', '2027-01-02', { status: 'redeemed' }),
      ],
      now
    );
    expect(plan.map((r) => r.body.split(' ')[0])).toEqual(['jutro']);
  });

  it('keeps the nearest reminders with unique ids', () => {
    const many = Array.from({ length: 80 }, (_, i) =>
      v(`s${i}`, new Date(Date.UTC(2027, 1, 1 + i)).toISOString().slice(0, 10))
    );
    const plan = planReminders(many, now);
    expect(plan).toHaveLength(60);
    expect(new Set(plan.map((r) => r.id)).size).toBe(60);
    expect(plan[0].body).toContain('s0');
  });
});
