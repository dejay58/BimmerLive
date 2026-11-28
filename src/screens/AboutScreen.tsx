import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppTheme, spacing } from '../theme';

/** „Über BimmerLive" – Kurzbeschreibung, Funktionsumfang und rechtlicher Hinweis. */
export function AboutScreen() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>BimmerLive</Text>
      <Text style={styles.subtitle}>
        Echtzeit-Fahrzeug-, Hochvolt- & Klima-Telemetrie per Bluetooth LE
      </Text>

      <View style={styles.card}>
        <Text style={styles.body}>
          BimmerLive liest Live-Steuergerätedaten über ein Bluetooth-Low-Energy-OBD-Interface
          aus (automatische Erkennung für ESP32-Interfaces, OBDLink CX, Vgate iCar Pro BLE 4.0,
          Veepeak BLE/BLE+, Carista u.v.m.) und stellt Geschwindigkeit, Hochvolt-Batterie
          (SOC Netto, SOC Brutto, SOH, Zellspannungen, Batterietemperaturen),
          Antriebs- und Nebenverbraucher-Leistung, Klimakompressor, Umluft/AUC sowie
          AC-Ladedaten übersichtlich in Echtzeit dar. Neue BMW-BEVs der eDrive-Gen 5
          (i4, iX3, iX, iX1, iX2, i5, i7) werden über die automatisch ermittelten
          SME-0xE5xx-Register unterstützt – inkl. kWh-Kapazität, xDrive-Antrieb und
          DC-Ladefortschritt („DC CHARGING").
        </Text>
        <Text style={styles.body}>
          Alle Kästchen lassen sich frei anordnen, vergrößern (Klein/Groß) und
          zwischen den Bildschirmen verschieben. Zwischen den Tabs kann jederzeit
          per horizontalem Wischen (Swipe) gewechselt werden.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.meta}>Plattform: Expo / React Native (iOS & Android)</Text>
        <Text style={styles.meta}>BLE-Transport: expo-ble-kit (Auto-GATT-Discovery)</Text>
        <Text style={styles.meta}>Protokoll: ISO 15765-4 CAN / BMW Extended UDS</Text>
      </View>

      <Text style={styles.disclaimer}>
        Unabhängige Drittanbieter-App – steht in keiner Verbindung zur BMW AG.
      </Text>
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
    gap: spacing.lg,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: AppTheme.foreground,
  },
  subtitle: {
    fontSize: 15,
    color: AppTheme.foregroundDim,
    marginTop: -spacing.sm,
  },
  card: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: AppTheme.foreground,
  },
  meta: {
    fontSize: 13,
    color: AppTheme.foregroundDim,
  },
  disclaimer: {
    fontSize: 12,
    color: AppTheme.foregroundDim,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
