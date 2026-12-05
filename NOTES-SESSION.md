# Sitzungsnotizen – BimmerLive (electrified-live)

## 2026-11-28: Root-cause "Maximum update depth exceeded" – NICHT Build 11!

**Die crashenden TestFlight-Sessions laufen auf BUILD 10, nicht auf Build 11.**

- Telemetrie (ki.dronepix.at/Bimmerlive) rapportert `appInfo.updateId` = erste 8
  Zeichen der laufenden Bundle-ID:
  - crashende Sessions (19:47, 19:56 UTC, Mario iPhone 16 Pro): **`cd9eaf0f`**
  - Build 10 IPA embedded manifest: `{"id":"cd9eaf0f-70ab-497f-b6ce-83261bc9eedc"}` ✔
  - Build 11 IPA embedded manifest: `{"id":"ce91f829-360e-4f92-bdf9-c9ad074a36df"}`
- Build 11 fertig **19:55 UTC**; crashende Sessions 19:47/19:56 UTC → Build 11
  **nie getestet**; Nutzer hat Build 10 (ohne FTP-Fix) getestet.
- Der FTP-Snapshot-Fix (gecachtes `this.snapshot`, nur in `emit()` neu gebaut,
  `getSnapshot()` liefert das缓存 Objekt) ist in Build 11 enthalten.
- Fehlerstack immer `SettingsScreen` → einziger object-returning `getSnapshot`
  unter SettingsScreens Hooks war `useFtpUploader()` (neues Objekt pro Call =
  garantierte Endlosschleife in `useSyncExternalStore`). Alle anderen Hooks/Stores
  geauditet: primitive Werte oder gecachte Snapshots, keine Loops gefunden.
- **Maßnahme:** Nutzer bitten, in TestFlight **Build 11 (buildNumber 11)** zu
  installieren und zu bestätigen. Kein neuer Code nötig.
- IPA Build 11: https://expo.dev/artifacts/eas/ymKs8mAkLzZ1NxmqHxekDM-AsSSBr8I8OCDya5hlq6E.ipa

## Android-Version – STANDING REQUIREMENT (GO 2026-11-28: "Ja pflege sie weiter")

- Android wird **weiter gepflegt**: zukünftige Builds/Verträge immer **iOS + Android** parallel.
- Android-Build erfolgreich (Machbarkeit geprüft): Build `f40dcc69-4008-4e7f-9547-0f3fb6e52ec0`,
  APK https://expo.dev/artifacts/eas/3dtjdE8avlk_eTPIYc3Syfqt-3CHxQYzIbOlQ0vheMo.apk
  (internal, Commit a82cba4 – identisch mit iOS Build 11, FTP-Fix enthalten).
- Install-Link/QR: https://expo.dev/accounts/dejay58/projects/electrified-live/builds/f40dcc69-4008-4e7f-9547-0f3fb6e52ec0
- Signatur: `credentials/electrified-live-android.keystore` (JKS, Alias `electrified`,
  Pass `electrified2026`), Profil `preview-android` (internal APK).
- Package `at.dronepix.electrifiedlive`; Plattform-Code vollständig cross-platform.
- Play Store: NICHT beauftragt – nur interne APK-Verteilung. Play-Store-Publishing
  wäre ein eigenes Vorhaben (Play-Console-Account + Play-Signing-Keystore + Review).
- Auf Android-Geräten noch zu prüfen: BLE-Adapter-Erkennung (ESP32/OBD2-BLE),
  FTP-Upload unter Android-Battery-Optimierung.
- EAS-Build-Typ: `npx -y eas-cli@25.3.0 build --platform android --profile preview-android`
  (nach `npm ci`; ca. 8 min).

## Klima-Korrektur – Innenraumtemp (GO 2026-11-30)

**Root cause (verifiziert über OBDb BMW-i3-Signalset + Session-Log):**
- Fahrzeug ist **gen3_4 (i3)**, NICHT Gen 5: `detectedPlatform: gen3_4`,
  SME-E5-DIDs (607) alle mit Parse-Code 49 abgelehnt. `isGen5()` = false.
- `22 D8 5C`@678 (IHKA) war in `addRequiredRequestsForCard()` **nur `if (gen5)`**
  gepollt worden → auf i3 **nie abgerufen** → Innenraumtemp fiel auf KOMBI
  `22 D1 13` (660), lieferte `0D 32` → **-33.5 °C** (falsch).
- OBDb i3 Signalset bestätigt `I3_CABIN_T` = **678 / `22 D8 5C`, signed int8,
  direkt °C** — Dekoder war schon vorhanden, nur gegatet.

**Fix (Build 12, Commit b6ba2d7):**
- `22 D8 5C`@678 jetzt **unabhängig von Plattform-Erkennung** pollen.
- Neue `interiorFrom678Ok`-Flag; **678 ist autoritativ**, KOMBI 660 `22 D1 13`
  nur Fallback, wenn 678 keinen Wert liefert. Flags in `beginInitSequence()` reset.
- Kompiliert clean (tsc: nur bekannte Config-Warnungen TS5098/TS5107).

**Noch offen (warte auf Raw-Hex / GO):**
- **Verdampfertemp**: 678 `22 D8 D7` vom ECU mit `7F 22 31` abgelehnt;
  660 `22 D1 16` OK (temp_div2_m40). OBDb-i3-Signalset hat **kein**
  Verdampfer-DID → korrekte Quelle/Encoding auf i3 bedarf Raw-Hex-Probing.
- **Kompressor-Druck (bar)**: i3-Signalset hat **kein** Druck-DID; 678 `22 D8 D9`
  abgelehnt. Benötigt Raw-Hex-Probing von Kandidat-DIDs (z. B. 640 JBE, 678 D8xx).

## Aktueller Stand (2026-11-28)

### TestFlight Build 11 (COMPLETE, NICHT noch vom Nutzer getestet)
- Build `9b0021ac-414c-404e-a491-505c96b774c2`, **Build number 11**, App 1.0.0
- Commit `a82cba4` – Fix: Maximum update depth exceeded (FTP-Snapshot cache)
- IPA: https://expo.dev/artifacts/eas/ymKs8mAkLzZ1NxmqHxekDM-AsSSBr8I8OCDya5hlq6E.ipa
- Submitted OK → https://appstoreconnect.apple.com/apps/6839994654/testflight/ios
- embedded updateId: `ce91f829-360e-4f92-bdf9-c9ad074a36df`

### TestFlight Build 10 (COMPLETE, von Nutzer getestet – CRASH)
- Build `d84a4b5b-138c-450a-8618-fd5b9a662fdd`, **Build number 10**, App 1.0.0
- IPA: https://expo.dev/artifacts/eas/Uw3iVEZ4FCOQuw6WvjKwcOpUU_QNHSuMgj0peCzOf_E.ipa
- **Submitted OK** → https://appstoreconnect.apple.com/apps/6839994654/testflight/ios
- Enthalten: Debug-Logging-Schalter + FTP-Log-Upload (Build 9) +
  **Bug-Fix Motortemp + Schnell-Update** (Commit `4e40f07`)
- EAS CLI: **npx -y eas-cli@25.3.0** (eas-cli 27.x funktioniert NICHT auf Node 20!)

### Bug 4 Motortemp −39.5 – FIXED
- `22 D1 14` (Kombi, Gen-3/4-Register) aus `gen5BaseCycleSequences[0]` entfernt
- Gen-5-Motortemp kommt nur noch aus `22 DE A6` (61A) – kein −40-Override
- Gen-3/4-Zyklus behält `22 D1 14` (unverändert)

### Schnell-Update (Update-Rate, Punkt 1) – IMPLEMENTIERT
- `OBDEngine.fastUpdateEnabled` + `setFastUpdateEnabled()` (persistiert `bimmerlive-fast-update.json`)
- `appendFastUpdateBlocks()`: Prioritäts-Signale mehrfach pro Zyklus (Speed 2×, SOC 1×),
  je mit vollständiger ECU-Adressierung (ATCRA/ATCEA/FCS)
- Settings → DIAGNOSE & FEHLERANALYSE → Toggle "Schnell-Update für Live-Werte (Test)"
- Standard AUS; erhöht die Zyklusdauer (Trade-off, Test-Feature)

### Verification
- Harness: **37 pass / 0 fail** (Section [9]: Bug-Fix Motortemp + Schnell-Update)
- FTP-Test: 5 pass / 0 fail; Full tsc: clean

### Debug-Schalter (Punkt 1 der Bug-Review) – IMPLEMENTIERT
- `OBDEngine.debugLogging` + `setDebugLogging()` (persistiert `bimmerlive-debug-logging.json`)
- Debug ON → **alle TX/RX-Frames** in den Log-Tab geschrieben (`TX ` / `RX ` Präfix)
- Settings → DIAGNOSE & FEHLERANALYSE → "Debug: Alle Frames loggen"
- Standard AUS; Log-Tab zeigt normal nur Init/Zustands/Fehler-Zeilen (keine Daten-Frames)

### FTP-Log-Upload – IMPLEMENTIERT
- `src/engine/FtpLogUploader.ts`: `MiniFtpClient` (FTP Passivmodus über react-native-tcp-socket)
  + `FtpLogUploader` (periodischer Upload, 60 s + App-Background-Flush)
- Defaults: host `e130297-ftp.services.easyname.eu`, port 21, user `197998ftp2`,
  pass `Trustno1`, remotePath `/Bimmerlive/logs` → Datei `bimmerlive-<sessionId>.log`
- Settings → FTP-LOG-UPLOAD: Toggle + Host/Port/User/Pass/Pfad editierbar, Status-Anzeige
- App-Wiring: `ftpLogUploader.bind(() => obdEngine.logText, sessionId)` + start/stop/flush
- Verification: Harness-Test `/home/user/verify/ftp-test.js` **5 pass / 0 fail** (Mock-FTP-Server)
- Engine-Harness: **31 pass / 0 fail**; Full tsc: **clean**

### Offen (WARTE auf GO)
- Bug 2/3 (Innenraumtemp −31,5 / Druck+Verdampfer −.-): brauchen Raw-Hex via
  Debug-Schalter (Log kopieren → paste) – Bug 4 + Schnell-Update sind mit Build 10 deployt

### EAS-Kontext
- EXPO_TOKEN: `<GELÖSCHT – EXPO_TOKEN entfernt 05.12.2026>` (dejay58, Admin)
- Profil: `preview` (distribution: store, iOS); `preview-android` (internal, APK)
- iOS-Credentials: `credentials/electrified-eigenes-zertifikat.mobileprovision` (own cert 82D2851C…)
- Build-Number: 9 (bumped von 8; Build 8 wurde schon für TestFlight genutzt)
