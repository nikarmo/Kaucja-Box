import type { Voucher } from '../types/voucher';
import { calculateExpiryDate } from './voucherParser';

export const STORAGE_KEY = 'kauciabox_vouchers_v1';
/** Unreadable data is copied to `<prefix><timestamp>` before it can be overwritten. */
export const DAMAGED_PREFIX = 'kauciabox_vouchers_damaged_';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export interface LoadResult {
  vouchers: Voucher[];
  /** Raw stored text when all or some of it could not be read. */
  damagedRaw: string | null;
}

export function createVoucherId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `v-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isStoredVoucher(item: unknown): item is Voucher {
  const v = item as Voucher | null;
  return (
    Boolean(v) &&
    typeof v!.id === 'string' &&
    typeof v!.code === 'string' &&
    typeof v!.store === 'string' &&
    typeof v!.amount === 'number'
  );
}

/** Older imports could store two vouchers under one id; edits then hit both. */
function withUniqueIds(vouchers: Voucher[]): Voucher[] {
  const seen = new Set<string>();
  return vouchers.map((v) => {
    const unique = seen.has(v.id) ? { ...v, id: createVoucherId() } : v;
    seen.add(unique.id);
    return unique;
  });
}

export function loadVouchers(storage: Store): LoadResult {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return { vouchers: [], damagedRaw: null };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { vouchers: [], damagedRaw: raw };
    const valid = parsed.filter(isStoredVoucher);
    return {
      vouchers: withUniqueIds(valid),
      damagedRaw: valid.length === parsed.length ? null : raw,
    };
  } catch {
    return { vouchers: [], damagedRaw: raw };
  }
}

/** Returns false when the browser refused to store the data (e.g. storage is full). */
export function saveVouchers(storage: Store, vouchers: Voucher[]): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(vouchers));
    return true;
  } catch {
    return false;
  }
}

export function backupDamaged(storage: Store, raw: string): boolean {
  try {
    storage.setItem(`${DAMAGED_PREFIX}${Date.now()}`, raw);
    return true;
  } catch {
    return false;
  }
}

function damagedKeys(storage: Store): string[] {
  return Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(
    (key): key is string => key !== null && key.startsWith(DAMAGED_PREFIX)
  );
}

export function readDamagedBackups(storage: Store): string[] {
  return damagedKeys(storage).map((key) => storage.getItem(key) ?? '');
}

export function removeDamagedBackups(storage: Store): void {
  for (const key of damagedKeys(storage)) storage.removeItem(key);
}

export interface MergeResult {
  vouchers: Voucher[];
  added: number;
  skipped: number;
  error?: string;
}

/**
 * Merges a JSON backup into the current list. A voucher that is already saved
 * (same id, or same code and scan time) is kept as it is now, so restoring an
 * old backup never duplicates it or undoes later edits.
 */
export function mergeImportedVouchers(existing: Voucher[], jsonText: string): MergeResult {
  const fail = (error: string): MergeResult => ({ vouchers: existing, added: 0, skipped: 0, error });

  let list: unknown;
  try {
    const parsed = JSON.parse(jsonText);
    list = Array.isArray(parsed) ? parsed : parsed?.vouchers;
  } catch {
    return fail('Nie udało się odczytać pliku JSON.');
  }
  if (!Array.isArray(list)) return fail('Plik nie zawiera poprawnej listy kuponów.');

  const nowIso = new Date().toISOString();
  const valid: Voucher[] = list
    .filter(
      (x) =>
        x &&
        typeof x.code === 'string' &&
        typeof x.store === 'string' &&
        typeof x.amount === 'number' &&
        x.amount >= 0
    )
    .map((x) => {
      const scannedAt = typeof x.scannedAt === 'string' ? x.scannedAt : nowIso;
      const store = x.store.trim();
      return {
        id: typeof x.id === 'string' ? x.id : createVoucherId(),
        code: x.code.trim(),
        format: typeof x.format === 'string' ? x.format : 'CODE_128',
        store,
        amount: Math.round(x.amount * 100) / 100,
        bottlesCount: typeof x.bottlesCount === 'number' ? x.bottlesCount : undefined,
        note: typeof x.note === 'string' ? x.note : undefined,
        scannedAt,
        expiresAt:
          x.expiresAt === null || typeof x.expiresAt === 'string'
            ? x.expiresAt
            : calculateExpiryDate(scannedAt, store),
        status: x.status === 'redeemed' ? 'redeemed' : 'active',
        redeemedAt: typeof x.redeemedAt === 'string' ? x.redeemedAt : undefined,
      };
    });
  if (valid.length === 0) return fail('Nie znaleziono żadnych poprawnych kuponów w pliku.');

  const scanKey = (v: Voucher) => `${v.code}|${v.scannedAt}`;
  const ids = new Set(existing.map((v) => v.id));
  const scans = new Set(existing.map(scanKey));
  const fresh: Voucher[] = [];
  for (const v of valid) {
    if (ids.has(v.id) || scans.has(scanKey(v))) continue;
    ids.add(v.id);
    scans.add(scanKey(v));
    fresh.push(v);
  }
  return {
    vouchers: [...fresh, ...existing].sort(
      (a, b) => new Date(b.scannedAt).getTime() - new Date(a.scannedAt).getTime()
    ),
    added: fresh.length,
    skipped: valid.length - fresh.length,
  };
}
