import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Stałe applicationId — NIE ZMIENIAJ po pierwszej instalacji, aby Android
  // pozwalał aktualizować aplikację bez jej odinstalowywania i utraty danych.
  appId: 'pl.kauciabox.app',
  appName: 'KaucjaBox',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
