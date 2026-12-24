import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Voucher } from '../types/voucher';
import { planReminders } from '../utils/expiryReminders';

const SETTING_KEY = 'kauciabox_reminders_v1';

type Setting = 'on' | 'off' | null;

function readSetting(): Setting {
  try {
    const value = localStorage.getItem(SETTING_KEY);
    return value === 'on' || value === 'off' ? value : null;
  } catch {
    return null;
  }
}

async function reschedule(vouchers: Voucher[]): Promise<void> {
  const { notifications: pending } = await LocalNotifications.getPending();
  if (pending.length > 0) {
    await LocalNotifications.cancel({ notifications: pending.map(({ id }) => ({ id })) });
  }
  const reminders = planReminders(vouchers, new Date());
  if (reminders.length === 0) return;
  await LocalNotifications.schedule({
    notifications: reminders.map(({ at, ...rest }) => ({
      ...rest,
      schedule: { at, allowWhileIdle: true },
      // Exact alarms would make Android open a permission screen
      isExactNotification: false,
    })),
  });
}

/** Expiry notifications; available only in the native app. */
export function useExpiryReminders(vouchers: Voucher[]) {
  const supported = Capacitor.isNativePlatform();
  const [setting, setSetting] = useState<Setting>(readSetting);
  // Runs one at a time so a slow older run cannot overwrite a newer one
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!supported || setting === null) return;
    queue.current = queue.current
      .then(() => reschedule(setting === 'on' ? vouchers : []))
      .catch(() => {});
  }, [supported, setting, vouchers]);

  /** Returns whether reminders ended up in the requested state. */
  const setEnabled = useCallback(async (enabled: boolean): Promise<boolean> => {
    let next: Setting = 'off';
    if (enabled) {
      try {
        const { display } = await LocalNotifications.requestPermissions();
        if (display === 'granted') next = 'on';
      } catch {
        // Treated like a refusal
      }
    }
    try {
      localStorage.setItem(SETTING_KEY, next);
    } catch {
      // Applies until the app is closed
    }
    setSetting(next);
    return (next === 'on') === enabled;
  }, []);

  /** Asks once, when the user saves a voucher and has not decided yet. */
  const offerOnce = useCallback(() => {
    if (supported && setting === null) void setEnabled(true);
  }, [supported, setting, setEnabled]);

  return { supported, enabled: setting === 'on', setEnabled, offerOnce };
}
