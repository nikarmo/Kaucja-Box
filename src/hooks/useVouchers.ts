import { useCallback, useRef, useState } from 'react';
import type { Voucher } from '../types/voucher';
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

  const addVoucher = useCallback(
    (input: Omit<Voucher, 'id' | 'status'>): boolean => {
      const next: Voucher = { ...input, id: createVoucherId(), status: 'active' };
      return commit([next, ...currentRef.current]);
    },
    [commit]
  );

  const updateVoucher = useCallback(
    (id: string, patch: Partial<Omit<Voucher, 'id'>>): boolean => {
      return commit(currentRef.current.map((v) => (v.id === id ? { ...v, ...patch } : v)));
    },
    [commit]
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

  /** Puts a voucher back exactly as it was, e.g. to undo a deletion. */
  const restoreVoucher = useCallback(
    (voucher: Voucher): boolean => {
      const list = currentRef.current;
      return commit(
        list.some((v) => v.id === voucher.id)
          ? list.map((v) => (v.id === voucher.id ? voucher : v))
          : [voucher, ...list]
      );
    },
    [commit]
  );

  const findDuplicateByCode = useCallback(
    (code: string) => {
      const normalized = code.trim();
      return vouchers.find((v) => v.code.trim() === normalized);
    },
    [vouchers]
  );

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
    addVoucher,
    updateVoucher,
    toggleRedeemed,
    deleteVoucher,
    restoreVoucher,
    findDuplicateByCode,
    importVouchersFromJSON,
    clearAllVouchers,
    damagedData,
    discardDamagedData,
  };
}
