# Sitzungsnotizen – BimmerLive (electrified-live)

## Aktueller Stand (2026-11-27)

### TestFlight Build 9 (COMPLETE)
- Build `d19b6334-8555-4c8c-82c1-40d060edfd84`, **Build number 9**, App 1.0.0
- IPA: https://expo.dev/artifacts/eas/bEpvO52xlXxe3C9rMA5ia9anhSpAZmrFx_FU7174bA0.ipa
- **Submitted OK** → https://appstoreconnect.apple.com/apps/6839994654/testflight/ios
- Enthalten: Debug-Logging-Schalter + FTP-Log-Upload (Commit `283f5ee`)
- EAS CLI: **npx -y eas-cli@25.3.0** (eas-cli 27.x funktioniert NICHT auf Node 20!)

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
- Bug 4 (Motortemp −39,5): `22 D1 14` aus Gen-5-Basiszyklus entfernen – fixierbar
- Punkt 1 (Update-Rate pro Signal): machbar über `buildCycleForTab()`
- Bug 2/3 (Innenraumtemp −31,5 / Druck+Verdampfer −.-): brauchen Raw-Hex via
  Debug-Schalter (Log kopieren → paste)

### EAS-Kontext
- EXPO_TOKEN: `cr3UMtp6_VVElYxCoueIVWxz7byXNVEA3SuOnb7Q` (dejay58, Admin)
- Profil: `preview` (distribution: store, iOS); `preview-android` (internal, APK)
- iOS-Credentials: `credentials/electrified-eigenes-zertifikat.mobileprovision` (own cert 82D2851C…)
- Build-Number: 9 (bumped von 8; Build 8 wurde schon für TestFlight genutzt)
