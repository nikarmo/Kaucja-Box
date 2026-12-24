import { useCallback, useEffect, useState } from 'react';
import type { Voucher } from '../types/voucher';
import { calculateExpiryDate, computeEan13CheckDigit } from '../utils/voucherParser';

const STORAGE_KEY = 'kauciabox_vouchers_v1';
const LAST_STORE_KEY = 'kauciabox_last_store_v1';

function readStoredVouchers(): Voucher[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Voucher =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.code === 'string' &&
        typeof item.store === 'string' &&
        typeof item.amount === 'number'
    );
  } catch {
    return [];
  }
}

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

export function useVouchers() {
  const [vouchers, setVouchers] = useState<Voucher[]>(() => readStoredVouchers());
  const [lastStore, setLastStore] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_STORE_KEY) || 'Biedronka';
    } catch {
      return 'Biedronka';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(vouchers));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [vouchers]);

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
    (input: Omit<Voucher, 'id' | 'status'>) => {
      const next: Voucher = {
        ...input,
        id:
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `v-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        status: 'active',
      };
      setVouchers((prev) => [next, ...prev]);
      rememberStore(input.store);
      return next;
    },
    [rememberStore]
  );

  const updateVoucher = useCallback(
    (id: string, patch: Partial<Omit<Voucher, 'id'>>) => {
      setVouchers((prev) =>
        prev.map((v) => (v.id === id ? { ...v, ...patch } : v))
      );
      if (patch.store) rememberStore(patch.store);
    },
    [rememberStore]
  );

  const toggleRedeemed = useCallback((id: string) => {
    setVouchers((prev) =>
      prev.map((v) => {
        if (v.id !== id) return v;
        const nextStatus = v.status === 'active' ? 'redeemed' : 'active';
        return {
          ...v,
          status: nextStatus,
          redeemedAt: nextStatus === 'redeemed' ? new Date().toISOString() : undefined,
        };
      })
    );
  }, []);

  const deleteVoucher = useCallback((id: string) => {
    setVouchers((prev) => prev.filter((v) => v.id !== id));
  }, []);

  const findDuplicateByCode = useCallback(
    (code: string) => {
      const normalized = code.trim();
      return vouchers.find((v) => v.code.trim() === normalized);
    },
    [vouchers]
  );

  const loadSampleVouchers = useCallback(() => {
    const samples = createSampleVouchers();
    setVouchers((prev) => {
      const existingCodes = new Set(prev.map((v) => v.code));
      const fresh = samples.filter((s) => !existingCodes.has(s.code));
      return [...fresh, ...prev];
    });
  }, []);

  const importVouchersFromJSON = useCallback((jsonText: string): { added: number; error?: string } => {
    try {
      const parsed = JSON.parse(jsonText);
      const list = Array.isArray(parsed) ? parsed : parsed?.vouchers;
      if (!Array.isArray(list)) {
        return { added: 0, error: 'Plik nie zawiera poprawnej listy kuponów.' };
      }
      const valid: Voucher[] = list
        .filter(
          (x) =>
            x &&
            typeof x.code === 'string' &&
            typeof x.store === 'string' &&
            typeof x.amount === 'number' &&
            x.amount >= 0
        )
        .map((x) => ({
          id: typeof x.id === 'string' ? x.id : `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          code: x.code.trim(),
          format: typeof x.format === 'string' ? x.format : 'CODE_128',
          store: x.store.trim(),
          amount: Math.round(x.amount * 100) / 100,
          bottlesCount: typeof x.bottlesCount === 'number' ? x.bottlesCount : undefined,
          note: typeof x.note === 'string' ? x.note : undefined,
          scannedAt: typeof x.scannedAt === 'string' ? x.scannedAt : new Date().toISOString(),
          expiresAt:
            x.expiresAt === null
              ? null
              : typeof x.expiresAt === 'string'
              ? x.expiresAt
              : calculateExpiryDate(
                  typeof x.scannedAt === 'string' ? x.scannedAt : new Date().toISOString(),
                  x.store.trim()
                ),
          status: x.status === 'redeemed' ? 'redeemed' : 'active',
          redeemedAt: typeof x.redeemedAt === 'string' ? x.redeemedAt : undefined,
        }));

      if (valid.length === 0) {
        return { added: 0, error: 'Nie znaleziono żadnych poprawnych kuponów w pliku.' };
      }

      let addedCount = 0;
      setVouchers((prev) => {
        const seen = new Set(prev.map((v) => `${v.code}|${v.scannedAt}`));
        const uniqueNew = valid.filter((v) => !seen.has(`${v.code}|${v.scannedAt}`));
        addedCount = uniqueNew.length;
        return [...uniqueNew, ...prev].sort(
          (a, b) => new Date(b.scannedAt).getTime() - new Date(a.scannedAt).getTime()
        );
      });
      return { added: addedCount };
    } catch {
      return { added: 0, error: 'Nie udało się odczytać pliku JSON.' };
    }
  }, []);

  const clearAllVouchers = useCallback(() => {
    setVouchers([]);
  }, []);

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
  };
}
