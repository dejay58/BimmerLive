import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { telemetryLogger } from '../engine/TelemetryLogger';
import { useTelemetrySnapshot } from '../hooks/useEngine';
import { AppTheme, spacing } from '../theme';

export function ReportIssueModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const snap = useTelemetrySnapshot();
  const [nameInput, setNameInput] = useState(snap.testerName);
  const [noteInput, setNoteInput] = useState('');
  const [resultText, setResultText] = useState<string | null>(null);
  const [resultOk, setResultOk] = useState(true);

  useEffect(() => {
    if (visible) {
      setNameInput(snap.testerName);
      setResultText(null);
    }
  }, [visible, snap.testerName]);

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  const handleSend = async () => {
    Keyboard.dismiss();
    setResultText(null);
    const res = await telemetryLogger.submitUserReport(noteInput, nameInput);
    if (res.ok) {
      setResultOk(true);
      setResultText(
        `Diagnose erfolgreich übertragen! Dein Session-Code lautet #${res.shortCode}.`
      );
      setNoteInput('');
    } else {
      setResultOk(false);
      setResultText(
        `Im Offline-Puffer vorgemerkt (#${res.shortCode}): ${res.error ?? 'Wird automatisch gesendet, sobald Internet besteht.'}`
      );
      setNoteInput('');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Diagnose / Problem senden</Text>
          <Pressable onPress={handleClose} hitSlop={8} style={styles.closeBtn}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.codeBadgeRow}>
            <Text style={styles.codeLabel}>Aktuelle Session:</Text>
            <Text style={styles.codeBadge}>#{snap.shortCode}</Text>
          </View>

          <Text style={styles.infoText}>
            Sendet alle aktuellen Messwerte, erkannten Bluetooth-Adapter-Daten,
            Steuergeräte-Antworten und das OBD-Protokoll zur schnellen Fehleranalyse an
            den Diagnose-Server.
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>DEIN NAME / FAHRZEUG (OPTIONAL)</Text>
            <TextInput
              style={styles.input}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="z. B. Markus – i3s 120Ah"
              placeholderTextColor={AppTheme.foregroundDim}
              autoCorrect={false}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>WAS IST AUFGEFALLEN? (OPTIONAL)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={noteInput}
              onChangeText={setNoteInput}
              placeholder="z. B. Kompressor läuft hörbar, zeigt aber AUS … (oder leer lassen für reinen Daten-Abzug)"
              placeholderTextColor={AppTheme.foregroundDim}
              multiline
              textAlignVertical="top"
            />
          </View>

          {resultText ? (
            <View
              style={[
                styles.feedbackCard,
                resultOk ? styles.feedbackOk : styles.feedbackWarn,
              ]}
            >
              <Text
                style={[
                  styles.feedbackText,
                  { color: resultOk ? AppTheme.accent : AppTheme.orange },
                ]}
              >
                {resultText}
              </Text>
            </View>
          ) : null}

          <Pressable
            style={[styles.sendBtn, snap.uploading && { opacity: 0.65 }]}
            disabled={snap.uploading}
            onPress={() => void handleSend()}
          >
            <Text style={styles.sendBtnText}>
              {snap.uploading ? 'Übertrage Diagnose …' : 'Diagnose jetzt senden'}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: AppTheme.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.divider,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: AppTheme.foreground,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  closeText: {
    fontSize: 20,
    color: AppTheme.foregroundDim,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  codeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  codeLabel: {
    fontSize: 14,
    color: AppTheme.foregroundDim,
    fontWeight: '600',
  },
  codeBadge: {
    fontSize: 15,
    fontWeight: '800',
    color: AppTheme.accent,
  },
  infoText: {
    fontSize: 13,
    lineHeight: 19,
    color: AppTheme.foregroundDim,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: AppTheme.foregroundDim,
  },
  input: {
    backgroundColor: AppTheme.cardBackground,
    color: AppTheme.foreground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppTheme.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 14,
  },
  textArea: {
    minHeight: 96,
  },
  feedbackCard: {
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: 'rgba(64, 214, 196, 0.12)',
    borderColor: AppTheme.accent,
  },
  feedbackWarn: {
    backgroundColor: 'rgba(255, 159, 67, 0.12)',
    borderColor: AppTheme.orange,
  },
  feedbackText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  sendBtn: {
    backgroundColor: AppTheme.accent,
    borderRadius: 12,
    paddingVertical: spacing.md + 2,
    alignItems: 'center',
  },
  sendBtnText: {
    color: AppTheme.background,
    fontSize: 15,
    fontWeight: '700',
  },
});
