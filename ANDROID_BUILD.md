# Budowanie i aktualizacja pliku APK (GitHub Actions)

KaucjaBox spełnia wszystkie 3 warunki aktualizacji **in-place** (instalacja nowej wersji na już zainstalowaną bez usuwania aplikacji i utraty kuponów):

1. **Stałe `applicationId`**: `pl.kauciabox.app` (`capacitor.config.ts`).
2. **Stały klucz podpisu**:
   - **Działa od razu bez konfiguracji sekretów (`-debug.apk`)**: w repozytorium znajduje się stały klucz `scripts/debug-keystore.b64` (`alias: androiddebugkey`, `hasło: android`), który w CI jest kopiowany do `android/app/debug-keystore.b64` i dekodowany przez Gradle do katalogu tymczasowego.
   - **Opcjonalnie własny klucz release (`-release.apk`)**: po dodaniu 4 sekretów w GitHubie workflow automatycznie przełączy się na podpisywany wariant `release` (tymczasowy plik `release.keystore` jest usuwany w kroku `if: always()`).
3. **Automatycznie rosnący `versionCode`**: `100 + GITHUB_RUN_NUMBER` podmieniany przed `./gradlew assemble*`.

## Opcjonalna konfiguracja własnego klucza release (GitHub Secrets)

### 1. Wygeneruj plik Keystore

```bash
keytool -genkeypair -v \
  -keystore kauciabox-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias kauciabox
```

### 2. Zakoduj plik Keystore do Base64

- **Linux**: `base64 -w 0 kauciabox-release.jks`
- **macOS**: `base64 -i kauciabox-release.jks | tr -d '\n'`
- **Windows (PowerShell)**: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("kauciabox-release.jks")) | Set-Clipboard`

### 3. Dodaj 4 sekrety w GitHubie

Wejdź w **Settings → Secrets and variables → Actions → New repository secret** i dodaj:

| Nazwa sekretu | Wartość |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Ciąg Base64 pliku keystore |
| `ANDROID_KEYSTORE_PASSWORD` | Hasło do keystore |
| `ANDROID_KEY_ALIAS` | `kauciabox` |
| `ANDROID_KEY_PASSWORD` | Hasło do klucza |

> **Ważne przy zmianie klucza:** Jeśli przechodzisz z wersji podpisanej kluczem debug (lub losowym starym kluczem) na własny klucz release, odinstaluj poprzednią wersję **jeden, ostatni raz** (wcześniej zapisz kopię kuponów przez **Aplikacja → Kopia JSON**, wybierając np. Dysk Google, i sprawdź, czy plik tam jest). Każda kolejna aktualizacja tym samym kluczem zainstaluje się już bez utraty danych.

## Schemat wersjonowania (SemVer + numer builda)

- **Push na `main` / `master`, PR lub `workflow_dispatch`**: wersja bazowa z `package.json`, `versionName = <MAJOR.MINOR.PATCH>+b<RUN_NUM>`, artefakt `KaucjaBox-android-v<wersja>-b<RUN_NUM>`, plik `KaucjaBox-v<wersja>-b<RUN_NUM>-debug.apk` (lub `-release.apk`).
- **Tag `v*` (np. `v1.1.0`)**: `versionName = 1.1.0`, plik `KaucjaBox-v1.1.0-release.apk` (lub `-debug.apk`) automatycznie podpinany pod **GitHub Release**.
