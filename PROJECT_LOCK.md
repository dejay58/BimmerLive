# BimmerLive — Projekt-Lock (Standort-Datei)

> Diese Datei sammelt **alle** Informationen, die im Laufe des Projekts anfallen.
> Sie ist die zentrale Wissensquelle — immer aktuell halten, wenn sich etwas ändert.
> Diese Datei wird bei jeder bedeutenden Änderung aktualisiert.

---

## 1. Projekt-Grunddaten

- **App:** BimmerLive (Expo / React Native)
- **Bundle-ID:** `at.dronepix.electrifiedlive`
- **Projekt-Pfad:** `/home/user/electrified-live`
- **Ziel-Fahrzeug:** BMW i3, **eDrive Gen 3/4** (gen3_4), 94Ah, **ohne Heat-Pump** (S4T9A = Nein)
- **Dual-Plattform:** iOS (TestFlight) + Android (internes APK) — **jeder Change shippt beide**
- **Build-System:** EAS Build (`npx -y eas-cli@25.3.0`), `runtimeVersion: "1.0.0"` (App-Version-Policy, OTA-kompatibel)
- **EAS-Token:** `EXPO_TOKEN=<GEHEIM – nur lokal in PROJECT_LOCK.local.md>`

## 2. Build-Verlauf (aktuellster Build oben)

| Build | Datum | Was | iOS-Build-ID | Android-Build-ID | iOS-Submit |
|---|---|---|---|---|---|
| **24** | 2026-12-02 | **Probe-Runde 2**: Nachbar-DIDs der antwortenden ECUs (615 DE85–DE8C, 61A DEAA–DEAF, 640 D908–D911) | `bd70d427-3668-40e9-97e9-dfc0b52eefee` | `f5baecba-4ad0-4794-9fe2-7c6147e8ad24` | `50203be5-8698-44cb-9a12-d88f992974f2` |
| 23 | 2026-12-02 | Fokussierte 18-Probe-Strategie (Druck+Evap auf 678/640/61A, Innen+Kompressor Referenz) | `e350e138-2101-4d66-97d8-13fc789cd622` | `75db5f9b-ec45-4349-aa3c-f7f7480c98c6` | `0c737c45-f803-42e3-ac98-ef5803013fff` |
| 22 | 2026-12-02 | 640+61A Broad-Scan (176 Probes, durch fokussiertes Set ersetzt) | `1b9e5848-b84c-4d40-98dc-a3c2cb8f71a2` | `3ad34e33-02fc-4d59-a12e-0e2e0229570f` | Server-Fehler (Service Unavailable) |
| 21 | 2026-12-02 | 678-IHKA Broad-Scan D8C0-D8E0+D900-D91F | `21061a91-...` | `9cfabe7d-...` | `89267749-...` |
| 20 | 2026-12-02 | Ladestrom signiert dekodieren | `8fc604fa-...` | `1dbdbd9b-...` | `07c1e508-...` |
| 19 | 2026-12-01 | Klick-Menü Button-Text-Fix (label→text) | `53a9b46c-...` | `d59ce1c0-...` | `e535ec0b-...` |
| 18 | 2026-12-01 | Auto-Connect Flapping-Fix | `c0032c67-...` | `c12c2572-...` | `8b745af1-...` |
| 17 | 2026-12-01 | Klickbare Kacheln + OTA-Stack | `c5500858-...` | `6c0d2e46-...` | `1917884d-...` |

**EAS-Aufruf:**
```
cd /home/user/electrified-live
npm ci   # NEU: node_modules nicht persistiert → vor Build/Submit immer
EXPO_TOKEN=... npx -y eas-cli@25.3.0 build --platform ios --profile preview
EXPO_TOKEN=... npx -y eas-cli@25.3.0 build --platform android --profile preview-android
EXPO_TOKEN=... npx -y eas-cli@25.3.0 submit --platform ios --profile production --id <buildId>
```
**TestFlight-Gruppen-Zuweisung ist MANUALLY der Nutzer (App Store Connect).**

## 3. Validated Works / Working Signals (bewusst verändert, DID → Wert)

Quelle: Session-Logs `s_cff6` (06:23), `s_10e6` (08:39) vom 2026-12-02.

| Signal | Adress | Raw-Hex (Beispiel) | Wert | Status |
|---|---|---|---|---|
| **Speed** | 660 `22 D1 07` | `00 15` | 2.1 km/h | ✅ OK |
| **Außentemp** | 660 `22 D1 12` | `41 42` | −7.5 °C | ✅ OK |
| **Innenraumtemp** | 678 `22 D8 5C` | `0A` (0x0A) | (raw byte) | ✅ OK (Betrieb) |
| **SOC Netto** | 607 `22 DD BC` | `01 5D` | 34.9 % | ✅ OK |
| **SOC Brutto** | 607 `22 DD C4` | `0E 9C` | 37.4 % | ✅ OK |
| **HV-Spannung** | 607 `22 DD 68` | `86 48` | 343.8 V | ✅ OK |
| **Ladestrom** | 607 `22 DD 69` | `FF FF F4 2D` | **−30.3 A** | ✅ OK (Build 20: signiert) |
| **Zelle-Min** | 607 `22 DD BF` | `0D D7` | 3.543 V | ✅ OK |
| **Zelle-Max** | 607 `22 DD BF` | `0D E3` | 3.555 V | ✅ OK |
| **Kompressor** | 678 `22 D8 C5` | `00 00` | 0 (aus) | ✅ OK |
| **DrivePower** | 61A `22 DE A7` | `38 9C` | (roh, Decode intern) | ✅ OK |
| **VIN** | 640 `22 F1 90` | `57 42 ...` | String | ✅ OK |

## 4. Fehlende Signale / Problem-Zone (Klimakorrektur)

**Ziel:** Kompressor-Druck [bar] + Kältemitteltemperatur (Verdampfertemp) [°C].

### 4.1 Bisherige Probe-DIDs — ALLE ABGELEHNT (NACK 49)
Die i3 hat **keine** dieser Adressen (G30/G31-Kodierung, i3 nicht kompatibel):

| Signal | DID | Ergebnis |
|---|---|---|
| Druck | 678 `22 D8 D9` | ❌ 49 |
| Evap | 678 `22 D8 D7` | ❌ 49 / −14 |
| Druck-Fallback | 660 `22 D1 15` | ❌ 49 |
| Druck-Fallback | 660 `22 D1 17` | ❌ 49 |
| Druck-Fallback | 660 `22 D1 19` | ❌ 49 |
| Evap-Fallback | 660 `22 D1 16` | ⚠️ OK aber Inhalt ungewiss |
| 678 D8D8–D8DC | (Druck/Evap-Bereich) | ❌ alle 49 |
| 607 `22 E5xx` | (DME-Region) | ❌ 49 |

### 4.2 Recherche-Ergebnis: WO der Druck sensorisch sitzt

**Der Drucksensor geht NICHT direkt an die IHKA (678).** Signalweg:
```
Drucksensor → JBE/BDC (640) → K-CAN → IHKA (678)
EDME (61A) steuert das Expansionsventil (TXV) und erhält das Druck-Signal
```
Quelle: BMW i3 Technical Training docs + ABRP-Forum (Decoding the i3's PIDs) + ediabaslib docs.
**→ Die Druck-DID liegt auf 640 (BDC/JBE) oder 61A (EDME), NICHT auf 678.**

### 4.3 BMWDeepObd APK-Analyse (`/home/user/apk-extract/`)

- `sample/Ihk.ccpage` — IHKA decode-page. **Nur Signalnamen, keine Adressen:**
  - `STATUS_ANALOGEINGAENGE` → `STAT_TEMP_VERDAMFER_WERT` (Evap, `6.1R`) + `STAT_DRUCKSENSOR_WERT` (Pressure [bar], `6.1R`)
  - `STATUS_MOTOR_KLAPPENPOSITION` (Recirc/Defrost/Vent/Cold-air/Legroom, `3L`)
  - `STATUS_IO` → `STAT_STEUERUNG_KMV_WERT` (Kompressor %)
- `sample/obd.sim` — BMW FAST sim; UDS-Format `83,<session>,F1,22,<DID…>`
- `ecu/assets/Ecu22_*.bin` — **verschlüsselt** (random bytes), DID-Mapping darin, nicht via strings entzifferbar
- `libs/arm64-v8a/libaot-BmwDeepObd.dll.so` — AOT-C#-Assembly, Decode-Logik, obfusziert

### 4.4 ediabaslib (Open-Source-Decode-Engine, github.com/uholeschak/ediabaslib)
- `Tools/ExtractEcuFunctions/` + `EdiabasLib/BmwFileReader/` — ECU-Decode-Tooling
- Decoding erfolgt aus `.GRP`/`.PRG`-ECU-Dateien (verschlüsselt)
- **Keine fertig publizierte i3-DID-Liste** (ABRP-Thread: „you have to collect them (over 2000 lines)")

## 4.5 Log-Analyse 02.12.2026 — Sessions `s_20261202_210114_46c0` + `s_20261202_205823_355e` (Mario, iPhone 16 Pro, gen3_4, VIN WBY1Z21030V610268, SOH 93)

Tester fuhr mit Debug-Schalter ON. App war **Build 22** (176-Probe-Broad-Scan).
**Vollständige Probe-Ergebnisse (alle `22 <DID>` Abfragen):**

| ECU | DID | Ergebnis | Raw-Payload (Beispiel) |
|---|---|---|---|
| **678** | D85C | OK | `0A` (Innen 10) |
| 678 | D8C5 | OK | `00 00` (Kompressor 0) |
| 678 | **D92C** | OK (neu) | `01`/`00` toggles (Status-Flag) |
| 678 | **D930** | OK (neu) | `00`/`01` AUC-Flag |
| 678 | **D931** | OK (neu) | `00` Umluft-Flag |
| 678 | D8D7/D8D8/D8D9/D8DA/D8DB/D8DC | 49 | (Druck/Evap nicht auf 678) |
| **615** | **DE84** | OK (neu) | `00 00 0D AC 64 21 00 00 00 01 FF FF` (statisch) |
| **61A** | DEA7 | OK | `3A 41 00 24 00 1F 05 FF` (drivePower) |
| 61A | DEA9 | OK | `00 00` |
| 61A | DEA8 | 49 | |
| **640** | **D906** | OK | `00 00 00` (Kompressor-Status, AC off) |
| 640 | D905/D907/D920 | 49 | |
| **660** | D111 | OK | `01 04 09 A6 00 00 FF FF 33 BE 00 2D` (auxPower) |
| 660 | D113 | OK | `16 03 05 02 0C 07 EA 22` (Innen 22) |
| 660 | D114 | OK | `01` |
| 660 | **D116** | OK (neu) | 131-Byte-Block, 8x `34 28 00 00 01 40` (wechselt `33 C2`->`34 28`) |
| 660 | **D118** | OK (neu) | `07 00 1A 20 2A 3E 4E 52 60` (Temp-Liste 26/32/42/62/78/82/96) |
| 660 | D115/D117/D119 | 49 | |
| 660 | 420C | OK | `00 1E 00 1A 00 1A 00 1E` (30/26/26/30) |
| **607** | **DFA0** | OK (neu) | 29 Byte Zellspannungs-Tabelle (`89 A8`/10000 = 3.524 V) |
| 607 | 6335 | OK | `00 00 00 5D` (SOH=93) |
| 607 | E5CE/E5C7/E54D/E561/E553 | 49 | (Gen-5-SME-DIDs, i3 hat sie nicht) |

**Weitere Live-Signale:** soc 12-12.8 %, socHv 20.7 %, batteryCurrent -1.42 A (parkt) / -20.62 A (ladend), batteryVoltage 336-338.7 V, cellVoltage 3.525-3.532 V, auTemp -7.5 C, speed 0-2 km/h, drivePower 0.031-4.373 kW, chargingState 1.

**Folgerung:** Druck/Evap **nicht** auf 678 (D8xx) und **nicht** auf 607 (E5xx). 615 (EDME) + 61A + 640 sind die antwortenden ECUs -> **naechste Runde greift die Nachbar-DIDs**: 615 DE85-DE8C (EDME = Kaeltemittel-Domain, DE84 aktiv), 61A DEAA-DEAF, 640 D908-D911.

## 5. Aktuelle Probe-Strategie (fokussiert, per Nutzer-Entscheidung 2026-12-02)

**Strategie:** Sensoren nacheinander, max. zwei auf einmal.
1. **Druck** (Drucksensor) + **Kältemitteltemperatur** (Verdampfertemp) — fehlend
2. **Innenraumtemperatur** + **Kompressorstatus** — bereits funktionierend (Referenz)

**Probe-Tiles (aktuell, `PROBE_TILES` in DashboardLayout.ts, Build 24):** **20 fokussierte Probes:**
- 1. **Kaelte/Druck EDME (615) DE85-DE8C** (8) — EDME steuert Expansionsventil (TVX), DE84 aktiv
- 2. **Kaelte/Druck 61A DEAA-DEAF** (5) — DEA7/DEA9 aktiv
- 3. **Kaelte/Druck 640 D908-D911** (4) — D906 aktiv
- 4. **Innen** 678 D85C + 660 D113 (2) — Referenz
- 5. **Kompressor** 678 D8C5 (1) — Referenz

**Probe-Tiles (aktuell, `PROBE_TILES` in DashboardLayout.ts):** 18 fokussierte Probes:
- ① **Druck**: 678 D8D9, 640 D905/D906/D907/D920, 61A DEA7/DEA8/DEA9/DEAA
- ② **Evap**: 678 D8D7, 640 D908/D909, 61A DEAB/DEAC
- ③ **Innen**: 678 D85C, 660 D113 (Referenz)
- ④ **Kompressor**: 678 D8C5 (Referenz)

`PROBE_BATCH = 8`, Rotation über alle Probes, `cycleCounter % 10`-Gate (Live-Update unangetastet).

## 6. Architektur / Code-Struktur

| Datei | Inhalt |
|---|---|
| `src/engine/OBDEngine.ts` | Kern-OBD-Engine; `addRequiredRequestsForCard` (Probe-Rotation, `cycleCounter % 10`-Gate, `PROBE_BATCH`) |
| `src/models/DashboardLayout.ts` | `PROBE_TILES` (Probe-Kacheln), `CARD_CATALOG`, `setCardHidden()` |
| `src/models/Signals.ts` | Signal-Registry, `decodePressureByFormula`, `decodeEvapByFormula`, Dekodier-Logik |
| `src/components/EditableDashboard.tsx` | `handleTilePress()` Alert-Menü (Deaktivieren/Diagramm/Reset/Abbrechen) |
| `src/components/UpdateOverlay.tsx` | OTA-Update-Overlay (Apply-Button) |
| `src/engine/OtaUpdateManager.ts` | EAS `expo-updates` Wrapper (check/download/apply, 60s-Throttle) |
| `src/App.tsx` | Auto-Connect **einmal** nach App-Start (Flapping-Fix) |
| `src/screens/SettingsScreen.tsx` | Debug-Schalter „Debug: Alle Frames loggen" |
| `app.json` | buildNumber, `runtimeVersion: "1.0.0"` (OTA-kompatibel) |

## 7. Debug & Logging

- **Debug-Schalter:** Einstellungen → „Debug: Alle Frames loggen" → Switch aktivieren
- **Log-Tab:** zeigt alle gesendeten/empfangenen Frames als **Raw-Hex**
- **FTP-Server:** `ftp://e130297-ftp.services.easyname.eu/Bimmerlive/`
  - User: `<GEHEIM – lokal>`, Pass: `<GEHEIM – lokal>`
  - Session-Logs: `data/sessions/s_<id>.events.jsonl` + `.meta.json`
- **Admin-Key:** `<GEHEIM – lokal>` (via `X-Admin-Key`), API `https://ki.dronepix.at/Bimmerlive/api.php`
- **curl FTP transient errors (78):** immer wiederholen, nicht als Fehler werten

## 8. Bekannte Fehler / Dead Ends (NICHT wiederholen)

- **`runtimeVersion: { "policy": "POLISHED" }` — INVALID.** Verwende `"1.0.0"` (appVersion). Valid: `nativeVersion | sdkVersion | appVersion | fingerprint`.
- **EAS-Build „Failed to resolve plugin … node modules installed?"** → `npm ci` zuführen.
- **npx-Cache `ENOTEMPTY`/`MODULE_NOT_FOUND`:** beschädigter npx-Cache-Ordner `~/.npm/_npx/1165c3a7792ee1ca` → `rm -rf` (wenn kein Build läuft), dann neu.
- **`npm ci` wipes `/home/user/verify/node_modules/react-native` stub** → vor Harness wiederherstellen.
- **EAS Submit „Service Unavailable / GraphQL"** → transient, nachWait & Retry.
- **AsyncStorage hat kein Expo-Config-Plugin** — nicht in `app.json` registern.
- **`npm install expo-preferences` → 404** → `@react-native-async-storage/async-storage` verwenden.
- **`eas build --clear`/`eas submit --build` FAIL** → `--id` nutzen; Profile-Key `production`.
- **Klima-DID-Fehladressen:** 678 D8D7–D8DC, 660 D115/D117/D119, 607 E5xx → alle 49 (i3 hat sie nicht).
- **APK-ECU-Dumps verschlüsselt** → DID-Mapping nicht via strings entzifferbar.
- **Agent hat keine Vision** → Screenshots nicht lesbar; Text/Raw-Hex per Tastatur.
- **Git-Identity zwischen Turns verloren** → repo-local `git config user.email agent@arena.ai` / `user.name "Arena Agent"`.

## 9. Entscheidungen / Nutzer-Directives (stehend)

- **🚨 STANDING RULE — AB SOFORT: KEINE WEITEREN EAS-BUILDS!** (2026-12-02, Nutzer-Directive)
  - **Grund:** EAS-Build-Kontingent überschritten — **35 Builds über Inklusiv, $11.00 Pay-as-you-go** (~$0.31/Build). Jeder weitere iOS+Android-Zyklus kostet Geld.
  - **Konsequenz:** Keine neuen `eas build`/`eas submit` ohne explizite Nutzer-Bestätigung. Weiterentwicklung nur noch als **Code-Changes + Commit** (lokal/GitHub), nicht als Build-Zyklus.
  - **Fortsetzung der DID-Entdeckung:** erfolgt **auf GitHub** (Code-Weiterentwicklung dort), Builds nur nach Nutzer-Go.
- Dual-Plattform: jeder Change ships iOS + Android.
- EAS TestFlight-Gruppen-Zuweisung = manueller Nutzer-Schritt.
- Car = gen3_4 (eDrive Gen 3/4), i3; **keine Gen-5/iX AC-Druck-DIDs erneut probieren**.
- Adapter-Auswahl wird erinnert; Auto-Connect bei App-Öffnen + Adapter-Erkennung.
- Probe/Diagnose-Polling darf das Live-Daten-Update-Rate **nicht degradieren**.
- 2026-12-01: **„Schnell. Es geht darum endlich Daten zu bekommen die auch stimmen."** — Daten-Korrektheit/-Geschwindigkeit Priorität.
- 2026-12-01: **Jedes Tile clickbar** (Deaktivieren/Diagramm/Reset) — SHIPPED (Build 17).
- 2026-12-02: **Fokussierte Probe-Strategie** (max. 2 Sensoren gleichzeitig, Druck+Evap zuerst).
- 2026-12-02: **PROJECT_LOCK.md** als Standort-Datei für gesamtes Projekt-Wissen (inkl. Zugangsdaten & Build-Stop).

## 10. Referenz-Quellen (Web)

- `https://forum.abetterrouteplanner.com/topic/317-decoding-the-i3s-pids/` — i3 PID-Reverse-Engineering, ECU-Liste (BDC/EDME/SME/...), Signalweg OBDII→BDC→EDME→SME
- `https://bimmerprofs.com/ihka-ac-first-steps/` — IHKA AC: Druck 10–20 bar, Evap +2–3°C
- `https://github.com/JanKalin/G30-IHKA-Logger` — G30/G31 IHKA-Map (Druck D8D9 byte7, Evap D8D7 byte0 — i3 nicht kompatibel)
- `https://raw.githubusercontent.com/OBDb/BMW-i3/main/signalsets/v3/default.json` — i3 signalset (keine Druck/Evap DID)
- `https://github.com/uholeschak/ediabaslib` — Decode-Engine, `docs/Page_specification.md`, `BmwDeepObd/Xml/E61/Ihk.ccpage`
- BMW docs (E70/E90/G30 IHKA training) — Drucksensor → JBE (640) → K-CAN → IHKA

## 11. Nächste Schritte (offen)

1. Build 23 mit **fokussiertem Probe-Set** ausliefern (18 Probes).
2. Im Auto mit Debug-Schalter fahren → FTP-Session analysieren → welche der 640/61A-Druck-Probes **OK** zurückgeben.
3. Die funktionierende Druck-DID identifizieren, Dekodier-Formel anpassen.
4. iOS-Submit für Build 22/23 retry (EAS war offline).
5. `interiorTemp`-Decode-Review (660 D113 gab −36.5°C, prüfen ob korrekt).

---
*Letztes Update: 2026-12-02 — fokussierte Probe-Strategie + Lock-Datei erstellt.*

---

## Nachtrag 2026-12-07 ~19:00 — 12V-Bordnetz (`volt12`) + CI-Fix

### Feature 12V
- **Quelle:** OBDb `I3_OBC_KL30_V` = ECU **`615` / `22 DE 86`**, **Byte 6 ÷10** (bix 48, len 8, max 25.5 V).
- **Evidenz:** sess_new15 DE86-Payload `… 0F B9 92 8D` → Byte6 `0x92` = **14.6 V** (DC/DC aktiv, plausibel).
- **Code (`dc09f1e`):**
  - `Signals.ts` → Signal `volt12` (V, 1 NK, tab battery)
  - `DashboardLayout.ts` → Kachel **„12V-Bordnetz"**, Kategorie **`unknown`** (gelb) — erst final nach User-Bestätigung
  - `OBDEngine.ts` → `case 'volt12'` pollt `615/22 DE 86`; DE86-Handler setzt `volt12` nur bei 9–16 V, sonst unavailable
- **Platzierung:** Tab Batterie, neben HV-„Spannung".
- **Poll:** nur wenn Kachel sichtbar (Cross-Tab-Cycle), optional mit Fail-Gate (DE86 bereits in `isOptionalRequest`).

### Build-Status (nicht 100023-Formel!)
- **Agent2 TestFlight (`xcode-27`)**: Runs 23–26 → **„job was not acquired by Runner"** (Label derzeit nicht belegbar) — kein Build über 100000+run_number.
- **Fallback `build.yml` (macos-26-intel) Run 74** auf `dc09f1e`:
  - ARCHIVE_OK + EXPORT_OK
  - **altool Versuch 1: `UPLOAD SUCCEEDED`** (Delivery UUID `787b8d9a-9e8e-403b-b4a2-9270042c88f9`), **Build-Number `202612071830`** (Date-Schema, NICHT 100023)
  - Workflow-Exit 1 nur durch **False-Positive-Retry**: `grep -qiE "error"` matchte „no errors" → Fake-Retry → Redundant Binary Upload
  - **TestFlight hat den Build mit `volt12` (head `dc09f1e`).**
- **CI-Fix (`48ebc36`):** build.yml zählt nur noch `UPLOAD SUCCEEDED` (bzw. Redundant auf Retry) als Erfolg.
- **Nächster Agent2-Build** (wenn `xcode-27` wieder läuft) würde **≥ 100027** werden (Run-Counter weiter) — oder build.yml mit neuem Zeitstempel.

### Nächste Schritte
1. TestFlight-Build **`202612071830`** installieren.
2. Batterie-Tab → **12V-Bordnetz**: READY ~13.5–14.5 V, Ruhe ~12.0–12.8 V erwarten.
3. Wenn plausibel → Kategorie `volt12` auf **final** hochstufen.
4. Parallel weiter: MAX A/C bis D8C5≠0 (Druck/Ziel AC).

## PAT-Ablauf-Warnung (12.12.2026)
- GitHub-PAT (fine-grained, `dejay58/BimmerLive`) in `/home/user/.github_pat`, chmod 600.
- **Läuft am 2027-03-12 ab (90 Tage).** User **ab 2027-03-09 (2–3 Tage vorher) warnen**,
  neues Token in derselben Datei ablegen, danach gegen `api.github.com/user` prüfen.

## Runner-Regel (User, 12.12.2026)
- **Immer `macos-26-intel` nutzen.** Wenn ein ARM-Runner (`macos-26` o. ä.) eingesetzt
  wird und Probleme macht (Wedge, Xcode/Expo-Inkompatibilität) → **sofort auf
  `macos-26-intel` wechseln**. `xcode-27` (Agent2) bleibt tot: nicht dispatchen,
  stattdessen `build.yml` (intel) als Fallback.

## 12.12.2026 — Export-Wedge behoben (Keychain-Lock)
- Symptom: `xcodebuild -exportArchive` hing endlos ohne Log (Run 77: 62 Min, Run 78: 3/3 Watchdog-Kills; Orphan-`codesign` im Job-Cleanup).
- Ursache: eigene Keychain (`create-keychain -p ""`) sperrte sich zwischen Import und Export (12+ Min Abstand) → `codesign` wartete auf unsichtbaren Unlock-Dialog. Run 74 (Export nach ~7 Min) ging durch.
- Fix in build.yml (`2cb253b`): `set-key-partition-list apple-tool:,apple:,codesign:` + `set-keychain-settings -lut 21600` + Unlock im Import-Step; vor jedem Export-Versuch Re-Unlock + `pkill syspolicyd`; bei Wedge Dump von Prozessbaum + `sample`.
- Beweis: **Run 80 grün** — EXPORT_OK Versuch 1 in 15 s, UPLOAD SUCCEEDED, Build **202612121954**.
