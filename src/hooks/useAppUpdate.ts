import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { APP_VERSION_INFO } from '../lib/appVersion';
import { AppUpdate, checkForUpdate, type AppUpdateInfo } from '../utils/appUpdate';

const CHECK_EVERY_MS = 12 * 60 * 60 * 1000;
const DISMISSED_KEY = 'kaucjusz_update_dismissed_v1';

function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

/** Android app only: finds a newer APK on the Kaucjusz page and installs it on request. */
export function useAppUpdate() {
  const supported = Capacitor.isNativePlatform();
  const [update, setUpdate] = useState<AppUpdateInfo | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [dismissedVersion, setDismissedVersion] = useState(readDismissed);
  const lastSuccess = useRef(0);

  const check = useCallback(async () => {
    setStatus('Sprawdzam…');
    try {
      const found = await checkForUpdate(APP_VERSION_INFO.buildNumber);
      lastSuccess.current = Date.now();
      setUpdate(found);
      setStatus(found ? '' : 'Masz najnowszą wersję.');
    } catch {
      setStatus('Nie udało się sprawdzić. Sprawdź połączenie z internetem.');
    }
  }, []);

  useEffect(() => {
    if (!supported) return;
    const checkIfDue = () => {
      const due = Date.now() - lastSuccess.current > CHECK_EVERY_MS;
      if (due && document.visibilityState === 'visible') void check();
    };
    checkIfDue();
    document.addEventListener('visibilitychange', checkIfDue);
    return () => document.removeEventListener('visibilitychange', checkIfDue);
  }, [supported, check]);

  const install = async () => {
    if (!update || busy) return;
    setBusy(true);
    setStatus('Pobieranie…');
    const progress = AppUpdate.addListener('progress', ({ percent }) => setStatus(`Pobieranie… ${percent}%`));
    try {
      const { state } = await AppUpdate.install({ url: update.apkUrl });
      setStatus(
        {
          installing: 'Potwierdź instalację w okienku Androida.',
          'needs-permission': 'Zezwól Kaucjuszowi na instalowanie aplikacji i wróć tutaj.',
          'not-newer': 'Masz już tę wersję.',
        }[state]
      );
    } catch {
      setStatus('Nie udało się pobrać aktualizacji. Spróbuj ponownie.');
    } finally {
      setBusy(false);
      void progress.then((handle) => handle.remove());
    }
  };

  const dismiss = () => {
    if (!update) return;
    setDismissedVersion(update.version);
    try {
      localStorage.setItem(DISMISSED_KEY, update.version);
    } catch {
      // Then the notice simply returns next time
    }
  };

  return {
    supported,
    update,
    status,
    busy,
    /** "Później" hides the notice for this version; it stays available in the "Aplikacja" tab. */
    showNotice: update !== null && update.version !== dismissedVersion,
    check,
    install,
    dismiss,
  };
}

export type AppUpdateState = ReturnType<typeof useAppUpdate>;
