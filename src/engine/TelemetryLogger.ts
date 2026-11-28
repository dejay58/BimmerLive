import { Platform } from 'react-native';

export const TELEMETRY_ENDPOINT =
  'https://ki.dronepix.at/Bimmerlive/api.php?action=ingest';
const TELEMETRY_INGEST_KEY = 'bl_ingest_9f4c2e8a71d04b63';

const CONFIG_FILE = 'bimmerlive-telemetry-config-v1.json';
const QUEUE_FILE = 'bimmerlive-telemetry-queue-v1.json';
const WEB_CONFIG_KEY = 'bimmerlive_telemetry_config_v1';
const WEB_QUEUE_KEY = 'bimmerlive_telemetry_queue_v1';

const FLUSH_INTERVAL_MS = 15_000;
const MAX_PENDING_EVENTS = 250;
const MAX_OFFLINE_BATCHES = 25;

export type TelemetryEventLevel = 'info' | 'warn' | 'error' | 'report';
export type TelemetryEventType =
  | 'obd_tx_rx'
  | 'obd_error'
  | 'ble_event'
  | 'app_error'
  | 'user_report'
  | 'signal_snapshot'
  | 'lifecycle';

export interface TelemetryEvent {
  ts: string;
  type: TelemetryEventType;
  level: TelemetryEventLevel;
  summary: string;
  detail?: unknown;
}

export interface DiscoveredGattSummary {
  uuid: string;
  characteristics: Array<{
    uuid: string;
    properties: string[];
  }>;
}

export interface TelemetryLiveContext {
  connectState: number;
  rawLogTail: string;
  signals: Record<string, number>;
  vin: string;
  soh: number | null;
  adapterInfo: {
    peripheralName: string | null;
    peripheralId: string | null;
    adapterMode: string;
    detectedProfile: string | null;
    hvacMode: string;
    detectedHvacSource: string | null;
    vehicleProfile?: string;
    detectedPlatform?: string | null;
    kombiAddress?: string;
    gen5Caps?: Record<string, boolean | null>;
  };
}

export interface TelemetrySnapshot {
  enabled: boolean;
  testerName: string;
  sessionId: string;
  shortCode: string;
  sentBatches: number;
  queuedBatches: number;
  lastSentAt: string | null;
  lastError: string | null;
  uploading: boolean;
}

interface TelemetryBatchPayload {
  sessionId: string;
  startedAt: string;
  deviceId: string;
  testerName: string;
  connectState: number;
  appInfo: Record<string, string>;
  adapterInfo: Record<string, unknown>;
  vehicleInfo: Record<string, unknown>;
  signals: Record<string, number>;
  ecuResponses: Record<string, { raw: string; error: number; ts: string }>;
  unsupportedPids: string[];
  events: TelemetryEvent[];
  rawLogTail: string;
}

function randomHex(len = 6): string {
  let out = '';
  const chars = '0123456789abcdef';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function makeSessionId(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}_${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  return `s_${stamp}_${randomHex(4)}`;
}

async function readLocalFile(fileName: string, webKey: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(webKey);
      }
      return null;
    }
    const fs = await import('expo-file-system/legacy');
    if (!fs.documentDirectory) return null;
    const path = fs.documentDirectory + fileName;
    const info = await fs.getInfoAsync(path);
    if (!info.exists) return null;
    return await fs.readAsStringAsync(path);
  } catch {
    return null;
  }
}

async function writeLocalFile(
  fileName: string,
  webKey: string,
  raw: string
): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(webKey, raw);
      }
      return;
    }
    const fs = await import('expo-file-system/legacy');
    if (!fs.documentDirectory) return;
    await fs.writeAsStringAsync(fs.documentDirectory + fileName, raw);
  } catch {
    // Schreibfehler ignorieren
  }
}

export class TelemetryLogger {
  private enabled = true;
  private deviceId = `dev_${randomHex(8)}`;
  private testerName = '';
  private sessionId = makeSessionId();
  private startedAt = new Date().toISOString();

  private appInfo: Record<string, string> = {
    platform: Platform.OS,
    osVersion: String(Platform.Version ?? ''),
    deviceModel: '',
    appVersion: '1.0.0',
    updateId: '',
    channel: 'preview',
  };

  private discoveredGatt: DiscoveredGattSummary[] | null = null;
  private ecuResponses: Record<string, { raw: string; error: number; ts: string }> = {};
  private ecuDirtyKeys = new Set<string>();
  private lastLoggedEcuTs: Record<string, number> = {};
  private lastLoggedEcuErr: Record<string, number> = {};
  private unsupportedPids = new Set<string>();

  private pendingEvents: TelemetryEvent[] = [];
  private offlineQueue: TelemetryBatchPayload[] = [];
  private sentBatches = 0;
  private lastSentAt: string | null = null;
  private lastError: string | null = null;
  private uploading = false;
  private activeFlushPromise: Promise<boolean> | null = null;

  private contextProvider: (() => TelemetryLiveContext) | null = null;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private globalHookInstalled = false;
  private hydrated = false;

  private listeners = new Set<() => void>();
  private snapshot: TelemetrySnapshot;

  constructor() {
    this.snapshot = this.buildSnapshot();
  }

  private buildSnapshot(): TelemetrySnapshot {
    const cleanCode = this.sessionId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase();
    return {
      enabled: this.enabled,
      testerName: this.testerName,
      sessionId: this.sessionId,
      shortCode: cleanCode || '0000',
      sentBatches: this.sentBatches,
      queuedBatches: this.offlineQueue.length,
      lastSentAt: this.lastSentAt,
      lastError: this.lastError,
      uploading: this.uploading,
    };
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): TelemetrySnapshot {
    return this.snapshot;
  }

  bindContext(provider: () => TelemetryLiveContext): void {
    this.contextProvider = provider;
  }

  /** Startet Hintergrund-Timer, lädt gespeicherte Einstellungen & Offline-Puffer. */
  async start(): Promise<void> {
    if (!this.hydrated) {
      this.hydrated = true;
      await this.hydrateStorage();
      await this.collectDeviceMetadata();
      this.installGlobalErrorHook();
      this.addEvent('lifecycle', 'info', 'BimmerLive gestartet');
    }

    if (!this.flushTimer) {
      this.flushTimer = setInterval(() => {
        if (this.enabled) {
          void this.flush('periodic');
        }
      }, FLUSH_INTERVAL_MS);
    }

    if (this.enabled && this.offlineQueue.length > 0) {
      void this.flush('offline_drain');
    }
  }

  stopTimer(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  private async hydrateStorage(): Promise<void> {
    const rawCfg = await readLocalFile(CONFIG_FILE, WEB_CONFIG_KEY);
    if (rawCfg) {
      try {
        const parsed = JSON.parse(rawCfg) as {
          enabled?: boolean;
          deviceId?: string;
          testerName?: string;
        };
        if (typeof parsed.enabled === 'boolean') this.enabled = parsed.enabled;
        if (typeof parsed.deviceId === 'string' && parsed.deviceId.length >= 4) {
          this.deviceId = parsed.deviceId;
        }
        if (typeof parsed.testerName === 'string') {
          this.testerName = parsed.testerName;
        }
      } catch {
        // ignore corrupt config
      }
    } else {
      await this.persistConfig();
    }

    const rawQueue = await readLocalFile(QUEUE_FILE, WEB_QUEUE_KEY);
    if (rawQueue) {
      try {
        const parsed = JSON.parse(rawQueue);
        if (Array.isArray(parsed)) {
          this.offlineQueue = parsed.slice(-MAX_OFFLINE_BATCHES);
        }
      } catch {
        // ignore corrupt queue
      }
    }
    this.emit();
  }

  private async persistConfig(): Promise<void> {
    await writeLocalFile(
      CONFIG_FILE,
      WEB_CONFIG_KEY,
      JSON.stringify({
        enabled: this.enabled,
        deviceId: this.deviceId,
        testerName: this.testerName,
      })
    );
  }

  private async persistQueue(): Promise<void> {
    await writeLocalFile(
      QUEUE_FILE,
      WEB_QUEUE_KEY,
      JSON.stringify(this.offlineQueue.slice(-MAX_OFFLINE_BATCHES))
    );
  }

  private async collectDeviceMetadata(): Promise<void> {
    try {
      const Device = await import('expo-device');
      if (Device.modelName) {
        this.appInfo.deviceModel = Device.modelName;
      }
      if (Device.osVersion) {
        this.appInfo.osVersion = Device.osVersion;
      }
    } catch {
      // optional in test environments
    }

    try {
      const ConstantsMod = await import('expo-constants');
      const cfg = ConstantsMod.default?.expoConfig;
      if (cfg?.version) {
        this.appInfo.appVersion = cfg.version;
      }
    } catch {
      // optional
    }

    try {
      const Updates = await import('expo-updates');
      if (Updates.updateId) {
        this.appInfo.updateId = Updates.updateId.slice(0, 8);
      }
      if (Updates.channel) {
        this.appInfo.channel = Updates.channel;
      }
    } catch {
      // optional
    }
  }

  installGlobalErrorHook(): void {
    if (this.globalHookInstalled) return;
    this.globalHookInstalled = true;

    const g = globalThis as unknown as {
      ErrorUtils?: {
        getGlobalHandler?: () => ((err: unknown, isFatal?: boolean) => void) | undefined;
        setGlobalHandler?: (fn: (err: unknown, isFatal?: boolean) => void) => void;
      };
    };

    if (g.ErrorUtils?.getGlobalHandler && g.ErrorUtils?.setGlobalHandler) {
      const prev = g.ErrorUtils.getGlobalHandler();
      g.ErrorUtils.setGlobalHandler((err: unknown, isFatal?: boolean) => {
        const msg = err instanceof Error ? err.message : String(err);
        const stack = err instanceof Error ? err.stack : undefined;
        this.addEvent(
          'app_error',
          'error',
          `${isFatal ? 'Fatal JS Error' : 'JS Error'}: ${msg}`,
          stack
        );
        void this.flush('app_error');
        if (prev) {
          prev(err, isFatal);
        }
      });
    }
  }

  // MARK: - Einstellungen

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    void this.persistConfig();
    this.emit();
    if (enabled) {
      void this.flush('enabled');
    }
  }

  setTesterName(name: string): void {
    this.testerName = name.trim().slice(0, 60);
    void this.persistConfig();
    this.emit();
  }

  // MARK: - Ereignis-Erfassung

  addEvent(
    type: TelemetryEventType,
    level: TelemetryEventLevel,
    summary: string,
    detail?: unknown
  ): void {
    this.pendingEvents.push({
      ts: new Date().toISOString(),
      type,
      level,
      summary: summary.slice(0, 400),
      detail,
    });
    if (this.pendingEvents.length > MAX_PENDING_EVENTS) {
      this.pendingEvents.splice(0, this.pendingEvents.length - MAX_PENDING_EVENTS);
    }
  }

  recordBleEvent(
    summary: string,
    detail?: unknown,
    level: TelemetryEventLevel = 'info'
  ): void {
    this.addEvent('ble_event', level, summary, detail);
    if (level === 'error') {
      void this.flush('ble_error');
    }
  }

  recordGattDiscovery(
    peripheralName: string | null,
    services: DiscoveredGattSummary[],
    resolvedProfileLabel: string
  ): void {
    this.discoveredGatt = services;
    this.addEvent(
      'ble_event',
      'info',
      `GATT erkannt: ${peripheralName ?? 'Gerät'} → ${resolvedProfileLabel} (${services.length} Services)`
    );
    void this.flush('gatt_connected');
  }

  recordEcuExchange(
    address: string,
    command: string,
    rawResponse: string,
    parseError: number,
    isOptional: boolean
  ): void {
    const key = `${address.toUpperCase()}:${command.toUpperCase()}`;
    const now = Date.now();
    const cleanRaw = rawResponse.replace(/\s+/g, ' ').trim().slice(0, 320);

    const prevErr = this.lastLoggedEcuErr[key];
    const lastTs = this.lastLoggedEcuTs[key] ?? 0;

    this.ecuResponses[key] = {
      raw: cleanRaw,
      error: parseError,
      ts: new Date(now).toISOString(),
    };
    this.ecuDirtyKeys.add(key);

    const isFirstTime = prevErr === undefined;
    const statusChanged = prevErr !== undefined && prevErr !== parseError;
    const periodicDue = now - lastTs >= 30_000;

    if (parseError !== 0) {
      if (isFirstTime || statusChanged || (!isOptional && now - lastTs >= 5_000)) {
        this.lastLoggedEcuTs[key] = now;
        this.lastLoggedEcuErr[key] = parseError;
        this.addEvent(
          isOptional ? 'obd_tx_rx' : 'obd_error',
          isOptional ? 'warn' : 'error',
          `${key} → Parse-Code ${parseError}`,
          cleanRaw
        );
      }
    } else if (isFirstTime || statusChanged || periodicDue) {
      this.lastLoggedEcuTs[key] = now;
      this.lastLoggedEcuErr[key] = 0;
      this.addEvent('obd_tx_rx', 'info', `${key} OK`, cleanRaw);
    }
  }

  recordUnsupportedPid(address: string, command: string, rawLine: string): void {
    const key = `${address.toUpperCase()} ${command.toUpperCase()}`;
    if (!this.unsupportedPids.has(key)) {
      this.unsupportedPids.add(key);
      this.addEvent(
        'obd_tx_rx',
        'warn',
        `Optional PID nicht unterstützt: ${key}`,
        rawLine.slice(0, 200)
      );
    }
  }

  recordObdStateChange(stateName: string, isError = false): void {
    this.addEvent('lifecycle', isError ? 'error' : 'info', `OBD-Status: ${stateName}`);
    if (isError) {
      void this.flush('obd_state_error');
    }
  }

  recordAppError(error: Error, componentStack?: string | null): void {
    this.addEvent(
      'app_error',
      'error',
      `React Error: ${error.message}`,
      componentStack ?? error.stack ?? null
    );
    void this.flush('react_error', true);
  }

  /** Manueller Diagnose-/Problembericht durch den Tester – wird immer sofort gesendet! */
  async submitUserReport(
    message: string,
    testerNameOverride?: string
  ): Promise<{ ok: boolean; shortCode: string; error?: string }> {
    if (testerNameOverride !== undefined && testerNameOverride.trim() !== '') {
      this.setTesterName(testerNameOverride);
    }
    const cleanMsg =
      message.trim() || 'Manueller Diagnose-Schnappschuss vom Tester gesendet';
    this.addEvent('user_report', 'report', cleanMsg);

    const sent = await this.flush('user_report', true);
    const snap = this.getSnapshot();
    return {
      ok: sent,
      shortCode: snap.shortCode,
      error: sent ? undefined : snap.lastError ?? 'Offline gespeichert – wird automatisch gesendet, sobald Internet besteht.',
    };
  }

  // MARK: - Upload & Offline-Puffer

  async flush(reason = 'manual', forceEvenIfDisabled = false): Promise<boolean> {
    if (!this.enabled && !forceEvenIfDisabled) {
      return false;
    }

    // Falls gerade ein Upload läuft: warten bis dieser fertig ist, danach frische Events senden!
    while (this.activeFlushPromise) {
      await this.activeFlushPromise;
    }

    const run = this.executeFlush(reason);
    this.activeFlushPromise = run;
    try {
      return await run;
    } finally {
      if (this.activeFlushPromise === run) {
        this.activeFlushPromise = null;
      }
    }
  }

  private async executeFlush(reason: string): Promise<boolean> {
    const ctx = this.contextProvider ? this.contextProvider() : null;
    const hasNewActivity =
      this.pendingEvents.length > 0 ||
      this.ecuDirtyKeys.size > 0 ||
      reason === 'user_report' ||
      reason === 'gatt_connected' ||
      (ctx !== null && ctx.connectState !== 0);

    if (!hasNewActivity && this.offlineQueue.length === 0) {
      return true;
    }

    if (hasNewActivity) {
      const dirtyEcu: Record<string, { raw: string; error: number; ts: string }> = {};
      if (reason === 'user_report') {
        Object.assign(dirtyEcu, this.ecuResponses);
      } else {
        for (const k of this.ecuDirtyKeys) {
          if (this.ecuResponses[k]) {
            dirtyEcu[k] = this.ecuResponses[k];
          }
        }
      }
      this.ecuDirtyKeys.clear();

      const eventsBatch = this.pendingEvents.splice(0, this.pendingEvents.length);

      const batch: TelemetryBatchPayload = {
        sessionId: this.sessionId,
        startedAt: this.startedAt,
        deviceId: this.deviceId,
        testerName: this.testerName,
        connectState: ctx?.connectState ?? 0,
        appInfo: { ...this.appInfo },
        adapterInfo: {
          ...(ctx?.adapterInfo ?? {}),
          ...(this.discoveredGatt ? { discoveredGatt: this.discoveredGatt } : {}),
        },
        vehicleInfo: {
          vin: ctx?.vin ?? '-.-',
          soh: ctx?.soh ?? null,
        },
        signals: ctx?.signals ?? {},
        ecuResponses: dirtyEcu,
        unsupportedPids: Array.from(this.unsupportedPids),
        events: eventsBatch,
        rawLogTail: ctx?.rawLogTail ? ctx.rawLogTail.slice(-30_000) : '',
      };

      // GATT-Baum muss nur einmal pro Verbindung übertragen werden
      this.discoveredGatt = null;

      this.offlineQueue.push(batch);
      if (this.offlineQueue.length > MAX_OFFLINE_BATCHES) {
        this.offlineQueue.splice(0, this.offlineQueue.length - MAX_OFFLINE_BATCHES);
      }
    }

    this.uploading = true;
    this.emit();

    let allSent = true;
    try {
      while (this.offlineQueue.length > 0) {
        const nextBatch = this.offlineQueue[0];
        const ok = await this.postBatch(nextBatch);
        if (!ok) {
          allSent = false;
          break;
        }
        this.offlineQueue.shift();
        this.sentBatches += 1;
        this.lastSentAt = new Date().toLocaleTimeString('de-AT', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        this.lastError = null;
      }
    } finally {
      this.uploading = false;
      await this.persistQueue();
      this.emit();
    }

    return allSent;
  }

  private async postBatch(batch: TelemetryBatchPayload): Promise<boolean> {
    if (typeof fetch !== 'function') {
      return false;
    }
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), 9_000)
      : null;

    try {
      const res = await fetch(TELEMETRY_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-BimmerLive-Key': TELEMETRY_INGEST_KEY,
        },
        body: JSON.stringify(batch),
        signal: controller?.signal,
      });
      if (!res.ok) {
        this.lastError = `Server HTTP ${res.status}`;
        return false;
      }
      const data = (await res.json()) as { ok?: boolean };
      if (!data?.ok) {
        this.lastError = 'Ungültige Serverantwort';
        return false;
      }
      return true;
    } catch (err) {
      this.lastError =
        err instanceof Error ? err.message : 'Netzwerkfehler (Offline-Puffer aktiv)';
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}

export const telemetryLogger = new TelemetryLogger();
