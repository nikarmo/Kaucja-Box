import { afterEach, describe, expect, it, vi } from 'vitest';
import { cameraErrorMessage, openCamera } from './cameraAccess';

const named = (name: string, message = name) => Object.assign(new Error(message), { name });
const web = { native: false, installed: false, android: true };

describe('cameraErrorMessage', () => {
  const blocked = named('NotAllowedError', 'Permission denied');

  it('explains where to unblock the camera', () => {
    expect(cameraErrorMessage(blocked, 'denied', web)).toContain('obok adresu strony');
    expect(cameraErrorMessage(blocked, 'denied', { ...web, installed: true })).toContain('Przytrzymaj ikonę');
    expect(cameraErrorMessage(blocked, 'denied', { ...web, native: true })).toContain('Aplikacje → Kaucjusz');
    expect(
      cameraErrorMessage(named('NotAllowedError', 'Permission denied by system'), 'granted', web)
    ).toContain('Telefon nie pozwala przeglądarce');
  });

  it('suggests another try when the question was only dismissed', () => {
    expect(cameraErrorMessage(named('NotAllowedError', 'Permission dismissed'), 'prompt', web)).toContain(
      'Spróbuj ponownie'
    );
  });

  it('points to the phone settings when the browser refused without asking', () => {
    const refused = (platform: typeof web & { embedded?: boolean }) =>
      cameraErrorMessage(blocked, 'prompt', platform, true);
    expect(refused(web)).toContain('odmówiła bez pytania');
    expect(refused({ ...web, embedded: true })).toContain('wewnątrz innej aplikacji');
  });

  it('tells a busy camera from a missing one', () => {
    expect(cameraErrorMessage(named('NotReadableError'), 'granted', web)).toContain('zajęty');
    expect(cameraErrorMessage(named('NotFoundError'), 'granted', web)).toContain('Nie wykryto');
  });
});

describe('openCamera', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('takes any camera when the preferred settings are rejected', async () => {
    const getUserMedia = vi.fn().mockRejectedValueOnce(named('OverconstrainedError')).mockResolvedValue('stream');
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    await expect(openCamera()).resolves.toBe('stream');
    expect(getUserMedia).toHaveBeenLastCalledWith({ audio: false, video: true });
  });

  it('does not ask twice after a refusal', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(named('NotAllowedError'));
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    await expect(openCamera()).rejects.toThrow();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });
});
