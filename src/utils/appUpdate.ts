import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

// Published from main by .github/workflows/deploy-pwa.yml
const PAGE_URL = 'https://nikarmo.github.io/Kaucjusz/';
/** build-android-apk.yml sets versionCode to 100 + build number */
const VERSION_CODE_OFFSET = 100;

export interface AppUpdateInfo {
  version: string;
  apkUrl: string;
}

interface AppUpdatePlugin {
  install(options: { url: string }): Promise<{ state: 'installing' | 'needs-permission' | 'not-newer' }>;
  addListener(event: 'progress', listener: (e: { percent: number }) => void): Promise<PluginListenerHandle>;
}

export const AppUpdate = registerPlugin<AppUpdatePlugin>('AppUpdate');

/** The published build when it is newer, null when up to date. Rejects without internet. */
export async function checkForUpdate(installedBuild: string): Promise<AppUpdateInfo | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${PAGE_URL}version.json`, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const latest = (await res.json()) as { versionCode?: number; versionName?: string; apk?: string };
    if (!latest.versionCode || !latest.versionName || !latest.apk) throw new Error('Invalid version.json');
    // A local "dev" build counts as older than anything published
    const installedCode = VERSION_CODE_OFFSET + (Number.parseInt(installedBuild, 10) || 0);
    if (latest.versionCode <= installedCode) return null;
    return { version: latest.versionName, apkUrl: PAGE_URL + latest.apk };
  } finally {
    clearTimeout(timer);
  }
}
