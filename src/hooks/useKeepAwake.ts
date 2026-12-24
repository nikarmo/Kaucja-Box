import { Capacitor } from '@capacitor/core';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { useEffect } from 'react';

/** Keeps the screen on while mounted. Silently does nothing where unsupported. */
export function useKeepAwake(): void {
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      void KeepAwake.keepAwake().catch(() => {});
      return () => void KeepAwake.allowSleep().catch(() => {});
    }

    let active = true;
    let lock: WakeLockSentinel | null = null;
    const acquire = async () => {
      // The browser drops the lock whenever the page is hidden
      if (!active || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (active) lock = next;
        else void next.release();
      } catch {
        // Refused, e.g. in battery saver mode
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release().catch(() => {});
    };
  }, []);
}
