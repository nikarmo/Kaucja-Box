# Budowanie i aktualizacja pliku APK (GitHub Actions)

KaucjaBox spełnia wszystkie 3 warunki aktualizacji **in-place** (instalacja nowej wersji na już zainstalowaną bez usuwania aplikacji i utraty kuponów):

1. **Stałe `applicationId`**: `pl.kauciabox.app` (`capacitor.config.ts`).
2. **Stały klucz podpisu**: własny klucz release z GitHub Secrets (konfiguracja niżej). Klucza nie ma w repozytorium. Bez sekretów powstaje tylko APK `-test.apk` z jednorazowym kluczem, który **nie zaktualizuje** zainstalowanej aplikacji, a build z tagu `v*` kończy się błędem.
3. **Automatycznie rosnący `versionCode`**: `100 + GITHUB_RUN_NUMBER` podmieniany przed `./gradlew assemble*`.

## Konfiguracja klucza release (GitHub Secrets)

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

Zachowaj plik `.jks` i hasła także poza GitHubem (np. w menedżerze haseł). Po ich utracie nie da się już aktualizować zainstalowanej aplikacji.

## Przejście ze starego klucza debug (jednorazowo)

Buildy do `b13` oraz przejściowy build `b14` (commit `d95d5bf`) są podpisane kluczem, który był publicznie w repozytorium. Android nie pozwala zmienić klucza przy aktualizacji, dlatego:

1. Zainstaluj na starej wersji **build przejściowy `b14`** (ten sam stary klucz, kupony zostają). Wcześniejsze wersje nie eksportują plików na Androidzie.
2. Zrób **Aplikacja → Kopia JSON** i sprawdź, czy plik da się otworzyć poza aplikacją.
3. Dopiero wtedy odinstaluj aplikację i zainstaluj `-release.apk`.
4. Wczytaj kopię przez **Aplikacja → Import JSON**.

## Schemat wersjonowania (SemVer + numer builda)

- **Push na `main` / `master`, PR lub `workflow_dispatch`**: wersja bazowa z `package.json`, `versionName = <MAJOR.MINOR.PATCH>+b<RUN_NUM>`, artefakt `KaucjaBox-android-v<wersja>-b<RUN_NUM>`, plik `KaucjaBox-v<wersja>-b<RUN_NUM>-release.apk` (bez sekretów: `-test.apk`).
- **Tag `v*` (np. `v1.1.0`)**: `versionName = 1.1.0`, plik `KaucjaBox-v1.1.0-release.apk` automatycznie podpinany pod **GitHub Release**.
