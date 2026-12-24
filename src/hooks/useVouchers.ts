import { useCallback, useRef, useState } from 'react';
import type { Voucher } from '../types/voucher';
import { calculateExpiryDate, computeEan13CheckDigit } from '../utils/voucherParser';
import {
  backupDamaged,
  createVoucherId,
  loadVouchers,
  mergeImportedVouchers,
  readDamagedBackups,
  removeDamagedBackups,
  saveVouchers,
  type LoadResult,
} from '../utils/voucherStorage';

export const SAVE_ERROR =
  'Nie udało się zapisać zmian — pamięć aplikacji jest pełna lub zablokowana.';

const LAST_STORE_KEY = 'kauciabox_last_store_v1';

function createSampleVouchers(): Voucher[] {
  const now = new Date();
  const makeDate = (daysAgo: number, hour: number, minute: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - daysAgo), hour, minute);
    return d.toISOString();
  };
  const prevMonthDate = (day: number, hour: number, minute: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 1, day, hour, minute);
    return d.toISOString();
  };

  const ean = (prefix: string, seq: string, grosze: number) => {
    const base = `${prefix}${seq}${String(grosze).padStart(5, '0')}`;
    return `${base}${computeEan13CheckDigit(base)}`;
  };

  const rawSamples: Array<Omit<Voucher, 'expiresAt'>> = [
    {
      id: crypto.randomUUID ? crypto.randomUUID() : `v-${Date.now()}-1`,
      code: ean('2910', '418', 650),
      format: 'EAN_13',
      store: 'Lidl',
      amount: 6.5,
      bottlesCount: 13,
      note: 'Butelki PET + puszki',
      scannedAt: makeDate(0, 14, 22),
      status: 'active',
    },
    {
      id: crypto.randomUUID ? crypto.randomUUID() : `v-${Date.now()}-2`,
      code: ean('2920', '731', 450),
      format: 'EAN_13',
      store: 'Biedronka',
      amount: 4.5,
      bottlesCount: 9,
      scannedAt: makeDate(2, 17, 45),
      status: 'active',
    },
    {
      id: crypto.randomUUID ? crypto.randomUUID() : `v-${Date.now()}-3`,
      code: ean('2930', '205', 800),
      format: 'EAN_13',
      store: 'Kaufland',
      amount: 8.0,
      bottlesCount: 14,
      note: '4 szkło + 8 PET',
      scannedAt: makeDate(5, 11, 10),
      status: 'redeemed',
      redeemedAt: makeDate(5, 11, 28),
    },
    {
      id: crypto.randomUUID ? crypto.randomUUID() : `v-${Date.now()}-4`,
      code: ean('2910', '884', 550),
      format: 'EAN_13',
      store: 'Lidl',
      amount: 5.5,
      bottlesCount: 11,
      scannedAt: prevMonthDate(19, 16, 15),
      status: 'redeemed',
      redeemedAt: prevMonthDate(19, 16, 40),
    },
    {
      id: crypto.randomUUID ? crypto.randomUUID() : `v-${Date.now()}-5`,
      code: ean('2920', '119', 700),
      format: 'EAN_13',
      store: 'Biedronka',
      amount: 7.0,
      bottlesCount: 14,
      scannedAt: prevMonthDate(8, 10, 5),
      status: 'redeemed',
      redeemedAt: prevMonthDate(8, 10, 22),
    },
  ];

  return rawSamples.map((s) => ({
    ...s,
    expiresAt: calculateExpiryDate(s.scannedAt, s.store),
  }));
}

function loadInitial(): LoadResult & { damagedBackups: string[] } {
  try {
    const loaded = loadVouchers(localStorage);
    return { ...loaded, damagedBackups: readDamagedBackups(localStorage) };
  } catch {
    return { vouchers: [], damagedRaw: null, damagedBackups: [] };
  }
}

export function useVouchers() {
  const [initial] = useState(loadInitial);
  const [vouchers, setVouchers] = useState<Voucher[]>(initial.vouchers);
  // Latest saved list, so several changes in one tick build on each other
  const currentRef = useRef(initial.vouchers);
  const unsavedDamageRef = useRef(initial.damagedRaw);
  const [damagedData, setDamagedData] = useState<string[]>(() =>
    initial.damagedRaw === null
      ? initial.damagedBackups
      : [...initial.damagedBackups, initial.damagedRaw]
  );
  const [lastStore, setLastStore] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_STORE_KEY) || 'Biedronka';
    } catch {
      return 'Biedronka';
    }
  });

  /** Persists first and shows the change only if it was really saved. */
  const commit = useCallback((next: Voucher[]): boolean => {
    if (unsavedDamageRef.current !== null) {
      if (!backupDamaged(localStorage, unsavedDamageRef.current)) return false;
      unsavedDamageRef.current = null;
    }
    if (!saveVouchers(localStorage, next)) return false;
    currentRef.current = next;
    setVouchers(next);
    return true;
  }, []);

  /** Forgets unreadable data; call only after the user has exported it. */
  const discardDamagedData = useCallback(() => {
    unsavedDamageRef.current = null;
    removeDamagedBackups(localStorage);
    saveVouchers(localStorage, currentRef.current);
    setDamagedData([]);
  }, []);

  const rememberStore = useCallback((store: string) => {
    const clean = store.trim();
    if (!clean) return;
    setLastStore(clean);
    try {
      localStorage.setItem(LAST_STORE_KEY, clean);
    } catch {
      // Ignore
    }
  }, []);

  const addVoucher = useCallback(
    (input: Omit<Voucher, 'id' | 'status'>): boolean => {
      const next: Voucher = { ...input, id: createVoucherId(), status: 'active' };
      if (!commit([next, ...currentRef.current])) return false;
      rememberStore(input.store);
      return true;
    },
    [commit, rememberStore]
  );

  const updateVoucher = useCallback(
    (id: string, patch: Partial<Omit<Voucher, 'id'>>): boolean => {
      if (!commit(currentRef.current.map((v) => (v.id === id ? { ...v, ...patch } : v)))) return false;
      if (patch.store) rememberStore(patch.store);
      return true;
    },
    [commit, rememberStore]
  );

  const toggleRedeemed = useCallback(
    (id: string): boolean =>
      commit(
        currentRef.current.map((v) => {
          if (v.id !== id) return v;
          const nextStatus = v.status === 'active' ? 'redeemed' : 'active';
          return {
            ...v,
            status: nextStatus,
            redeemedAt: nextStatus === 'redeemed' ? new Date().toISOString() : undefined,
          };
        })
      ),
    [commit]
  );

  const deleteVoucher = useCallback(
    (id: string): boolean => commit(currentRef.current.filter((v) => v.id !== id)),
    [commit]
  );

  const findDuplicateByCode = useCallback(
    (code: string) => {
      const normalized = code.trim();
      return vouchers.find((v) => v.code.trim() === normalized);
    },
    [vouchers]
  );

  const loadSampleVouchers = useCallback((): boolean => {
    const existingCodes = new Set(currentRef.current.map((v) => v.code));
    const fresh = createSampleVouchers().filter((s) => !existingCodes.has(s.code));
    return commit([...fresh, ...currentRef.current]);
  }, [commit]);

  const importVouchersFromJSON = useCallback(
    (jsonText: string): { added: number; skipped: number; error?: string } => {
      const { vouchers: merged, added, skipped, error } = mergeImportedVouchers(
        currentRef.current,
        jsonText
      );
      if (error) return { added, skipped, error };
      if (added > 0 && !commit(merged)) return { added: 0, skipped: 0, error: SAVE_ERROR };
      return { added, skipped };
    },
    [commit]
  );

  const clearAllVouchers = useCallback((): boolean => commit([]), [commit]);

  return {
    vouchers,
    lastStore,
    addVoucher,
    updateVoucher,
    toggleRedeemed,
    deleteVoucher,
    findDuplicateByCode,
    loadSampleVouchers,
    importVouchersFromJSON,
    clearAllVouchers,
    damagedData,
    discardDamagedData,
  };
}
