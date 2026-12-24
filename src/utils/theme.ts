export type ThemeSetting = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

/** Also read by the inline script in index.html, which runs before the app loads. */
export const THEME_KEY = 'kauciabox_theme_v1';

export function parseThemeSetting(value: string | null): ThemeSetting {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function resolveTheme(setting: ThemeSetting, systemDark: boolean): Theme {
  if (setting === 'system') return systemDark ? 'dark' : 'light';
  return setting;
}
