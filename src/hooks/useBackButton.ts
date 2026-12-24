import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect, useRef } from 'react';

/**
 * Runs `onBack` for the system Back action while `canGoBack` is true;
 * otherwise Back leaves the app as usual.
 */
export function useBackButton(canGoBack: boolean, onBack: () => void): void {
  const state = useRef({ canGoBack, onBack });
  state.current = { canGoBack, onBack };
  // One extra history entry is kept while there is something to go back from
  const hasEntry = useRef(false);
  const removing = useRef(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = NativeApp.addListener('backButton', () => {
      if (state.current.canGoBack) state.current.onBack();
      else void NativeApp.minimizeApp();
    });
    return () => void listener.then((l) => l.remove());
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const onPopState = () => {
      if (!hasEntry.current) return;
      hasEntry.current = false;
      if (removing.current) {
        removing.current = false;
        // Something was opened again before the old entry was gone
        if (state.current.canGoBack) {
          window.history.pushState(null, '');
          hasEntry.current = true;
        }
        return;
      }
      state.current.onBack();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // No dependency list: one Back may close a layer and leave another one open
  useEffect(() => {
    if (Capacitor.isNativePlatform() || removing.current) return;
    if (canGoBack && !hasEntry.current) {
      window.history.pushState(null, '');
      hasEntry.current = true;
    } else if (!canGoBack && hasEntry.current) {
      removing.current = true;
      window.history.back();
    }
  });
}
