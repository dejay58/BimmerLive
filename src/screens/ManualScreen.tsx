import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppTheme, spacing } from '../theme';

/** Handbuch für BimmerLive. */
const manualSections: Array<{ title: string; body: string }> = [
  {
    title: 'Grundlagen & Swipe-Bedienung',
    body: `BimmerLive zeigt Live-Daten von BMW-Elektro-/Hybridfahrzeugen (i3, Cooper SE u. a.) sowie Umbauten mit BMW-Antriebsstrang in Echtzeit an:

• Car           – Geschwindigkeit, Temperaturen, Klimakompressor (LÄUFT/AUS),
                  Lüftung / Umluft (inkl. AUC), Verbraucher-Leistung [kW],
                  Kompressor-Hochdruck [bar], Verdampfertemp. [°C], VIN
• Batterie      – SOC Netto, SOC Brutto, SOH, Reichweite, Spannung, Strom,
                  Gesamtleistung, Antriebsleistung, Kapazität, Zellspannungen
• Ladegerät     – Ladezustand, AC-Leistung, Phasen-Spannung/-Strom, Ladeende
• Log           – Live-Kommunikationsprotokoll (AT-Befehle & UDS/CAN-Frames)
• Einstellungen – Adapter-Erkennung, Layout, Klima-PIDs & OTA-Updates

Zwischen allen 5 Bildschirmen kannst du jederzeit horizontal wischen (Swipe) oder unten auf die Tab-Leiste tippen.`,
  },
  {
    title: 'Automatische OBD-Adapter-Erkennung',
    body: `BimmerLive erkennt beim Verbinden vollautomatisch den verwendeten Bluetooth-LE-Adapter und die passenden GATT-Kanäle:

• Eigenes ESP32-BLE-Interface (Custom & Arduino BLE-UART)
• OBDLink CX (Bimmercode / BimmerLink Edition)
• Vgate iCar Pro BLE 4.0 / IOS-Vlink / V-LINK
• Veepeak OBDCheck BLE / BLE+
• Carista, Viecar, LELink, Konnwei, Nordic UART (NUS) & generische BLE-UART-Adapter

Einfach oben auf „Verbinden" → „Adapter suchen" tippen und den Adapter antippen.`,
  },
  {
    title: 'Kästchen frei anordnen & anpassen',
    body: `Alle Anzeigekästchen lassen sich individuell einrichten:

• Bearbeitungsmodus öffnen: Oben rechts auf „✎ Layout" tippen oder ein beliebiges Kästchen kurz gedrückt halten.
• Frei verschieben: Am Griff „⠿ Ziehen" an jede beliebige Stelle ziehen – oder mit ◀ / ▶ schrittweise versetzen.
• Größe umschalten: Mit „Klein" (halbe Breite, 2 Spalten) und „Groß" (volle Breite, Hero-Anzeige) umschalten.
• Tab wechseln: Ein Kästchen direkt auf Car / Batterie / Ladegerät oben in der Leiste ziehen oder auf „→ Batt." / „→ Car" tippen. Der OBD-Abfragezyklus passt sich automatisch an verschobene Kästchen an!`,
  },
  {
    title: 'Verlaufs-Diagramme & bis zu 5 Kurven gleichzeitig',
    body: `Tippe kurz auf ein beliebiges Kästchen, um dessen interaktives Verlaufs-Diagramm zu öffnen:

• Bis zu 5 Kurven parallel: Blende zur Hauptkurve bis zu 4 weitere Werte farbcodiert ein (z. B. im SOC-Diagramm zusätzlich Batterietemperatur, Reichweite und Leistung). Gleiche Einheiten teilen sich automatisch die Skala; bei einer zweiten Einheit erscheint rechts automatisch eine zweite Y-Achse. Eingeblendete Kurven aus anderen Tabs werden währenddessen live mit abgefragt!
• Zeiträume: „Aktuelle Fahrt", „Letzte Fahrt" (komplette letzte Session), „10 Min", „30 Min", „1 Std" und „12 Std".
• Synchroner Finger-Scrubber: Ziehe den Finger horizontal über das Diagramm, um alle aktiven Kurven sekundengenau im direkten Zeitvergleich abzulesen.`,
  },
  {
    title: 'Klimakompressor, Umluft (AUC) & Verbraucher-Leistung',
    body: `1. Klimakompressor & Kältekreis (IHKA 678 / BDC 640 / ESP32 660):
   • 678: 22 D8 C5 / 22 D9 2C bzw. 640: 22 D9 06 → Klimakompressor LÄUFT / AUS (inkl. PWM-% falls gemeldet; ESP32: 660 / 22 D1 18)
   • 678: 22 D8 D9 → Hochdruck Kältekreislauf [bar] (ESP32: 660 / 22 D1 15)
   • 678: 22 D8 D7 → Verdampfertemperatur [°C] (ESP32: 660 / 22 D1 16)

2. Lüftung – Frischluft vs. Umluft (inkl. AUC):
   • 678: 22 D9 30 (AUC) + 22 D9 31 (Umluft) + 31 03 A1 22 (reale LIN-Klappenposition 0..100 %):
     Zeigt auch bei aktiviertem „AUC" live an, ob die Klappe aktuell auf FRISCHLUFT oder UMLUFT geschaltet hat (ESP32: 660 / 22 D1 17).

3. Verbraucher-Leistung vs. Antriebsleistung:
   • 660: 22 D1 11 Bytes 10..11 ÷ 100 [kW] → explizite Nebenverbraucher-Leistung (Heizung, Klimakompressor, 12V-Bordnetz; ESP32: 660 / 22 D1 19 bzw. Differenz aus HV-Entnahme & EME-Antrieb 61A / 22 DE A7).`,
  },
  {
    title: 'Unterstützte BMW- & MINI-Baureihen',
    body: `1. Volle Unterstützung (100 % bzw. ~95 % aller Werte):
   • BMW i3 & i3s (I01, 2013–2022 – 60 Ah, 94 Ah, 120 Ah inkl. REx): Alle Hochvolt-, Antriebs-, Klima-, Umluft-/AUC- und AC-Ladedaten verfügbar.
   • MINI Cooper SE 3-Türer (F56, 2020–2024, 32,6 kWh): Identischer Antriebsstrang wie BMW i3s; alle Batterie-, E-Motor-, Klima- & Ladedaten aktiv (lediglich das i3-Kombi-Register für Restreichweite entfällt ggf.; Verbraucher-Leistung wird automatisch aus HV minus Antrieb berechnet).

2. Erweiterte Unterstützung (~75–85 %) – BMW & MINI Plug-in-Hybride (eDrive Gen 3 & Gen 4):
   • F-/frühe G-Reihe: 225xe (F45), 330e (F30), 530e (G30/G31), 740e/745e (G11/G12), X5 40e (F15), BMW i8 (I12/I15), MINI Countryman SE ALL4 (F60).
   • Neuere G-Reihe (SP2018): 320e/330e (G20/G21), X3 30e (G01), X5 45e (G05).
   • Verfügbar: HV-Spannung, HV-Strom, Leistung, Zellspannungen Min/Max, Batterietemperaturen, meist SOC & Kapazität, Geschwindigkeit, Außentemp., VIN, Klima & AC-Laden.
   • Abweichend (-.-): Elektrische Reichweite sowie bei neueren G-Modellen teils der direkte SOH-Wert (6335). Verbrenner-Werte (DME) werden nicht abgefragt.

3. Erweiterte Unterstützung (~80–90 %) – Neue BMW BEVs ab eDrive Gen 5:
   • BMW iX3 (G08), i4 (G26), iX (I20), iX1 (U11), iX2 (U10), i5 (G60), i7 (G70): SOC, nutzbare Kapazität (kWh), HV-Spannung, HV-Strom, Zellspannungen Min/Max, Batterietemperaturen Min/Ø/Max, Antrieb (inkl. xDrive-Verteilung), E-Motortemperatur & AC-Laden (3-Phasen) über die neuen SME-0xE5xx-Register; DC-Laden wird als „DC CHARGING" erkannt. Die Plattform wird automatisch erkannt – die Batteriekapazität zeigt sich je nach Generation in Ah (Gen 3/4) oder kWh (Gen 5). Einige Kombi-Werte (SOH, elektrische Reichweite) können modell-/softwareabhängig fehlen.`,
  },
  {
    title: 'Hinweis',
    body: `BimmerLive ist eine unabhängige Eigenentwicklung (Clean-Room) und steht in keiner Verbindung zur BMW AG.`,
  },
];

/** Handbuch-Screen. */
export function ManualScreen() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Handbuch</Text>
      {manualSections.map((section) => (
        <View key={section.title} style={styles.card}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <Text style={styles.body}>{section.body}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AppTheme.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: AppTheme.foreground,
  },
  card: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: AppTheme.accent,
  },
  body: {
    fontSize: 14,
    color: AppTheme.foregroundDim,
    lineHeight: 22,
  },
});
