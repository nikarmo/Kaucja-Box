import { Capacitor } from '@capacitor/core';

const PREFERRED: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  },
};

const errorName = (err: unknown) => (err instanceof Error ? err.name : '');

export async function openCamera(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia(PREFERRED);
  } catch (err) {
    // Some devices reject the preferred settings; any camera is better than none
    if (errorName(err) !== 'OverconstrainedError') throw err;
    return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
  }
}

/** Undefined when the browser cannot tell */
export async function queryCameraPermission(): Promise<PermissionStatus | undefined> {
  try {
    return await navigator.permissions.query({ name: 'camera' as PermissionName });
  } catch {
    return undefined;
  }
}

export function cameraErrorMessage(
  err: unknown,
  permission: PermissionState | undefined,
  platform: { native: boolean; installed: boolean; android: boolean; embedded?: boolean },
  /** The refusal came too fast for a person to have answered a question */
  notAsked = false
): string {
  const name = errorName(err);
  const raw = err instanceof Error ? err.message : String(err);

  if (name === 'NotAllowedError' || /permission|denied/i.test(raw)) {
    if (platform.native) {
      return 'Aplikacja nie ma dostępu do aparatu. Włącz go w ustawieniach telefonu: Aplikacje → Kaucjusz → Uprawnienia → Aparat.';
    }
    if (platform.embedded) {
      return 'Ta strona jest otwarta wewnątrz innej aplikacji, która nie daje dostępu do aparatu. Otwórz ją w Chrome albo użyj aparatu telefonu.';
    }
    if (platform.android && /system/i.test(raw)) {
      return 'Telefon nie pozwala przeglądarce używać aparatu. Włącz go w ustawieniach telefonu: Aplikacje → Twoja przeglądarka → Uprawnienia → Aparat.';
    }
    if (permission === 'denied' && platform.android) {
      return platform.installed
        ? 'Aparat jest zablokowany, dlatego nie ma pytania o zgodę. Przytrzymaj ikonę Kaucjusza → Informacje o aplikacji → Uprawnienia → Aparat → Zezwól.'
        : 'Aparat jest zablokowany dla tej strony, dlatego nie ma pytania o zgodę. Dotknij ikony obok adresu strony → Uprawnienia → Aparat → Zezwól.';
    }
    if (platform.android && notAsked) {
      return 'Przeglądarka odmówiła bez pytania. Sprawdź w ustawieniach telefonu: Aplikacje → Twoja przeglądarka → Uprawnienia → Aparat, a także czy „Dostęp do aparatu” nie jest wyłączony dla całego telefonu.';
    }
    return 'Brak zgody na aparat. Dotknij „Spróbuj ponownie” i wybierz „Zezwól” albo zrób zdjęcie aparatem telefonu.';
  }
  if (name === 'NotFoundError') {
    return 'Nie wykryto aparatu w tym urządzeniu. Możesz wybrać zdjęcie kuponu z galerii lub wpisać kod ręcznie.';
  }
  if (name === 'NotReadableError') {
    return 'Aparat jest zajęty przez inną aplikację. Zamknij ją i spróbuj ponownie.';
  }
  return 'Nie udało się uruchomić aparatu. Zrób zdjęcie aparatem telefonu, wybierz je z galerii lub wpisz kod ręcznie.';
}

/** Short text for a screenshot, so that a refusal can be told apart from afar */
export function cameraErrorDetails(
  err: unknown,
  permission: PermissionState | undefined,
  elapsedMs: number
): string {
  const ua = navigator.userAgent;
  const browser =
    ua.match(/(?:SamsungBrowser|Firefox|EdgA|OPR|FBAV|Instagram)\/[\d]+/)?.[0] ??
    ua.match(/Chrome\/\d+/)?.[0] ??
    'inna';
  const message = err instanceof Error ? err.message : String(err);
  return [
    errorName(err) || 'Error',
    message,
    `zgoda: ${permission ?? 'nieznana'}`,
    `${Math.round(elapsedMs)} ms`,
    /; wv\)/.test(ua) ? `${browser} (w aplikacji)` : browser,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function describePlatform() {
  return {
    native: Capacitor.isNativePlatform(),
    installed: window.matchMedia('(display-mode: standalone)').matches,
    android: /android/i.test(navigator.userAgent),
    embedded: /; wv\)|FBAN|FBAV|Instagram/.test(navigator.userAgent),
  };
}
