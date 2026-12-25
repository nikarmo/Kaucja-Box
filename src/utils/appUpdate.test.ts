import { afterEach, expect, it, vi } from 'vitest';
import { checkForUpdate } from './appUpdate';

const respond = (body: unknown, status = 200) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));
const latest = { versionCode: 160, versionName: '1.0.0+b60', apk: 'Kaucjusz-160.apk' };

afterEach(() => vi.unstubAllGlobals());

it.each(['59', '9', 'dev'])('offers build 60 to build %s', async (installed) => {
  respond(latest);
  expect(await checkForUpdate(installed)).toEqual({
    version: '1.0.0+b60',
    apkUrl: 'https://nikarmo.github.io/Kaucjusz/Kaucjusz-160.apk',
  });
});

it.each(['60', '61'])('stays quiet on build %s', async (installed) => {
  respond(latest);
  expect(await checkForUpdate(installed)).toBeNull();
});

it('reports a missing or broken file as a failed check', async () => {
  respond({}, 404);
  await expect(checkForUpdate('59')).rejects.toThrow('404');
  respond({});
  await expect(checkForUpdate('59')).rejects.toThrow('Invalid');
});
