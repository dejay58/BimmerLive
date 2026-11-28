import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { ConnectState } from '../engine/OBDEngine';
import { useSignal } from '../hooks/useEngine';
import { formatSignal, isAvailable, OBDSignal } from '../models/OBDSignal';
import { SignalStore } from '../models/Signals';
import { AppTheme, spacing } from '../theme';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const cardStyle = {
  backgroundColor: AppTheme.cardBackground,
  borderRadius: 14,
  padding: spacing.lg,
};

/** Eine Wert-Card: Label oben, Wert groß, Einheit klein. */
export function SignalCard({
  label,
  signal,
  unit,
  digits,
}: {
  label: string;
  signal: OBDSignal | undefined;
  unit: string;
  digits: number;
}) {
  return (
    <View style={[styles.card, styles.gridCard]}>
      <Text style={styles.label}>{label.toUpperCase()}</Text>
      <View style={styles.valueRow}>
        <Text
          style={[
            styles.value,
            { color: isAvailable(signal) ? AppTheme.foreground : AppTheme.foregroundDim },
          ]}
        >
          {formatSignal(signal, digits)}
        </Text>
        {unit.length > 0 && <Text style={styles.unit}>{unit}</Text>}
      </View>
    </View>
  );
}

/** Reaktive Wert-Card für SignalGrid: abonniert einzelne Signal-Updates direkt. */
function LiveSignalCard({
  id,
  label,
  unit,
  digits,
}: {
  id: string;
  label: string;
  unit: string;
  digits: number;
}) {
  const signal = useSignal(id);
  return <SignalCard label={label} signal={signal} unit={unit} digits={digits} />;
}

/** Große Zeichner-Card für die Hauptwerte (z. B. Geschwindigkeit). */
export function BigSignalCard({
  label,
  signal,
  unit,
  digits,
}: {
  label: string;
  signal: OBDSignal | undefined;
  unit: string;
  digits: number;
}) {
  return (
    <View style={[styles.card, styles.bigCard]}>
      <Text style={styles.label}>{label.toUpperCase()}</Text>
      <Text
        style={[
          styles.bigValue,
          { color: isAvailable(signal) ? AppTheme.accent : AppTheme.foregroundDim },
        ]}
      >
        {formatSignal(signal, digits)}
      </Text>
      {unit.length > 0 && <Text style={styles.bigUnit}>{unit}</Text>}
    </View>
  );
}

/** Status-Anzeige der Verbindung (oben in der Leiste). */
export function ConnectionPill({ state }: { state: ConnectState }) {
  const text = (() => {
    switch (state) {
      case ConnectState.NotConnected:
        return 'Getrennt';
      case ConnectState.Connecting:
      case ConnectState.Listening:
        return 'Verbinde …';
      case ConnectState.Connected:
      case ConnectState.CommunicatingSuccessful:
      case ConnectState.CycleSuccessful:
        return 'Verbunden';
      case ConnectState.CommunicatingError:
        return 'Fehler';
      case ConnectState.CycleError:
        return 'Zyklus-Fehler';
      default:
        return 'Getrennt';
    }
  })();

  const color = (() => {
    switch (state) {
      case ConnectState.NotConnected:
      case ConnectState.CommunicatingError:
      case ConnectState.CycleError:
        return AppTheme.orange;
      case ConnectState.Connecting:
      case ConnectState.Listening:
        return AppTheme.yellow;
      default:
        return AppTheme.accent;
    }
  })();

  return (
    <View style={[styles.pill, { backgroundColor: AppTheme.cardBackground }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text
        style={styles.pillText}
        numberOfLines={1}
        ellipsizeMode="tail"
        maxFontSizeMultiplier={1.1}
      >
        {text}
      </Text>
    </View>
  );
}

/** Section-Überschrift in den Tabs. */
export function SectionHeader({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{title}</Text>;
}

/** Card für Text-Zeilen (z. B. VIN oder Ladeende). */
export function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <View style={cardStyle}>
      <Text style={styles.label}>{label.toUpperCase()}</Text>
      <Text
        style={[
          styles.infoValue,
          { color: value === '-.-' ? AppTheme.foregroundDim : AppTheme.foreground },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

/** Grid von Signal-Cards (2 Spalten, reaktiv abonniert). */
export function SignalGrid({
  signals,
}: {
  signals: Array<{
    label: string;
    id: string;
    store?: SignalStore;
    unit: string;
    digits: number;
  }>;
}) {
  return (
    <View style={styles.grid}>
      {signals.map((item) => (
        <LiveSignalCard
          key={item.id}
          id={item.id}
          label={item.label}
          unit={item.unit}
          digits={item.digits}
        />
      ))}
    </View>
  );
}

/** Card mit Titel und Inhalt (für Sections). */
export function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.sectionCard}>
      <SectionHeader title={title} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: cardStyle as object,
  gridCard: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 145,
  },
  bigCard: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    borderRadius: 18,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: AppTheme.foregroundDim,
    marginBottom: spacing.xs,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  value: {
    fontSize: 30,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  unit: {
    fontSize: 15,
    color: AppTheme.foregroundDim,
  },
  bigValue: {
    fontSize: 64,
    fontWeight: '800',
    fontFamily: MONO_FONT,
    marginTop: spacing.xs,
  },
  bigUnit: {
    fontSize: 20,
    color: AppTheme.foregroundDim,
    marginTop: spacing.xs,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 18,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: AppTheme.foreground,
    flexShrink: 1,
  },
  sectionHeader: {
    fontSize: 20,
    fontWeight: '600',
    color: AppTheme.foreground,
    marginBottom: spacing.sm,
  },
  sectionCard: {
    gap: spacing.md,
  },
  infoValue: {
    fontSize: 22,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
});
