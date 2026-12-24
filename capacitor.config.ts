import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Stałe applicationId — NIE ZMIENIAJ po pierwszej instalacji, aby Android
  // pozwalał aktualizować aplikację bez jej odinstalowywania i utraty danych.
  // Stara nazwa zostaje tu celowo, tak samo jak w kluczach localStorage.
  appId: 'pl.kauciabox.app',
  appName: 'Kaucjusz',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SystemBars: {
      // Kolor ikon systemowych ustawia aplikacja razem z motywem (useTheme).
      initialViewportFitValueHint: 'cover',
    },
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
