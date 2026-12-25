import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ isNative: vi.fn(), take: vi.fn(), addListener: vi.fn() }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: mocks.isNative },
  registerPlugin: () => ({ take: mocks.take, addListener: mocks.addListener }),
}));

import { interpretSharedContent, listenForSharedContent } from './sharedContent';

const LINK = 'https://nikarmo.github.io/Kaucjusz/#kupon=Lidl;2.80;123;2027-04-04;8';

describe('interpretSharedContent', () => {
  it('prefers the exact data of a link to the picture', () => {
    expect(interpretSharedContent({ text: `Zapisz: ${LINK}`, image: 'QUJD', mimeType: 'image/png' })).toMatchObject({
      kind: 'voucher',
      voucher: { store: 'Lidl', amount: 2.8, code: '123' },
    });
  });

  it('turns a picture into a file', async () => {
    const content = interpretSharedContent({ text: 'zobacz', image: 'QUJD', mimeType: 'image/png' });
    if (content?.kind !== 'image') throw new Error('expected a picture');
    expect(content.file.type).toBe('image/png');
    expect(await content.file.text()).toBe('ABC');
  });

  it('describes what cannot be used', () => {
    expect(interpretSharedContent({ text: LINK.slice(0, 50) })).toEqual({ kind: 'damaged' });
    expect(interpretSharedContent({ text: 'lista zakupów' })).toEqual({ kind: 'unknown' });
    expect(interpretSharedContent({})).toBeUndefined();
  });
});

describe('listenForSharedContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.addListener.mockResolvedValue({ remove: vi.fn() });
  });

  it('does nothing in the browser', () => {
    mocks.isNative.mockReturnValue(false);
    listenForSharedContent(vi.fn(), vi.fn());
    expect(mocks.take).not.toHaveBeenCalled();
  });

  it('reads content that started the app and content that came later', async () => {
    mocks.isNative.mockReturnValue(true);
    mocks.take.mockResolvedValueOnce({ text: LINK }).mockResolvedValueOnce({}).mockRejectedValueOnce(new Error());
    const onContent = vi.fn();
    const onError = vi.fn();
    listenForSharedContent(onContent, onError);
    await vi.waitFor(() => expect(onContent).toHaveBeenCalledOnce());
    const received = mocks.addListener.mock.calls[0][1];
    received();
    received();
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onContent).toHaveBeenCalledOnce();
  });
});
