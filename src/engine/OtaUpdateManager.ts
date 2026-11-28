import * as Updates from 'expo-updates';
import { Keyboard, Platform } from 'react-native';
import { obdEngine } from './OBDEngine';

export type OtaStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'ready'
  | 'reloading'
  | 'up-to-date'
  | 'disabled'
  | 'error';

export interface OtaSnapshot {
  status: OtaStatus;
  overlayVisible: boolean;
  statusMessage: string | null;
  availableUpdateId: string | null;
  availableCreatedAt: string | null;
  availableMessage: string | null;
  lastCheckedAt: string | null;
  isEnabled: boolean;
  isEmbeddedLaunch: boolean;
  isEmergencyLaunch: boolean;
  channel: string;
  runtimeVersion: string;
  runningUpdateId: string | null;
  runningCreatedAt: string | null;
}

function formatDateTime(d: Date | null | undefined): string | null {
  if (!d || Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function extractManifestMeta(manifest: unknown): {
  id: string | null;
  createdAt: string | null;
  message: string | null;
} {
  if (!manifest || typeof manifest !== 'object') {
    return { id: null, createdAt: null, message: null };
  }
  const m = manifest as Record<string, unknown>;
  const id = typeof m.id === 'string' ? m.id : null;
  const createdRaw = typeof m.createdAt === 'string' ? new Date(m.createdAt) : null;
  const createdAt = formatDateTime(createdRaw);

  let message: string | null = null;
  const metadata = m.metadata as Record<string, unknown> | undefined;
  const extra = m.extra as Record<string, unknown> | undefined;
  const expoClient = extra?.expoClient as Record<string, unknown> | undefined;
  const clientExtra = expoClient?.extra as Record<string, unknown> | undefined;

  if (typeof metadata?.message === 'string' && metadata.message.trim()) {
    message = metadata.message.trim();
  } else if (
    typeof clientExtra?.updateMessage === 'string' &&
    clientExtra.updateMessage.trim()
  ) {
    message = clientExtra.updateMessage.trim();
  }

  return { id, createdAt, message };
}

class OtaUpdateManager {
  private listeners = new Set<() => void>();
  private inFlight = false;
  private lastAutoCheckMs = 0;

  private snapshot: OtaSnapshot = {
    status: 'idle',
    overlayVisible: false,
    statusMessage: null,
    availableUpdateId: null,
    availableCreatedAt: null,
    availableMessage: null,
    lastCheckedAt: null,
    isEnabled: Platform.OS !== 'web' && Updates.isEnabled,
    isEmbeddedLaunch: Updates.isEmbeddedLaunch,
    isEmergencyLaunch: Updates.isEmergencyLaunch,
    channel: Updates.channel || 'preview',
    runtimeVersion: Updates.runtimeVersion || '1.0.0',
    runningUpdateId: Updates.updateId ?? null,
    runningCreatedAt: formatDateTime(Updates.createdAt),
  };

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): OtaSnapshot {
    return this.snapshot;
  }

  private setSnapshot(patch: Partial<OtaSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((l) => l());
  }

  dismissOverlay(): void {
    this.setSnapshot({ overlayVisible: false });
  }

  showOverlayIfReady(): void {
    if (this.snapshot.status === 'ready') {
      this.setSnapshot({ overlayVisible: true });
    }
  }

  /** Automatischer Hintergrund-Check (gedrosselt auf mind. 60s Abstand). */
  async autoCheck(): Promise<void> {
    const now = Date.now();
    if (now - this.lastAutoCheckMs < 60_000) {
      return;
    }
    this.lastAutoCheckMs = now;
    await this.checkAndDownload({ silent: true });
  }

  /** Prüft auf ein neues EAS Over-The-Air Update und lädt es direkt herunter. */
  async checkAndDownload({ silent = false }: { silent?: boolean } = {}): Promise<void> {
    if (this.inFlight) return;

    if (this.snapshot.status === 'ready') {
      this.setSnapshot({ overlayVisible: true });
      return;
    }

    if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) {
      if (!silent) {
        this.setSnapshot({
          status: 'disabled',
          statusMessage:
            'OTA-Updates sind im lokalen Entwicklungs-/Web-Modus deaktiviert und im installierten iOS-Build aktiv.',
        });
      }
      return;
    }

    this.inFlight = true;
    this.setSnapshot({
      status: 'checking',
      statusMessage: 'Suche nach neuem Update …',
    });

    try {
      const checkResult = await Updates.checkForUpdateAsync();
      const checkedStamp = formatDateTime(new Date());

      if (!checkResult.isAvailable && !checkResult.isRollBackToEmbedded) {
        this.setSnapshot({
          status: 'up-to-date',
          lastCheckedAt: checkedStamp,
          statusMessage: 'App ist auf dem neuesten Stand.',
        });
        return;
      }

      const meta = extractManifestMeta(
        'manifest' in checkResult ? checkResult.manifest : undefined
      );

      this.setSnapshot({
        status: 'downloading',
        overlayVisible: true,
        lastCheckedAt: checkedStamp,
        availableUpdateId: meta.id,
        availableCreatedAt: meta.createdAt,
        availableMessage: meta.message,
        statusMessage: 'Neues Update gefunden – wird heruntergeladen …',
      });

      const fetchResult = await Updates.fetchUpdateAsync();
      if (fetchResult.isNew || fetchResult.isRollBackToEmbedded) {
        const fetchedMeta = extractManifestMeta(
          'manifest' in fetchResult ? fetchResult.manifest : undefined
        );
        this.setSnapshot({
          status: 'ready',
          overlayVisible: true,
          availableUpdateId: fetchedMeta.id ?? meta.id,
          availableCreatedAt: fetchedMeta.createdAt ?? meta.createdAt,
          availableMessage: fetchedMeta.message ?? meta.message,
          statusMessage: 'Neues Update geladen und bereit zum Aktivieren.',
        });
      } else {
        this.setSnapshot({
          status: 'up-to-date',
          overlayVisible: false,
          statusMessage: 'App ist auf dem neuesten Stand.',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setSnapshot({
        status: 'error',
        overlayVisible: !silent,
        statusMessage: `Update-Prüfung fehlgeschlagen: ${msg}`,
      });
    } finally {
      this.inFlight = false;
    }
  }

  /** Aktiviert das heruntergeladene Update sofort per App-Reload. */
  async applyUpdate(): Promise<void> {
    if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) {
      return;
    }
    this.setSnapshot({
      status: 'reloading',
      statusMessage: 'Update wird aktiviert …',
    });

    // Fokus von TextInputs lösen (Schutz vor RN 0.88 UIManager-Reload-Bug) & BLE sauber trennen
    Keyboard.dismiss();
    try {
      await obdEngine.stop();
    } catch {
      // ignorieren
    }

    try {
      await Updates.reloadAsync({
        reloadScreenOptions: {
          backgroundColor: '#171A1F',
          spinner: {
            enabled: true,
            color: '#40D6C4',
            size: 'large',
          },
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setSnapshot({
        status: 'error',
        overlayVisible: true,
        statusMessage: `Neustart fehlgeschlagen: ${msg}`,
      });
    }
  }
}

export const otaUpdateManager = new OtaUpdateManager();
