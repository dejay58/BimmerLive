# BimmerLive – Fahrzeug- & Modellreihen-Kompatibilität (Technischer Leitfaden für Handbuch & App-Beschreibung)

BimmerLive kommuniziert über **ISO-TP Extended Addressing (`CAN-ID 0x6F1`)** und **UDS Service `0x22` / `0x31`** direkt mit sechs Fahrzeug-Steuergeräten:
- **`SME` (`0x607`)** – Hochvolt-Batteriemanagementsystem (Speicher-Management-Elektronik)
- **`EME` (`0x61A`)** – Elektromaschinen-Elektronik (Inverter, E-Motor, Ladeende)
- **`KLE` (`0x615`)** – Komfort-Lade-Elektronik (AC-Onboard-Ladegerät)
- **`KOMBI` (`0x660`)** – Instrumentenkombination (Geschwindigkeit, Außentemp., Reichweite, Bordnetz/Aux)
- **`BDC / FEM / CAS` (`0x640`)** – Body Domain Controller (Fahrgestellnummer / VIN, Innenraumwerte)
- **`IHKA` (`0x678`)** – Integrierte Heiz-/Klima-Automatik (Kältemitteldruck, Verdampfer, Kompressor, Umluft/AUC)

---

## 1. Stufe 1: Volle Unterstützung (100 % bzw. ~95 % aller Live-Kacheln)

### 1.1 BMW i3 & BMW i3s (Baureihe I01, Baujahr 2013–2022 – 60 Ah / 94 Ah / 120 Ah inkl. REx)
**Status: Referenzfahrzeug – 100 % aller Messwerte verfügbar.**

| Bereich | Verfügbare Live-Werte | Besonderheiten / Modelljahr-Hinweise |
| --- | --- | --- |
| **Batterie (`SME 607`)** | SOC Netto (`DDBC`), SOC Brutto / Min / Max (`DDC4`), SOH (`6335`), HV-Spannung (`DD68`), HV-Strom (`DD69`), Batterieleistung (`kW`), nutzbare Kapazität (`DFA0`), Zellspannung Min / Ø / Max (`DDBF`), Batterietemp. Min / Ø / Max (`DDC0`) | Alle Akku-Generationen (60 Ah, 94 Ah, 120 Ah) voll unterstützt. |
| **Antrieb (`EME 61A`)** | Antriebsleistung (`kW`), E-Motortemperatur (`DFBA`), geplantes Ladeende (`DE6E`) | Volle Rekuperations- und Leistungsauflösung. |
| **Car & Bordnetz (`660` / `640`)** | Geschwindigkeit (`D107`), Außentemperatur (`D112`), Elektrische Reichweite (`420C`), Verbraucher-Leistung (`D111`), Innenraumtemperatur (`D85C`), VIN (`F190`) | Direkte Aux-Leistungsmessung aus dem i3-Kombiinstrument (`D111`). |
| **Klima & Lüftung (`IHKA 678`)** | Hochdruck (`D8D9`), Verdampfer-/Kältemitteltemp. (`D8D7`), Klimakompressor Status & Drehzahl/PWM (`D8C5`/`D92C`), Lüftung Frischluft / Umluft / AUC inkl. Klappenstellung (`D930`/`D931`/`A122`) | Sowohl Wärmepumpe als auch elektrischer Klimakompressor (EKMV) werden erfasst. |
| **Ladegerät AC (`KLE 615`)** | Ladestatus (`DE84`), Phasenanzahl (`DF25`), AC-Spannung (`DE86`), AC-Strom (`DE87`/`DFBB`), AC-Ladeleistung (`kW`) | Bei frühen 60-Ah-Modellen (1-phasiger Lader ohne 3-Phasen-KLE) greift automatisch der 1-Phasen-Pfad (`DE86`/`DE87`). |

---

### 1.2 MINI Cooper SE 3-Türer (Baureihe F56 BEV, Baujahr 2020–2024, 32,6 kWh)
**Status: ~95 % identisch zum BMW i3 (gleiche Hochvolt- & Antriebs-Architektur aus dem BMW i3s).**

- **Voll verfügbar:** Komplette Hochvolt-Batteriediagnose (`SME 607`: SOC Netto/Brutto, SOH, HV-Spannung, HV-Strom, Leistung, Zellspannungen Min/Ø/Max, Zelltemperaturen Min/Ø/Max, Kapazität), E-Motor/Antrieb (`EME 61A`), AC-Ladegerät (`KLE 615`), Geschwindigkeit, Außentemperatur, VIN sowie Klimaanlage (`IHKA 678`: Druck, Verdampfer, Kompressor, Umluft/AUC).
- **Wo Abweichungen möglich sind:**
  - **Elektrische Reichweite (`660 / 22 42 0C`):** Dieses Kombi-Register ist BMW-i3-spezifisch und bleibt beim MINI F56 je nach Softwarestand (I-Stufe) ggf. auf `-.-`.
  - **Verbraucher-Leistung (`kW`):** Falls das MINI-Kombiinstrument `22 D1 11` nicht belegt, berechnet BimmerLive die Verbraucher-Leistung automatisch aus der Differenz *HV-Batterieleistung minus E-Motorleistung (`607 − 61A`)*.
  - **Praxishinweis Alarmanlage (ab Facelift 2021 mit Sonderausstattung DWA):** Gestreckte OBD-Adapter können nach dem Verriegeln die OBD-Überwachung der Werks-Alarmanlage auslösen (Adapter nach der Fahrt abziehen oder OBD-Alarm per Codierung deaktivieren).
  - *Wichtig:* Gilt für den **F56 Cooper SE (bis Anfang 2024)** – **nicht** für den neuen MINI Cooper E/SE der Baureihe **J01 (ab 2024)**, der auf einer neuen Plattform basiert.

---

## 2. Stufe 2: Gute bis sehr gute Unterstützung (~75–85 % der Werte) – BMW & MINI Plug-in-Hybride (eDrive Gen 3 & Gen 4)

### Unterstützte PHEV-Baureihen
- **F-Reihe & frühe G-Reihe (eDrive Gen 3):**
  - **BMW 225xe Active Tourer** (`F45`, 2016–2021)
  - **BMW 330e** (`F30`, 2016–2018)
  - **BMW 530e / 530e xDrive** (`G30 / G31`, ab 2017)
  - **BMW 740e / 745e** (`G11 / G12`, 2016–2022)
  - **BMW X5 xDrive40e** (`F15`, 2015–2018)
  - **BMW i8 Coupé & Roadster** (`I12 / I15`, 2014–2020)
  - **MINI Countryman Cooper S E ALL4** (`F60`, 2017–2023)
- **Neuere G-Reihe PHEV (eDrive Gen 4 / SP2018):**
  - **BMW 320e / 330e** (`G20 / G21`, ab 2019)
  - **BMW X3 xDrive30e** (`G01`, 2019–2024)
  - **BMW X5 xDrive45e** (`G05`, 2019–2023)

### Was bei diesen PHEVs funktioniert vs. was fehlt (`-.-`)
- **Funktioniert zuverlässig ✅:**
  - **HV-Batterie (`SME 607`):** HV-Spannung (`DD68`), HV-Strom (`DD69`), elektrische Gesamtleistung (`kW`), Zellspannungen Min/Max (`DDBF`), Zelltemperaturen Min/Ø/Max (`DDC0`) sowie bei den meisten Gen-3/Gen-4-Ständen auch SOC (`DDBC`) und Kapazität (`DFA0`).
  - **Fahrzeug & Klima:** Geschwindigkeit (`D107`), Außentemperatur (`D112`), VIN (`F190`), Innenraumtemperatur sowie Klimadruck, Verdampfertemperatur, Kompressor und Umluft/AUC (inkl. G-Reihen-Fallback `D8DB`).
  - **AC-Ladegerät (`KLE 615`):** Ladestatus, AC-Spannung, AC-Strom und Ladeleistung während des AC-Ladens (solange das Fahrzeug wach / Zündung aktiv ist).
- **Eingeschränkt oder nicht vorhanden (`-.-`) ⚠️:**
  - **Elektrische Reichweite (`420C`):** Im Hybrid-Kombiinstrument anders abgelegt → zeigt `-.-`.
  - **SOH (`6335`):** Bei neueren G-Reihen-PHEVs (z. B. `G20 330e`, `G05 X5 45e`) antwortet das SME auf `22 63 35` meist mit *Request Out Of Range* (`-.-`), während Zellspannungen und Temperaturen voll da sind.
  - **Antriebs- vs. Verbrennerbetrieb:** BimmerLive liest ausschließlich den **elektrischen Hochvolt-Strang** (`SME` / `EME` / `KLE`), keine Verbrennungsmotor-Werte (Öltemp., Ladedruck, Tankinhalt aus der `DME`).
  - **Gateway-Einschlafen beim Parken/Laden:** Ca. 40–60 Sek. nach dem Verriegeln schaltet das Gateway (`BDC`/`ZGW`) den Diagnose-CAN ab, bis das Fahrzeug aufgeweckt wird oder die Zündung eingeschaltet ist.

---

## 3. Stufe 3: Erweiterte Unterstützung (~80–90 %) – Neue BMW Elektromodelle ab eDrive Gen 5 (iX3, i4, iX, iX1, iX2, i5, i7)

### Betroffene Baureihen
- **BMW iX3** (`G08`), **BMW i4** (`G26`), **BMW iX** (`I20`), **BMW iX1** (`U11`), **BMW iX2** (`U10`), **BMW i5** (`G60/G61`), **BMW i7** (`G70`).

### Technischer Grund & exakter Datenstand
Ab der **5. Generation eDrive** nutzt BMW weiterhin dieselben Steuergeräte-Adressen hinter dem `6F1`-Gateway (`SME 607`, `EME 61A`, `KLE 615`, `KOMBI 660`), hat im Batteriesteuergerät (`SME 607`) aber die **UDS-Register von `0xDDxx` auf die neue `0xE5xx`-Serie umgestellt**. BimmerLive erkannt die Plattform automatisch anhand der `0xE5xx`-Antworten und spricht das SME über die neuen Register an:
- **Hochvolt-Batterie (`SME 607`) ✅:**
  - **SOC** (`22 E5 CE`), **nutzbare Energie/Kapazität in kWh** (`22 E5 C7`) – die Kapazitätskarte zeigt automatisch **kWh** statt Ah.
  - **HV-Spannung** (`22 E5 4D`), **HV-Strom** (`22 E5 61`, 4-Byte-Variante incl. xDrive-Split), **Zellspannungen Min/Max** (`22 E5 53`).
  - **Batterietemperaturen Min / Ø / Max** (`DD C0`, 4-Byte-Variante für iX3/i5).
- **Antrieb (`EME 61A`) ✅:** Antriebsleistung (inkl. xDrive-Verteilung), E-Motortemperatur (`22 DE A6`).
- **Ladegerät (`KLE 615`) ✅:** AC-Ladeleistung inkl. **3-Phasen-Anlage** (`DE86`/`DE87`, Phasen 2/3), Ladestatus (`DE84`); DC-Laden wird erkannt (`614 DE F7`) und als **DC CHARGING** (Zustand 10) angezeigt.
- **Fahrzeug & Bordnetz ✅:** Geschwindigkeit (`D107`), Außentemperatur (`D112`), Fahrgestellnummer (`F190`) sowie Teile der Klima-Werte.
- **Eingeschränkt / modellabhängig (`-.-`) ⚠️:** Direkter **SOH-Wert** (`6335`) und die **elektrische Reichweite** (`420C`) liegen auf Gen-5-Fahrzeugen teils nicht am Standard-Kombi-Register ab, sind daher je nach Softwarestand ggf. nicht anzeigebereit.
- **Kombi-Anschrift:** Die Instrumentenkombination wird automatisch ermittelt – **`660`** (KOMBI) oder **`663`** (HU_MGU, z. B. bei iX1/iX2). Bei negativem UDS-Response auf `660` wechselt BimmerLive automatisch auf `663`.
- **Automatische Plattform-Erkennung:** Ist im Fahrzeugprofil auf **Auto** gestellt, erkennt BimmerLive an den SME-`0xE5xx`-Antworten automatisch **Gen 5** bzw. **Gen 3/4** und passt das Abfrage-Register-Set sowie die Einheit der Batteriekapazität an. Manuell kann das Profil auch fest auf **Gen 3/4** oder **Gen 5** gesetzt werden.

---

## 4. Nicht unterstützte Fahrzeuge (0 %)
- **Reine BMW/MINI Verbrenner (Benzin/Diesel ohne Hochvolt-System):** Keine `SME`-, `EME`- oder `KLE`-Steuergeräte verbaut (lediglich Geschwindigkeit, Außentemperatur, VIN und ggf. Klimawerte antworten).
- **Ältere BMW E-Baureihen (z. B. E90, E60, E70, E87):** Nutzen KWP2000 / D-CAN statt UDS über `6F1` Extended Addressing.
- **Neue MINI Elektro-Generation ab 2024 (`J01` Cooper E/SE, `Aceman J05`):** Abweichende Steuergeräte-Plattform.

---

## 5. Kompakte Kurzfassung (direkt kopierbar für App Store / TestFlight Beschreibung)

> **Unterstützte Fahrzeuge:**
> • **Volle Unterstützung (alle Hochvolt-, Antriebs-, Lade- & Klimadaten):** BMW i3 & i3s (alle Baujahre 2013–2022: 60 Ah, 94 Ah, 120 Ah inkl. REx) sowie MINI Cooper SE (F56, 2020–2024; ohne Kombi-Restreichweite).
> • **Erweiterte Teil-Unterstützung (HV-Batterie, Zellspannungen, Temperaturen, Klima & AC-Laden):** BMW & MINI Plug-in-Hybride der F- und G-Reihe mit eDrive Gen 3/4 (u. a. 225xe F45, 330e F30/G20, 530e G30, 740e/745e, X3 30e G01, X5 40e/45e, i8, Countryman SE F60 – einzelne modellspezifische Werte wie SOH oder E-Reichweite entfallen bauartbedingt).
> • **Erweiterte Unterstützung (~80–90 %) – Neue BMW BEVs ab eDrive Gen 5 (i4, iX3, iX, iX1, iX2, i5, i7):** SOC, nutzbare Kapazität (kWh), HV-Spannung, HV-Strom, Zellspannungen, Batterietemperaturen, Antrieb (inkl. xDrive) & AC-Laden (3-Phasen) werden automatisch über die neuen `0xE5xx`-Register ermittelt; DC-Laden wird als „DC CHARGING" erkannt. Einige Kombi-spezifische Werte (SOH, elektrische Reichweite) sind je nach Softwarestand ggf. nicht verfügbar.
