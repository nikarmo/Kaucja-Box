import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  parseThemeSetting,
  resolveTheme,
  THEME_KEY,
  type Theme,
  type ThemeSetting,
} from '../utils/theme';

const THEME_COLORS: Record<Theme, string> = { light: '#0D6E4F', dark: '#18201C' };
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function readSetting(): ThemeSetting {
  try {
    return parseThemeSetting(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
}

function subscribeToSystem(onChange: () => void) {
  darkQuery.addEventListener('change', onChange);
  return () => darkQuery.removeEventListener('change', onChange);
}

/** Matches the clock, battery and navigation buttons to what is drawn behind them. */
function styleSystemBars(theme: Theme) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  if (!Capacitor.isNativePlatform()) return;
  void SystemBars.setStyle({
    style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
  }).catch(() => {});
}

/** `forceLightBars` is for screens that stay white in the dark theme. */
export function useTheme(forceLightBars: boolean) {
  const [setting, setSettingState] = useState<ThemeSetting>(readSetting);
  const systemDark = useSyncExternalStore(subscribeToSystem, () => darkQuery.matches);
  const theme = resolveTheme(setting, systemDark);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    styleSystemBars(forceLightBars ? 'light' : theme);
  }, [theme, forceLightBars]);

  const setSetting = (next: ThemeSetting) => {
    setSettingState(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // The choice still applies until the app is closed
    }
  };

  return { setting, setSetting };
}
