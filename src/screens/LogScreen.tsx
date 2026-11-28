import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { obdEngine } from '../engine/OBDEngine';
import { useLogText } from '../hooks/useEngine';
import { AppTheme, spacing } from '../theme';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

function ActiveLogContent({ onOpenReport }: { onOpenReport?: () => void }) {
  const logText = useLogText();
  const [copied, setCopied] = useState(false);

  const copyLog = async () => {
    try {
      await Clipboard.setStringAsync(logText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard nicht verfügbar
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle} maxFontSizeMultiplier={1.1}>
          Protokoll
        </Text>
        <View style={styles.headerActions}>
          {onOpenReport ? (
            <Pressable onPress={onOpenReport} hitSlop={8}>
              <Text
                style={[styles.copyText, { color: AppTheme.accent }]}
                maxFontSizeMultiplier={1.1}
              >
                🐞 Senden
              </Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => obdEngine.clearLog()} hitSlop={8}>
            <Text
              style={[styles.copyText, { color: AppTheme.foregroundDim }]}
              maxFontSizeMultiplier={1.1}
            >
              Leeren
            </Text>
          </Pressable>
          <Pressable onPress={() => void copyLog()} hitSlop={8}>
            <Text
              style={[
                styles.copyText,
                { color: copied ? AppTheme.accent : AppTheme.foregroundDim },
              ]}
              maxFontSizeMultiplier={1.1}
            >
              {copied ? 'Kopiert' : 'Kopieren'}
            </Text>
          </Pressable>
        </View>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.logText} selectable>
          {logText.length === 0
            ? 'Noch kein Log. Verbinde den OBD-Adapter.'
            : logText}
        </Text>
      </ScrollView>
    </View>
  );
}

/** Tab „Log": Das Kommunikationsprotokoll (AT-Befehle, CAN-Frames, States). */
export function LogScreen({
  isActive = true,
  onOpenReport,
}: {
  isActive?: boolean;
  onOpenReport?: () => void;
}) {
  if (!isActive) {
    return <View style={styles.container} />;
  }
  return <ActiveLogContent onOpenReport={onOpenReport} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AppTheme.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.divider,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: AppTheme.foreground,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  copyText: {
    fontSize: 13,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
  },
  logText: {
    fontSize: 11,
    fontFamily: MONO_FONT,
    color: AppTheme.foregroundDim,
    lineHeight: 16,
  },
});
