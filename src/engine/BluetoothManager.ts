import type {
  Characteristic,
  CharacteristicSubscription,
  Peripheral,
  ScanSession,
  Service,
  Subscription,
} from 'expo-ble-kit';
import { AdapterPreferences, type AdapterPreference } from './AdapterPreferences';
import { telemetryLogger } from './TelemetryLogger';

export type BluetoothAdapterMode = 'auto' | 'manual';

/**
 * BLE-Transport mit automatischer Adapter-Erkennung für:
 * - Eigenes ESP32-BLE-Interface
 * - OBDLink CX (Bimmercode/BimmerLink Edition)
 * - Vgate iCar Pro BLE 4.0 / IOS-Vlink / V-LINK
 * - Veepeak OBDCheck BLE / BLE+
 * - Carista / Viecar / LELink / Konnwei / HM-10 / Nordic UART (NUS)
 * - Beliebige generische BLE-UART-GATT-Adapter (automatische Property-Erkennung)
 */
export const BluetoothConstants = {
  /** Erkennungsmodus: 'auto' prüft ESP32 + alle gängigen OBD2-BLE-Adapter automatisch. */
  adapterMode: 'auto' as BluetoothAdapterMode,

  /** Manuelle / bevorzugte ESP32-Service-UUID. */
  serviceUuid: '4fafc200-3a18-45d3-932a-1ba4e0d7661f',
  /** Manuelle / bevorzugte Write-Characteristic. */
  writeCharacteristicUuid: '4fafc201-3a18-45d3-932a-1ba4e0d7661f',
  /** Manuelle / bevorzugte Notify-Characteristic. */
  notifyCharacteristicUuid: '4fafc202-3a18-45d3-932a-1ba4e0d7661f',

  /** Optionaler Namensfilter. */
  preferredName: null as string | null,

  /** Write ohne Response bevorzugen (bei Auto-Erkennung dynamisch anhand GATT-Properties gewählt). */
  writeWithResponse: false,
};

interface KnownBleProfile {
  label: string;
  serviceUuid: string;
  writeUuids: string[];
  notifyUuids: string[];
}

const KNOWN_BLE_PROFILES: KnownBleProfile[] = [
  {
    label: 'ESP32 BLE UART',
    serviceUuid: '4fafc200-1fb5-459e-8fcc-c5c9c331914b',
    writeUuids: ['beb5483e-36e1-4688-b7f5-ea07361b26a8'],
    notifyUuids: [
      'beb5483f-36e1-4688-b7f5-ea07361b26a8',
      'beb5483e-36e1-4688-b7f5-ea07361b26a8',
    ],
  },
  {
    label: 'OBDLink / Vgate / Veepeak (FFF0)',
    serviceUuid: '0000fff0-0000-1000-8000-00805f9b34fb',
    writeUuids: [
      '0000fff2-0000-1000-8000-00805f9b34fb',
      '0000fff1-0000-1000-8000-00805f9b34fb',
    ],
    notifyUuids: [
      '0000fff1-0000-1000-8000-00805f9b34fb',
      '0000fff2-0000-1000-8000-00805f9b34fb',
    ],
  },
  {
    label: 'Veepeak / Carista / BLE-UART (FFE0)',
    serviceUuid: '0000ffe0-0000-1000-8000-00805f9b34fb',
    writeUuids: [
      '0000ffe1-0000-1000-8000-00805f9b34fb',
      '0000ffe2-0000-1000-8000-00805f9b34fb',
    ],
    notifyUuids: ['0000ffe1-0000-1000-8000-00805f9b34fb'],
  },
  {
    label: 'Nordic UART (NUS)',
    serviceUuid: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    writeUuids: ['6e400002-b5a3-f393-e0a9-e50e24dcca9e'],
    notifyUuids: ['6e400003-b5a3-f393-e0a9-e50e24dcca9e'],
  },
  {
    label: 'Vgate / ISSC Transparent UART',
    serviceUuid: '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    writeUuids: [
      '49535343-8841-43f4-a8d4-ecbe34729bb3',
      '49535343-1e4d-4bd9-ba61-23c647249616',
    ],
    notifyUuids: ['49535343-1e4d-4bd9-ba61-23c647249616'],
  },
  {
    label: 'LELink / Microchip BLE UART',
    serviceUuid: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    writeUuids: ['bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'],
    notifyUuids: ['bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'],
  },
  {
    label: 'OBD2 BLE (18F0)',
    serviceUuid: '000018f0-0000-1000-8000-00805f9b34fb',
    writeUuids: [
      '00002af1-0000-1000-8000-00805f9b34fb',
      '00002af0-0000-1000-8000-00805f9b34fb',
    ],
    notifyUuids: ['00002af0-0000-1000-8000-00805f9b34fb'],
  },
];

const SYSTEM_SERVICE_PREFIXES = [
  '00001800-', // Generic Access
  '00001801-', // Generic Attribute
  '0000180a-', // Device Information
  '0000180f-', // Battery Service
  '00001805-', // Current Time
  '0000fd',    // Member UUIDs (Apple/Google system)
  '7905f431-', // Apple Notification Center Service
  '89d3502b-', // Apple Media Service
];

/** Normalisiert 16-Bit-, 32-Bit- oder 128-Bit-UUIDs auf kleingeschriebene 128-Bit-Form. */
export function normalizeUuid128(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (/^[0-9a-f]{4}$/.test(clean)) {
    return `0000${clean}-0000-1000-8000-00805f9b34fb`;
  }
  if (/^[0-9a-f]{8}$/.test(clean)) {
    return `${clean}-0000-1000-8000-00805f9b34fb`;
  }
  return clean;
}

const OBD_NAME_PATTERNS: Array<{ regex: RegExp; hint: string }> = [
  { regex: /obdlink/i, hint: 'OBDLink Adapter' },
  { regex: /ios-vlink|v-link|vgate|icar/i, hint: 'Vgate iCar Pro' },
  { regex: /veepeak/i, hint: 'Veepeak BLE' },
  { regex: /carista/i, hint: 'Carista OBD' },
  { regex: /viecar/i, hint: 'Viecar OBD' },
  { regex: /lelink/i, hint: 'LELink OBD' },
  { regex: /konnwei/i, hint: 'Konnwei OBD' },
  { regex: /nexas/i, hint: 'Nexas OBD' },
  { regex: /esp32|electrif|bimmer/i, hint: 'ESP32 / Fahrzeug-Interface' },
  { regex: /obd|elm327|vlink|can[-_ ]?bus/i, hint: 'OBD2 BLE-Adapter' },
];

function classifyPeripheral(
  name: string | null,
  advertisedUuids: string[]
): { matchesObd: boolean; adapterHint: string | null } {
  const normAdv = advertisedUuids.map(normalizeUuid128);
  const customSvc = normalizeUuid128(BluetoothConstants.serviceUuid);

  if (normAdv.includes(customSvc)) {
    return { matchesObd: true, adapterHint: 'ESP32 Interface' };
  }

  for (const prof of KNOWN_BLE_PROFILES) {
    if (normAdv.includes(prof.serviceUuid)) {
      if (name) {
        for (const p of OBD_NAME_PATTERNS) {
          if (p.regex.test(name)) {
            return { matchesObd: true, adapterHint: p.hint };
          }
        }
      }
      return { matchesObd: true, adapterHint: prof.label };
    }
  }

  if (name) {
    for (const p of OBD_NAME_PATTERNS) {
      if (p.regex.test(name)) {
        return { matchesObd: true, adapterHint: p.hint };
      }
    }
  }

  return { matchesObd: false, adapterHint: null };
}

function canWrite(c: Characteristic): boolean {
  return (
    c.properties.includes('writeWithoutResponse') || c.properties.includes('write')
  );
}

function canNotify(c: Characteristic): boolean {
  return c.properties.includes('notify') || c.properties.includes('indicate');
}

interface ResolvedGattChannel {
  label: string;
  serviceUuid: string;
  writeUuid: string;
  notifyUuid: string;
  withResponse: boolean;
}

/** Wählt anhand der gefundenen GATT-Services automatisch das passende Kanalpaar. */
export function resolveGattChannel(services: Service[]): ResolvedGattChannel | null {
  const customProfile: KnownBleProfile = {
    label: 'ESP32 Interface',
    serviceUuid: normalizeUuid128(BluetoothConstants.serviceUuid),
    writeUuids: [normalizeUuid128(BluetoothConstants.writeCharacteristicUuid)],
    notifyUuids: [normalizeUuid128(BluetoothConstants.notifyCharacteristicUuid)],
  };

  if (BluetoothConstants.adapterMode === 'manual') {
    return {
      label: 'Manuelle UUIDs',
      serviceUuid: customProfile.serviceUuid,
      writeUuid: customProfile.writeUuids[0],
      notifyUuid: customProfile.notifyUuids[0],
      withResponse: BluetoothConstants.writeWithResponse,
    };
  }

  const candidates = [customProfile, ...KNOWN_BLE_PROFILES];

  // 1. Bekannte Adapter-Profile (ESP32, OBDLink CX, Vgate, Veepeak, NUS, ISSC …) prüfen
  for (const prof of candidates) {
    const svc = services.find((s) => normalizeUuid128(s.uuid) === prof.serviceUuid);
    if (!svc) continue;

    const chars = svc.characteristics ?? [];
    let notifyChar: Characteristic | undefined;
    for (const nu of prof.notifyUuids) {
      const found = chars.find((c) => normalizeUuid128(c.uuid) === nu && canNotify(c));
      if (found) {
        notifyChar = found;
        break;
      }
    }
    if (!notifyChar) {
      notifyChar = chars.find(canNotify);
    }

    let writeChar: Characteristic | undefined;
    for (const wu of prof.writeUuids) {
      const found = chars.find((c) => normalizeUuid128(c.uuid) === wu && canWrite(c));
      if (found) {
        writeChar = found;
        break;
      }
    }
    if (!writeChar) {
      writeChar = chars.find(canWrite);
    }

    if (notifyChar && writeChar) {
      const prefersNoResp = writeChar.properties.includes('writeWithoutResponse');
      return {
        label: prof.label,
        serviceUuid: svc.uuid,
        writeUuid: writeChar.uuid,
        notifyUuid: notifyChar.uuid,
        withResponse: !prefersNoResp,
      };
    }
  }

  // 2. Generischer GATT-UART-Fallback für unbekannte BLE-OBD-Stecker
  for (const svc of services) {
    const normSvc = normalizeUuid128(svc.uuid);
    if (SYSTEM_SERVICE_PREFIXES.some((prefix) => normSvc.startsWith(prefix))) {
      continue;
    }
    const chars = svc.characteristics ?? [];
    const notifyChar = chars.find(canNotify);
    const writeChar =
      chars.find((c) => c.uuid !== notifyChar?.uuid && canWrite(c)) ??
      chars.find(canWrite);

    if (notifyChar && writeChar) {
      const prefersNoResp = writeChar.properties.includes('writeWithoutResponse');
      return {
        label: `Auto-GATT (${normSvc.slice(4, 8).toUpperCase()})`,
        serviceUuid: svc.uuid,
        writeUuid: writeChar.uuid,
        notifyUuid: notifyChar.uuid,
        withResponse: !prefersNoResp,
      };
    }
  }

  return null;
}

export type BluetoothState =
  | 'idle'
  | 'scanning'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'failed';

export interface FoundPeripheral {
  id: string;
  name: string | null;
  rssi: number;
  matchesService: boolean;
  adapterHint: string | null;
}

/** BleManager-Klasse lazily geladen (nur bei Nutzung des Moduls). */
type BleManagerType = typeof import('expo-ble-kit').BleManager;
let BleManagerCtor: BleManagerType | null = null;

async function getBleManager(): Promise<BleManagerType> {
  if (!BleManagerCtor) {
    const mod = await import('expo-ble-kit');
    BleManagerCtor = mod.BleManager;
  }
  return BleManagerCtor;
}

function encodeAscii(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

/** Verwaltet Scan, automatische Adapter-Erkennung, Verbindung und Byte-Verkehr. */
export class BluetoothManager {
  state: BluetoothState = 'idle';
  foundPeripherals: FoundPeripheral[] = [];
  lastError: string | null = null;
  /** Im Auto-Modus filtert dieser Schalter auf erkannte OBD-/ESP32-Adapter (abschaltbar für alle BLE-Geräte). */
  filterByService = true;
  /** Zuletzt erkannter GATT-Adaptertyp (z. B. „OBDLink / Vgate (FFF0)" oder „ESP32 Interface"). */
  detectedProfileLabel: string | null = null;

  /** Adapter-Gedächtnis: der einmal gewählte Adapter wird persistiert. */
  preferredAdapter: AdapterPreference | null = null;
  private preferredLoaded = false;
  private autoConnectTimer: ReturnType<typeof setTimeout> | null = null;

  /** Wird aufgerufen, wenn das Interface Daten (AT-Antwort) sendet. */
  onDataReceived: ((data: Uint8Array) => void) | null = null;
  /** Wird aufgerufen, wenn die Verbindung verändert wird (0=getrennt, 1=verbunden). */
  onConnectionChanged: ((code: number) => void) | null = null;

  private device: Peripheral | null = null;
  private activeChannel: ResolvedGattChannel | null = null;
  private session: ScanSession | null = null;
  private connectionListener: Subscription | null = null;
  private notifySubscription: CharacteristicSubscription | null = null;
  private listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }

  /** Name des verbundenen Interfaces (für Log-Meldungen). */
  get connectedPeripheralName(): string | null {
    const base = this.device?.name ?? null;
    if (base && this.detectedProfileLabel) {
      return `${base} (${this.detectedProfileLabel})`;
    }
    return base ?? this.detectedProfileLabel;
  }

  get connectedRawName(): string | null {
    return this.device?.name ?? null;
  }

  get connectedPeripheralId(): string | null {
    return this.device?.id ?? null;
  }

  setFilterByService(enabled: boolean): void {
    this.filterByService = enabled;
    this.emit();
  }

  setAdapterMode(mode: BluetoothAdapterMode): void {
    BluetoothConstants.adapterMode = mode;
    this.emit();
  }

  /** Lädt das gespeicherte Adapter-Gedächtnis (einmalig pro App-Start). */
  async loadPreferredAdapter(): Promise<AdapterPreference | null> {
    if (this.preferredLoaded) {
      return this.preferredAdapter;
    }
    this.preferredAdapter = await AdapterPreferences.load();
    this.preferredLoaded = true;
    this.emit();
    return this.preferredAdapter;
  }

  /** Speichert den erfolgreich verbundenen Adapter als neuen Standard. */
  private async savePreferredAdapter(): Promise<void> {
    if (!this.device) return;
    const pref: AdapterPreference = {
      id: this.device.id,
      name: this.device.name ?? null,
      adapterHint: this.detectedProfileLabel,
      savedAt: Date.now(),
    };
    this.preferredAdapter = pref;
    this.preferredLoaded = true;
    await AdapterPreferences.save(pref);
  }

  /** Vergisst den gespeicherten Adapter. */
  async clearPreferredAdapter(): Promise<void> {
    this.preferredAdapter = null;
    this.preferredLoaded = true;
    await AdapterPreferences.clear();
    this.emit();
  }

  /**
   * Auto-Connect: nach App-Start (oder Rückkehr in den Vordergrund) prüft die
   * App, ob ein Adapter im Gedächtnis liegt. Ist einer gespeichert, wird nach
   * BT-Permission automatisch gesucht und der gespeicherte Adapter verbunden –
   * ohne dass der Nutzer die Auswahl öffnen muss.
   */
  async autoConnectToPreferred(): Promise<void> {
    this.stopAutoConnectTimer();

    const pref = await this.loadPreferredAdapter();
    if (!pref) {
      return; // Kein gespeicherter Adapter – kein Auto-Connect möglich
    }
    const autoEnabled = await AdapterPreferences.isAutoConnectEnabled();
    if (!autoEnabled) {
      return;
    }

    if (this.state === 'connected' || this.state === 'connecting') {
      return; // bereits verbunden / verbunden wird
    }

    const granted = await this.requestPermissions();
    if (!granted) {
      return;
    }

    this.notifyState('scanning');
    await this.startScanning();

    // Den gespeicherten Adapter absuchen: solange scannen, bis er gefunden
    // wird oder das Zeitlimit (60 s) ohne Erfolg abgelaufen ist.
    this.autoConnectTimer = setTimeout(() => {
      void this.pollForPreferredAdapter(pref.id, 0);
    }, 1000);
  }

  private async pollForPreferredAdapter(
    preferredId: string,
    attempts: number
  ): Promise<void> {
    if (this.state === 'connected' || this.state === 'connecting') {
      this.stopScanning();
      return;
    }

    const found = this.foundPeripherals.find((p) => p.id === preferredId);
    if (found) {
      this.stopScanning();
      telemetryLogger.recordBleEvent(
        `Auto-Connect: gespeicherter Adapter "${found.name ?? preferredId.slice(0, 8)}" erkannt - Verbindung wird aufgebaut`,
        undefined,
        'info'
      );
      await this.connect(preferredId);
      return;
    }

    if (attempts >= 60) {
      // 60 Sekunden ohne Treffer: Scan beenden, normale manuelle Auswahl bleibt
      this.stopScanning();
      this.notifyState('idle');
      return;
    }

    this.autoConnectTimer = setTimeout(() => {
      void this.pollForPreferredAdapter(preferredId, attempts + 1);
    }, 1000);
  }

  private stopAutoConnectTimer(): void {
    if (this.autoConnectTimer) {
      clearTimeout(this.autoConnectTimer);
      this.autoConnectTimer = null;
    }
  }

  private notifyState(state: BluetoothState): void {
    this.state = state;
    this.emit();
  }

  private async waitForPoweredOn(
    BleManager: BleManagerType,
    timeoutMs = 3500
  ): Promise<boolean> {
    if (BleManager.state === 'poweredOn') {
      return true;
    }
    if (
      BleManager.state === 'poweredOff' ||
      BleManager.state === 'unauthorized' ||
      BleManager.state === 'unsupported'
    ) {
      return false;
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ready: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        sub.remove();
        resolve(ready);
      };

      const sub = BleManager.addStateListener((st) => {
        if (st === 'poweredOn') {
          finish(true);
        } else if (
          st === 'poweredOff' ||
          st === 'unauthorized' ||
          st === 'unsupported'
        ) {
          finish(false);
        }
      });

      const timer = setTimeout(() => {
        finish(BleManager.state === 'poweredOn');
      }, timeoutMs);
    });
  }

  // MARK: - Permissions & Scan

  async requestPermissions(): Promise<boolean> {
    try {
      const BleManager = await getBleManager();
      const permissions = await BleManager.requestPermissionsAsync();
      const granted =
        permissions.scan === 'granted' && permissions.connect === 'granted';
      if (!granted) {
        this.lastError = 'Die Bluetooth-Genehmigung wurde nicht erteilt.';
        this.emit();
        return false;
      }

      const ready = await this.waitForPoweredOn(BleManager);
      if (!ready) {
        const st = BleManager.state;
        this.lastError =
          st === 'poweredOff'
            ? 'Bluetooth ist ausgeschaltet. Bitte Bluetooth aktivieren.'
            : st === 'unsupported'
              ? 'Bluetooth LE wird auf diesem Gerät nicht unterstützt.'
              : `Bluetooth ist nicht bereit (${st}).`;
        this.emit();
        return false;
      }

      this.lastError = null;
      this.emit();
      return true;
    } catch (err) {
      this.lastError =
        err instanceof Error ? err.message : 'Bluetooth-Fehler beim Start.';
      this.emit();
      return false;
    }
  }

  async startScanning(): Promise<void> {
    this.stopScanning();
    this.foundPeripherals = [];
    this.lastError = null;
    this.notifyState('scanning');

    try {
      const BleManager = await getBleManager();
      const isManualStrict =
        BluetoothConstants.adapterMode === 'manual' && this.filterByService;
      const manualTarget = normalizeUuid128(BluetoothConstants.serviceUuid);

      // Im Auto-Modus ohne restriktiven Hardware-UUID-Filter scannen, damit sowohl
      // ESP32 (auch ohne UUID im Advertisement) als auch OBDLink/Vgate/Veepeak erscheinen.
      this.session = BleManager.startScan(
        isManualStrict
          ? { services: [manualTarget], allowDuplicates: false }
          : { allowDuplicates: false },
        (results) => {
          let changed = false;
          const next = [...this.foundPeripherals];

          for (const r of results) {
            if (
              BluetoothConstants.preferredName &&
              r.name !== BluetoothConstants.preferredName
            ) {
              continue;
            }

            const advertised = r.serviceUUIDs ?? [];
            const { matchesObd, adapterHint } =
              BluetoothConstants.adapterMode === 'manual'
                ? {
                    matchesObd:
                      isManualStrict ||
                      advertised.map(normalizeUuid128).includes(manualTarget),
                    adapterHint: 'Manuelles Profil',
                  }
                : classifyPeripheral(r.name, advertised);

            if (this.filterByService && !matchesObd) {
              continue;
            }
            if (!this.filterByService && !matchesObd && !r.name) {
              continue;
            }

            const existingIdx = next.findIndex((p) => p.id === r.id);
            const item: FoundPeripheral = {
              id: r.id,
              name: r.name,
              rssi: r.rssi ?? -100,
              matchesService: matchesObd,
              adapterHint,
            };

            if (existingIdx >= 0) {
              const prev = next[existingIdx];
              if (
                prev.name !== item.name ||
                prev.rssi !== item.rssi ||
                prev.matchesService !== item.matchesService ||
                prev.adapterHint !== item.adapterHint
              ) {
                next[existingIdx] = item;
                changed = true;
              }
            } else {
              next.push(item);
              changed = true;
            }
          }

          if (changed) {
            next.sort((a, b) => {
              if (a.matchesService !== b.matchesService) {
                return a.matchesService ? -1 : 1;
              }
              return b.rssi - a.rssi;
            });
            this.foundPeripherals = next;
            this.emit();
          }
        },
        (error) => {
          this.session = null;
          if (error) {
            this.lastError = error.message;
            this.notifyState(this.state === 'connected' ? 'connected' : 'idle');
          }
        }
      );
    } catch (err) {
      this.session = null;
      this.lastError =
        err instanceof Error ? err.message : 'Scan konnte nicht gestartet werden.';
      this.notifyState('idle');
    }
  }

  stopScanning(): void {
    try {
      this.session?.stop();
    } catch {
      // ignore
    }
    this.session = null;
    if (this.state === 'scanning') {
      this.notifyState('idle');
    }
  }

  // MARK: - Connect / Disconnect (inkl. automatischer GATT-Erkennung)

  async connect(peripheralId: string): Promise<void> {
    this.stopScanning();
    await this.cleanupConnection();
    this.lastError = null;
    this.detectedProfileLabel = null;
    this.notifyState('connecting');

    try {
      const BleManager = await getBleManager();
      const peripheral = BleManager.getPeripheral(peripheralId);
      this.device = peripheral;

      // 1. Verbindung aufbauen & vollständige GATT-Services/Characteristics entdecken
      await peripheral.connect({ reconnect: { maxAttempts: 3 } });
      let discoveredServices = peripheral.services;
      if (
        !discoveredServices ||
        discoveredServices.length === 0 ||
        discoveredServices.every((s) => !s.characteristics || s.characteristics.length === 0)
      ) {
        discoveredServices = await peripheral.discover();
      }

      // 2. Passendes GATT-Profil automatisch auflösen (ESP32, OBDLink, Vgate, Veepeak, NUS …)
      const resolved = resolveGattChannel(discoveredServices) ?? {
        label: 'Standard-UUIDs',
        serviceUuid: BluetoothConstants.serviceUuid.trim(),
        writeUuid: BluetoothConstants.writeCharacteristicUuid.trim(),
        notifyUuid: BluetoothConstants.notifyCharacteristicUuid.trim(),
        withResponse: BluetoothConstants.writeWithResponse,
      };
      this.activeChannel = resolved;
      this.detectedProfileLabel = resolved.label;

      telemetryLogger.recordGattDiscovery(
        peripheral.name,
        (discoveredServices ?? []).map((svc) => ({
          uuid: svc.uuid,
          characteristics: (svc.characteristics ?? []).map((ch) => ({
            uuid: ch.uuid,
            properties: [...ch.properties],
          })),
        })),
        resolved.label
      );

      // 3. ZUERST Notify-Characteristic abonnieren, BEVOR OBDEngine 'ATD' sendet!
      this.notifySubscription = await peripheral.subscribe(
        resolved.serviceUuid,
        resolved.notifyUuid,
        (value) => {
          this.onDataReceived?.(value);
        }
      );

      // 4. Spätere Verbindungsänderungen überwachen
      let initialNotified = true;
      this.connectionListener = peripheral.addConnectionStateListener((connState) => {
        if (connState === 'connected') {
          if (!initialNotified) {
            initialNotified = true;
            this.notifyState('connected');
            this.onConnectionChanged?.(1);
          }
        } else if (connState === 'disconnected') {
          initialNotified = false;
          this.notifyState('disconnected');
          this.onConnectionChanged?.(0);
          this.device = null;
          this.activeChannel = null;
        } else if (connState === 'reconnecting') {
          initialNotified = false;
          this.notifyState('connecting');
        }
      });

      // 5. Erst jetzt als verbunden melden -> startet OBDEngine.beginInitSequence()
      this.notifyState('connected');
      this.onConnectionChanged?.(1);
      await this.savePreferredAdapter();
    } catch (err) {
      this.lastError =
        err instanceof Error ? err.message : 'Verbindung fehlgeschlagen.';
      telemetryLogger.recordBleEvent(
        `BLE-Verbindung fehlgeschlagen (${peripheralId.slice(0, 8)}): ${this.lastError}`,
        undefined,
        'error'
      );
      await this.cleanupConnection();
      this.notifyState('failed');
      this.onConnectionChanged?.(0);
    }
  }

  private async cleanupConnection(): Promise<void> {
    this.stopAutoConnectTimer();
    try {
      this.notifySubscription?.remove();
    } catch {
      // ignore
    }
    this.notifySubscription = null;

    try {
      this.connectionListener?.remove();
    } catch {
      // ignore
    }
    this.connectionListener = null;
    this.activeChannel = null;

    if (this.device) {
      try {
        await this.device.disconnect();
      } catch {
        // ignore
      }
      this.device = null;
    }
  }

  async disconnect(): Promise<void> {
    this.stopScanning();
    await this.cleanupConnection();
    this.notifyState('disconnected');
    this.onConnectionChanged?.(0);
  }

  // MARK: - Write (AT-Befehle zum Interface)

  async send(command: string): Promise<void> {
    if (!this.device || this.state !== 'connected') {
      return;
    }
    const svc =
      this.activeChannel?.serviceUuid ?? BluetoothConstants.serviceUuid.trim();
    const writeChar =
      this.activeChannel?.writeUuid ?? BluetoothConstants.writeCharacteristicUuid.trim();
    const withResp =
      this.activeChannel?.withResponse ?? BluetoothConstants.writeWithResponse;

    const payload = encodeAscii(command + '\r');
    try {
      await this.device.write(svc, writeChar, payload, { withResponse: withResp });
    } catch {
      try {
        await this.device?.write(svc, writeChar, payload, { withResponse: !withResp });
      } catch {
        // Einzelne Write-Fehler tolerieren
      }
    }
  }
}

/** Singleton für die App. */
export const bluetoothManager = new BluetoothManager();
