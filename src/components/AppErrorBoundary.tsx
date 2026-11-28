import React from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { telemetryLogger } from '../engine/TelemetryLogger';
import { AppTheme, spacing } from '../theme';

interface State {
  error: Error | null;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    telemetryLogger.recordAppError(error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={styles.root}>
          <View style={styles.card}>
            <Text style={styles.title}>Unerwarteter Fehler</Text>
            <Text style={styles.message}>{this.state.error.message}</Text>
            <Pressable style={styles.btn} onPress={this.handleReset}>
              <Text style={styles.btnText}>Ansicht neu laden</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AppTheme.background,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: {
    color: AppTheme.orange,
    fontSize: 18,
    fontWeight: '700',
  },
  message: {
    color: AppTheme.foregroundDim,
    fontSize: 14,
    lineHeight: 20,
  },
  btn: {
    backgroundColor: AppTheme.accent,
    paddingVertical: spacing.md,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnText: {
    color: AppTheme.background,
    fontSize: 14,
    fontWeight: '700',
  },
});
