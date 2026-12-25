import { describe, expect, it } from 'vitest';
import { buildVoucherLink, readVoucherLink, type SharedVoucher } from './voucherLink';

const voucher: SharedVoucher = {
  code: '201000302002502009110980',
  format: 'CODE_128',
  store: 'Żabka „u Łucji”',
  amount: 2.8,
  bottlesCount: 8,
  scannedAt: '2026-12-25T10:00:00.000Z',
  expiresAt: '2027-04-04',
};
const hashOf = (link: string) => link.slice(link.indexOf('#'));
const encode = (data: unknown) => `#kupon=${btoa(JSON.stringify(data))}`;

describe('voucher links', () => {
  it('carries the whole voucher', () => {
    const link = buildVoucherLink(voucher);
    expect(link).toMatch(/^https:\/\/nikarmo\.github\.io\/Kaucjusz\/#kupon=[\w-]+$/);
    expect(readVoucherLink(hashOf(link))).toEqual(voucher);
  });

  it('keeps vouchers without a limit or an item count', () => {
    const plain = { ...voucher, bottlesCount: undefined, expiresAt: null };
    expect(readVoucherLink(hashOf(buildVoucherLink(plain)))).toEqual(plain);
  });

  it('leaves the note out', () => {
    const link = buildVoucherLink({ ...voucher, note: 'tajne' } as SharedVoucher);
    expect(readVoucherLink(hashOf(link))).not.toHaveProperty('note');
  });

  it('ignores other addresses', () => {
    expect(readVoucherLink('')).toBeUndefined();
    expect(readVoucherLink('#cos')).toBeUndefined();
  });

  it.each([
    ['cut link', hashOf(buildVoucherLink(voucher)).slice(0, 40)],
    ['no data', '#kupon='],
    ['unknown version', encode([2, '1', 'CODE_128', 'Lidl', 1, null, voucher.scannedAt, null])],
    ['negative amount', encode([1, '1', 'CODE_128', 'Lidl', -1, null, voucher.scannedAt, null])],
    ['no code', encode([1, '', 'CODE_128', 'Lidl', 1, null, voucher.scannedAt, null])],
    ['bad scan date', encode([1, '1', 'CODE_128', 'Lidl', 1, null, 'wczoraj', null])],
    ['impossible day', encode([1, '1', 'CODE_128', 'Lidl', 1, null, voucher.scannedAt, '2027-02-31'])],
  ])('rejects a damaged link: %s', (_, hash) => {
    expect(readVoucherLink(hash)).toBeNull();
  });
});
