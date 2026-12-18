import { Platform } from 'react-native';
import { SignalStore } from '../models/Signals';

const HISTORY_FILE = 'bimmerlive-signal-history-v1.json';
const WEB_HISTORY_KEY = 'bimmerlive_signal_history_v1';

const SAMPLE_INTERVAL_MS = 2_000;
const PERSIST_INTERVAL_MS = 20_000;
/**
 * Verbindungsunterbrechungen ≤ 30 Min (Zündungswechsel, App-Sleep/Screen aus,
 * kurze BLE-Drops) führen dieselbe Fahrt fort — sonst wird eine Fahrt in
 * Fragmente zerlegt und das Diagramm zeigt nur ein Endstück.
 */
const SESSION_RESUME_GRACE_MS = 30 * 60 * 1000;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const RETENTION_WINDOW_MS = 13 * 60 * 60 * 1000; // 13h Puffer für volle 12h-Abdeckung
const FINE_RESOLUTION_WINDOW_MS = 60 * 60 * 1000; // Jüngste 60 Min in 2s-Feinauflösung
const COARSE_BUCKET_SEC = 15; // Ältere Daten (>60 Min) auf 15s verdichtet

export type HistoryRangeKey =
  | 'current_session'
  | 'last_session'
  | '10m'
  | '30m'
  | '1h'
  | '12h';

export interface DriveSessionInfo {
  id: string;
  startedAtMs: number;
  endedAtMs: number;
  sampleCount: number;
}

export interface HistoryPoint {
  tsMs: number;
  value: number;
}

export interface HistoryQueryResult {
  rangeKey: HistoryRangeKey;
  effectiveLabel: string;
  windowStartMs: number;
  windowEndMs: number;
  /** Rohpunkte im gewählten Zeitraum (chronologisch). */
  rawPoints: HistoryPoint[];
  /** Für flüssiges Zeichnen verdichtete Punkte (Min/Max-erhaltend) mit Segment-Lücken-Markierung. */
  chartPoints: Array<HistoryPoint & { gapBefore: boolean }>;
  stats: {
    count: number;
    latest: number | null;
    min: number | null;
    max: number | null;
    avg: number | null;
    delta: number | null;
    /** Integrierte Energie in kWh (nur für Leistungs-Signale in kW sinnvoll). */
    energyKwh: number | null;
    /** Prozentuale Einschaltdauer > 0 (für Status-Signale wie Klimakompressor). */
    activeRatioPct: number | null;
    /** Spezifische Verteilung für Lüftung/Umluft (0..3). */
    recircRatioPct: number | null;
    aucRatioPct: number | null;
  };
}

/** Kompaktes Tupel [timestampInSeconds, roundedValue]. */
type StoredTuple = [number, number];

interface PersistedHistoryPayload {
  v: 1;
  currentSession: DriveSessionInfo | null;
  previousSession: DriveSessionInfo | null;
  series: Record<string, StoredTuple[]>;
  savedOverlays?: Record<string, string[]>;
}

const TRACKED_SIGNAL_IDS = [
  'speed',
  'auTemp',
  'interiorTemp',
  'motorTemp',
  'motorTemp2',
  'acPressure',
  'evapTemp',
  'acCompressor',
  'acCompressorPwm',
  'airRecirc',
  'airRecircFlap',
  'auxPower',
  'soc',
  'socHv',
  'socHvMax',
  'socHvMin',
  'soh',
  'batteryVoltage',
  'batteryCurrent',
  'batteryPower',
  'drivePower',
  'batteryCapacity',
  'batteryTempMin',
  'batteryTempMax',
  'batteryTempAvg',
  'cellVoltageMin',
  'cellVoltageMax',
  'cellVoltageAvg',
  'rangeElectric',
  'chargingState',
  'noOfPhases',
  'chargerVoltage1',
  'chargerCurrent1',
  'chargerPower',
] as const;

const DISCRETE_SIGNAL_IDS = new Set<string>([
  'acCompressor',
  'airRecirc',
  'chargingState',
  'noOfPhases',
]);

async function readHistoryFile(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(WEB_HISTORY_KEY);
      }
      return null;
    }
    const fs = await import('expo-file-system/legacy');
    if (!fs.documentDirectory) return null;
    const path = fs.documentDirectory + HISTORY_FILE;
    const info = await fs.getInfoAsync(path);
    if (!info.exists) return null;
    return await fs.readAsStringAsync(path);
  } catch {
    return null;
  }
}

async function writeHistoryFile(raw: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(WEB_HISTORY_KEY, raw);
      }
      return;
    }
    const fs = await import('expo-file-system/legacy');
    if (!fs.documentDirectory) return;
    await fs.writeAsStringAsync(fs.documentDirectory + HISTORY_FILE, raw);
  } catch {
    // Schreibfehler ignorieren
  }
}

function roundSignalValue(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Min-/Max-erhaltendes Downsampling auf ca. `maxBuckets` Stützstellen,
 * damit Spitzenwerte (z. B. kurzer Beschleunigungs-Peak oder Spannungseinbruch) sichtbar bleiben.
 */
export function downsamplePoints(
  points: HistoryPoint[],
  maxPoints: number,
  gapThresholdMs: number
): Array<HistoryPoint & { gapBefore: boolean }> {
  if (points.length === 0) return [];
  if (points.length <= maxPoints) {
    return points.map((p, idx) => ({
      tsMs: p.tsMs,
      value: p.value,
      gapBefore: idx > 0 && p.tsMs - points[idx - 1].tsMs > gapThresholdMs,
    }));
  }

  const bucketCount = Math.max(8, Math.floor(maxPoints / 2));
  const startMs = points[0].tsMs;
  const spanMs = Math.max(1, points[points.length - 1].tsMs - startMs);
  const bucketWidthMs = spanMs / bucketCount;

  const reduced: HistoryPoint[] = [];
  let idx = 0;

  for (let b = 0; b < bucketCount && idx < points.length; b++) {
    const bucketEnd = b === bucketCount - 1 ? Infinity : startMs + (b + 1) * bucketWidthMs;
    const startIdx = idx;
    let minPt: HistoryPoint | null = null;
    let maxPt: HistoryPoint | null = null;

    while (idx < points.length && points[idx].tsMs <= bucketEnd) {
      const pt = points[idx];
      if (!minPt || pt.value < minPt.value) minPt = pt;
      if (!maxPt || pt.value > maxPt.value) maxPt = pt;
      idx++;
    }

    const countInBucket = idx - startIdx;
    if (countInBucket === 1 && minPt) {
      reduced.push(minPt);
    } else if (countInBucket >= 2 && minPt && maxPt) {
      if (minPt.tsMs === maxPt.tsMs) {
        reduced.push(minPt);
      } else if (minPt.tsMs < maxPt.tsMs) {
        reduced.push(minPt, maxPt);
      } else {
        reduced.push(maxPt, minPt);
      }
    }
  }

  // Sicherstellen, dass erster und letzter Messpunkt exakt enthalten sind
  if (reduced.length > 0) {
    if (reduced[0].tsMs !== points[0].tsMs) {
      reduced.unshift(points[0]);
    }
    const lastOrig = points[points.length - 1];
    if (reduced[reduced.length - 1].tsMs !== lastOrig.tsMs) {
      reduced.push(lastOrig);
    }
  }

  return reduced.map((p, i) => ({
    tsMs: p.tsMs,
    value: p.value,
    gapBefore: i > 0 && p.tsMs - reduced[i - 1].tsMs > gapThresholdMs,
  }));
}

export class SignalHistoryStore {
  private series: Record<string, StoredTuple[]> = {};
  private currentSession: DriveSessionInfo | null = null;
  private previousSession: DriveSessionInfo | null = null;
  private isLiveConnected = false;
  private lastDiscreteValues: Record<string, number> = {};
  private savedOverlays: Record<string, string[]> = {};
  private activeChartSignalIds: string[] = [];

  /** Optionaler Callback für OBDEngine, um im geöffneten Diagramm eingeblendete Kurven live mit abzufragen. */
  onActiveChartSignalsChanged: (() => void) | null = null;

  private store: SignalStore | null = null;
  private sampleTimer: ReturnType<typeof setInterval> | null = null;
  private persistTimer: ReturnType<typeof setInterval> | null = null;
  private dirty = false;
  private hydrated = false;
  private version = 0;
  private listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getVersion(): number {
    return this.version;
  }

  private emit(): void {
    this.version += 1;
    this.listeners.forEach((l) => l());
  }

  /** Verbindet den Verlaufs-Speicher mit dem zentralen SignalStore. */
  attachSignalStore(store: SignalStore): void {
    if (this.store === store) return;
    this.store = store;

    // Diskrete Zustandswechsel (z. B. Kompressor EIN/AUS, Umluft/AUC) sofort erfassen
    store.subscribe(() => {
      if (!this.isLiveConnected) return;
      let discreteChanged = false;
      for (const id of DISCRETE_SIGNAL_IDS) {
        const sig = store.getSignal(id);
        if (sig.status === 1 && Number.isFinite(sig.value)) {
          if (this.lastDiscreteValues[id] !== sig.value) {
            this.lastDiscreteValues[id] = sig.value;
            discreteChanged = true;
          }
        }
      }
      if (discreteChanged) {
        this.captureSnapshotNow();
      }
    });
  }

  async start(): Promise<void> {
    if (!this.hydrated) {
      this.hydrated = true;
      await this.hydrate();
    }

    if (!this.sampleTimer) {
      this.sampleTimer = setInterval(() => {
        if (this.isLiveConnected) {
          this.captureSnapshotNow();
        }
      }, SAMPLE_INTERVAL_MS);
    }

    if (!this.persistTimer) {
      this.persistTimer = setInterval(() => {
        if (this.dirty) {
          this.compactOldPoints();
          void this.persistNow();
        }
      }, PERSIST_INTERVAL_MS);
    }
  }

  stopTimers(): void {
    if (this.sampleTimer) {
      clearInterval(this.sampleTimer);
      this.sampleTimer = null;
    }
    if (this.persistTimer) {
      clearInterval(this.persistTimer);
      this.persistTimer = null;
    }
  }

  private async hydrate(): Promise<void> {
    const raw = await readHistoryFile();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedHistoryPayload>;
      if (parsed.series && typeof parsed.series === 'object') {
        this.series = parsed.series;
      }
      if (parsed.savedOverlays && typeof parsed.savedOverlays === 'object') {
        this.savedOverlays = parsed.savedOverlays;
      }
      // Beim frischen App-Start ist eine evtl. zuvor offene `currentSession` nun die `previousSession`
      if (parsed.currentSession && parsed.currentSession.sampleCount > 0) {
        this.previousSession = parsed.currentSession;
        this.currentSession = null;
      } else if (parsed.previousSession) {
        this.previousSession = parsed.previousSession;
      }
      this.compactOldPoints();
      this.emit();
    } catch {
      // Beschädigte Datei ignorieren
    }
  }

  async persistNow(): Promise<void> {
    if (!this.dirty) return;
    this.dirty = false;
    const payload: PersistedHistoryPayload = {
      v: 1,
      currentSession: this.currentSession,
      previousSession: this.previousSession,
      series: this.series,
      savedOverlays: this.savedOverlays,
    };
    await writeHistoryFile(JSON.stringify(payload));
  }

  /** Liefert die zuletzt für eine Hauptkachel gespeicherten Zusatz-Kurven (max. 4). */
  getSavedOverlays(primaryId: string): string[] {
    return (this.savedOverlays[primaryId] ?? []).filter((id) => id !== primaryId).slice(0, 4);
  }

  /** Speichert die Zusatz-Kurven einer Hauptkachel dauerhaft. */
  setSavedOverlays(primaryId: string, extraIds: string[]): void {
    const clean = Array.from(new Set(extraIds.filter((id) => id !== primaryId))).slice(0, 4);
    this.savedOverlays[primaryId] = clean;
    this.dirty = true;
    void this.persistNow();
    this.emit();
  }

  /** Meldet der OBDEngine, welche Signale im aktuell geöffneten Diagramm sichtbar sind (für Live-Abfrage über Tab-Grenzen). */
  setActiveChartSignals(ids: string[]): void {
    const clean = Array.from(new Set(ids)).slice(0, 5);
    const prevKey = this.activeChartSignalIds.join(',');
    const nextKey = clean.join(',');
    if (prevKey !== nextKey) {
      this.activeChartSignalIds = clean;
      this.onActiveChartSignalsChanged?.();
    }
  }

  getActiveChartSignals(): string[] {
    return this.activeChartSignalIds;
  }

  /** Wird von OBDEngine bei Verbindungsstatus-Änderungen aufgerufen. */
  notifyConnectionActive(active: boolean, nowMs = Date.now()): void {
    if (active && !this.isLiveConnected) {
      this.isLiveConnected = true;
      if (
        this.currentSession &&
        nowMs - this.currentSession.endedAtMs <= SESSION_RESUME_GRACE_MS
      ) {
        // Kurze Unterbrechung (< 3 Min): bestehende Fahrt nahtlos fortsetzen
        this.currentSession.endedAtMs = nowMs;
      } else {
        if (this.currentSession && this.currentSession.sampleCount > 0) {
          this.previousSession = { ...this.currentSession };
        }
        this.currentSession = {
          id: `drive_${Math.floor(nowMs / 1000)}`,
          startedAtMs: nowMs,
          endedAtMs: nowMs,
          sampleCount: 0,
        };
      }
      this.dirty = true;
      this.captureSnapshotNow(nowMs);
      this.emit();
    } else if (!active && this.isLiveConnected) {
      this.isLiveConnected = false;
      if (this.currentSession) {
        this.currentSession.endedAtMs = nowMs;
      }
      this.dirty = true;
      void this.persistNow();
      this.emit();
    }
  }

  /** Manuell einen neuen Fahrt-Abschnitt beginnen (bisherige Fahrt wird zu „Letzte Fahrt"). */
  startNewDriveSession(nowMs = Date.now()): void {
    if (this.currentSession && this.currentSession.sampleCount > 0) {
      this.previousSession = { ...this.currentSession, endedAtMs: nowMs };
    }
    this.currentSession = {
      id: `drive_${Math.floor(nowMs / 1000)}`,
      startedAtMs: nowMs,
      endedAtMs: nowMs,
      sampleCount: 0,
    };
    this.dirty = true;
    if (this.isLiveConnected) {
      this.captureSnapshotNow(nowMs);
    }
    void this.persistNow();
    this.emit();
  }

  /** Zeichnet einen kompletten Messzeitpunkt aller verfügbaren Signale auf. */
  captureSnapshotNow(nowMs = Date.now()): void {
    if (!this.store) return;
    const tsSec = Math.round(nowMs / 1000);
    let recordedAny = false;

    for (const id of TRACKED_SIGNAL_IDS) {
      const sig = this.store.getSignal(id);
      if (sig.status !== 1 || !Number.isFinite(sig.value)) continue;
      recordedAny = true;

      let arr = this.series[id];
      if (!arr) {
        arr = [];
        this.series[id] = arr;
      }

      const val = roundSignalValue(sig.value);
      if (arr.length > 0 && arr[arr.length - 1][0] === tsSec) {
        arr[arr.length - 1][1] = val;
      } else {
        arr.push([tsSec, val]);
      }
    }

    if (recordedAny) {
      if (!this.currentSession) {
        this.currentSession = {
          id: `drive_${tsSec}`,
          startedAtMs: nowMs,
          endedAtMs: nowMs,
          sampleCount: 1,
        };
      } else {
        this.currentSession.endedAtMs = nowMs;
        this.currentSession.sampleCount += 1;
      }
      this.dirty = true;
      this.emit();
    }
  }

  /** Hilfsmethode für Tests & direkte Punkt-Einspeisung. */
  recordPoint(signalId: string, value: number, tsMs = Date.now()): void {
    if (!Number.isFinite(value)) return;
    const tsSec = Math.round(tsMs / 1000);
    let arr = this.series[signalId];
    if (!arr) {
      arr = [];
      this.series[signalId] = arr;
    }
    const val = roundSignalValue(value);
    if (arr.length > 0 && arr[arr.length - 1][0] === tsSec) {
      arr[arr.length - 1][1] = val;
    } else {
      arr.push([tsSec, val]);
    }
    if (!this.currentSession) {
      this.currentSession = {
        id: `drive_${tsSec}`,
        startedAtMs: tsMs,
        endedAtMs: tsMs,
        sampleCount: 1,
      };
    } else {
      if (tsMs < this.currentSession.startedAtMs) {
        this.currentSession.startedAtMs = tsMs;
      }
      if (tsMs > this.currentSession.endedAtMs) {
        this.currentSession.endedAtMs = tsMs;
      }
      this.currentSession.sampleCount += 1;
    }
    this.dirty = true;
    this.emit();
  }

  /**
   * Verdichtet Daten älter als 60 Minuten auf 15s-Stützstellen und entfernt Daten älter als 13 Stunden,
   * BEHÄLT aber immer die komplette `currentSession` und `previousSession` („Letzte Fahrt")!
   */
  compactOldPoints(nowMs = Date.now()): void {
    const minRollingSec = Math.floor((nowMs - RETENTION_WINDOW_MS) / 1000);
    const fineCutoffSec = Math.floor((nowMs - FINE_RESOLUTION_WINDOW_MS) / 1000);

    const sessRangesSec: Array<[number, number]> = [];
    if (this.currentSession) {
      sessRangesSec.push([
        Math.floor(this.currentSession.startedAtMs / 1000) - 2,
        Math.ceil(this.currentSession.endedAtMs / 1000) + 2,
      ]);
    }
    if (this.previousSession) {
      sessRangesSec.push([
        Math.floor(this.previousSession.startedAtMs / 1000) - 2,
        Math.ceil(this.previousSession.endedAtMs / 1000) + 2,
      ]);
    }

    const inPreservedSession = (sec: number): boolean =>
      sessRangesSec.some(([s, e]) => sec >= s && sec <= e);

    for (const [id, arr] of Object.entries(this.series)) {
      if (!arr || arr.length < 120) continue;
      const isDiscrete = DISCRETE_SIGNAL_IDS.has(id);
      const next: StoredTuple[] = [];
      let lastBucket = -1;
      let lastDiscreteVal: number | null = null;

      for (let i = 0; i < arr.length; i++) {
        const tuple = arr[i];
        const sec = tuple[0];

        if (sec < minRollingSec && !inPreservedSession(sec)) {
          continue;
        }

        if (sec >= fineCutoffSec) {
          next.push(tuple);
          continue;
        }

        // Ältere Punkte auf 15s-Raster verdichten (Zustandswechsel bei diskreten Signalen immer behalten)
        const bucket = Math.floor(sec / COARSE_BUCKET_SEC);
        if (bucket !== lastBucket || (isDiscrete && tuple[1] !== lastDiscreteVal)) {
          next.push(tuple);
          lastBucket = bucket;
          lastDiscreteVal = tuple[1];
        }
      }

      this.series[id] = next;
    }
  }

  // MARK: - Abfragen für das Diagramm

  getSessionMeta(): {
    isLiveConnected: boolean;
    hasActiveSession: boolean;
    currentSession: DriveSessionInfo | null;
    previousSession: DriveSessionInfo | null;
  } {
    const hasActive =
      this.isLiveConnected &&
      this.currentSession !== null &&
      this.currentSession.sampleCount > 0;
    return {
      isLiveConnected: this.isLiveConnected,
      hasActiveSession: hasActive,
      currentSession: this.currentSession,
      previousSession: this.previousSession,
    };
  }

  /** Liefert den empfohlenen Standard-Zeitraum beim Öffnen eines Kachel-Diagramms. */
  getDefaultRangeKey(): HistoryRangeKey {
    if (this.isLiveConnected && this.currentSession) {
      return 'current_session';
    }
    if (
      (this.currentSession && this.currentSession.sampleCount > 0) ||
      (this.previousSession && this.previousSession.sampleCount > 0)
    ) {
      return 'last_session';
    }
    return '10m';
  }

  /**
   * Dehnt den Session-Start rückwärts aus, solange die Datenkette des Signals
   * lückenlos (Lücke ≤ SESSION_RESUME_GRACE) bis zum Anfang reicht. So werden
   * Fragmente einer Fahrt (App-Neustart, BLE-Drop > 3 Min unter alter Regel)
   * zu einem vollständigen Fahrt-Fenster zusammengeführt.
   */
  private extendSessionStartBackwards(
    tuples: StoredTuple[],
    startSec: number
  ): number {
    const mergeSec = Math.floor(SESSION_RESUME_GRACE_MS / 1000);
    // Erster Index mit sec >= startSec (binäre Suche)
    let lo = 0;
    let hi = tuples.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tuples[mid][0] < startSec) lo = mid + 1;
      else hi = mid;
    }
    if (lo >= tuples.length) return startSec;
    let j = lo;
    let newStartSec = startSec;
    while (j > 0) {
      const gapSec = tuples[j][0] - tuples[j - 1][0];
      if (gapSec > mergeSec) break;
      j--;
      newStartSec = tuples[j][0];
    }
    return newStartSec;
  }

  query(
    signalId: string,
    rangeKey: HistoryRangeKey,
    nowMs = Date.now(),
    maxChartPoints = 110
  ): HistoryQueryResult {
    let startMs = nowMs - 10 * 60 * 1000;
    let endMs = nowMs;
    let effectiveLabel = 'Letzte 10 Minuten';
    let gapThresholdMs = 30_000;

    if (rangeKey === 'current_session') {
      if (this.currentSession) {
        startMs = this.currentSession.startedAtMs;
        endMs = this.isLiveConnected ? nowMs : this.currentSession.endedAtMs;
        effectiveLabel = this.isLiveConnected ? 'Aktuelle Fahrt' : 'Letzte Fahrt';
      } else if (this.previousSession) {
        startMs = this.previousSession.startedAtMs;
        endMs = this.previousSession.endedAtMs;
        effectiveLabel = 'Letzte Fahrt';
      }
      gapThresholdMs = 90_000;
    } else if (rangeKey === 'last_session') {
      // Wenn gerade aktiv gefahren wird und eine vorherige Fahrt existiert -> vorherige Fahrt;
      // wenn aktuell getrennt ist -> die zuletzt gefahrene Session (`currentSession` oder `previousSession`).
      const target =
        this.isLiveConnected && this.previousSession
          ? this.previousSession
          : this.currentSession && this.currentSession.sampleCount > 0
            ? this.currentSession
            : this.previousSession;
      if (target) {
        startMs = target.startedAtMs;
        endMs =
          target === this.currentSession && this.isLiveConnected
            ? nowMs
            : target.endedAtMs;
        effectiveLabel =
          target === this.currentSession && this.isLiveConnected
            ? 'Aktuelle Fahrt'
            : 'Letzte Fahrt';
      } else {
        effectiveLabel = 'Letzte Fahrt';
      }
      gapThresholdMs = 90_000;
    } else if (rangeKey === '10m') {
      startMs = nowMs - 10 * 60 * 1000;
      endMs = nowMs;
      effectiveLabel = 'Letzte 10 Minuten';
      gapThresholdMs = 25_000;
    } else if (rangeKey === '30m') {
      startMs = nowMs - 30 * 60 * 1000;
      endMs = nowMs;
      effectiveLabel = 'Letzte 30 Minuten';
      gapThresholdMs = 45_000;
    } else if (rangeKey === '1h') {
      startMs = nowMs - 60 * 60 * 1000;
      endMs = nowMs;
      effectiveLabel = 'Letzte Stunde';
      gapThresholdMs = 90_000;
    } else if (rangeKey === '12h') {
      startMs = nowMs - TWELVE_HOURS_MS;
      endMs = nowMs;
      effectiveLabel = 'Letzte 12 Stunden';
      gapThresholdMs = 5 * 60 * 1000;
    }

    let startSec = Math.floor(startMs / 1000);
    const endSec = Math.ceil(endMs / 1000);
    const tuples = this.series[signalId] ?? [];

    // Fahrt-Fenster rückwärts über Datenlücken ≤ SESSION_RESUME_GRACE ausdehnen:
    // holt auch alte Fragmente (App-Restart, frühere 3-Min-Regel) wieder zur
    // kompletten Fahrt zusammen.
    if (
      (rangeKey === 'current_session' || rangeKey === 'last_session') &&
      tuples.length > 0
    ) {
      const extSec = this.extendSessionStartBackwards(tuples, startSec);
      if (extSec < startSec) {
        startSec = extSec;
        startMs = extSec * 1000;
      }
    }

    const rawPoints: HistoryPoint[] = [];
    for (let i = 0; i < tuples.length; i++) {
      const [sec, val] = tuples[i];
      if (sec >= startSec && sec <= endSec) {
        rawPoints.push({ tsMs: sec * 1000, value: val });
      }
    }

    const chartPoints = downsamplePoints(rawPoints, maxChartPoints, gapThresholdMs);

    // Statistiken berechnen
    if (rawPoints.length === 0) {
      return {
        rangeKey,
        effectiveLabel,
        windowStartMs: startMs,
        windowEndMs: endMs,
        rawPoints,
        chartPoints,
        stats: {
          count: 0,
          latest: null,
          min: null,
          max: null,
          avg: null,
          delta: null,
          energyKwh: null,
          activeRatioPct: null,
          recircRatioPct: null,
          aucRatioPct: null,
        },
      };
    }

    let min = rawPoints[0].value;
    let max = rawPoints[0].value;
    let sum = 0;
    let activeCount = 0;
    let recircCount = 0;
    let aucCount = 0;
    let energyHoursKw = 0;

    for (let i = 0; i < rawPoints.length; i++) {
      const v = rawPoints[i].value;
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
      if (v > 0) activeCount++;
      const rounded = Math.round(v);
      if (rounded === 1 || rounded === 3) recircCount++;
      if (rounded === 2 || rounded === 3) aucCount++;

      if (i > 0) {
        const dtMs = rawPoints[i].tsMs - rawPoints[i - 1].tsMs;
        if (dtMs > 0 && dtMs <= gapThresholdMs) {
          const avgKw = (rawPoints[i - 1].value + v) / 2.0;
          energyHoursKw += avgKw * (dtMs / 3_600_000);
        }
      }
    }

    const isPowerSignal =
      signalId === 'auxPower' ||
      signalId === 'drivePower' ||
      signalId === 'batteryPower' ||
      signalId === 'chargerPower';

    return {
      rangeKey,
      effectiveLabel,
      windowStartMs: startMs,
      windowEndMs: endMs,
      rawPoints,
      chartPoints,
      stats: {
        count: rawPoints.length,
        latest: rawPoints[rawPoints.length - 1].value,
        min,
        max,
        avg: sum / rawPoints.length,
        delta:
          rawPoints.length >= 2
            ? rawPoints[rawPoints.length - 1].value - rawPoints[0].value
            : 0,
        energyKwh: isPowerSignal ? energyHoursKw : null,
        activeRatioPct: (activeCount / rawPoints.length) * 100,
        recircRatioPct:
          signalId === 'airRecirc' ? (recircCount / rawPoints.length) * 100 : null,
        aucRatioPct:
          signalId === 'airRecirc' ? (aucCount / rawPoints.length) * 100 : null,
      },
    };
  }
}

export const signalHistoryStore = new SignalHistoryStore();
