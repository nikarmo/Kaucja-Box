import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ isNative: vi.fn(), writeFile: vi.fn(), share: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: mocks.isNative } }));
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile: mocks.writeFile },
  Directory: { Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
}));
vi.mock('@capacitor/share', () => ({ Share: { share: mocks.share } }));

import { exportTextFile } from './fileExport';

const run = () => exportTextFile('{"a":"ż"}', 'kopia.json', 'application/json');

beforeEach(() => {
  vi.resetAllMocks();
  mocks.writeFile.mockResolvedValue({ uri: 'file:///cache/kopia.json' });
});
afterEach(() => vi.unstubAllGlobals());

describe('exportTextFile in the Android app', () => {
  beforeEach(() => mocks.isNative.mockReturnValue(true));

  it('writes the file and opens the share sheet with it', async () => {
    mocks.share.mockResolvedValue({});
    await expect(run()).resolves.toBe('shared');
    expect(mocks.writeFile).toHaveBeenCalledWith({
      path: 'kopia.json',
      data: '{"a":"ż"}',
      directory: 'CACHE',
      encoding: 'utf8',
    });
    expect(mocks.share).toHaveBeenCalledWith(
      expect.objectContaining({ files: ['file:///cache/kopia.json'] })
    );
  });

  it('does not report success when the user closes the share sheet', async () => {
    mocks.share.mockRejectedValue(new Error('Share canceled'));
    await expect(run()).resolves.toBe('cancelled');
  });

  it('rejects when writing or sharing fails', async () => {
    mocks.share.mockRejectedValue(new Error('no provider'));
    await expect(run()).rejects.toThrow('no provider');
    mocks.writeFile.mockRejectedValue(new Error('disk full'));
    await expect(run()).rejects.toThrow('disk full');
  });
});

describe('exportTextFile in the browser', () => {
  it('downloads the file without native plugins', async () => {
    mocks.isNative.mockReturnValue(false);
    const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    vi.stubGlobal('document', { createElement: () => link, body: { appendChild: vi.fn() } });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue();
    await expect(run()).resolves.toBe('downloaded');
    expect(link).toMatchObject({ href: 'blob:x', download: 'kopia.json' });
    expect(link.click).toHaveBeenCalledOnce();
    expect(mocks.writeFile).not.toHaveBeenCalled();
  });
});
