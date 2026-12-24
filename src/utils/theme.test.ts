import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseThemeSetting, resolveTheme, THEME_KEY } from './theme';

describe('theme', () => {
  it('follows the phone unless the user picked a theme', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('treats a missing or unknown stored value as the phone setting', () => {
    expect(parseThemeSetting(null)).toBe('system');
    expect(parseThemeSetting('sepia')).toBe('system');
    expect(parseThemeSetting('dark')).toBe('dark');
  });

  it('uses the same storage key in the script that runs before the app', () => {
    expect(readFileSync('index.html', 'utf8')).toContain(`'${THEME_KEY}'`);
  });
});
