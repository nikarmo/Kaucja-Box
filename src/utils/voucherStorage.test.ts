import { describe, expect, it } from 'vitest';
import type { Voucher } from '../types/voucher';
import {
  STORAGE_KEY,
  backupDamaged,
  loadVouchers,
  mergeImportedVouchers,
  readDamagedBackups,
  removeDamagedBackups,
  saveVouchers,
} from './voucherStorage';

function fakeStorage(initial?: string, full = false) {
  const map = new Map<string, string>(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('QuotaExceededError');
      map.set(k, v);
    },
    removeItem: (k: string) => void map.delete(k),
  };
}

const voucher = (patch: Partial<Voucher> = {}): Voucher => ({
  id: 'a',
  code: '123',
  format: 'CODE_128',
  store: 'Lidl',
  amount: 5,
  scannedAt: '2026-12-01T10:00:27.000Z',
  expiresAt: '2027-03-11',
  status: 'active',
  ...patch,
});

describe('loadVouchers', () => {
  it('reads back what was saved', () => {
    const storage = fakeStorage();
    expect(saveVouchers(storage, [voucher()])).toBe(true);
    expect(loadVouchers(storage)).toEqual({ vouchers: [voucher()], damagedRaw: null });
  });

  it.each(['[{"id":"a","co', '{"id":"a"}'])('reports unreadable data: %s', (raw) => {
    expect(loadVouchers(fakeStorage(raw))).toEqual({ vouchers: [], damagedRaw: raw });
  });

  it('keeps valid vouchers and reports the damaged rest', () => {
    const raw = JSON.stringify([voucher(), { id: 'b', code: '9' }]);
    expect(loadVouchers(fakeStorage(raw))).toEqual({ vouchers: [voucher()], damagedRaw: raw });
  });

  it('separates vouchers that share an id', () => {
    const raw = JSON.stringify([voucher(), voucher({ code: '456' })]);
    const { vouchers, damagedRaw } = loadVouchers(fakeStorage(raw));
    expect(new Set(vouchers.map((v) => v.id)).size).toBe(2);
    expect(damagedRaw).toBeNull();
  });
});

describe('saving', () => {
  it('reports failure when storage is full', () => {
    const storage = fakeStorage('[]', true);
    expect(saveVouchers(storage, [voucher()])).toBe(false);
    expect(backupDamaged(storage, 'x')).toBe(false);
  });

  it('backs damaged data up next to the vouchers and removes only the backup', () => {
    const storage = fakeStorage('[]');
    backupDamaged(storage, '[{"broken');
    expect(readDamagedBackups(storage)).toEqual(['[{"broken']);
    removeDamagedBackups(storage);
    expect(readDamagedBackups(storage)).toEqual([]);
    expect(storage.getItem(STORAGE_KEY)).toBe('[]');
  });
});

describe('mergeImportedVouchers', () => {
  const backup = (...vouchers: unknown[]) => JSON.stringify({ vouchers });

  it('does not duplicate or revert a voucher edited after the backup', () => {
    const edited = voucher({ scannedAt: '2026-12-01T10:00:00.000Z', amount: 7, status: 'redeemed' });
    const result = mergeImportedVouchers([edited], backup(voucher()));
    expect(result).toEqual({ vouchers: [edited], added: 0, skipped: 1 });
  });

  it('adds missing vouchers and counts them', () => {
    const result = mergeImportedVouchers(
      [voucher()],
      backup(voucher(), voucher({ id: 'b', code: '456', scannedAt: '2026-12-05T10:00:00.000Z' }))
    );
    expect(result).toMatchObject({ added: 1, skipped: 1 });
    expect(result.vouchers.map((v) => v.id)).toEqual(['b', 'a']);
  });

  it('skips repeats inside the file and the same scan under another id', () => {
    const result = mergeImportedVouchers(
      [voucher()],
      backup(voucher({ id: 'x' }), voucher({ id: 'b', code: '9' }), voucher({ id: 'b', code: '8' }))
    );
    expect(result).toMatchObject({ added: 1, skipped: 2 });
  });

  it.each(['nie json', '{}', 'null', '[{"code":1}]'])('rejects a bad file: %s', (text) => {
    const existing = [voucher()];
    const result = mergeImportedVouchers(existing, text);
    expect(result.error).toBeTruthy();
    expect(result.vouchers).toBe(existing);
  });
});
