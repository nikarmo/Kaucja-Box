import type { Voucher } from '../types/voucher';
import { toIsoDate } from './dates';

export type SharedVoucher = Pick<
  Voucher,
  'code' | 'format' | 'store' | 'amount' | 'bottlesCount' | 'scannedAt'
> & { expiresAt: string | null };

const PUBLIC_URL = 'https://nikarmo.github.io/Kaucjusz/';
const HASH_KEY = '#kupon=';

/**
 * The voucher travels inside the link, after "#", which browsers never send to a
 * server. The note stays private.
 */
export function buildVoucherLink(voucher: SharedVoucher, appUrl = PUBLIC_URL): string {
  const { code, format, store, amount, bottlesCount, scannedAt, expiresAt } = voucher;
  const json = JSON.stringify([1, code, format, store, amount, bottlesCount ?? null, scannedAt, expiresAt]);
  const binary = Array.from(new TextEncoder().encode(json), (b) => String.fromCharCode(b)).join('');
  const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${appUrl}${HASH_KEY}${encoded}`;
}

const isText = (x: unknown, max: number): x is string =>
  typeof x === 'string' && x.trim().length > 0 && x.length <= max;

function isDay(x: unknown): x is string {
  const m = typeof x === 'string' ? x.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  return m !== null && toIsoDate(m[1], m[2], m[3]) === x;
}

/** Undefined when the address holds no voucher, null when the link is damaged. */
export function readVoucherLink(hash: string): SharedVoucher | null | undefined {
  if (!hash.startsWith(HASH_KEY)) return undefined;
  try {
    const base64 = hash.slice(HASH_KEY.length).replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(data) || data[0] !== 1) return null;
    const [, code, format, store, amount, bottles, scannedAt, expiresAt] = data as unknown[];
    if (!isText(code, 200) || !isText(format, 30) || !isText(store, 60)) return null;
    if (typeof amount !== 'number' || !(amount >= 0 && amount <= 10000)) return null;
    if (bottles !== null && !(Number.isInteger(bottles) && (bottles as number) > 0)) return null;
    if (!isText(scannedAt, 40) || Number.isNaN(Date.parse(scannedAt))) return null;
    if (expiresAt !== null && !isDay(expiresAt)) return null;
    return {
      code: code.trim(),
      format,
      store: store.trim(),
      amount: Math.round(amount * 100) / 100,
      bottlesCount: bottles === null ? undefined : (bottles as number),
      scannedAt: new Date(scannedAt).toISOString(),
      expiresAt,
    };
  } catch {
    return null;
  }
}
