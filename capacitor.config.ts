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
  plugins: {
    SystemBars: {
      // Aplikacja ma zawsze jasne tło, więc ikony systemowe muszą być ciemne
      // także przy włączonym trybie ciemnym telefonu.
      style: 'LIGHT',
      initialViewportFitValueHint: 'cover',
    },
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
