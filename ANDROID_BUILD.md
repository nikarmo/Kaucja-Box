# Budowanie i aktualizacja pliku APK (GitHub Actions)

Aby móc **aktualizować KaucjaBox na telefonie bez jej odinstalowywania** (i bez utraty zapisanych kuponów w pamięci urządzenia), każda kolejna wersja APK musi spełniać trzy warunki:
1. Stałe `applicationId` (`pl.kauciabox.app` — ustawione w `capacitor.config.ts`).
2. Rosnący `versionCode` (`100 + GITHUB_RUN_NUMBER` — ustawiany automatycznie przy każdym buildzie).
3. Ten sam klucz podpisujący (**Keystore**) zapisany w sekretach GitHuba.

## Jednorazowa konfiguracja klucza podpisywania (5 minut)

### 1. Wygeneruj własny plik Keystore (raz i zachowaj jego kopię zapasową!)

```bash
keytool -genkeypair -v \
  -keystore kauciabox-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias kauciabox
```

### 2. Zakoduj plik Keystore do Base64

- **Linux / macOS**:
  ```bash
  base64 -w 0 kauciabox-release.jks
  ```
  *(na macOS: `base64 -i kauciabox-release.jks | tr -d '\n'`)*
- **Windows (PowerShell)**:
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("kauciabox-release.jks")) | Set-Clipboard
  ```

### 3. Dodaj 4 sekrety w GitHubie

Wejdź w repozytorium GitHub: **Settings → Secrets and variables → Actions → New repository secret** i dodaj:

| Nazwa sekretu | Wartość |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Ciąg Base64 wygenerowany w kroku 2 |
| `ANDROID_KEYSTORE_PASSWORD` | Hasło do pliku keystore |
| `ANDROID_KEY_ALIAS` | `kauciabox` (alias podany przy `keytool`) |
| `ANDROID_KEY_PASSWORD` | Hasło do klucza (zwykle takie samo jak do keystore) |

> **Ważne:** Nie wrzucaj pliku `kauciabox-release.jks` do repozytorium (jest na liście `.gitignore`). Jeśli wcześniej zainstalowałeś wersję `-debug.apk`, odinstaluj ją **raz** przed pierwszą instalacją podpisanej wersji `-release.apk` (wcześniej zrób kopię kuponów przez **Aplikacja → Kopia JSON**). Każda kolejna wersja `-release.apk` będzie się już instalować jako zwykła aktualizacja.

## Wydawanie nowej wersji (SemVer)

- **Push na `main` / `master` lub ręczne uruchomienie**: buduje artefakt `KaucjaBox-android-v1.0.0-b<nr>` z plikiem `KaucjaBox-v1.0.0-b<nr>-release.apk` (`versionName: 1.0.0+b<nr>`, `versionCode: 100+<nr>`).
- **Tag wersji (np. `git tag v1.1.0 && git push origin v1.1.0`)**: buduje `KaucjaBox-v1.1.0-release.apk` i automatycznie tworzy **GitHub Release** z podpiętym plikiem APK gotowym do pobrania prosto na telefon.
