# Sitzungsnotizen – BimmerLive (electrified-live)

## Aktueller Stand (2026-11-27)

### TestFlight Build 10 (COMPLETE)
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
- EXPO_TOKEN: `cr3UMtp6_VVElYxCoueIVWxz7byXNVEA3SuOnb7Q` (dejay58, Admin)
- Profil: `preview` (distribution: store, iOS); `preview-android` (internal, APK)
- iOS-Credentials: `credentials/electrified-eigenes-zertifikat.mobileprovision` (own cert 82D2851C…)
- Build-Number: 9 (bumped von 8; Build 8 wurde schon für TestFlight genutzt)
