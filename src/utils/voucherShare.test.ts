import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ isNative: vi.fn(), writeFile: vi.fn(), share: vi.fn(), render: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: mocks.isNative } }));
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile: mocks.writeFile },
  Directory: { Cache: 'CACHE' },
}));
vi.mock('@capacitor/share', () => ({ Share: { share: mocks.share } }));
vi.mock('./voucherImage', () => ({ renderVoucherImage: mocks.render }));

import { shareVoucher } from './voucherShare';

const voucher = {
  code: '123',
  format: 'CODE_128',
  store: 'Lidl',
  amount: 2.8,
  scannedAt: '2026-12-25T10:00:00.000Z',
  expiresAt: '2027-04-04',
};
const writeText = vi.fn();
const setNavigator = (nav: object) => vi.stubGlobal('navigator', { clipboard: { writeText }, ...nav });
const named = (name: string) => Object.assign(new Error(name), { name });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.render.mockResolvedValue(new Blob(['png']));
});
afterEach(() => vi.unstubAllGlobals());

describe('shareVoucher in the browser', () => {
  it('shares the picture together with the link', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setNavigator({ share, canShare: () => true });
    await expect(shareVoucher(voucher)).resolves.toBe('shared');
    const sent = share.mock.calls[0][0];
    expect(sent.files[0].name).toBe('kupon.png');
    expect(sent.text).toContain('ważny do 04.04.2027');
    expect(sent.text).toContain('https://nikarmo.github.io/Kaucjusz/#kupon=');
  });

  it('shares the text alone when pictures are not supported', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setNavigator({ share, canShare: () => false });
    await shareVoucher(voucher);
    expect(share.mock.calls[0][0]).not.toHaveProperty('files');
  });

  it('copies nothing when the user changes their mind', async () => {
    setNavigator({ share: vi.fn().mockRejectedValue(named('AbortError')), canShare: () => true });
    await expect(shareVoucher(voucher)).resolves.toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies the text when sharing is refused or missing', async () => {
    setNavigator({ share: vi.fn().mockRejectedValue(named('NotAllowedError')), canShare: () => true });
    await expect(shareVoucher(voucher)).resolves.toBe('copied');
    setNavigator({});
    await expect(shareVoucher(voucher)).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledTimes(2);
  });
});

describe('shareVoucher in the Android app', () => {
  beforeEach(() => {
    mocks.isNative.mockReturnValue(true);
    mocks.writeFile.mockResolvedValue({ uri: 'file:///cache/kupon.png' });
    vi.stubGlobal(
      'FileReader',
      class {
        result = 'data:image/png;base64,QUJD';
        onload = () => {};
        readAsDataURL() {
          this.onload();
        }
      }
    );
  });

  it('writes the picture as a real file and shares it', async () => {
    mocks.share.mockResolvedValue({});
    await expect(shareVoucher(voucher)).resolves.toBe('shared');
    expect(mocks.writeFile).toHaveBeenCalledWith({ path: 'kupon.png', data: 'QUJD', directory: 'CACHE' });
    expect(mocks.share).toHaveBeenCalledWith(
      expect.objectContaining({ files: ['file:///cache/kupon.png'], text: expect.stringContaining('#kupon=') })
    );
  });

  it('tells a closed share sheet from a failure', async () => {
    mocks.share.mockRejectedValue(new Error('Share canceled'));
    await expect(shareVoucher(voucher)).resolves.toBe('cancelled');
    mocks.share.mockRejectedValue(new Error('no provider'));
    await expect(shareVoucher(voucher)).rejects.toThrow('no provider');
  });
});
