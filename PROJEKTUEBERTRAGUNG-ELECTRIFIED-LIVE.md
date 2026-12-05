# Electrified Live — Projekt-Übergabe (für Weiterverwendung durch eine andere KI)

**Stand:** 27.11.2026
**Projekt:** `electrified-live` (Expo SDK 58, React Native 0.88, expo-router)
**Pfad in diesem Repository:** Projekt-Root (dieses Verzeichnis)

---

## 1. Was ist dieses Projekt?

**Electrified Live** ist eine iOS- (und Android-) App — ein **Auto-Dashboard** für ein
Fahrzeug-Interface (ESP32 per **BLE**), das 1:1 aus einer analysierten Android-APK
(„F1 Race Radar"-App) portiert wurde.

- **OBD-Engine** (`src/engine/OBDEngine.ts`): Statemachine INIT → STATIC → CYCLE, AT-Befehle,
  CAN-Frame-Parsing, Signal-Dekodierung (Geschwindigkeit, Temperaturen, Batterie,
  Ladedaten, VIN, Reichweite etc.)
- **BLE-Transport** (`src/engine/BluetoothManager.ts`): Scan/Connect/Write/Notify zum ESP32
- **UI** (`src/app/`): Tabs Car / Battery / Charger / Log / Settings + DevicePicker + manuell/about
- **Hooks** (`src/hooks/`): reaktive Signal-Lesung (`useSignal`, `useVin`, `useConnectState`…)
- **Theme/UI-Komponenten**: `src/theme.ts`, `src/components/UI.tsx`

**Ziel-Apps:**
- **iOS:** Bundle-ID `at.dronepix.electrified`, ASC-App-ID **6839994654** („Electrified Live")
- **Android:** Package `at.dronepix.electrifiedlive`

**Namens-Vorgabe:** Die App hat **nichts mit F1 Radar zu tun** — **kein „f1radar"-Naming**.
Alle Bezeichner müssen auf **Electrified Live** ausgerichtet sein.

---

## 2. Zusammenfassung des Chats / Arbeitsverlauf

Chronologischer Ablauf der gesamten Session (wichtigste Punkte):

1. **Projekt-Setup**: Expo-SDK-58-Projekt (`create-expo-app`-Scaffold) aufgebaut, Template-Dateien
   entfernt, Router-Screens unter `src/app/` implementiert, `npx tsc --noEmit` → **0 Fehler**.
2. **EAS-Init**: `eas init` → Expo-Konto **`dejay58`**, Projekt `@dejay58/electrified-live`,
   Project-ID `b1c1cf92-3749-46c1-b140-ea21f542a4b7`. `eas build:configure -p ios` OK.
3. **Android-Credentials**: **ERLEDIGT** — EAS-Cloud-Keystore (nicht-interaktiv via CLI/PTY).
4. **iOS-Credentials — Weg „Option B" (manuelle Portal-Dateien)**:
   - Apple hat **keine API-Keys mit Developer-Rolle** zur Verfügung (App Store Connect zeigt
     kein „Schlüssel"-Reiter → **Option A ausgeschlossen**).
   - **Zertifikat:** `distribution.cer` (Apple Distribution Mario Prevolnik, Team `H4JX7W5JSY`,
     gültig bis 26.11.2027). Private Key via CSR/PEM → **`electrified-live.p12`**
     (**Passwort: `f1radar-p12`**).
   - **Profil:** Ursprüngliches Profil (shared cert `2CDB5195…`) **passte nicht** zum
     Zertifikat → neues Profil **`PZ7RXZXLQ5`** („eigenes Zertifikat 82D2851C") per FTP
     bezogen und aktiviert.
   - **`credentials.json`** (Projekt-Root!) mit **local** iOS-Credentials (p12-Pfad + Passwort,
     mobileprovision-Pfad).
   - **`.gitignore` des Templates ignoriert `*.p12`/`*.mobileprovision`** → Signing-Dateien mit
     `git add -f` committed.
5. **Build-Versuche (iOS)** — mehrfache Fehler und ihre Lösungen:
   - **Prepare-credentials-Fehler `PKCS12_MAC_VERIFICATION_FAILED`** → p12 im **klassischen
     legacy-Format** (RC2-40, MAC-sha1) neu erzeugt → Import funktionierte.
   - **`PKCS12_UNKNOWN_FORMAT`** (nomac-p12) → legacy-Format war die Lösung.
   - **„Provisioning profile and distribution certificate don't match"** → Profil war für
     Zertifikat `2CDB5195…`, das p12 hatte `82D2851C…` → neues Profil `PZ7RXZXLQ5` für
     `82D2851C…` bezogen → Match gelöst.
   - **Prebuild-Fehler: `ENOENT ./assets/icon.png`** → 1024×1024 Icon ergänzt.
6. **Build + Submit erfolgreich** → **Apple-Mail ITMS-90055**: Bundle-ID der alten ASC-App
   (`6839352062`, „F1 Race Radar") war `at.dronepix.f1radar`; **Bundle-ID-Wechsel bei
   bestehenden Apps ist nicht möglich** → **neue ASC-App „Electrified Live"** mit Bundle-ID
   `at.dronepix.electrified` angelegt → **ASC-App-ID `6839994654`** → Submit erfolgreich.
7. **Crash-History (iOS 27, iPhone 17, iOS 27.2.1)** — **aktuell offen, Build 5**:
   - Crash-Log: `EXC_CRASH / SIGABRT`, Thread `com.meta.react.turbomodulemanager.queue`,
     `ObjCTurboModule::performVoidMethodInvocation` → NSException.
   - **Versuche:** Expo **SDK 58.0.26 → 58.1.0** (kein Erfolg); `expo-ble-kit` **lazy-loading**
     (dynamic import — kein Erfolg); **dyld-Symbol-Verifikation** (Build-Log sauber);
     **Expo auf 58.0.21 aligned** (dyld-kompatibel); zuletzt **React Native von Source bauen**
     (`buildReactNativeFromSource: true`, Build-Number **5**) — **Build 5 ist der aktuelle
     Stand, Test auf dem Gerät noch offen**.
   - **Background:** Bekannte Expo/React-Native-Issues für diesen Crash-Muster (iOS 26/27):
     RN #55337 (Hermes/TurboModule-Exception-Handling, iOS-26-PAC), Expo #44680, #45155,
     #40459 („Same Commit Produces Working vs Crashing Builds" — EAS-Build-Instabilität).

---

## 3. Zugangsdaten (alle erforderlichen)

### 3.1 Expo / EAS
- **Expo-Konto:** `dejay58`
- **Expo-Token (EXPO_TOKEN):** `<GELÖSCHT – EXPO_TOKEN entfernt 05.12.2026>`
- **EAS-Project-ID:** `b1c1cf92-3749-46c1-b140-ea21f542a4b7`
- **EAS-Project-Name:** `@dejay58/electrified-live`
- **Expo-Plan:** Free (15 iOS-Builds/Monat — Build-Nummer **incrementieren**, jede Neubau zählt)

### 3.2 Apple Developer / App Store Connect
- **Apple-ID (für Submit):** `marionews@gmx.at`
- **Apple-Team-ID:** `H4JX7W5JSY`
- **ASC-API-Key** (für non-interactive Submit):
  - **Key-ID:** `973Q2P72XA`
  - **Issuer-ID:** `ad2c7ce1-ae7b-4f07-8383-9127b5490ea3`
  - **PEM-Datei:** `credentials/appstoreconnect.p8` (kein Passwort)
  - **Rolle:** App Manager (**kann keine Apps anlegen**, kann aber Submit/Updates ausführen)
- **ASC-App-IDs:**
  - **`6839994654` — Electrified Live** (Bundle-ID `at.dronepix.electrified`, SKU `ELECTRIFIEDLIVE`) ← **aktuell**
  - `6839352062` — F1 Race Radar (alte App, Bundle-ID `at.dronepix.f1radar` — **nicht** nutzen)
- **iOS-Zertifikat:** Apple Distribution Mario Prevolnik, Team `H4JX7W5JSY`,
  **SHA1-Fingerprint `82D2851CCE26B4541BE40A6CA39C5E4E64A5D94E`**,
  **Serial `73A2CE297EA465DD07F4B62B41D94710`**, gültig bis **26.11.2027**
- **iOS-Profil:** **`PZ7RXZXLQ5`** — „electrified AppStore 2026-11 (eigenes Zertifikat 82D2851C)",
  UUID `cd62399b-9229-4ce1-aea4-677824687536`, App-ID `H4JX7W5JSY.at.dronepix.electrified`,
  Bundle-Record `P956WFKFQ3`, gültig bis 26.11.2027
- **iOS-p12:** `credentials/electrified-live.p12` — **Passwort: `f1radar-p12`**
  (klassisches legacy-Format: RC2-40, MAC-sha1 — **wichtig für macOS-Keychain-Import**)
- **iOS-Profil-Datei:** `credentials/electrified-eigenes-zertifikat.mobileprovision`

### 3.3 FTP (Signatur-Ordner — für Profil/Zertifikat-Dateien)
- **Host:** `e130297-ftp.services.easyname.eu`
- **Benutzer:** `197998ftp2`
- **Passwort:** `Trustno1`
- **Pfad:** `/signatur`
- **Dateien:** `electrified-eigenes-zertifikat.mobileprovision`, `HINWEIS-FUER-ELECTRIFIED.md`,
  `distribution-shared.p12` (Weg 2, nicht genutzt), `electrified.mobileprovision` (Weg 2)
- **Bewusst außerhalb des Web-Ordners** (nicht via `https://radarf1.dronepix.at/…` erreichbar)

### 3.4 Apple-Zertifikats-Limit (WARNUNG)
Das Team hat **3 Distribution-Zertifikate = Obergrenze**. **Nie ein viertes Zertifikat
anlegen** — das verdrängt ein bestehendes und macht Apps unsignierbar (am 26./27.11.2026
sind dadurch beide Apps unsignierbar geworden). **Immer das vorhandene Zertifikat
`82D2851C…` mit Profil `PZ7RXZXLQ5` verwenden.**

---

## 4. Vorgangsweisen (Build / Submit / Credentials)

### 4.1 Vorbereitung (vor jedem Build)
```bash
cd electrified-live
npm install --no-audit --no-fund        # node_modules ist NICHT im Repo
npx tsc --noEmit                        # soll 0 Fehler ergeben
npx expo install --check                # Modul-Versionen prüfen
```

### 4.2 iOS-Build (non-interaktiv)
```bash
export EXPO_TOKEN=<GELÖSCHT – EXPO_TOKEN entfernt 05.12.2026>
npx eas-cli build --platform ios --profile preview --non-interactive --wait
```
- **Build-Profil `preview`** (eas.json): `distribution: store`, `credentialsSource: local`,
  **iOS: `buildReactNativeFromSource: true`** (aktuell aktiv — gegen iOS-27-Crash-Instabilität)
- **Build-Number**: in `app.json` (`ios.buildNumber`) — **bei jedem neuen Build incrementieren**
  (Apple verlangt eindeutige Build-Numbers pro Version)

### 4.3 iOS-Submit (non-interaktiv, TestFlight)
```bash
export EXPO_TOKEN=<GELÖSCHT – EXPO_TOKEN entfernt 05.12.2026>
npx eas-cli submit --platform ios --latest --non-interactive --profile production
```
- **Submit-Profil `production`** (eas.json): `appleId: marionews@gmx.at`,
  `ascAppId: 6839994654`, `appleTeamId: H4JX7W5JSY`, ASC-API-Key-Parameter
  (`ascApiKeyId`, `ascApiKeyIssuerId`, `ascApiKeyPath`)
- **TestFlight-Link:** `https://appstoreconnect.apple.com/apps/6839994654/testflight/ios`
- **Für Tester:** Build freigeben → **„Freigeben für Testing"** (interne sofort, externe nach
  Apple-TestFlight-Review ~1–2 Werktage). **„Version freigeben"** ist nur für den
  App-Store-Release (nicht nötig für Testing).

### 4.3b Over-The-Air Updates (EAS Update — spart komplette iOS-Builds!)
Ab **Build 6** (`runtimeVersion: "1.0.0"`, Channel `preview`) ist **`expo-updates`** inkl.
schwebendem **In-App Update-Overlay** (`src/components/UpdateOverlay.tsx` +
`src/engine/OtaUpdateManager.ts`) integriert. Alle reinen JS-/TS-/UI-/OBD-/BLE-Logik-Änderungen
können **ohne neuen EAS-iOS-Build und ohne TestFlight-Wartezeit** ausgerollt werden:
```bash
export EXPO_TOKEN=<GELÖSCHT – EXPO_TOKEN entfernt 05.12.2026>
EAS_NO_VCS=1 npx eas-cli update --channel preview --platform ios --non-interactive --message "Update-Beschreibung"
```
- Beim Öffnen der App (bzw. Wechsel in den Vordergrund oder per Button **„Nach Update suchen"**
  unter *Einstellungen → App-Updates*) lädt die App das Update im Hintergrund herunter und
  blendet automatisch das **Update-Overlay** („Jetzt neu starten" / „Später") ein.
- Ein neuer nativer EAS-Build (`eas build`) ist nur noch nötig, wenn neue native Module,
  Icons oder `Info.plist`-Berechtigungen hinzukommen.

### 4.4 Credentials-Dateien (wo liegt was)
- **`credentials.json`** — **Projekt-ROOT** (EAS sucht Credentials am Root, **nicht** in `credentials/`):
  ```json
  {
    "ios": {
      "provisioningProfilePath": "credentials/electrified-eigenes-zertifikat.mobileprovision",
      "distributionCertificate": {
        "path": "credentials/electrified-live.p12",
        "password": "f1radar-p12"
      }
    }
  }
  ```
- **`credentials/`** — alle Signing-Dateien (p12, mobileprovision, p8, cer, key.pem, csr).
- **Wichtig:** `*.p12` und `*.mobileprovision` werden vom Template-`.gitignore` ignoriert →
  bei Commits **`git add -f`** verwenden.

### 4.5 Crash-Diagnose (iOS)
- **Crash-Log abrufen** (ohne macOS): iPhone → **Einstellungen → Datenschutz →
  Analytics & Improvements → Analytics-Daten** → jüngste Datei (`ElectrifiedLive-YYYY-MM-DD-….ips`).
- **Build-Log analysieren:** `eas build:view <ID> --json` → GCS-URL → **Brotli-Dekompression**
  (`pip install brotli`; Datei ist **brotli**-komprimiert, nicht gzip/zlib) →
  Suche nach `dyld`, `undefined symbol`, `error:`, Phasen (`PREPARE_CREDENTIALS`, `PREBUILD`).
- **Aktuelle Crash-Hypothese:** iOS-27-TurboModule-Crash (RN-Core). **Build 5** (RN-from-Source)
  ist der aktuelle Versuch — **Test auf dem Gerät noch offen**.

---

## 5. Wichtige Warnungen / Learnings

1. **App hat nichts mit F1 Radar zu tun** — kein „f1radar"-Naming mehr.
2. **Bundle-ID kann bei einer bestehenden ASC-App nicht geändert werden** (ITMS-90055) →
   neue ASC-App anlegen (ASC-App-ID `6839994654`).
3. **Kein viertes Apple-Distribution-Zertifikat** (Limit 3).
4. **iOS-p12** muss im **klassischen legacy-Format** sein (RC2-40, MAC-sha1) —
   PBES2/PBKDF2-p12 wird von macOS nicht verifizierbar importiert.
5. **`credentials.json` muss im Projekt-Root** liegen.
6. **Build-Number incrementieren** bei jedem neuen Submit.
7. **node_modules ist nicht im Repo** — vor Build `npm install` ausführen.
8. **iOS-27-Crash**: mehrfache Versuche (SDK 58.1, BLE-lazy, dyld-align, RN-from-Source).
   Build 5 = aktueller Stand — Geräte-Test noch offen.
9. **expo-ble-kit** ist **lazy-loadbar** (dynamic import in `BluetoothManager.ts`) —
   das Modul initialisiert sich **nicht mehr beim App-Start**.

---

## 6. Verzeichnis-Struktur (in dieser ZIP)

```
electrified-live/
├── app.json                     # Expo-Konfiguration (Bundle-ID, Plugin, buildNumber)
├── eas.json                     # EAS Build/Submit-Profile
├── package.json                 # Dependencies (Expo SDK 58.0.21, RN 0.88.1)
├── package-lock.json
├── tsconfig.json
├── .gitignore
├── credentials.json             # iOS local Credentials (Projekt-Root!)
├── credentials/                 # Signing-Material:
│   ├── electrified-live.p12             # iOS p12 (Passwort: f1radar-p12)
│   ├── electrified-eigenes-zertifikat.mobileprovision  # Profil PZ7RXZXLQ5
│   ├── electrified_AppStore_2026-11_shared_cert.mobileprovision  # altes Profil (nicht nutzen)
│   ├── appstoreconnect.p8              # ASC API-Key (Key-ID 973Q2P72XA)
│   ├── distribution.cer                # Apple Distribution-Zertifikat
│   ├── electrified-live-key.pem        # privater Key
│   ├── electrified-live.csr            # CSR
│   ├── electrified-upload.p12          # Android-Upload-Keystore (nicht mehr benötigt)
│   └── HINWEIS-FUER-ELECTRIFIED.md     # Hinweis-Datei der F1-Radar-Seite
├── assets/                      # icon.png, splash, images
├── scripts/                     # pty_run.py (PTY-Helper für CLI-Setups)
├── src/
│   ├── app/                     # Router-Screens (Root-Layout, Tabs, manual, about)
│   ├── components/UI.tsx        # UI-Komponenten
│   ├── engine/                  # OBDEngine, BluetoothManager (BLE lazy)
│   ├── hooks/                   # useEngine, useKeepScreenOn
│   ├── models/                  # Signals, OBDSignal
│   └── theme.ts
└── PROJEKTUEBERTRAGUNG-ELECTRIFIED-LIVE.md   # Diese Datei
```

**Hinweis:** `.git`-Verzeichnis ist **nicht** in der ZIP (History nicht nötig; bei Bedarf
`git init` + erste Commit ausführen). `node_modules` ist **nicht** enthalten (npm install).

---

## 7. Stand Build 6 & Over-The-Air (OTA) Updates

- **TestFlight-Build 6** (`1.0.0`, Build `6`, Build-ID `10d262ae-ccfb-415c-8a69-f235b9d6657c`,
  Submit-ID `fbeb98ff-2e37-4205-a3e2-feeb355dc4b7`):
  - Migriert von `expo-router` auf reine React-Native-Shell (`"main": "index.ts"`, `src/App.tsx`),
    eliminierte `RNScreens`/`Reanimated`/`Worklets`/`@expo/ui` (Behebung des iOS-27-TurboModule-Crashes).
  - Enthält `expo-updates@58.0.23` mit statischer `"runtimeVersion": "1.0.0"` und Kanal `"preview"`
    sowie automatischem In-App-Update-Overlay (`src/engine/OtaUpdateManager.ts`, `src/components/UpdateOverlay.ts`).
- **OTA-Update veröffentlicht auf Kanal `preview`** (Update Group `7b1b0fac-0272-4e6d-9c1e-e63469f1dc74`,
  iOS Update ID `01a220df-de0f-74c6-a174-9310752abab2`):
  - **Batterie-Labels**: `SOC Netto`, `SOC Brutto`, `SOH`, `Reichweite`.
  - **Frei anpassbares Dashboard** (`src/models/DashboardLayout.ts`, `src/components/EditableDashboard.tsx`):
    Drag & Drop, `Klein` (50 %) / `Groß` (100 %), Cross-Tab-Verschiebung (`Car`, `Batterie`, `Ladegerät`),
    persistiert via `expo-file-system/legacy` (`dashboard-config-v1.json`).
  - **Dynamischer OBD-Zyklus & Klima-OBD** (`src/engine/OBDEngine.ts`, `src/models/Signals.ts`):
    - **BMW i3 IHKA (`678`, EA `78`)**: `22 D8 D9` Byte 7 = Hochdruck [bar], `22 D8 D7` Byte 0 ÷ 5 − 10 = Verdampfertemperatur [°C] (plus Byte 10 = Innenraumtemperatur-Fallback).
    - **ESP32 Gateway (`660`, EA `60`)**: `22 D1 15` = Hochdruck (`uint16 ÷ 10` bar), `22 D1 16` = Verdampfertemperatur (`Byte 0 ÷ 2 − 40` °C).
    - Umschaltbar in `Einstellungen → Klimaanlage (OBD-Quelle & PIDs)`: `Auto (IHKA + ESP32)`, `BMW i3 IHKA (678)`, `ESP32 Gateway (660)` oder `Eigene PIDs`.
- **Befehl für zukünftige OTA-Updates** (ohne neuen TestFlight-Build, solange keine neuen nativen Pakete hinzukommen):
  ```bash
  EXPO_TOKEN="<GELÖSCHT – EXPO_TOKEN entfernt 05.12.2026>" \
  EAS_NO_VCS=1 \
  npx eas-cli@latest update \
    --channel preview \
    --environment preview \
    --platform ios \
    --non-interactive \
    --message "Beschreibung des Updates"
  ```

---

## 8. BimmerLive Rebrand, Auto-BLE & Remote-Diagnose-Zentrale

- **App-Name:** `BimmerLive` (`app.json` `"name": "BimmerLive"`, `"scheme": "bimmerlive"`; Bundle-ID bleibt `at.dronepix.electrified`).
- **Remote-Diagnose-Server & Web-Dashboard (`server/Bimmerlive/`):**
  - **FTP-Pfad:** `ftp://e130297-ftp.services.easyname.eu/Bimmerlive/` (User `197998ftp2`, Passwort `Trustno1`)
  - **Web-Analyse-Dashboard (Browser):** `https://ki.dronepix.at/Bimmerlive/`
  - **Dashboard-Passwort / Admin-API-Key (`X-Admin-Key`):** `Bimmer2026!`
  - **App-Ingest-Endpunkt:** `POST https://ki.dronepix.at/Bimmerlive/api.php?action=ingest`
  - **App-Ingest-Header (`X-BimmerLive-Key`):** `bl_ingest_9f4c2e8a71d04b63`
  - **Schnellabfrage per CLI/Agent:**
    ```bash
    curl -sS 'https://ki.dronepix.at/Bimmerlive/api.php?action=list' -H 'X-Admin-Key: Bimmer2026!'
    curl -sS 'https://ki.dronepix.at/Bimmerlive/api.php?action=session&id=SESSION_ID' -H 'X-Admin-Key: Bimmer2026!'
    ```
  - **In-App-Modul:** `src/engine/TelemetryLogger.ts` + `src/components/ReportIssueModal.tsx`
    (sendet automatisch alle 15 s + sofort bei Fehlern/Meldungen inkl. Offline-Puffer `bimmerlive-telemetry-queue-v1.json`).
- **Aktueller TestFlight-Build 7** (`1.0.0`, Build `7`, 28.11.2026):
  - **Build ID:** `b1bf9b53-a4a1-434f-8927-12510689b2a7`
  - **Submit ID:** `eed4be12-4bdf-40d0-b6e0-ec18d823c35b`
  - Setzt auch den nativen iOS-Homescreen-Namen (`CFBundleDisplayName`) & Bluetooth-Dialogtext auf **`BimmerLive`** (lokale Signatur `82D2851C…` + Profil `PZ7RXZXLQ5`).
- **Aktuelles OTA-Update auf Kanal `preview`** (28.11.2026):
  - **Update Group ID:** `de9f59f4-ca75-48a7-8985-03302c3830be`
  - **iOS Update ID:** `01a22183-99b4-79d3-8901-1f64ee83814e`
  - Enthält: BimmerLive-Rebrand, automatische BLE-OBD-Adaptererkennung (ESP32, OBDLink CX, Vgate iCar Pro BLE 4.0, Veepeak BLE/BLE+, Carista, NUS), 5-Tab-Swipe ohne Fußhinweis, Live-Kacheln für Umluft/AUC, Klimakompressor, Verbraucher- & Antriebsleistung, Remote-Diagnose-Telemetrie sowie das interaktive Verlaufs-Diagramm (`SignalHistoryStore` + `SignalChartModal`) mit bis zu **5 Kurven gleichzeitig**, Dual-Y-Achse, synchronem Finger-Scrubber und Tab-übergreifender Live-Abfrage.

