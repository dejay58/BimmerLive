import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { otaUpdateManager } from '../engine/OtaUpdateManager';
import { useOtaSnapshot } from '../hooks/useEngine';
import { AppTheme, spacing } from '../theme';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

/**
 * Schwebendes Update-Overlay: zeigt gefundene / geladene Over-The-Air Updates
 * direkt über dem Dashboard an und erlaubt sofortiges Installieren per 1-Klick
 * (ohne neuen App-Store-/TestFlight-Build).
 */
export function UpdateOverlay() {
  const ota = useOtaSnapshot();

  if (!ota.overlayVisible) {
    return null;
  }

  const isBusy = ota.status === 'downloading' || ota.status === 'reloading';
  const isError = ota.status === 'error';
  const isReady = ota.status === 'ready';

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <View
        style={[
          styles.card,
          isError ? styles.cardError : styles.cardAccent,
        ]}
      >
        <View style={styles.topRow}>
          <View style={styles.titleRow}>
            {isBusy ? (
              <ActivityIndicator size="small" color={AppTheme.accent} />
            ) : (
              <Text style={[styles.badgeIcon, isError ? { color: AppTheme.orange } : null]}>
                {isError ? '⚠' : '✨'}
              </Text>
            )}
            <Text style={styles.title}>
              {ota.status === 'downloading'
                ? 'OTA-Update wird geladen …'
                : ota.status === 'reloading'
                  ? 'Update wird aktiviert …'
                  : isError
                    ? 'Update-Hinweis'
                    : 'Neues App-Update bereit'}
            </Text>
          </View>

          {!isBusy ? (
            <Pressable
              onPress={() => otaUpdateManager.dismissOverlay()}
              hitSlop={10}
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        {ota.availableMessage ? (
          <Text style={styles.messageText}>{ota.availableMessage}</Text>
        ) : (
          <Text style={styles.subText}>
            {ota.statusMessage ??
              'Ein neues Over-The-Air Update wurde geladen und kann sofort ohne Neuinstallation aktiviert werden.'}
          </Text>
        )}

        {ota.availableUpdateId || ota.availableCreatedAt ? (
          <Text style={styles.metaText}>
            {ota.availableUpdateId
              ? `ID: ${ota.availableUpdateId.slice(0, 8)}`
              : ''}
            {ota.availableUpdateId && ota.availableCreatedAt ? '  •  ' : ''}
            {ota.availableCreatedAt ? `Stand: ${ota.availableCreatedAt}` : ''}
          </Text>
        ) : null}

        {isReady ? (
          <View style={styles.actionsRow}>
            <Pressable
              style={styles.laterButton}
              onPress={() => otaUpdateManager.dismissOverlay()}
            >
              <Text style={styles.laterButtonText}>Später</Text>
            </Pressable>
            <Pressable
              style={styles.installButton}
              onPress={() => void otaUpdateManager.applyUpdate()}
            >
              <Text style={styles.installButtonText}>Jetzt neu starten</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: 68,
    zIndex: 50,
  },
  card: {
    backgroundColor: '#20252D',
    borderRadius: 16,
    padding: spacing.lg,
    borderWidth: 1.5,
    gap: spacing.sm,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 10,
  },
  cardAccent: {
    borderColor: AppTheme.accent,
  },
  cardError: {
    borderColor: AppTheme.orange,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  badgeIcon: {
    fontSize: 16,
    color: AppTheme.accent,
  },
  title: {
    color: AppTheme.foreground,
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  closeText: {
    color: AppTheme.foregroundDim,
    fontSize: 16,
    fontWeight: '600',
    paddingHorizontal: 4,
  },
  messageText: {
    color: AppTheme.foreground,
    fontSize: 13,
    lineHeight: 19,
  },
  subText: {
    color: AppTheme.foregroundDim,
    fontSize: 13,
    lineHeight: 18,
  },
  metaText: {
    color: AppTheme.accent,
    fontSize: 11,
    fontFamily: MONO_FONT,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  laterButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppTheme.divider,
  },
  laterButtonText: {
    color: AppTheme.foregroundDim,
    fontSize: 13,
    fontWeight: '600',
  },
  installButton: {
    backgroundColor: AppTheme.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 10,
  },
  installButtonText: {
    color: AppTheme.background,
    fontSize: 13,
    fontWeight: '700',
  },
});
