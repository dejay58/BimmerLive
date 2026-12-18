import {
  dashboardConfigStore,
  DashboardTab,
  HvacConfig,
  PROBE_TILES,
  VehicleProfileMode,
} from '../models/DashboardLayout';
import { OBDSignal, OBDSignalUnavailable } from '../models/OBDSignal';
import {
  decodeEvapByFormula,
  decodePressureByFormula,
  SignalStore,
} from '../models/Signals';
import {
  BluetoothConstants,
  BluetoothManager,
  bluetoothManager,
} from './BluetoothManager';
import { signalHistoryStore } from './SignalHistoryStore';
import { telemetryLogger } from './TelemetryLogger';

const MAX_LOG_CHARS = 30_000;

function toInt16(hi: number, lo: number): number {
  const val = ((hi & 0xff) << 8) | (lo & 0xff);
  return val >= 0x8000 ? val - 0x10000 : val;
}

function toInt32(b0: number, b1: number, b2: number, b3: number): number {
  return ((b0 & 0xff) << 24) | ((b1 & 0xff) << 16) | ((b2 & 0xff) << 8) | (b3 & 0xff);
}

function decodeAscii(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i] & 0xff);
  }
  return out;
}

/**
 * Diagnose-Probe: max. DIDs pro Probe-Lane (Rotation über PROBE_TILES).
 * PROBE_EVERY: alle N Hauptyklen eine Probe-Lane (früher 10 → zu langsam;
 * Session BBEE deckte nur Batch 0/19 ab). Mit 12 Probes × 8 Slots:
 * volle Deckung in ~2 Probe-Lanes ≈ 6 Hauptyklen ≈ 3–4 Min.
 */
const PROBE_BATCH = 8;
const PROBE_EVERY = 3;

/** Erzeugt die 5 ISO-TP Extended-Addressing-Befehle für eine 3-stellige BMW CAN-Adresse (z. B. "678" → EA "78"). */
function ecuSwitchCommands(address: string): string[] {
  const clean = address.trim().toUpperCase();
  const ea = clean.length === 3 ? clean.slice(1) : '60';
  const fcsd = clean === '61A' ? `${ea}301000` : `${ea}300800`;
  return [
    `ATCRA${clean}`,
    `ATCEA${ea}`,
    'ATFCSH6F1',
    `ATFCSD${fcsd}`,
    'ATFCSM1',
  ];
}

export enum ConnectState {
  NotConnected = 0,
  Connected = 1,
  CommunicatingSuccessful = 2,
  CommunicatingError = 3,
  CycleSuccessful = 4,
  CycleError = 5,
  Listening = 6,
  Connecting = 7,
}

type Phase = 'init' | 'static' | 'cycle';

const TAB_KEYS: DashboardTab[] = ['car', 'battery', 'charger'];

export class OBDEngine {
  connectState: ConnectState = ConnectState.NotConnected;
  logText = '';

  /**
   * Debug-Schalter: Wenn aktiv, werden ALLE gesendeten (TX) und empfangene
   * (RX) Frames zusätzlich in den Log-Tab geschrieben – für Diagnosezwecke.
   * Standardmäßig AUS (nur Init-/Zustands-/Fehler-Zeilen werden geloggt).
   */
  debugLogging = false;

  /**
   * Schnell-Update (Test-Feature): Wenn aktiv, werden Prioritäts-Signale
   * (Geschwindigkeit, SOC) mehrfach pro Zyklus abgefragt – ihre
   * Aktualisierungsrate erhöht sich, der Gesamtzyklus wird dafür länger.
   * Standardmäßig AUS. Kann später entfernt werden.
   */
  fastUpdateEnabled = false;

  /** Aktiver Daten-Tab (0=Car, 1=Battery, 2=Charger). */
  currentTab = 0;

  /** Erkannte Klima-Quelle im Auto-Modus ('bmw_ihka' | 'esp32' | null). */
  detectedHvacSource: 'bmw_ihka' | 'esp32' | null = null;

  /** Automatisch erkanntes Fahrzeug-Plattform-Profil ('gen3_4' | 'gen5' | null). */
  detectedPlatform: 'gen3_4' | 'gen5' | null = null;

  /** Aktiv verwendete Kombi-/Headunit-Adresse (660 normal, 663 bei iX1/iX2 U11/U10). */
  kombiAddress = '660';

  /** Fähigkeits-Flags, die einmalig in der Static-Phase (SME/Kombi) ermittelt werden. */
  gen5Caps: Record<string, boolean | null> = {
    smeE5CE: null,
    smeE5C7: null,
    smeE5_4D: null,
    smeE5_61: null,
    smeE5_53: null,
    obcDe85: null,
    obcDe86: null,
    obcDe87: null,
    limDeF7: null,
    emaDeA6: null,
    ihkaD85C: null,
    kombi660: null,
    kombi663: null,
    d9_6B: null,
    dbE4: null,
  };

  private store: SignalStore;
  private bluetooth: BluetoothManager;
  private listeners = new Set<() => void>();

  // Pro-PID Backoff für optionale Register, die nicht jedes Steuergerät beantwortet
  private optionalPidFails = new Map<string, number>();
  private cycleCounter = 0;
  private interiorFrom678Ok = false;
  /** DEA6 (61A) hat bereits echte MotorTemp geliefert → D114 (KOMBI) darf nicht mehr überschreiben. */
  private motorTempFromDEA6Ok = false;
  private directAuxPowerOk = false;
  private directCompStateOk = false;
  private loggedOptionalSkips = new Set<string>();
  private layoutDirty = false;

  // Zwischenzustände für Klima, Umluft/AUC & Antrieb
  private hvacOffState: number | null = null; // 22 D9 2C: 1=Klima aus, 0=ein
  private hvacAucState: number | null = null; // 22 D9 30: 1=AUC aktiv, 0=aus
  private hvacRecircBtn: number | null = null; // 22 D9 31: 1=Umluft, 0=Frischluft
  private hvacRecircFlapPct: number | null = null; // 31 03 A1 22 Byte 0 (0..100 %)
  private motorMechKw: number | null = null; // 61A 22 DE A7 (RPM × Nm)

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  private setConnectState(state: ConnectState): void {
    const prev = this.connectState;
    this.connectState = state;
    this.notify();
    if (prev !== state) {
      const isErr =
        state === ConnectState.CommunicatingError ||
        state === ConnectState.CycleError;
      telemetryLogger.recordObdStateChange(ConnectState[state] ?? String(state), isErr);

      if (
        state === ConnectState.CommunicatingSuccessful ||
        state === ConnectState.CycleSuccessful
      ) {
        signalHistoryStore.notifyConnectionActive(true);
      } else if (state === ConnectState.NotConnected) {
        signalHistoryStore.notifyConnectionActive(false);
      }
    }
  }

  setTab(tabIndex: number): void {
    if (tabIndex >= 0 && tabIndex < TAB_KEYS.length) {
      this.currentTab = tabIndex;
    }
  }

  clearLog(): void {
    this.logText = '';
    this.notify();
  }

  /** Debug-Logging dauerhaft ein-/ausschalten (persistiert in App-Daten). */
  async setDebugLogging(enabled: boolean): Promise<void> {
    this.debugLogging = enabled;
    await this.persistDebugLogging();
    this.notify();
  }

  private async loadDebugLogging(): Promise<void> {
    try {
      const fs = await import('expo-file-system/legacy');
      if (!fs.documentDirectory) return;
      const path = fs.documentDirectory + 'bimmerlive-debug-logging.json';
      const info = await fs.getInfoAsync(path);
      if (info.exists) {
        const raw = await fs.readAsStringAsync(path);
        try {
          const parsed = JSON.parse(raw) as { enabled?: boolean };
          if (typeof parsed.enabled === 'boolean') {
            this.debugLogging = parsed.enabled;
          }
        } catch {
          // beschädigte Datei ignorieren
        }
      }
    } catch {
      // Persistenz ist optional – bei Fehler bleibt der Standardwert
    }
  }

  private async persistDebugLogging(): Promise<void> {
    try {
      const fs = await import('expo-file-system/legacy');
      if (!fs.documentDirectory) return;
      const path = fs.documentDirectory + 'bimmerlive-debug-logging.json';
      await fs.writeAsStringAsync(
        path,
        JSON.stringify({ enabled: this.debugLogging })
      );
    } catch {
      // Schreibfehler ignorieren
    }
  }

  /** Schnell-Update dauerhaft ein-/ausschalten (persistiert in App-Daten). */
  async setFastUpdateEnabled(enabled: boolean): Promise<void> {
    this.fastUpdateEnabled = enabled;
    await this.persistFastUpdate();
    this.notify();
  }

  private async loadFastUpdate(): Promise<void> {
    try {
      const fs = await import('expo-file-system/legacy');
      if (!fs.documentDirectory) return;
      const path = fs.documentDirectory + 'bimmerlive-fast-update.json';
      const info = await fs.getInfoAsync(path);
      if (info.exists) {
        const raw = await fs.readAsStringAsync(path);
        try {
          const parsed = JSON.parse(raw) as { enabled?: boolean };
          if (typeof parsed.enabled === 'boolean') {
            this.fastUpdateEnabled = parsed.enabled;
          }
        } catch {
          // beschädigte Datei ignorieren
        }
      }
    } catch {
      // Persistenz ist optional – bei Fehler bleibt der Standardwert
    }
  }

  private async persistFastUpdate(): Promise<void> {
    try {
      const fs = await import('expo-file-system/legacy');
      if (!fs.documentDirectory) return;
      const path = fs.documentDirectory + 'bimmerlive-fast-update.json';
      await fs.writeAsStringAsync(
        path,
        JSON.stringify({ enabled: this.fastUpdateEnabled })
      );
    } catch {
      // Schreibfehler ignorieren
    }
  }

  // ── Basis-Sequenzen (AT-Befehle / OBD-Requests) ───────────────────────
  private static initSequence: string[] = [
    'ATD',
    'ATE0',
    'ATH1',
    'ATAL',
    'ATPBE101',
    'ATSPB',
    'ATBI',
    'ATSH6F1',
    'ATAT0',
    'ATSTFF',
  ];

  private static staticSequence: string[] = [
    'ATCRA640',
    'ATCEA40',
    'ATFCSH6F1',
    'ATFCSD40300800',
    'ATFCSM1',
    '22 F1 90',
    'ATCRA607',
    'ATCEA07',
    'ATFCSH6F1',
    'ATFCSD07300800',
    'ATFCSM1',
    // SME-Fähigkeits-Probe (Gen 5): Diese DIDs liefern auf Gen-3/4-Fahrzeugen
    // einen schnellen UDS-Negativresponse (7F 22 31) und brechen den Init nicht ab.
    '22 63 35', // SOH (alle Plattformen)
    '22 E5 CE', // SOC / Zell-SOC (Gen 5 SME)
    '22 E5 C7', // Energie / nutzbare Kapazität (kWh, Gen 5 SME)
    '22 E5 4D', // HV-Packspannung (Gen 5 SME)
    '22 E5 61', // HV-Packstrom (Gen 5 SME)
    '22 E5 53', // Zellspannungen (Gen 5 SME)
    'ATCRA660',
    'ATCEA60',
    'ATFCSH6F1',
    'ATFCSD60300800',
    'ATFCSM1',
    '22 D1 07', // Kombi/Headunit Probe: 660 (KOMBI) oder bei iX1/iX2 → 663 (HU_MGU)
  ];

  // Dedupliziert am 05.12: früher liefen dieselben DIDs mehrfach pro Cycle
  // (Car: 22 D1 07 4×, Battery: DD 68/69 3×, Charger: DE84-87/DFBB/DF25 4×)
  // – das hat den Bus unnötig geflutet ("zu viele Requests → keine Daten").
  // Jetzt: jeder PID 1× (Car behält 22 D1 07 2× als Tempo-Frischhalte).
  // D113/D114 sind raus aus dem Base – sie kommen bei Bedarf dynamisch über
  // die sichtbaren Kacheln dazu (interiorTemp-Fallback, motorTemp-Kachel).
  private static baseCycleSequences: string[][] = [
    // 0 = Car
    [
      'ATCRA660', 'ATCEA60', 'ATFCSH6F1', 'ATFCSD60300800', 'ATFCSM1',
      '22 D1 07', '22 D1 12',
      'ATCRA607', 'ATCEA07', 'ATFCSH6F1', 'ATFCSD07300800', 'ATFCSM1',
      '22 DD C0', '22 DD BC', '22 DD 68', '22 DD 69',
      'ATCRA615', 'ATCEA15', 'ATFCSH6F1', 'ATFCSD15300800', 'ATFCSM1', '22 DE 84',
      'ATCRA660', 'ATCEA60', 'ATFCSH6F1', 'ATFCSD60300800', 'ATFCSM1', '22 D1 07',
    ],
    // 1 = Battery
    [
      'ATCRA660', 'ATCEA60', 'ATFCSH6F1', 'ATFCSD60300800', 'ATFCSM1',
      '22 D1 12', '22 42 0C', '22 D1 07',
      'ATCRA607', 'ATCEA07', 'ATFCSH6F1', 'ATFCSD07300800', 'ATFCSM1',
      '22 DD 68', '22 DD 69', '22 DD BC', '22 DD C0', '22 DF A0', '22 DD C4', '22 DD BF',
      'ATCRA615', 'ATCEA15', 'ATFCSH6F1', 'ATFCSD15300800', 'ATFCSM1', '22 DE 84',
    ],
    // 2 = Charger
    [
      'ATCRA615', 'ATCEA15', 'ATFCSH6F1', 'ATFCSD15300800', 'ATFCSM1',
      '22 DE 84', '22 DE 85', '22 DE 86', '22 DE 87', '22 DF BB', '22 DF 25',
      'ATCRA61A', 'ATCEA1A', 'ATFCSH6F1', 'ATFCSD1A301000', 'ATFCSM1', '22 DE 6E',
      'ATCRA660', 'ATCEA60', 'ATFCSH6F1', 'ATFCSD60300800', 'ATFCSM1',
      '22 42 0C', '22 D1 07', '22 D1 12',
      'ATCRA607', 'ATCEA07', 'ATFCSH6F1', 'ATFCSD07300800', 'ATFCSM1',
      '22 DD C0', '22 DD BC', '22 DD 68', '22 DD 69',
    ],
  ];

  // Gen-5-Basispersen (i4 / iX / iX3 / iX1 / i5): SME nutzt die neuen E5xx-DIDs,
  // Kombi/Headunit adressiert 660 (oder 663 bei iX1/iX2), Laden via DE85/86/87.
  // Platzhalter '660' / '60300800' werden zur Laufzeit durch kombiAddress ersetzt.
  // Gen5 analog dedupliziert (05.12): Blöcke zusammengelegt, jeder PID 1×.
  private static gen5BaseCycleSequences: string[][] = [
    // 0 = Car
    [
      'ATCRA660', 'ATCEA60', 'ATFCSH6F1', 'ATFCSD60300800', 'ATFCSM1',
      '22 D1 07', '22 D1 12',
      'ATCRA607', 'ATCEA07', 'ATFCSH6F1', 'ATFCSD07300800', 'ATFCSM1',
      '22 E5 CE', '22 E5 C7', '22 E5 4D', '22 E5 61', '22 E5 53', '22 DD C0',
      'ATCRA615', 'ATCEA15', 'ATFCSH6F1', 'ATFCSD15300800', 'ATFCSM1', '22 DE 84',
      'ATCRA660', 'ATCEA60', 'ATFCSH6F1', 'ATFCSD60300800', 'ATFCSM1', '22 D1 07',
    ],
    // 1 = Battery
    [
      'ATCRA660', 'ATCEA60', 'ATFCSH6F1', 'ATFCSD60300800', 'ATFCSM1',
      '22 D1 12', '22 42 0C', '22 D1 07',
      'ATCRA607', 'ATCEA07', 'ATFCSH6F1', 'ATFCSD07300800', 'ATFCSM1',
      '22 E5 4D', '22 E5 61', '22 E5 CE', '22 DD C0', '22 E5 53',
      'ATCRA615', 'ATCEA15', 'ATFCSH6F1', 'ATFCSD15300800', 'ATFCSM1', '22 DE 84',
    ],
    // 2 = Charger
    [
      'ATCRA615', 'ATCEA15', 'ATFCSH6F1', 'ATFCSD15300800', 'ATFCSM1',
      '22 DE 84', '22 DE 85', '22 DE 86', '22 DE 87',
      'ATCRA61A', 'ATCEA1A', 'ATFCSH6F1', 'ATFCSD1A301000', 'ATFCSM1', '22 DE A6',
      'ATCRA660', 'ATCEA60', 'ATFCSH6F1', 'ATFCSD60300800', 'ATFCSM1',
      '22 42 0C', '22 D1 07', '22 D1 12',
      'ATCRA607', 'ATCEA07', 'ATFCSH6F1', 'ATFCSD07300800', 'ATFCSM1',
      '22 DD C0', '22 E5 CE', '22 E5 4D', '22 E5 61',
      'ATCRA614', 'ATCEA14', 'ATFCSH6F1', 'ATFCSD14300800', 'ATFCSM1', '22 DE F7',
    ],
  ];

  private applyKombiAddr(seq: string[]): string[] {
    const k = this.kombiAddress.toUpperCase();
    const ea = k.length === 3 ? k.slice(1) : '60';
    return seq.map((cmd) => {
      if (cmd === 'ATCRA660') return `ATCRA${k}`;
      if (cmd === 'ATCEA60') return `ATCEA${ea}`;
      if (cmd === 'ATFCSD60300800') return `ATFCSD${ea}300800`;
      return cmd;
    });
  }

  private isGen5(): boolean {
    const setting = dashboardConfigStore.getSnapshot().vehicleProfile;
    if (setting === 'gen5') return true;
    if (setting === 'gen3_4') return false;
    return this.detectedPlatform === 'gen5';
  }

  private phase: Phase = 'init';
  private sequence: string[] = [];
  private sequenceIndex = 0;

  private obdAddress = '640';
  private obdSend = '';
  private receiveData: number[] = [];
  private parseError = 0;
  private cycleSuccessful = true;

  // interne Lade-Zwischenwerte
  private chargingStateAC = 16;
  private noOfPhases = 0;
  private charVolt1: OBDSignal | null = null;
  private charVolt2: OBDSignal | null = null;
  private charVolt3: OBDSignal | null = null;
  private charCur1: OBDSignal | null = null;
  private charCur2: OBDSignal | null = null;
  private charCur22: OBDSignal | null = null;
  private charCurPh1: OBDSignal | null = null;

  // DC-Schnellladen (CCS)
  private dcCharging = false;
  private chargerOutputW: number | null = null;
  private baselineAuxKw: number | null = null;

  // Zähler gültiger CAN-Antworten pro Zyklus (für Zero-Loop-Stabilität)
  private validResponsesThisCycle = 0;
  private kombiFailCount = 0;

  private static readonly messageTimeoutMs = 8000;
  private timeoutHandle: ReturnType<typeof setTimeout> | null = null;

  constructor(store: SignalStore, bluetooth: BluetoothManager) {
    this.store = store;
    this.bluetooth = bluetooth;
    signalHistoryStore.attachSignalStore(store);
    void this.loadDebugLogging();
    void this.loadFastUpdate();

    bluetooth.onConnectionChanged = (stateCode) => {
      this.handleConnectionChange(stateCode);
    };
    bluetooth.onDataReceived = (data) => {
      this.handleRawData(data);
    };

    let prevHvacMode = dashboardConfigStore.getSnapshot().hvacConfig.mode;
    dashboardConfigStore.subscribe(() => {
      const nextHvacMode = dashboardConfigStore.getSnapshot().hvacConfig.mode;
      if (nextHvacMode !== prevHvacMode) {
        prevHvacMode = nextHvacMode;
        this.resetHvacProbeState();
      }
      this.layoutDirty = true;
    });

    signalHistoryStore.onActiveChartSignalsChanged = () => {
      this.layoutDirty = true;
    };

    telemetryLogger.bindContext(() => {
      const sohSig = this.store.getSignal('soh');
      const hvacCfg = dashboardConfigStore.getSnapshot().hvacConfig;
      return {
        connectState: this.connectState,
        rawLogTail: this.logText,
        signals: this.store.getAvailableSignalMap(),
        vin: this.store.vin,
        soh: sohSig.status === 1 ? sohSig.value : null,
        adapterInfo: {
          peripheralName: this.bluetooth.connectedRawName ?? this.bluetooth.connectedPeripheralName ?? null,
          peripheralId: this.bluetooth.connectedPeripheralId ?? null,
          adapterMode: BluetoothConstants.adapterMode,
          detectedProfile: this.bluetooth.detectedProfileLabel ?? null,
          hvacMode: hvacCfg.mode,
          detectedHvacSource: this.detectedHvacSource,
          vehicleProfile: dashboardConfigStore.getSnapshot().vehicleProfile,
          detectedPlatform: this.detectedPlatform,
          kombiAddress: this.kombiAddress,
          gen5Caps: { ...this.gen5Caps },
        },
      };
    });
  }

  private resetHvacProbeState(): void {
    this.detectedHvacSource = null;
    this.optionalPidFails.clear();
    this.loggedOptionalSkips.clear();
    this.directAuxPowerOk = false;
    this.directCompStateOk = false;
    this.hvacOffState = null;
    this.hvacAucState = null;
    this.hvacRecircBtn = null;
    this.hvacRecircFlapPct = null;
    this.motorMechKw = null;
    this.baselineAuxKw = null;
    this.dcCharging = false;
    this.chargerOutputW = null;
    this.kombiFailCount = 0;
    this.notify();
  }

  private shouldPollOptional(addr: string, pid: string): boolean {
    const key = `${addr.toUpperCase()}:${pid.toUpperCase()}`;
    const fails = this.optionalPidFails.get(key) ?? 0;
    return fails < 3 || this.cycleCounter % 10 === 0;
  }

  private recordOptionalResult(addr: string, pid: string, ok: boolean): void {
    const key = `${addr.toUpperCase()}:${pid.toUpperCase()}`;
    if (ok) {
      this.optionalPidFails.set(key, 0);
    } else {
      this.optionalPidFails.set(key, (this.optionalPidFails.get(key) ?? 0) + 1);
    }
  }

  private getOptionalFails(addr: string, pid: string): number {
    return this.optionalPidFails.get(`${addr.toUpperCase()}:${pid.toUpperCase()}`) ?? 0;
  }

  // MARK: - Startup-Fähigkeits-Probe (Gen 5 ECU/DID-Erkennung)

  private recordCapabilityProbe(
    address: string,
    cmd: string,
    parseError: number,
    line: string
  ): void {
    const addr = address.toUpperCase();
    const pid = cmd.trim().toUpperCase();
    const ok = parseError === 0;
    const setCap = (key: string, value: boolean) => {
      this.gen5Caps[key] = this.gen5Caps[key] === null ? value : this.gen5Caps[key] || value;
    };
    switch (`${addr}:${pid}`) {
      case '607:22 E5 CE':
        setCap('smeE5CE', ok);
        break;
      case '607:22 E5 C7':
        setCap('smeE5C7', ok);
        break;
      case '607:22 E5 4D':
        setCap('smeE5_4D', ok);
        break;
      case '607:22 E5 61':
        setCap('smeE5_61', ok);
        break;
      case '607:22 E5 53':
        setCap('smeE5_53', ok);
        break;
      default:
        break;
    }
    // Kombi/Headunit: 660 (KOMBI) bzw. 663 (HU_MGU bei iX1/iX2)
    if (addr === '660' && pid === '22 D1 07') {
      this.gen5Caps.kombi660 = ok;
    }
    if (addr === '663' && pid === '22 D1 07') {
      this.gen5Caps.kombi663 = ok;
    }
    // Bei negativem UDS-Response auf der Standard-Kombi (660) → sofort auf 663 wechseln
    if (
      addr === '660' &&
      !ok &&
      line.trim().toUpperCase().startsWith('660 F1 7F') &&
      this.kombiAddress === '660'
    ) {
      this.switchKombiTo('663');
    }
  }

  private switchKombiTo(addr: string): void {
    if (this.kombiAddress === addr) return;
    this.kombiAddress = addr;
    this.kombiFailCount = 0;
    this.layoutDirty = true;
    this.addLog(`Kombi-Adresse gewechselt → ${addr}`);
    this.notify();
  }

  private finalizePlatformDetection(): void {
    const anySmeE5 =
      this.gen5Caps.smeE5CE ||
      this.gen5Caps.smeE5C7 ||
      this.gen5Caps.smeE5_4D ||
      this.gen5Caps.smeE5_61 ||
      this.gen5Caps.smeE5_53;
    // Nur auf 'gen5' erkennen, wenn explizit eine SME-E5-DID geantwortet hat.
    const detected: 'gen3_4' | 'gen5' = anySmeE5 ? 'gen5' : 'gen3_4';
    if (this.detectedPlatform !== detected) {
      this.detectedPlatform = detected;
      this.addLog(
        `Plattform erkannt: ${detected === 'gen5' ? 'Gen 5 (i4/iX/iX3/iX1/i5)' : 'Gen 3/4 (i3 / MINI SE)'}`
      );
      this.notify();
    }
    // Kombi-Adresse finalisieren: 660 falls vorhanden, sonst 663
    if (this.gen5Caps.kombi660 === true && this.kombiAddress !== '660') {
      this.switchKombiTo('660');
    } else if (
      this.gen5Caps.kombi660 === false &&
      this.gen5Caps.kombi663 === true &&
      this.kombiAddress !== '663'
    ) {
      this.switchKombiTo('663');
    }
  }

  // MARK: - Dynamischer Zyklus-Generator (Cross-Tab + Klima + Verbraucher)

  private addRequiredRequestsForCard(
    cardId: string,
    hvac: HvacConfig,
    needed: Map<string, Set<string>>
  ): void {
    const add = (addr: string, pid: string) => {
      const cleanAddr = addr.trim().toUpperCase();
      const cleanPid = pid.trim().toUpperCase();
      let set = needed.get(cleanAddr);
      if (!set) {
        set = new Set<string>();
        needed.set(cleanAddr, set);
      }
      set.add(cleanPid);
    };

    const addOptional = (addr: string, pid: string) => {
      if (this.shouldPollOptional(addr, pid)) {
        add(addr, pid);
      }
    };

    const kaddr = this.kombiAddress; // 660 normal, 663 bei iX1/iX2
    const gen5 = this.isGen5();

    const wantsIhka =
      hvac.mode === 'bmw_ihka' ||
      hvac.mode === 'custom' ||
      (hvac.mode === 'auto' && this.detectedHvacSource !== 'esp32');
    const wantsEsp =
      hvac.mode === 'esp32' ||
      (hvac.mode === 'auto' && this.detectedHvacSource !== 'bmw_ihka');

    // Temporäre Diagnose-Probe-Kacheln: nur alle 10 Zyklen (Probe-Lane),
    // damit die Haupt-Cycle (Dashboard-Daten) nicht durch die Probe-Requests
    // verlangsamt wird. PROBE_BATCH DIDs pro Probe-Lane, Rotation über alle.
    if (cardId.startsWith('probe_')) {
      if (this.cycleCounter % PROBE_EVERY !== 0) {
        return;
      }
      const idx = PROBE_TILES.findIndex((p) => p.id === cardId);
      if (idx >= 0) {
        // WICHTIG: Probe-Runde zählen, nicht cycleCounter direkt —
        // bei PROBE_EVERY=3 ist cycleCounter*PROBE_BATCH % n immer 0
        // (0,3,6,… × 8 % 12), sonst läuft NUR der erste Batch (Session 23A0).
        const probeRound = Math.floor(this.cycleCounter / PROBE_EVERY);
        const batchStart =
          (probeRound * PROBE_BATCH) % PROBE_TILES.length;
        // Wrap: Batch darf über das Ende hinauslaufen (z. B. Start 8 bei n=12)
        const inBatch =
          batchStart + PROBE_BATCH >= PROBE_TILES.length
            ? idx >= batchStart || idx < (batchStart + PROBE_BATCH) % PROBE_TILES.length
            : idx >= batchStart && idx < batchStart + PROBE_BATCH;
        if (inBatch) {
          const probe = PROBE_TILES[idx];
          add(probe.address, probe.request);
        }
      }
      return;
    }

    switch (cardId) {
      case 'speed':
        add(kaddr, '22 D1 07');
        break;
      case 'auTemp':
        add(kaddr, '22 D1 12');
        break;
      case 'interiorTemp':
        // IHKA 678 / 22 D8 5C = Kabinentemperatur (signed int8, direkt °C) – autoritativ
        // laut OBDb BMW-i3-Signalset (I3_CABIN_T). Unabhängig von der Plattform-Erkennung pollen,
        // da auch gen3_4-Fahrzeuge (i3) diese DID beantworten.
        addOptional('678', '22 D8 5C');
        // KOMBI 660 / 22 D1 13 ist KEINE Temperatur, sondern die KOMBI-Uhr
        // (+Datum) – an 5 Sessions am 05.12.2026 bewiesen (0D 36 03 05 0C 07 EA
        // = 13:54:03, 05.12.2026). Fallback komplett raus, D85C ist alleinig.
        break;
      case 'motorTemp':
        // OBDb BMW-i3 (PR #282): 61A DEA6 = I3_EM_T_1/T2 (Drive motor temp).
        // Ab 100013 für ALLE Plattformen. D114 (KOMBI) KOMPLETT RAUS (06.12):
        // Status-Enum-Byte (raw 0x01), Formel byte/2−40 → −39.5 °C – auch nur
        // einmal vor dem ersten DEA6 erzeugt den Spike. DEA6 allein ist stabil.
        addOptional('61A', '22 DE A6');
        break;
      case 'motorTemp2':
        // Gleiche DEA6-DID wie motorTemp (needed-Set dedupelt) – nur Slot2.
        addOptional('61A', '22 DE A6');
        break;
      case 'motorTempEME':
        // OBDb 61A DE8C: Inverter-Phasen/Gate/DC-DC/OBC/EME-Board-Temps.
        addOptional('61A', '22 DE 8C');
        break;
      case 'rangeElectric':
        add(kaddr, '22 42 0C');
        // Fallbacks: D1 29 (BC-Reichweite) und D1 11 (verbleibende Reichweite)
        addOptional(kaddr, '22 D1 29');
        addOptional(kaddr, '22 D1 11');
        break;
      case 'odometer':
        addOptional(kaddr, '22 D1 0D');
        break;
      case 'soc':
      case 'socHvMax':
      case 'socHvMin':
        add('607', gen5 ? '22 E5 CE' : '22 DD BC');
        break;
      case 'socHv':
        if (!gen5) {
          add('607', '22 DD C4');
        }
        break;
      case 'soh':
        if (this.store.getSignal('soh').status === 0) {
          add('607', '22 63 35');
        }
        break;
      case 'batteryVoltage':
        add('607', gen5 ? '22 E5 4D' : '22 DD 68');
        break;
      case 'volt12':
        // OBDb I3_OBC_KL30_V — OBC-12V-Versorgung (KL30) im DE86-Payload.
        add('615', '22 DE 86');
        break;
      case 'batteryCurrent':
        add('607', gen5 ? '22 E5 61' : '22 DD 69');
        break;
      case 'batteryPower':
        if (gen5) {
          add('607', '22 E5 4D');
          add('607', '22 E5 61');
        } else {
          add('607', '22 DD 68');
          add('607', '22 DD 69');
        }
        break;
      case 'auxPower': {
        // 1. Primär: BMW KOMBI 660 / 22 D1 11 Bytes 10..11 (I3_AUX_PWR in kW)
        addOptional(kaddr, '22 D1 11');
        // 2. Falls 22 D1 11 keine Aux-Leistung liefert: ESP32 22 D1 19 + Differenz aus HV & EME
        if (!this.directAuxPowerOk) {
          addOptional(kaddr, '22 D1 19');
          add('607', gen5 ? '22 E5 4D' : '22 DD 68');
          add('607', gen5 ? '22 E5 61' : '22 DD 69');
          addOptional('61A', '22 DE A7');
        }
        break;
      }
      case 'drivePower': {
        add('607', gen5 ? '22 E5 4D' : '22 DD 68');
        add('607', gen5 ? '22 E5 61' : '22 DD 69');
        addOptional(kaddr, '22 D1 11');
        if (!this.directAuxPowerOk) {
          addOptional('61A', '22 DE A7');
        }
        break;
      }
      case 'batteryCapacity':
      case 'cellVoltageAvg':
        if (gen5) {
          add('607', '22 E5 C7');
          add('607', '22 E5 53');
        } else {
          add('607', '22 DF A0');
        }
        break;
      case 'batteryTempMin':
      case 'batteryTempMax':
      case 'batteryTempAvg':
        add('607', '22 DD C0');
        break;
      case 'cellVoltageMin':
      case 'cellVoltageMax':
        add('607', gen5 ? '22 E5 53' : '22 DD BF');
        break;
      case 'chargingState':
        add('615', '22 DE 84');
        break;
      case 'chargerVoltage1':
        add('615', '22 DE 86');
        break;
      case 'chargerCurrent1':
        if (gen5) {
          add('615', '22 DE 84');
          add('615', '22 DE 85');
          add('615', '22 DE 86');
          add('615', '22 DE 87');
        } else {
          // DE85 (Leistung W) antwortet auf i3 — direkter kW-Wert
          add('615', '22 DE 84');
          add('615', '22 DE 85');
          add('615', '22 DF 25');
          add('615', '22 DE 86');
          add('615', '22 DE 87');
          add('615', '22 DF BB');
        }
        break;
      case 'chargerPower':
        if (gen5) {
          add('615', '22 DE 84');
          add('615', '22 DE 85');
          add('615', '22 DE 86');
          add('615', '22 DE 87');
        } else {
          add('615', '22 DE 84');
          add('615', '22 DE 85');
          add('615', '22 DF 25');
          add('615', '22 DE 86');
          add('615', '22 DE 87');
          add('615', '22 DF BB');
        }
        break;
      case 'chargerFinishTime':
        if (!gen5) {
          add('61A', '22 DE 6E');
        }
        break;
      case 'acPressure': {
        if (hvac.mode === 'custom') {
          addOptional(hvac.pressureAddress, hvac.pressurePid);
        } else {
          if (wantsEsp) addOptional(kaddr, '22 D1 15');
          if (wantsIhka) addOptional('678', '22 D8 D9');
        }
        break;
      }
      case 'evapTemp': {
        if (hvac.mode === 'custom') {
          addOptional(hvac.evapAddress, hvac.evapPid);
        } else {
          if (wantsEsp) addOptional(kaddr, '22 D1 16');
          if (wantsIhka) addOptional('678', '22 D8 D7');
        }
        break;
      }
      case 'acCompressor': {
        if (wantsEsp) {
          addOptional(kaddr, '22 D1 18');
        }
        if (wantsIhka) {
          addOptional('678', '22 D8 C5');
          addOptional('678', '22 D9 2C');
          // Fallback auf BDC 640 / 22 D9 06 bzw. IHKA 22 D8 DB, falls D8C5 nicht unterstützt wird
          if (this.getOptionalFails('678', '22 D8 C5') >= 3) {
            addOptional('640', '22 D9 06');
            addOptional('678', '22 D8 DB');
          }
        }
        break;
      }
      case 'airRecirc': {
        if (wantsEsp) {
          addOptional(kaddr, '22 D1 17');
        }
        if (wantsIhka) {
          addOptional('678', '22 D9 30');
          addOptional('678', '22 D9 31');
          // Bei aktivem AUC (D930=1) zusätzlich LIN-Umluftklappe abfragen, um echte Klappenstellung zu zeigen
          if (this.hvacAucState === 1) {
            addOptional('678', '31 03 A1 22');
          }
          // Fallback für neuere G-Reihen-IHKA falls D930/D931 nicht antworten
          if (
            this.getOptionalFails('678', '22 D9 30') >= 3 &&
            this.getOptionalFails('678', '22 D9 31') >= 3
          ) {
            addOptional('678', '22 D8 DB');
          }
        }
        break;
      }
      default:
        break;
    }
  }

  buildCycleForTab(tabIndex: number): string[] {
    const safeIdx =
      tabIndex >= 0 && tabIndex < OBDEngine.baseCycleSequences.length ? tabIndex : 0;
    const tabKey = TAB_KEYS[safeIdx];
    const baseRaw = this.isGen5()
      ? OBDEngine.gen5BaseCycleSequences[safeIdx]
      : OBDEngine.baseCycleSequences[safeIdx];
    const base = this.isGen5() ? this.applyKombiAddr(baseRaw) : [...baseRaw];
    const snap = dashboardConfigStore.getSnapshot();
    const visibleCards = dashboardConfigStore.getCardsForTab(tabKey);

    const existingByAddr = new Map<string, Set<string>>();
    const lastCmdIdxByAddr = new Map<string, number>();
    let curAddr = '';

    for (let i = 0; i < base.length; i++) {
      const cmd = base[i];
      if (cmd.startsWith('ATCRA')) {
        curAddr = cmd.slice(5).toUpperCase();
        if (!existingByAddr.has(curAddr)) {
          existingByAddr.set(curAddr, new Set<string>());
        }
      } else if (!cmd.startsWith('AT') && curAddr) {
        existingByAddr.get(curAddr)!.add(cmd.toUpperCase());
        lastCmdIdxByAddr.set(curAddr, i);
      } else if (cmd === 'ATFCSM1' && curAddr && !lastCmdIdxByAddr.has(curAddr)) {
        lastCmdIdxByAddr.set(curAddr, i);
      }
    }

    const neededByAddr = new Map<string, Set<string>>();
    for (const card of visibleCards) {
      this.addRequiredRequestsForCard(card.id, snap.hvacConfig, neededByAddr);
    }
    for (const chartSigId of signalHistoryStore.getActiveChartSignals()) {
      this.addRequiredRequestsForCard(chartSigId, snap.hvacConfig, neededByAddr);
    }

    const inlineInsertions = new Map<number, string[]>();
    const appendedBlocks: string[] = [];

    for (const [addr, pids] of neededByAddr.entries()) {
      const already = existingByAddr.get(addr);
      const missing: string[] = [];
      for (const pid of pids) {
        if (!already || !already.has(pid)) {
          missing.push(pid);
        }
      }
      if (missing.length === 0) continue;

      const insertAfter = lastCmdIdxByAddr.get(addr);
      if (insertAfter !== undefined) {
        const prev = inlineInsertions.get(insertAfter) ?? [];
        prev.push(...missing);
        inlineInsertions.set(insertAfter, prev);
      } else {
        appendedBlocks.push(...ecuSwitchCommands(addr), ...missing);
      }
    }

    if (inlineInsertions.size === 0 && appendedBlocks.length === 0) {
      return this.fastUpdateEnabled
        ? this.appendFastUpdateBlocks(base)
        : base;
    }

    const merged: string[] = [];
    for (let i = 0; i < base.length; i++) {
      merged.push(base[i]);
      const extra = inlineInsertions.get(i);
      if (extra) {
        merged.push(...extra);
      }
    }
    merged.push(...appendedBlocks);
    return this.fastUpdateEnabled
      ? this.appendFastUpdateBlocks(merged)
      : merged;
  }

  /**
   * Schnell-Update (Test-Feature): Prioritäts-Signale mehrfach pro Zyklus
   * abfragen, um ihre Aktualisierungsrate zu erhöhen. Jeder Zusatz-Block
   * enthält die vollständige ECU-Adressierung (ATCRA/ATCEA/FCS).
   */
  private appendFastUpdateBlocks(cycle: string[]): string[] {
    const kaddr = this.kombiAddress;
    const gen5 = this.isGen5();

    const speedBlock = [...ecuSwitchCommands(kaddr), '22 D1 07'];
    const socBlock = [
      ...ecuSwitchCommands('607'),
      gen5 ? '22 E5 CE' : '22 DD BC',
    ];

    // Geschwindigkeit (Kombi) 2× zusätzlich, SOC (607) 1× zusätzlich
    return [...cycle, ...speedBlock, ...speedBlock, ...socBlock];
  }

  /** Optionale Telemetrie-PIDs dürfen bei NO DATA / 7F xx xx niemals den Hauptzyklus abbrechen. */
  private isOptionalRequest(address: string, cmd: string): boolean {
    const cleanAddr = address.toUpperCase();
    const cleanCmd = cmd.toUpperCase();
    if (cleanAddr === '678') return true;
    if (cleanAddr === '640' && cleanCmd === '22 D9 06') return true;
    if (cleanAddr === '61A' && (cleanCmd === '22 DE A7' || cleanCmd === '22 DE A6')) return true;
    if (cleanAddr === '614' && cleanCmd === '22 DE F7') return true;
    if (
      cleanAddr === '607' &&
      (cleanCmd === '22 E5 CE' ||
        cleanCmd === '22 E5 C7' ||
        cleanCmd === '22 E5 4D' ||
        cleanCmd === '22 E5 61' ||
        cleanCmd === '22 E5 53')
    ) {
      return true;
    }
    if (
      cleanAddr === '615' &&
      (cleanCmd === '22 DE 85' ||
        cleanCmd === '22 DE 86' ||
        cleanCmd === '22 DE 87')
    ) {
      return true;
    }
    if (cleanAddr === '678' && cleanCmd === '22 D8 5C') return true;
    if (
      (cleanAddr === '660' || cleanAddr === '663') &&
      (cleanCmd === '22 D1 0D' ||
        cleanCmd === '22 D1 11' ||
        cleanCmd === '22 D1 13' ||
        cleanCmd === '22 D1 14' ||
        cleanCmd === '22 D1 15' ||
        cleanCmd === '22 D1 16' ||
        cleanCmd === '22 D1 17' ||
        cleanCmd === '22 D1 18' ||
        cleanCmd === '22 D1 19' ||
        cleanCmd === '22 D1 29' ||
        cleanCmd === '22 D1 2A')
    ) {
      return true;
    }
    // Alle Discovery-Proben (Build 100013, OBDb-Satz) dürfen nie den Cycle brechen.
    if (
      cleanAddr === '61A' &&
      (cleanCmd === '22 DE 8C' ||
        cleanCmd === '22 DE 8A' ||
        cleanCmd === '22 DE 00')
    ) {
      return true;
    }
    if (
      cleanAddr === '629' &&
      (cleanCmd === '22 DC 98' || cleanCmd === '22 DC 99')
    ) {
      return true;
    }
    if (cleanAddr === '612' && cleanCmd === '22 DE 9C') return true;
    if (cleanAddr === '614' && cleanCmd === '22 DE F5') return true;
    if (
      cleanAddr === '640' &&
      (cleanCmd === '22 D9 06' ||
        cleanCmd === '22 D1 30' ||
        cleanCmd === '22 D9 00' ||
        cleanCmd === '22 D9 01' ||
        cleanCmd === '22 D9 02' ||
        cleanCmd === '22 D9 03' ||
        cleanCmd === '22 D9 04' ||
        cleanCmd === '22 D9 12' ||
        cleanCmd === '22 D9 13' ||
        cleanCmd === '22 D9 14')
    ) {
      return true;
    }
    if (cleanAddr === '663' && cleanCmd === '22 D0 31') return true;
    if (cleanAddr === '630' && cleanCmd === '22 DB 99') return true;
    if (cleanAddr === '607' && cleanCmd === '22 DF 71') return true;
    // 678 ist ohnehin vollständig optional (oben), deckt D96B/D8C6/D8C7/D8DB/D92B/D932 ab.
    const hvac = dashboardConfigStore.getSnapshot().hvacConfig;
    if (
      hvac.mode === 'custom' &&
      ((cleanAddr === hvac.pressureAddress.toUpperCase() &&
        cleanCmd === hvac.pressurePid.toUpperCase()) ||
        (cleanAddr === hvac.evapAddress.toUpperCase() &&
          cleanCmd === hvac.evapPid.toUpperCase()))
    ) {
      return true;
    }
    return false;
  }

  // MARK: - Öffentliche Steuerung

  connect(peripheralId: string): void {
    this.setConnectState(ConnectState.Connecting);
    void this.bluetooth.connect(peripheralId);
  }

  beginInitSequence(): void {
    this.receiveBuffer = [];
    this.usesPromptDelimiter = null;
    this.interiorFrom678Ok = false;
    this.motorTempFromDEA6Ok = false;
    this.resetHvacProbeState();
    this.cycleCounter = 0;
    this.phase = 'init';
    this.sequence = OBDEngine.initSequence;
    this.sequenceIndex = 0;
    this.addLog('INIT SEQUENCE STARTED');
    this.sendNext();
  }

  async stop(): Promise<void> {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
    this.receiveBuffer = [];
    this.phase = 'init';
    this.sequence = [];
    this.sequenceIndex = 0;
    this.setConnectState(ConnectState.NotConnected);
    await this.bluetooth.disconnect();
  }

  // MARK: - Verbindung

  private handleConnectionChange(stateCode: number): void {
    if (stateCode === 0) {
      if (this.timeoutHandle) {
        clearTimeout(this.timeoutHandle);
        this.timeoutHandle = null;
      }
      this.setConnectState(ConnectState.NotConnected);
      this.addLog('Not connected');
    } else if (stateCode === 1) {
      this.setConnectState(ConnectState.Connected);
      this.addLog(`Connected to: ${this.bluetooth.connectedPeripheralName ?? 'device'}`);
      this.beginInitSequence();
    }
  }

  // MARK: - Empfang

  private receiveBuffer: number[] = [];
  private usesPromptDelimiter: boolean | null = null;

  private handleRawData(data: Uint8Array): void {
    for (let i = 0; i < data.length; i++) {
      const b = data[i];
      if (b === 0x3e) {
        this.usesPromptDelimiter = true;
      }
      this.receiveBuffer.push(b);
    }

    if (this.usesPromptDelimiter !== false && this.receiveBuffer.includes(0x3e)) {
      let promptIndex = this.receiveBuffer.indexOf(0x3e);
      while (promptIndex !== -1) {
        const frameBytes = this.receiveBuffer.slice(0, promptIndex);
        this.receiveBuffer.splice(0, promptIndex + 1);
        const message = decodeAscii(frameBytes).trim();
        if (message.length > 0) {
          this.handleLine(message);
        }
        promptIndex = this.receiveBuffer.indexOf(0x3e);
      }
      return;
    }

    if (this.usesPromptDelimiter === null && this.phase === 'init') {
      const nlIdx = this.receiveBuffer.indexOf(0x0a);
      if (nlIdx !== -1) {
        const preview = decodeAscii(this.receiveBuffer).trim();
        if (preview === 'OK' || preview.startsWith('ELM') || preview.endsWith('OK')) {
          this.usesPromptDelimiter = false;
        }
      }
    }

    if (this.usesPromptDelimiter === false) {
      let newlineIndex = this.receiveBuffer.indexOf(0x0a);
      while (newlineIndex !== -1) {
        const lineBytes = this.receiveBuffer.slice(0, newlineIndex);
        this.receiveBuffer.splice(0, newlineIndex + 1);
        const line = decodeAscii(lineBytes).trim().replace(/\r/g, '');
        if (line.length > 0) {
          this.handleLine(line);
        }
        newlineIndex = this.receiveBuffer.indexOf(0x0a);
      }
    }
  }

  // MARK: - Statemachine

  private handleLine(line: string): void {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }

    if (this.debugLogging) {
      this.addLog('RX ' + line);
    }

    if (this.phase === 'init') {
      if (!line.includes('OK')) {
        this.addLog(line);
      }
      if (this.sequenceIndex < this.sequence.length) {
        this.send(this.sequence[this.sequenceIndex++]);
      } else {
        this.addLog('INIT SEQUENCE EXECUTED');
        this.phase = 'static';
        this.sequence = OBDEngine.staticSequence;
        this.sequenceIndex = 0;
        if (this.sequenceIndex < this.sequence.length) {
          this.send(this.sequence[this.sequenceIndex++]);
        }
      }
    } else {
      this.handleDataLine(line);
    }
  }

  private handleDataLine(line: string): void {
    const phase = this.phase;
    if (this.obdSend.startsWith('AT')) {
      if (!line.includes('OK')) {
        this.addLog(line);
      }
      if (this.obdSend.startsWith('ATCRA')) {
        this.obdAddress = this.obdSend.slice(5).toUpperCase();
      }
    } else {
      this.parseError = this.parseFrame(line);
      const optionalReq = this.isOptionalRequest(this.obdAddress, this.obdSend);
      telemetryLogger.recordEcuExchange(
        this.obdAddress,
        this.obdSend,
        line,
        this.parseError,
        optionalReq
      );

      // Static-Phase: Fähigkeits-Probe aufzeichnen (Erfolg ODER UDS-Negativ)
      if (phase === 'static') {
        this.recordCapabilityProbe(this.obdAddress, this.obdSend, this.parseError, line);
      }

      const isHardBusError =
        line.includes('UNABLE TO CONNECT') ||
        line.includes('CAN ERROR') ||
        line.includes('BUS INIT') ||
        line.includes('STOPPED');
      // parseFrame() liefert bei 7F-Frames den NRC als POSITIVE Zahl (z.B. 0x31 → 49).
      // Der alte startsWith("… F1 7F") traf nie, weil das Frame "678 F1 03 7F …" heißt
      // (Längenbyte dazwischen) → optionalPidFails lief nie → tote DIDs wurden immer gepollt.
      const isUdsNegative = this.parseError > 0;
      const isSingleNoData = line.includes('NO DATA') || line.includes('ERROR') || line.includes('ALERT');

      if (this.parseError === 0) {
        // Gültige CAN-Antwort: Zyklus-Stabilität zählen
        if (phase === 'cycle') this.validResponsesThisCycle += 1;
        if (optionalReq) {
          this.recordOptionalResult(this.obdAddress, this.obdSend, true);
        }
        this.cmdParse();
      } else if (isHardBusError) {
        // Echter Bus-/Adapter-Fehler: Zyklus als fehlgeschlagen markieren.
        this.cycleSuccessful = false;
        if (phase === 'cycle' && this.validResponsesThisCycle === 0) {
          this.restartInit();
          return;
        }
        this.cmdParse();
      } else if (isUdsNegative) {
        // UDS-Negativresponse (z. B. 7F 22 31): PID wird auf diesem Steuergerät
        // nicht unterstützt – KEINE Kommunikationsstörung, Zyklus läuft weiter.
        if (optionalReq) {
          this.recordOptionalResult(this.obdAddress, this.obdSend, false);
          const skipKey = `${this.obdAddress}:${this.obdSend}`;
          if (!this.loggedOptionalSkips.has(skipKey)) {
            this.loggedOptionalSkips.add(skipKey);
            telemetryLogger.recordUnsupportedPid(this.obdAddress, this.obdSend, line);
          }
        }
        this.cmdParse();
      } else if (isSingleNoData) {
        // Einzelnes NO DATA / ERROR für ein schlafendes oder nicht vorhandenes
        // Steuergerät: solange CAN sonst kommuniziert, ist das kein Fehler.
        if (optionalReq) {
          this.recordOptionalResult(this.obdAddress, this.obdSend, false);
        }
        this.cmdParse();
      } else {
        // Andere Parse-Fehler (ungültige Frame-Struktur o. ä.) – nicht als
        // Bus-Ausfall werten, sofern wir sonst Antworten bekommen.
        this.cmdParse();
      }
    }

    if (this.sequenceIndex < this.sequence.length) {
      if (phase === 'cycle') {
        this.syncCycleToTab();
      }
      if (this.bluetooth.state === 'connected') {
        this.send(this.sequence[this.sequenceIndex++]);
      }
    } else {
      if (phase === 'static') {
        this.finalizePlatformDetection();
        this.setConnectState(ConnectState.CommunicatingSuccessful);
        this.startCycle();
      } else {
        if (phase === 'cycle' && this.validResponsesThisCycle === 0) {
          // Keine einzige gültige CAN-Antwort im ganzen Zyklus → Bus tot / Adapter weg
          this.setConnectState(ConnectState.CycleError);
          this.restartInit();
        } else if (this.cycleSuccessful) {
          this.cycleCounter += 1;
          this.setConnectState(ConnectState.CycleSuccessful);
          signalHistoryStore.captureSnapshotNow();
          this.activeCycleTab = this.getSafeCycleTab();
          this.layoutDirty = false;
          this.sequence = this.buildCycleForTab(this.activeCycleTab);
          this.sequenceIndex = 0;
          if (this.sequenceIndex < this.sequence.length && this.bluetooth.state === 'connected') {
            this.send(this.sequence[this.sequenceIndex++]);
          }
        } else {
          this.setConnectState(ConnectState.CycleError);
          this.restartInit();
        }
      }
    }
  }

  private activeCycleTab = 0;

  private getSafeCycleTab(): number {
    return this.currentTab >= 0 && this.currentTab < TAB_KEYS.length ? this.currentTab : 0;
  }

  private startCycle(): void {
    this.activeCycleTab = this.getSafeCycleTab();
    this.layoutDirty = false;
    this.sequence = this.buildCycleForTab(this.activeCycleTab);
    this.sequenceIndex = 0;
    this.cycleSuccessful = true;
    this.validResponsesThisCycle = 0;
    this.phase = 'cycle';
    if (this.sequenceIndex < this.sequence.length) {
      this.send(this.sequence[this.sequenceIndex++]);
    }
  }

  private syncCycleToTab(): void {
    const targetTab = this.getSafeCycleTab();
    if (this.activeCycleTab !== targetTab || this.layoutDirty) {
      this.activeCycleTab = targetTab;
      this.layoutDirty = false;
      this.sequence = this.buildCycleForTab(this.activeCycleTab);
      this.sequenceIndex = 0;
      this.cycleSuccessful = true;
      this.validResponsesThisCycle = 0;
    }
  }

  private restartInit(): void {
    if (this.bluetooth.state !== 'connected') return;
    this.addLog('INIT SEQUENCE RESTARTED');
    this.phase = 'init';
    this.sequence = OBDEngine.initSequence;
    this.sequenceIndex = 0;
    if (this.sequenceIndex < this.sequence.length) {
      this.send(this.sequence[this.sequenceIndex++]);
    }
  }

  // MARK: - Senden

  private send(command: string): void {
    this.obdSend = command;
    if (this.debugLogging) {
      this.addLog('TX ' + command);
    }
    void this.bluetooth.send(command);
    this.scheduleTimeout();
  }

  private sendNext(): void {
    if (this.sequenceIndex < this.sequence.length) {
      this.send(this.sequence[this.sequenceIndex++]);
    }
  }

  private scheduleTimeout(): void {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
    }
    this.timeoutHandle = setTimeout(() => {
      this.timeoutHandle = null;
      this.addLog('Timeout');
      this.restartInit();
    }, OBDEngine.messageTimeoutMs);
  }

  // MARK: - Frame-Parsing (ISO-TP Single-Frame & Multi-Frame, Service 0x22 & 0x31)

  parseFrame(response: string): number {
    const sendParts = this.obdSend.trim().toUpperCase().split(/\s+/);
    const respParts = response
      .toUpperCase()
      .replace(/>/g, '')
      .split(/\s+/)
      .filter((p) => p.length > 0);
    this.receiveData = [];

    const hdrBytes = sendParts.length;
    if (hdrBytes < 3) return -1;
    if (respParts.length < 3 + hdrBytes) return -2;

    let iter = 2;
    const expectedAddr = this.obdAddress.toUpperCase();

    if (respParts[0] !== expectedAddr) return -3;
    if (respParts[1] !== 'F1') return -4;

    if (respParts[3] === '7F') {
      if (respParts[2] !== '03') return -5;
      const s5 = respParts[5];
      if (s5 !== '78') {
        const v = this.hex2int(s5);
        return v < 0 ? -6 : v;
      } else if (respParts.length === 6) {
        return -78;
      } else {
        if (respParts.length < 10) return -7;
        iter = 8;
      }
    }

    if (iter >= respParts.length) return -8;
    let hex2int2 = this.hex2int(respParts[iter]);
    iter += 1;
    if ((hex2int2 & 0xf0) === 0x10) {
      if (iter >= respParts.length) return -9;
      const lenLow = this.hex2int(respParts[iter]);
      if (lenLow < 0) return -9;
      hex2int2 = ((hex2int2 & 0x0f) << 8) | lenLow;
      iter += 1;
    }
    const dataLen = hex2int2 - hdrBytes;
    if (dataLen < 0) return -10;

    const hex2int3 = this.hex2int(sendParts[0]);
    if (hex2int3 < 0) return -11;

    if (iter >= respParts.length) return -12;
    const hex2int4 = this.hex2int(respParts[iter]);
    iter += 1;
    if (hex2int4 < 0) return -13;
    if (hex2int3 + 64 !== hex2int4) return -14;

    for (let b = 1; b < hdrBytes; b++) {
      if (iter >= respParts.length) return -15;
      if (respParts[iter] !== sendParts[b]) return -16;
      iter += 1;
    }

    let remaining = dataLen;
    while (iter < respParts.length && remaining > 0) {
      const s3 = respParts[iter];
      iter += 1;
      if (s3 === expectedAddr) {
        if (iter >= respParts.length) return -19;
        iter += 1;
        if (iter >= respParts.length) return -20;
        iter += 1;
      } else {
        const v = this.hex2int(s3);
        if (v < 0) return -21;
        this.receiveData.push(v);
        remaining -= 1;
      }
    }
    return 0;
  }

  private hex2int(string: string): number {
    const v = parseInt(string, 16);
    return Number.isNaN(v) ? -1 : v;
  }

  // MARK: - Dekodierung

  private markDetectedHvac(src: 'bmw_ihka' | 'esp32'): void {
    if (this.detectedHvacSource !== src) {
      this.detectedHvacSource = src;
      this.notify();
    }
  }

  /**
   * Aktualisiert das kombinierte Umluft-/Frischluft-Signal (`airRecirc`):
   *   0 = FRISCHLUFT
   *   1 = UMLUFT
   *   2 = FRISCHLUFT (AUC aktiv)
   *   3 = UMLUFT (AUC aktiv)
   */
  private updateAirRecircSignal(): void {
    if (this.hvacAucState === null && this.hvacRecircBtn === null) return;
    const auc = this.hvacAucState === 1;
    let isRecirc = this.hvacRecircBtn === 1;

    // Wenn AUC aktiv ist und die physische LIN-Umluftklappe (0..100 %) vorliegt,
    // entscheidet die tatsächliche Klappenstellung, ob gerade Frischluft oder Umluft einströmt!
    if (auc && this.hvacRecircFlapPct !== null) {
      isRecirc = this.hvacRecircFlapPct >= 50;
    }

    const code = auc ? (isRecirc ? 3 : 2) : isRecirc ? 1 : 0;
    this.store.setSignal('airRecirc', { value: code, status: 1 });
    if (this.hvacRecircFlapPct !== null) {
      this.store.setSignal('airRecircFlap', {
        value: this.hvacRecircFlapPct,
        status: 1,
      });
    }
  }

  /** Fallback-Erkennung für den Klimakompressor, falls D8C5/D906 vom älteren IHKA nicht geliefert wird. */
  private updateCompressorFallback(): void {
    if (this.directCompStateOk) return;
    if (this.hvacOffState === 1) {
      this.store.setSignal('acCompressor', { value: 0, status: 1 });
      return;
    }
    const evap = this.store.getSignal('evapTemp');
    const press = this.store.getSignal('acPressure');
    const outside = this.store.getSignal('auTemp');

    if (evap.status === 1 && press.status === 1) {
      const coolingActive =
        (evap.value <= 11.5 &&
          (outside.status !== 1 || outside.value - evap.value >= 3.0)) ||
        press.value >= 11.5;
      this.store.setSignal('acCompressor', {
        value: coolingActive ? 1 : 0,
        status: 1,
      });
    }
  }

  private cmdParse(): void {
    const addr = this.obdAddress.toUpperCase();
    const cmd = this.obdSend.trim().toUpperCase();
    const hvac = dashboardConfigStore.getSnapshot().hvacConfig;

    // 1. Custom HVAC Override prüfen
    if (hvac.mode === 'custom') {
      let matchedCustom = false;
      if (
        addr === hvac.pressureAddress.toUpperCase() &&
        cmd === hvac.pressurePid.toUpperCase()
      ) {
        matchedCustom = true;
        const val =
          this.parseError === 0
            ? decodePressureByFormula(this.receiveData, hvac.pressureFormula)
            : null;
        this.store.setSignal(
          'acPressure',
          val !== null ? { value: val, status: 1 } : OBDSignalUnavailable
        );
      }
      if (
        addr === hvac.evapAddress.toUpperCase() &&
        cmd === hvac.evapPid.toUpperCase()
      ) {
        matchedCustom = true;
        const val =
          this.parseError === 0
            ? decodeEvapByFormula(this.receiveData, hvac.evapFormula)
            : null;
        this.store.setSignal(
          'evapTemp',
          val !== null ? { value: val, status: 1 } : OBDSignalUnavailable
        );
      }
      if (matchedCustom) return;
    }

    // 1b. Diagnose-Probe-Kacheln: ersten nicht-null u16 (BE) speichern.
    // DE85/86/87 beginnen mit 00 00 — Byte0 wäre immer 0 und nutzlos.
    const probeTile = PROBE_TILES.find(
      (p) =>
        p.address.toUpperCase() === addr && p.request.toUpperCase() === cmd
    );
    // WICHTIG: Probe-Handler beantwortet mit return – darf keine DIDs sein,
    // die eigene Signal-Handler haben (DE8C→motorTempEME, D10D→odometer, D129→range).
    if (probeTile) {
      if (this.parseError === 0 && this.receiveData.length >= 1) {
        let raw = this.receiveData[0] & 0xff;
        for (let i = 0; i + 1 < this.receiveData.length; i += 2) {
          const v = ((this.receiveData[i] << 8) | this.receiveData[i + 1]) & 0xffff;
          if (v !== 0) {
            raw = v;
            break;
          }
        }
        this.store.setSignal(probeTile.id, { value: raw, status: 1 });
      }
      return;
    }

    // 2. BMW i3 / MINI SE / F+G-Reihe IHKA Klimasteuergerät (678)
    if (addr === '678') {
      switch (cmd) {
        case '22 D8 D9': {
          const val =
            this.parseError === 0
              ? decodePressureByFormula(this.receiveData, 'ihka_d8d9')
              : null;
          if (val !== null) {
            this.markDetectedHvac('bmw_ihka');
            this.store.setSignal('acPressure', { value: val, status: 1 });
            this.updateCompressorFallback();
          } else if (hvac.mode === 'bmw_ihka' || this.detectedHvacSource === 'bmw_ihka') {
            this.store.setSignal('acPressure', OBDSignalUnavailable);
          }
          break;
        }
        case '22 D8 D7': {
          const val =
            this.parseError === 0
              ? decodeEvapByFormula(this.receiveData, 'ihka_evap')
              : null;
          if (val !== null) {
            this.markDetectedHvac('bmw_ihka');
            this.store.setSignal('evapTemp', { value: val, status: 1 });
            if (!this.interiorFrom678Ok && this.receiveData.length >= 11) {
              const rawCabin = this.receiveData[10] & 0xff;
              if (rawCabin !== 0x80 && rawCabin !== 0xff) {
                const signedCabin = rawCabin >= 0x80 ? rawCabin - 0x100 : rawCabin;
                this.store.setSignal('interiorTemp', { value: signedCabin, status: 1 });
              }
            }
            this.updateCompressorFallback();
          } else if (hvac.mode === 'bmw_ihka' || this.detectedHvacSource === 'bmw_ihka') {
            this.store.setSignal('evapTemp', OBDSignalUnavailable);
          }
          break;
        }
        case '22 D8 C5': {
          // A/C Compressor Operating State (0 = AUS, >0 = LÄUFT)
          if (this.parseError === 0 && this.receiveData.length >= 1) {
            this.markDetectedHvac('bmw_ihka');
            this.directCompStateOk = true;
            const running =
              this.hvacOffState === 1 ? 0 : (this.receiveData[0] & 0xff) > 0 ? 1 : 0;
            this.store.setSignal('acCompressor', { value: running, status: 1 });
          }
          break;
        }
        case '22 D9 2C': {
          // Climate Control Off (1 = AUS, 0 = EIN)
          if (this.parseError === 0 && this.receiveData.length >= 1) {
            this.markDetectedHvac('bmw_ihka');
            this.hvacOffState = (this.receiveData[0] & 0xff) > 0 ? 1 : 0;
            if (this.hvacOffState === 1) {
              this.store.setSignal('acCompressor', { value: 0, status: 1 });
            } else {
              this.updateCompressorFallback();
            }
          }
          break;
        }
        case '22 D9 30': {
          // Automatic Air Recirculation AUC (0 = aus, 1 = AUC aktiv)
          if (this.parseError === 0 && this.receiveData.length >= 1) {
            this.markDetectedHvac('bmw_ihka');
            this.hvacAucState = (this.receiveData[0] & 0xff) > 0 ? 1 : 0;
            this.updateAirRecircSignal();
          }
          break;
        }
        case '22 D9 31': {
          // Recirculation State (0 = Frischluft, 1 = Umluft)
          if (this.parseError === 0 && this.receiveData.length >= 1) {
            this.markDetectedHvac('bmw_ihka');
            this.hvacRecircBtn = (this.receiveData[0] & 0xff) > 0 ? 1 : 0;
            this.updateAirRecircSignal();
          }
          break;
        }
        case '31 03 A1 22': {
          // LIN Klappenpositionen (0..100 %): Byte 0 = Frischluft-/Umluftklappe
          if (this.parseError === 0 && this.receiveData.length >= 1) {
            const pct = this.receiveData[0] & 0xff;
            if (pct <= 100) {
              this.hvacRecircFlapPct = pct;
              this.updateAirRecircSignal();
            }
          }
          break;
        }
        case '22 D8 DB': {
          // G-Reihen IHKA Kombi-Block: Byte 3 = AUC, Byte 4 = Umluft, Byte 11 = A/C, Byte 15 = System Off
          if (this.parseError === 0 && this.receiveData.length >= 16) {
            this.markDetectedHvac('bmw_ihka');
            this.hvacAucState = (this.receiveData[3] & 0xff) > 0 ? 1 : 0;
            this.hvacRecircBtn = (this.receiveData[4] & 0xff) > 0 ? 1 : 0;
            this.updateAirRecircSignal();

            const sysOff = (this.receiveData[15] & 0xff) > 0;
            const acActive = !sysOff && (this.receiveData[11] & 0xff) > 0;
            this.directCompStateOk = true;
            this.store.setSignal('acCompressor', { value: acActive ? 1 : 0, status: 1 });
          }
          break;
        }
        case '22 D8 5C': {
          if (this.parseError === 0 && this.receiveData.length >= 1) {
            const raw = this.receiveData[0] & 0xff;
            const signed = raw >= 0x80 ? raw - 0x100 : raw;
            this.interiorFrom678Ok = true;
            this.store.setSignal('interiorTemp', { value: signed, status: 1 });
          }
          break;
        }
        default:
          break;
      }
      return;
    }

    // 3. SME Hochvoltbatterie-Management (607)
    if (addr === '607') {
      switch (cmd) {
        case '22 63 35':
          this.store.setSignal(
            'soh',
            this.parseError === 0 && this.receiveData.length >= 4
              ? { value: this.receiveData[3], status: 1 }
              : OBDSignalUnavailable
          );
          break;
        // ── Gen 5 SME-DIDs (E5xx) ──────────────────────────────────────────
        case '22 E5 CE':
          if (this.parseError === 0 && this.receiveData.length >= 2) {
            const soc = ((this.receiveData[0] << 8) | this.receiveData[1]) / 100.0;
            this.store.setSignal('soc', { value: soc, status: 1 });
            if (
              this.receiveData.length >= 6 &&
              !(
                this.receiveData[2] === 0 &&
                this.receiveData[3] === 0 &&
                this.receiveData[4] === 0 &&
                this.receiveData[5] === 0
              )
            ) {
              const min = ((this.receiveData[2] << 8) | this.receiveData[3]) / 100.0;
              const max = ((this.receiveData[4] << 8) | this.receiveData[5]) / 100.0;
              this.store.setSignal('socHvMin', { value: min, status: 1 });
              this.store.setSignal('socHvMax', { value: max, status: 1 });
              this.store.setSignal('socHv', { value: (min + max) / 2.0, status: 1 });
            }
          }
          // Negativer Response auf Gen-5-DID: nicht überschreiben (auf Gen 5 wird DD BC nicht gepollt)
          break;
        case '22 E5 C7':
          if (this.parseError === 0 && this.receiveData.length >= 4) {
            const usable =
              ((this.receiveData[2] << 8) | this.receiveData[3]) / 100.0 - 50.0;
            this.store.setSignal('batteryCapacity', { value: usable, status: 1 });
            this.store.setCapacityUnit('kWh');
          }
          break;
        case '22 E5 4D':
          if (this.parseError === 0 && this.receiveData.length >= 2) {
            this.store.setSignal('batteryVoltage', {
              value: ((this.receiveData[0] << 8) | this.receiveData[1]) / 100.0,
              status: 1,
            });
          }
          break;
        case '22 E5 61':
          if (this.parseError === 0 && this.receiveData.length >= 2) {
            const current =
              this.receiveData.length >= 4
                ? toInt32(
                    this.receiveData[0],
                    this.receiveData[1],
                    this.receiveData[2],
                    this.receiveData[3]
                  ) / 100.0
                : toInt16(this.receiveData[0], this.receiveData[1]) / 100.0;
            this.store.setSignal('batteryCurrent', { value: current, status: 1 });
            this.calcBatteryPower();
            this.calcPowerSplit();
          }
          break;
        case '22 E5 53':
          if (this.parseError === 0 && this.receiveData.length >= 4) {
            const min = ((this.receiveData[0] << 8) | this.receiveData[1]) / 1000.0;
            const max = ((this.receiveData[2] << 8) | this.receiveData[3]) / 1000.0;
            this.store.setSignal('cellVoltageMin', { value: min, status: 1 });
            this.store.setSignal('cellVoltageMax', { value: max, status: 1 });
            this.store.setSignal('cellVoltageAvg', { value: (min + max) / 2.0, status: 1 });
          }
          break;
        case '22 DD BC':
          if (this.parseError === 0 && this.receiveData.length >= 6) {
            this.store.setSignal('soc', {
              value: ((this.receiveData[0] << 8) | this.receiveData[1]) / 10.0,
              status: 1,
            });
            this.store.setSignal('socHvMax', {
              value: ((this.receiveData[2] << 8) | this.receiveData[3]) / 10.0,
              status: 1,
            });
            this.store.setSignal('socHvMin', {
              value: ((this.receiveData[4] << 8) | this.receiveData[5]) / 10.0,
              status: 1,
            });
          } else {
            this.store.setSignal('soc', OBDSignalUnavailable);
            this.store.setSignal('socHvMax', OBDSignalUnavailable);
            this.store.setSignal('socHvMin', OBDSignalUnavailable);
          }
          break;
        case '22 DD C0':
          // Skalierung /100 (NICHT /10): Referenz i3 Battery Check
          // 22DDC0 … 09 0E 09 58 09 3E → s16 2318/2392/2366 → 23.2/23.9/23.7 °C (avg ≈23.6, passt zum Thread "23.7")
          // i3-Morgen FF80/FF9C/FF9B → s16 −128/−100/−101 → −1.3/−1.0/−1.0 °C (plausibel bei 19–20 °C Innenraum)
          if (this.parseError === 0 && this.receiveData.length >= 4) {
            const tMin = toInt16(this.receiveData[0], this.receiveData[1]) / 100.0;
            const tMax = toInt16(this.receiveData[2], this.receiveData[3]) / 100.0;
            this.store.setSignal('batteryTempMin', { value: tMin, status: 1 });
            this.store.setSignal('batteryTempMax', { value: tMax, status: 1 });
            // iX3 / i5 liefern nur 4 Bytes (min, max); iX / iX1 liefern 6 (inkl. avg)
            const tAvg =
              this.receiveData.length >= 6
                ? toInt16(this.receiveData[4], this.receiveData[5]) / 100.0
                : (tMin + tMax) / 2.0;
            this.store.setSignal('batteryTempAvg', { value: tAvg, status: 1 });
          } else {
            this.store.setSignal('batteryTempMin', OBDSignalUnavailable);
            this.store.setSignal('batteryTempMax', OBDSignalUnavailable);
            this.store.setSignal('batteryTempAvg', OBDSignalUnavailable);
          }
          break;
        case '22 DD 69':
          if (this.parseError === 0 && this.receiveData.length >= 4) {
            const current =
              toInt32(
                this.receiveData[0],
                this.receiveData[1],
                this.receiveData[2],
                this.receiveData[3]
              ) / 100.0;
            this.store.setSignal('batteryCurrent', { value: current, status: 1 });
          } else {
            this.store.setSignal('batteryCurrent', OBDSignalUnavailable);
          }
          this.calcBatteryPower();
          this.calcPowerSplit();
          break;
        case '22 DD 68':
          if (this.parseError === 0 && this.receiveData.length >= 2) {
            this.store.setSignal('batteryVoltage', {
              value: ((this.receiveData[0] << 8) | this.receiveData[1]) / 100.0,
              status: 1,
            });
          } else {
            this.store.setSignal('batteryVoltage', OBDSignalUnavailable);
          }
          break;
        case '22 DD C4':
          if (this.parseError === 0 && this.receiveData.length >= 3) {
            this.store.setSignal('socHv', {
              value: ((this.receiveData[0] << 8) | this.receiveData[1]) / 100.0,
              status: 1,
            });
          } else {
            this.store.setSignal('socHv', OBDSignalUnavailable);
          }
          break;
        case '22 DD BF':
          if (this.parseError === 0 && this.receiveData.length >= 4) {
            this.store.setSignal('cellVoltageMin', {
              value: ((this.receiveData[0] << 8) | this.receiveData[1]) / 1000.0,
              status: 1,
            });
            this.store.setSignal('cellVoltageMax', {
              value: ((this.receiveData[2] << 8) | this.receiveData[3]) / 1000.0,
              status: 1,
            });
          } else {
            this.store.setSignal('cellVoltageMin', OBDSignalUnavailable);
            this.store.setSignal('cellVoltageMax', OBDSignalUnavailable);
          }
          break;
        case '22 DF A0':
          if (this.parseError === 0 && this.receiveData.length >= 30) {
            this.store.setSignal('batteryCapacity', {
              value: ((this.receiveData[4] << 8) | this.receiveData[5]) / 100.0,
              status: 1,
            });
            this.store.setSignal('cellVoltageAvg', {
              value: ((this.receiveData[10] << 8) | this.receiveData[11]) / 10000.0,
              status: 1,
            });
          } else {
            this.store.setSignal('batteryCapacity', OBDSignalUnavailable);
            this.store.setSignal('cellVoltageAvg', OBDSignalUnavailable);
          }
          break;
        default:
          break;
      }
      return;
    }

    // 4. BDC Body Domain Controller (640)
    if (addr === '640') {
      if (cmd === '22 F1 90' && this.parseError === 0 && this.receiveData.length >= 17) {
        const vin = this.receiveData
          .slice(0, 17)
          .map((b) => String.fromCharCode(b & 0xff))
          .join('');
        this.store.setVin(vin);
      } else if (
        cmd === '22 D9 06' &&
        this.parseError === 0 &&
        this.receiveData.length >= 3
      ) {
        // BDC A/C Compressor Status (Byte 1) & PWM % (Byte 2)
        const stat = this.receiveData[1] & 0xff;
        const pwm = this.receiveData[2] & 0xff;
        this.directCompStateOk = true;
        this.store.setSignal('acCompressor', {
          value: stat > 0 || pwm > 0 ? 1 : 0,
          status: 1,
        });
        if (pwm <= 100) {
          this.store.setSignal('acCompressorPwm', { value: pwm, status: 1 });
        }
      }
      return;
    }

    // 5. KOMBI / ESP32-Gateway (660) bzw. HU_MGU (663 bei iX1/iX2)
    if (addr === '660' || addr === '663') {
      switch (cmd) {
        case '22 D1 11': {
          if (this.parseError === 0 && this.receiveData.length >= 6) {
            const rawRange = (this.receiveData[0] << 8) | this.receiveData[1];
            if (rawRange < 0xfffe) {
              this.store.setSignal('rangeElectric', {
                value: rawRange / 10.0,
                status: 1,
              });
            }
            const rawFuel = (this.receiveData[4] << 8) | this.receiveData[5];
            if (rawFuel < 0xfffe) {
              this.store.setSignal('rangeFuel', {
                value: rawFuel / 10.0,
                status: 1,
              });
            }
            // Bytes 10..11 = I3_AUX_PWR (Nebenverbraucher-Leistung in 0,01 kW)
            if (this.receiveData.length >= 12) {
              const rawAux =
                ((this.receiveData[10] & 0xff) << 8) | (this.receiveData[11] & 0xff);
              if (rawAux < 0xfffe) {
                this.directAuxPowerOk = true;
                this.store.setSignal('auxPower', {
                  value: rawAux / 100.0,
                  status: 1,
                });
                this.calcPowerSplit();
              }
            }
          }
          break;
        }
        case '22 D1 07':
          if (this.parseError === 0 && this.receiveData.length >= 2) {
            this.kombiFailCount = 0;
            this.store.setSignal('speed', {
              value: ((this.receiveData[0] << 8) | this.receiveData[1]) / 10.0,
              status: 1,
            });
          } else {
            // Wenn die Standard-Kombi (660) dauerhaft keine Antwort liefert → auf 663 wechseln
            if (this.kombiAddress === '660' && this.parseError !== 0) {
              this.kombiFailCount += 1;
              if (this.kombiFailCount >= 6) {
                this.switchKombiTo('663');
              }
            }
            this.store.setSignal('speed', OBDSignalUnavailable);
          }
          break;
        case '22 D1 12':
          if (this.parseError === 0 && this.receiveData.length >= 1) {
            this.store.setSignal('auTemp', {
              value: this.receiveData[0] / 2.0 - 40.0,
              status: 1,
            });
          } else {
            this.store.setSignal('auTemp', OBDSignalUnavailable);
          }
          break;
        // '22 D1 13' bewusst ohne Handler (05.12.2026): Antwort ist die
        // KOMBI-Uhr (HH MM SS TT MM JJJJ), kein Temperatur-Did. Der alte
        // byte0/2-40-Decode lieferte -33.5 °C Unsinn.
        case '22 D1 14':
          // Bewusst tot (06.12.2026): KOMBI-Statusbyte, KEINE Temperatur.
          // Früher byte/2−40 → −39.5 °C und überschrieb DEA6. Kein Schreiben.
          break;
        case '22 D1 15': {
          const val =
            this.parseError === 0
              ? decodePressureByFormula(this.receiveData, 'u16_div10')
              : null;
          if (val !== null) {
            this.markDetectedHvac('esp32');
            this.store.setSignal('acPressure', { value: val, status: 1 });
          } else if (hvac.mode === 'esp32' || this.detectedHvacSource === 'esp32') {
            this.store.setSignal('acPressure', OBDSignalUnavailable);
          }
          break;
        }
        case '22 D1 16': {
          // D116@660 = KOMBI-Rohblock (PROJECT_LOCK: Inhalt ungewiss).
          // Auf i3 (mode auto / bmw_ihka) darf D116 evapTemp NIEMALS setzen:
          // Session 23A0: D116 kam IMMER vor der ersten 678-Antwort und schrieb
          // Fake-Werte (16.2/20.9), obwohl D8D7 tot ist. Nur expliziter
          // esp32-Modus nutzt D116 weiter als Verdampfer-Temperatur.
          if (hvac.mode !== 'esp32') {
            if (
              hvac.mode === 'bmw_ihka' ||
              this.detectedHvacSource === 'bmw_ihka' ||
              hvac.mode === 'auto'
            ) {
              // i3-Pfad: evap bleibt unavailable, bis D8D7 (oder custom) liefert.
              if (this.parseError === 0 || this.detectedHvacSource === 'bmw_ihka') {
                this.store.setSignal('evapTemp', OBDSignalUnavailable);
              }
            }
            break;
          }
          const val =
            this.parseError === 0
              ? decodeEvapByFormula(this.receiveData, 'temp_div2_m40')
              : null;
          if (val !== null) {
            this.markDetectedHvac('esp32');
            this.store.setSignal('evapTemp', { value: val, status: 1 });
          } else if (this.detectedHvacSource === 'esp32') {
            this.store.setSignal('evapTemp', OBDSignalUnavailable);
          }
          break;
        }
        case '22 D1 17': {
          // ESP32 Umluft/AUC: Byte 0 (0=Frisch, 1=Umluft, 2=AUC Frisch, 3=AUC Umluft), optional Byte 1 (Klappe %)
          if (this.parseError === 0 && this.receiveData.length >= 1) {
            this.markDetectedHvac('esp32');
            const mode = this.receiveData[0] & 0xff;
            if (mode <= 3) {
              this.store.setSignal('airRecirc', { value: mode, status: 1 });
            }
            if (this.receiveData.length >= 2 && (this.receiveData[1] & 0xff) <= 100) {
              this.store.setSignal('airRecircFlap', {
                value: this.receiveData[1] & 0xff,
                status: 1,
              });
            }
          }
          break;
        }
        case '22 D1 18': {
          // ESP32 Klimakompressor: Byte 0 (0=AUS, >0=EIN), optional Byte 1 (PWM 0..100 %)
          if (this.parseError === 0 && this.receiveData.length >= 1) {
            this.markDetectedHvac('esp32');
            this.directCompStateOk = true;
            this.store.setSignal('acCompressor', {
              value: (this.receiveData[0] & 0xff) > 0 ? 1 : 0,
              status: 1,
            });
            if (this.receiveData.length >= 2 && (this.receiveData[1] & 0xff) <= 100) {
              this.store.setSignal('acCompressorPwm', {
                value: this.receiveData[1] & 0xff,
                status: 1,
              });
            }
          }
          break;
        }
        case '22 D1 19': {
          // ESP32 Nebenverbraucher-Leistung: 2 Bytes Big-Endian ÷ 100 [kW]
          if (this.parseError === 0 && this.receiveData.length >= 2) {
            const raw =
              ((this.receiveData[0] & 0xff) << 8) | (this.receiveData[1] & 0xff);
            if (raw < 0xfffe) {
              this.directAuxPowerOk = true;
              this.store.setSignal('auxPower', {
                value: raw / 100.0,
                status: 1,
              });
              this.calcPowerSplit();
            }
          }
          break;
        }
        case '22 D1 29':
          // Gen 5 BC-Reichweite (d[6..7]/10 km) – nur setzen, falls noch kein gültiger Wert vorliegt
          if (
            this.parseError === 0 &&
            this.receiveData.length >= 8 &&
            this.store.getSignal('rangeElectric').status !== 1
          ) {
            const raw = (this.receiveData[6] << 8) | this.receiveData[7];
            if (raw < 0xfffe) {
              this.store.setSignal('rangeElectric', { value: raw / 10.0, status: 1 });
            }
          }
          break;
        case '22 42 0C':
          if (this.parseError === 0 && this.receiveData.length >= 6) {
            this.store.setSignal('rangeElectric', {
              value: (this.receiveData[4] << 8) | this.receiveData[5],
              status: 1,
            });
          } else {
            this.store.setSignal('rangeElectric', OBDSignalUnavailable);
          }
          break;
        case '22 D1 0D':
          // OBDb I3_ODO1: u32 BE km (Odometer). Nur Signal-Store, Kachel folgt
          // nach Verifikation; Probe-Kachel zeigt parallel den Rohwert.
          if (this.parseError === 0 && this.receiveData.length >= 4) {
            const odo =
              ((this.receiveData[0] << 24) |
                (this.receiveData[1] << 16) |
                (this.receiveData[2] << 8) |
                this.receiveData[3]) >>>
              0;
            if (odo > 0 && odo < 2000000) {
              this.store.setSignal('odometer', { value: odo, status: 1 });
            }
          }
          break;
        default:
          break;
      }
      return;
    }

    // 6. EME Elektromaschinen-Elektronik (61A)
    if (addr === '61A') {
      if (cmd === '22 DE 6E') {
        if (this.parseError !== 0 || this.receiveData.length < 56) {
          this.store.setChargerFinishTime('-.-');
        } else {
          const minutes = (this.receiveData[54] << 8) | this.receiveData[55];
          if (minutes > 65531) {
            this.store.setChargerFinishTime('-.-');
          } else {
            const target = new Date(Date.now() + minutes * 60 * 1000);
            this.store.setChargerFinishTime(this.formatHhMm(target));
          }
        }
      } else if (cmd === '22 DE A7') {
        // E-Maschine Drehzahl (Bytes 0..1: raw/2 - 5000 rpm) & Ist-Drehmoment (Bytes 2..3: int16/2 Nm)
        if (this.parseError === 0 && this.receiveData.length >= 4) {
          const rpm = ((this.receiveData[0] << 8) | this.receiveData[1]) / 2.0 - 5000.0;
          const torqueNm = toInt16(this.receiveData[2], this.receiveData[3]) / 2.0;
          this.motorMechKw = (rpm * torqueNm * 2.0 * Math.PI) / 60000.0;
          this.calcPowerSplit();
        }
      } else if (cmd === '22 DE A6') {
        // OBDb I3_EM_T_1 / I3_EM_T_2 (Bytes 0..1 & 2..3): s16 * 39 / 2500 °C.
        // Be Slots: ersten plausiblen Wert (−40…250 °C) nehmen; 0x0000/0xFFFF = leer.
        if (this.parseError === 0 && this.receiveData.length >= 4) {
          const t1 = (toInt16(this.receiveData[0], this.receiveData[1]) * 39) / 2500.0;
          const t2 = (toInt16(this.receiveData[2], this.receiveData[3]) * 39) / 2500.0;
          const pick = (t: number) => t > -40 && t < 250 && Math.abs(t) > 0.01;
          const tRear = pick(t1) ? t1 : pick(t2) ? t2 : t1;
          this.motorTempFromDEA6Ok = true;
          this.store.setSignal('motorTemp', { value: tRear, status: 1 });
          // Slot2 separat als Probe (I3_EM_T_2) – nur wenn echt plausibel.
          if (pick(t2)) {
            this.store.setSignal('motorTemp2', { value: t2, status: 1 });
          }
        }
      } else if (cmd === '22 DE 8C') {
        // OBDb I3_INV_T_* / I3_DCDC_T_BOARD / I3_OBC_T_BOARD / I3_EME_T_MC0/MC2.
        // Alle u16 div 2500. Ersten plausiblen Temp-Slot als motorTempEME.
        if (this.parseError === 0 && this.receiveData.length >= 2) {
          const slots = [0, 16, 32, 48, 64, 176, 208, 224];
          let found: number | null = null;
          for (const bix of slots) {
            const byteIdx = bix / 8;
            if (byteIdx + 1 >= this.receiveData.length) break;
            const raw = toInt16(this.receiveData[byteIdx], this.receiveData[byteIdx + 1]);
            if (raw === 0 || raw === -1 || raw === 0x7fff || raw === -0x8000) continue;
            const t = raw / 2500.0;
            // div 2500 allein ergibt für u16 max ~26 °C – Skalierung ggf. *39
            // wie DEA6; beide Kandidaten zulassen und plausibel filtern.
            const tScaled = (raw * 39) / 2500.0;
            const candidate = Math.abs(tScaled) > 1 && tScaled > -40 && tScaled < 250 ? tScaled : t;
            if (candidate > -40 && candidate < 250) {
              found = candidate;
              break;
            }
          }
          if (found !== null) {
            this.store.setSignal('motorTempEME', { value: found, status: 1 });
          }
        }
      }
      return;
    }

    // 7. KLE Komfort-Ladeelektronik (615)
    if (addr === '615') {
      switch (cmd) {
        case '22 DE 84':
          if (this.parseError === 0 && this.receiveData.length >= 10) {
            this.chargingStateAC = this.receiveData[9];
          } else {
            this.chargingStateAC = 16;
          }
          this.store.setSignal('chargingState', { value: this.chargingStateAC, status: 1 });
          if (this.isGen5()) this.calcGen5Charger();
          break;
        case '22 DE 85':
          // Bytes 2..3 = Ladeleistung in W (i3-Live: 0x0021 = 33 W im Leerlauf).
          if (this.parseError === 0 && this.receiveData.length >= 4) {
            this.chargerOutputW = ((this.receiveData[2] << 8) | this.receiveData[3]);
            // Gen3/4 hat kein calcGen5Charger — Direktwert kW publizieren.
            // DF BB kann später mit V×I überschreiben, falls dort Spannung/Strom stehen.
            this.store.setSignal('chargerPower', {
              value: this.chargerOutputW / 1000.0,
              status: 1,
            });
          } else {
            this.chargerOutputW = null;
          }
          if (this.isGen5()) this.calcGen5Charger();
          break;
        case '22 DF 25':
          if (this.parseError === 0) {
            this.noOfPhases = this.receiveData.length >= 1 ? this.receiveData[0] : 0;
          } else if (this.parseError === 49) {
            this.noOfPhases = this.chargingStateAC === 2 ? 1 : 0;
          } else {
            this.noOfPhases = 0;
          }
          this.store.setSignal('noOfPhases', { value: this.noOfPhases, status: 1 });
          break;
        case '22 DE 86':
          if (this.parseError === 0 && this.receiveData.length >= 5) {
            this.charVolt1 = {
              value: (this.receiveData[0] << 8) | this.receiveData[1],
              status: 1,
            };
          } else {
            this.charVolt1 = OBDSignalUnavailable;
          }
          // OBDb I3_OBC_KL30_V: Byte 6 ÷10 → 12V-Bordnetz (KL30 am OBC).
          // Roh sess_new15: 0x92 → 14.6 V. Plausibilität 9–16 V.
          if (this.parseError === 0 && this.receiveData.length >= 7) {
            const v12 = this.receiveData[6] / 10.0;
            this.store.setSignal(
              'volt12',
              v12 >= 9 && v12 <= 16
                ? { value: v12, status: 1 }
                : OBDSignalUnavailable
            );
          } else {
            this.store.setSignal('volt12', OBDSignalUnavailable);
          }
          if (this.isGen5() && this.parseError === 0 && this.receiveData.length >= 12) {
            this.charVolt2 = {
              value: (this.receiveData[8] << 8) | this.receiveData[9],
              status: 1,
            };
            this.charVolt3 = {
              value: (this.receiveData[10] << 8) | this.receiveData[11],
              status: 1,
            };
          }
          this.store.setSignal('chargerVoltage1', this.charVolt1 ?? OBDSignalUnavailable);
          if (this.isGen5()) this.calcGen5Charger();
          break;
        case '22 DE 87':
          if (this.parseError === 0 && this.receiveData.length >= 5) {
            this.charCur1 = {
              value: ((this.receiveData[0] << 8) | this.receiveData[1]) / 10.0,
              status: 1,
            };
          } else {
            this.charCur1 = OBDSignalUnavailable;
          }
          if (this.isGen5() && this.parseError === 0 && this.receiveData.length >= 14) {
            this.charCur2 = {
              value: ((this.receiveData[10] << 8) | this.receiveData[11]) / 10.0,
              status: 1,
            };
            this.charCur22 = {
              value: ((this.receiveData[12] << 8) | this.receiveData[13]) / 10.0,
              status: 1,
            };
          }
          if (this.isGen5()) this.calcGen5Charger();
          break;
        case '22 DF BA':
          break;
        case '22 DF BB':
          if (this.parseError === 0) {
            if (this.receiveData.length >= 14) {
              this.charCur2 = {
                value: ((this.receiveData[0] << 8) | this.receiveData[1]) / 10.0,
                status: 1,
              };
              this.charCur22 = {
                value: ((this.receiveData[10] << 8) | this.receiveData[11]) / 10.0,
                status: 1,
              };
            } else {
              this.charCur2 = OBDSignalUnavailable;
              this.charCur22 = OBDSignalUnavailable;
            }
          } else if (this.parseError === 49) {
            this.charCur2 = { value: 0, status: 1 };
            this.charCur22 = { value: 0, status: 1 };
          } else {
            this.charCur2 = OBDSignalUnavailable;
            this.charCur22 = OBDSignalUnavailable;
          }
          this.calcPhaseCurrent();
          this.calcChargerPower();
          break;
        default:
          break;
      }
    }

    // 8. LIM (614) – DC-Schnellladen-Erkennung (CCS)
    if (addr === '614') {
      if (cmd === '22 DE F7') {
        if (this.parseError === 0 && this.receiveData.length >= 4) {
          this.gen5Caps.limDeF7 = true;
          // d[3] = 1 → DC-Stecker gesteckt (CCS)
          if (this.receiveData[3] === 1) {
            this.dcCharging = true;
          }
        }
        if (this.isGen5()) this.calcGen5Charger();
      }
      return;
    }
  }

  // MARK: - Berechnete Signale

  private calcBatteryPower(): void {
    if (this.parseError === 0) {
      const voltage = this.store.getSignal('batteryVoltage');
      const current = this.store.getSignal('batteryCurrent');
      if (voltage.status === 1 && current.status === 1) {
        this.store.setSignal('batteryPower', {
          value: (voltage.value * current.value) / 1000.0,
          status: 1,
        });
      } else {
        this.store.setSignal('batteryPower', OBDSignalUnavailable);
      }
    } else {
      this.store.setSignal('batteryPower', OBDSignalUnavailable);
    }
  }

  /**
   * Berechnet das Zusammenspiel aus:
   * - HV-Batterie-Entnahmeleistung (`P_hv_draw = -batteryPower`, positiv bei Entnahme)
   * - Nebenverbraucher-Leistung (`auxPower`, z. B. Klima, PTC-Heizung, 12V-DC/DC)
   * - Elektrischer Antriebsleistung (`drivePower = P_hv_draw - auxPower`)
   */
  private calcPowerSplit(): void {
    const batPwr = this.store.getSignal('batteryPower');
    const auxSig = this.store.getSignal('auxPower');
    const isChargingAc = this.chargingStateAC === 2;
    const spd = this.store.getSignal('speed');

    if (batPwr.status === 1 && !isChargingAc) {
      const hvDrawKw = -batPwr.value; // >0 = Entnahme aus HV-Batterie, <0 = Rekuperation

      // Standstill-Baseline für reine Nebenverbraucher erfassen (0..18 kW, im Stand)
      if (spd.status === 1 && spd.value < 0.5 && hvDrawKw >= 0 && hvDrawKw <= 18) {
        this.baselineAuxKw = hvDrawKw;
      }

      if (this.directAuxPowerOk && auxSig.status === 1) {
        this.store.setSignal('drivePower', {
          value: hvDrawKw - auxSig.value,
          status: 1,
        });
        return;
      }

      if (this.motorMechKw !== null) {
        const driveFromMotor = this.motorMechKw;
        const gap = hvDrawKw - driveFromMotor;
        // xDrive/AWD: große Differenz (>15 kW) zwischen Heckmotor (61A DE A7) und
        // Gesamt-HV-Entnahme deutet auf den Frontmotor (619) hin. Dann ist die
        // Gesamt-Antriebsleistung = HV-Entnahme − Nebenverbrauch (auch wenn DE A7 fehlt, z. B. iX1).
        const auxEst = this.baselineAuxKw ?? Math.max(0, gap > 0 ? gap : 0);
        if (gap > 15) {
          this.store.setSignal('drivePower', { value: hvDrawKw - auxEst, status: 1 });
          this.store.setSignal('auxPower', { value: auxEst, status: 1 });
          return;
        }
        this.store.setSignal('drivePower', { value: driveFromMotor, status: 1 });
        const estAux = Math.max(0, hvDrawKw - driveFromMotor);
        this.store.setSignal('auxPower', { value: estAux, status: 1 });
        return;
      }

      // Im Stand (0 km/h, kein Laden) entspricht die gesamte HV-Entnahme exakt den Nebenverbrauchern!
      if (spd.status === 1 && spd.value < 0.5 && hvDrawKw >= 0) {
        this.store.setSignal('drivePower', { value: 0, status: 1 });
        this.store.setSignal('auxPower', { value: hvDrawKw, status: 1 });
      }
    } else if (this.motorMechKw !== null) {
      this.store.setSignal('drivePower', {
        value: this.motorMechKw,
        status: 1,
      });
    }
  }

  /** Gen-5-Dreiphasen-Laden (DE85/86/87) inkl. CCS-DC-Erkennung. */
  private calcGen5Charger(): void {
    const v1 = this.charVolt1?.status === 1 ? this.charVolt1!.value : 0;
    const v2 = this.charVolt2?.status === 1 ? this.charVolt2!.value : 0;
    const v3 = this.charVolt3?.status === 1 ? this.charVolt3!.value : 0;
    const c1 = this.charCur1?.status === 1 ? this.charCur1!.value : 0;
    const c2 = this.charCur2?.status === 1 ? this.charCur2!.value : 0;
    const c3 = this.charCur22?.status === 1 ? this.charCur22!.value : 0;

    const activePhases = [v1, v2, v3].filter((v) => v >= 50).length;

    const batPwr = this.store.getSignal('batteryPower');
    const hvChargeKw = batPwr.status === 1 ? Math.abs(batPwr.value) : 0;

    // DC-Schnellladen: keine aktive AC-Phase (L1 < 50 V), aber Batterie wird geladen
    const dcByVoltage = activePhases === 0 || v1 < 50;
    const dcByPower = hvChargeKw > 1.5;
    const isDc = this.dcCharging || (dcByVoltage && dcByPower && this.chargingStateAC !== 0);

    if (isDc) {
      this.dcCharging = true;
      this.store.setSignal('chargingState', { value: 10, status: 1 });
      this.store.setSignal('chargerPower', {
        value: hvChargeKw,
        status: batPwr.status === 1 ? 1 : 0,
      });
      return;
    }
    this.dcCharging = false;

    // AC-Ladeleistung = Summe der aktiven Phasen (V·I)/1000 [kW]
    let acKw = 0;
    if (v1 >= 50) acKw += (v1 * c1) / 1000.0;
    if (v2 >= 50) acKw += (v2 * c2) / 1000.0;
    if (v3 >= 50) acKw += (v3 * c3) / 1000.0;

    const charging = acKw > 0.1 || this.chargingStateAC === 2;
    this.store.setSignal('chargingState', {
      value: charging ? 2 : this.chargingStateAC,
      status: 1,
    });
    this.store.setSignal('chargerPower', {
      value: acKw,
      status: acKw > 0 ? 1 : 0,
    });
  }

  private calcPhaseCurrent(): void {
    if (this.parseError === 0 || this.parseError === 49) {
      const c1 = this.charCur1;
      const c2 = this.charCur2;
      if (c1 && c2 && c1.status === 1 && c2.status === 1) {
        if (this.noOfPhases <= 2) {
          this.charCurPh1 = { value: c1.value + c2.value, status: 1 };
        } else {
          this.charCurPh1 = { value: c1.value, status: 1 };
        }
        this.store.setSignal('chargerCurrent1', this.charCurPh1);
      } else {
        this.charCurPh1 = OBDSignalUnavailable;
        this.store.setSignal('chargerCurrent1', OBDSignalUnavailable);
      }
    } else {
      this.charCurPh1 = OBDSignalUnavailable;
      this.store.setSignal('chargerCurrent1', OBDSignalUnavailable);
    }
  }

  private calcChargerPower(): void {
    if (this.parseError === 0 || this.parseError === 49) {
      if (
        !this.charCurPh1 ||
        !this.charVolt1 ||
        this.charCurPh1.status !== 1 ||
        this.charVolt1.status !== 1
      ) {
        this.store.setSignal('chargerPower', OBDSignalUnavailable);
        return;
      }
      if (this.noOfPhases <= 2) {
        this.store.setSignal('chargerPower', {
          value: (this.charCurPh1.value * this.charVolt1.value) / 1000.0,
          status: 1,
        });
      } else if (this.charCur22 && this.charCur22.status === 1 && this.charCur22.value < 1.0) {
        this.store.setSignal('chargerPower', {
          value: (this.charCurPh1.value * this.charVolt1.value) / 1000.0,
          status: 1,
        });
      } else {
        this.store.setSignal('chargerPower', {
          value: (this.charCurPh1.value * this.charVolt1.value * 3.0) / 1000.0,
          status: 1,
        });
      }
    } else {
      this.store.setSignal('chargerPower', OBDSignalUnavailable);
    }
  }

  // MARK: - Log

  private addLog(message: string): void {
    const timestamp = this.formatTimestamp(new Date());
    const next = this.logText + timestamp + message.replace(/\r6/g, '\n6') + '\n';
    this.logText =
      next.length > MAX_LOG_CHARS ? next.slice(next.length - MAX_LOG_CHARS) : next;
    this.notify();
  }

  private formatTimestamp(date: Date): string {
    const pad = (n: number, w = 2) => String(n).padStart(w, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}  `;
  }

  private formatHhMm(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  /**
   * Test-/Diagnose-Helfer: verarbeitet eine empfangene OBD-Zeile so, als käme sie
   * direkt vom Adapter (setzt Adresse/Sendekontext, parst Frame, dekodiert).
   * Rückgabe = parseError (0 = OK).
   */
  ingestResponse(address: string, send: string, line: string): number {
    this.obdAddress = address.toUpperCase();
    this.obdSend = send.toUpperCase();
    this.parseError = this.parseFrame(line);
    this.cmdParse();
    return this.parseError;
  }
}

/** Singleton für die App. */
export const signalStore = new SignalStore();
export const obdEngine = new OBDEngine(signalStore, bluetoothManager);
