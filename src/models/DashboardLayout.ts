import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type DashboardTab = 'car' | 'battery' | 'charger';
export type CardSize = 'small' | 'large';
export type CardKind =
  | 'signal'
  | 'vin'
  | 'chargingState'
  | 'chargerFinishTime'
  | 'acCompressor'
  | 'airRecirc';

/**
 * Kategorisierung der Kacheln (Ordnung im Dashboard):
 * - `final`:   funktioniert, Bedeutung gesichert (ISTA/Logs bestätigt)
 * - `unknown`: Werte kommen, aber die Bedeutung ist nicht bestätigt → gelb „unsicher"
 * - `missing`: Quelle/DID noch nicht gefunden (NACK oder noch nicht zugeordnet)
 */
export type CardCategory = 'final' | 'unknown' | 'missing';

/** Anzeigereihenfolge der Kategorien (Final oben). */
export const CATEGORY_ORDER: CardCategory[] = ['final', 'unknown', 'missing'];

export const CATEGORY_META: Record<
  CardCategory,
  { label: string; hint: string }
> = {
  final: {
    label: '✅ FINAL — gesicherte Werte',
    hint: 'funktioniert, Bedeutung bestätigt',
  },
  unknown: {
    label: '⚠ UNSICHER — Wert da, Bedeutung unbelegt',
    hint: 'gelb = wir wissen (noch), was der Wert wirklich ist',
  },
  missing: {
    label: '🔍 NICHT GEFUNDEN — Quelle gesucht',
    hint: 'wartet auf ISTA / richtiges DID',
  },
};

export interface CardCatalogItem {
  id: string;
  label: string;
  unit: string;
  digits: number;
  kind: CardKind;
  category: CardCategory;
  defaultTab: DashboardTab;
  defaultSize: CardSize;
  /** Akzentfarbe im Groß-Modus (z. B. Geschwindigkeit / Ladezustand). */
  heroAccent?: boolean;
}

export interface CardPlacement {
  id: string;
  tab: DashboardTab;
  size: CardSize;
  hidden?: boolean;
}

export type HvacSourceMode = 'auto' | 'bmw_ihka' | 'esp32' | 'custom';
export type VehicleProfileMode = 'auto' | 'gen3_4' | 'gen5';
export type PressureFormula = 'ihka_d8d9' | 'u16_div10' | 'u8_div5' | 'u8_raw';
export type EvapFormula = 'ihka_evap' | 'temp_div2_m40' | 's16_div10';

export interface HvacConfig {
  mode: HvacSourceMode;
  pressureAddress: string;
  pressurePid: string;
  pressureFormula: PressureFormula;
  evapAddress: string;
  evapPid: string;
  evapFormula: EvapFormula;
}

export const DEFAULT_HVAC_CONFIG: HvacConfig = {
  mode: 'auto',
  pressureAddress: '678',
  pressurePid: '22 D8 D9',
  pressureFormula: 'ihka_d8d9',
  evapAddress: '678',
  evapPid: '22 D8 D7',
  evapFormula: 'ihka_evap',
};

/**
 * Temporäre Diagnose-Probe-Kacheln: jede feuert ein festes DID an einer festen
 * CAN-Adresse ab und zeigt den Rohwert (Byte 0) an. Zweck: in einem Fahrversuch
 * alle Kandidat-Quellen für Kompressor-Druck / Verdampfertemp gleichzeitig
 * abfragen und erkennen, welche das ECU beantwortet (REST der Bytes geht via
 * Debug-Log-Raw-Hex an den FTP-Server). Nach Identifizieren der wirken DIDs
 * wieder entfernbar.
 */
export interface ProbeTile {
  id: string; // Signal-ID, z. B. "probe_678_D8D9"
  label: string; // Kachel-Label
  request: string; // OBD-Request, z. B. "22 D8 D9"
  address: string; // CAN-Adresse, z. B. "678"
  unit: string; // Anzeigeeinheit
  digits: number; // Nachkommastellen
}

export const PROBE_TILES: ProbeTile[] = [
  // ── PROBE-SET AC-FOKUS (Stand 07.12.2026, Build 100020) ────────────────
  // PRIMÄRZIEL: Kältemittel-Hochdruck [bar] + alle findbaren Klima-Temperaturen.
  // Session BBEE (100019): 640 D900/901/902/904/912/913/914 = NRC 49 → raus.
  // 640 D903 = OK (raw=1) → BEHALTEN (neuen Nachbarn von D906 beobachten).
  // 678 D8D7/D8D9 tot; DE85–87@615 = OBC (kein Klima).
  // Noch offen (Batch-Reihenfolge = Priorität): D906, D85B/D85D/D85E (Evap-
  // Kandidaten neben D85C), D8C6/C7/DB, D92B/D932, D96B, DEAE.
  // Rotation: alle 3 Zyklen × 8 Slots (siehe OBDEngine PROBE_EVERY).

  // ── ① BDC 640 — Druck-Sensor-Host: lebend neben D906 ──────────────────
  { id: 'probe_640_D903', label: 'BDC 640 D903', request: '22 D9 03', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D906', label: 'BDC 640 D906', request: '22 D9 06', address: '640', unit: 'raw', digits: 0 },

  // ── ② IHKA 678 — Evap-/Klima-Nachbarn von D85C (Kabine) ───────────────
  { id: 'probe_678_D85B', label: 'Klima 678 D85B', request: '22 D8 5B', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D85D', label: 'Klima 678 D85D', request: '22 D8 5D', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D85E', label: 'Klima 678 D85E', request: '22 D8 5E', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C6', label: 'Klima 678 D8C6', request: '22 D8 C6', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C7', label: 'Klima 678 D8C7', request: '22 D8 C7', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8DB', label: 'Klima 678 D8DB', request: '22 D8 DB', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D92B', label: 'Klima 678 D92B', request: '22 D9 2B', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D932', label: 'Klima 678 D932', request: '22 D9 32', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D96B', label: 'Klima 678 D96B', request: '22 D9 6B', address: '678', unit: 'raw', digits: 0 },

  // ── ③ Optional EME 61A — DEAE (bewegt sich, Beobachter) ─────────────────
  { id: 'probe_61A_DEAE', label: 'EME 61A DEAE', request: '22 DE AE', address: '61A', unit: 'raw', digits: 0 },
];

/**
 * Vollständiger Katalog aller Dashboard-Kästchen.
 * Reihenfolge innerhalb eines defaultTab entspricht dem Werks-Layout.
 */
export const CARD_CATALOG: CardCatalogItem[] = [
  // ── Standard-Tab: Car ──────────────────────────────────────
  {
    id: 'speed',
    category: 'final',
    label: 'Geschwindigkeit',
    unit: 'km/h',
    digits: 0,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'large',
    heroAccent: true,
  },
  {
    id: 'auTemp',
    category: 'final',
    label: 'Außentemperatur',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'interiorTemp',
    category: 'final',
    label: 'Innenraumtemp.',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'acPressure',
    category: 'missing',
    label: 'Klimakompressor Druck (HD)',
    unit: 'bar',
    digits: 1,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'evapTemp',
    category: 'unknown',
    label: 'Verdampfer- / Kältemitteltemp.',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'acCompressor',
    category: 'final',
    label: 'Klimakompressor',
    unit: '',
    digits: 0,
    kind: 'acCompressor',
    defaultTab: 'car',
    defaultSize: 'small',
    heroAccent: true,
  },
  {
    id: 'airRecirc',
    category: 'final',
    label: 'Lüftung / Umluft',
    unit: '',
    digits: 0,
    kind: 'airRecirc',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'auxPower',
    category: 'final',
    label: 'Verbraucher-Leistung',
    unit: 'kW',
    digits: 2,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    // 05.12 18:46 Build 100013: 61A DEA6 (OBDb I3_EM_T_1/T2) liefert plausible
    // Werte (13.5 °C bei Außentemp −1.5). Did-Identität BMW-offiziell → final.
    id: 'motorTemp',
    label: 'Motortemperatur',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    category: 'final',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    // 12.12.2026 Probe: Zweiter Maschinensensor 61A DEA6 Slot2 (OBDb
    // I3_EM_T_2, "Drive motor temperature 2", ×39/2500 wie T1). Grund: T1
    // stieg nachts beim Laden an (Wärmeeintrag über EME-Elektronik vermutet)
    // → T1/T2-Vergleich trennt Sensorlage vs. Maschinen-/Loop-Erwärmung.
    id: 'motorTemp2',
    label: 'Motortemperatur 2',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    category: 'unknown',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    // 05.12 Build 100013: pollt 61A DE8C (OBDb: Inverter/DC-DC/OBC/EME-Temps).
    // 06.12 Session 22:39: stabile 10–16 °C-Plausibilität bei ×39/2500, keine
    // Spikes → User-Bestätigung: Kategorie final.
    id: 'motorTempEME',
    label: 'EME Inverter/Board',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    category: 'final',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'vin',
    category: 'final',
    label: 'VIN',
    unit: '',
    digits: 0,
    kind: 'vin',
    defaultTab: 'car',
    defaultSize: 'large',
  },

  // ── Standard-Tab: Batterie ─────────────────────────────────
  {
    id: 'soc',
    category: 'final',
    label: 'SOC Netto',
    unit: '%',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'socHv',
    category: 'final',
    label: 'SOC Brutto',
    unit: '%',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'soh',
    category: 'final',
    label: 'SOH',
    unit: '%',
    digits: 0,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    // OBDb I3_ODO1 (660 D10D): u32 BE km. Ab 100013 gepollt; unknown bis
    // Verifikation gegen Kombi-Anzeige.
    id: 'odometer',
    label: 'Kilometerstand',
    unit: 'km',
    digits: 0,
    kind: 'signal',
    category: 'unknown',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'rangeElectric',
    category: 'final',
    label: 'Reichweite',
    unit: 'km',
    digits: 0,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryVoltage',
    category: 'final',
    label: 'Spannung',
    unit: 'V',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    // OBDb I3_OBC_KL30_V (615/22 DE 86 byte6÷10). Roh sess_new15: 14.6 V.
    // User-Bestätigung am live Fahrzeug: Wert stimmt → final.
    id: 'volt12',
    category: 'final',
    label: '12V-Bordnetz',
    unit: 'V',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryCurrent',
    category: 'final',
    label: 'Strom',
    unit: 'A',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryPower',
    category: 'final',
    label: 'Leistung',
    unit: 'kW',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'drivePower',
    category: 'final',
    label: 'Antriebsleistung',
    unit: 'kW',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryCapacity',
    category: 'final',
    label: 'Kapazität',
    unit: 'Ah',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryTempMin',
    category: 'final',
    label: 'Batt.-Temp. Min',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryTempMax',
    category: 'final',
    label: 'Batt.-Temp. Max',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryTempAvg',
    category: 'final',
    label: 'Batt.-Temp. Ø',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'cellVoltageMin',
    category: 'final',
    label: 'Zellspannung Min',
    unit: 'V',
    digits: 3,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'cellVoltageMax',
    category: 'final',
    label: 'Zellspannung Max',
    unit: 'V',
    digits: 3,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'cellVoltageAvg',
    category: 'final',
    label: 'Zellspannung Ø',
    unit: 'V',
    digits: 3,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },

  // ── Standard-Tab: Ladegerät ────────────────────────────────
  {
    id: 'chargingState',
    category: 'final',
    label: 'Ladezustand',
    unit: '',
    digits: 0,
    kind: 'chargingState',
    defaultTab: 'charger',
    defaultSize: 'large',
    heroAccent: true,
  },
  {
    id: 'chargerPower',
    category: 'final',
    label: 'Ladeleistung',
    unit: 'kW',
    digits: 1,
    kind: 'signal',
    defaultTab: 'charger',
    defaultSize: 'small',
  },
  {
    id: 'chargerVoltage1',
    category: 'final',
    label: 'Ph1-Spannung',
    unit: 'V',
    digits: 1,
    kind: 'signal',
    defaultTab: 'charger',
    defaultSize: 'small',
  },
  {
    id: 'chargerCurrent1',
    category: 'final',
    label: 'Ph1-Strom',
    unit: 'A',
    digits: 1,
    kind: 'signal',
    defaultTab: 'charger',
    defaultSize: 'small',
  },
  {
    id: 'chargerFinishTime',
    category: 'final',
    label: 'Ladeende',
    unit: '',
    digits: 0,
    kind: 'chargerFinishTime',
    defaultTab: 'charger',
    defaultSize: 'small',
  },

  // ── Temporäre Diagnose-Probe-Kacheln (Klima-Korrektur) ─────
  // Jede Kachel feuert ein festes DID ab und zeigt Byte 0 als Rohwert.
  // Nach Identifizieren der wirken Klima-Quellen wieder entfernbar.
  ...PROBE_TILES.map((p) => ({
    id: p.id,
    label: p.label,
    unit: p.unit,
    digits: p.digits,
    kind: 'signal' as const,
    category: 'unknown' as const,
    defaultTab: 'car' as const,
    defaultSize: 'small' as const,
  })),
];

const CATALOG_MAP: Record<string, CardCatalogItem> = {};
for (const item of CARD_CATALOG) {
  CATALOG_MAP[item.id] = item;
}

export function getCardCatalogItem(id: string): CardCatalogItem | undefined {
  return CATALOG_MAP[id];
}

export function createDefaultPlacements(): CardPlacement[] {
  return CARD_CATALOG.filter((item) => !item.id.startsWith('probe_')).map((item) => ({
    id: item.id,
    tab: item.defaultTab,
    size: item.defaultSize,
    hidden: false,
  }));
}

export interface DashboardSnapshot {
  placements: CardPlacement[];
  hvacConfig: HvacConfig;
  vehicleProfile: VehicleProfileMode;
  editMode: boolean;
  loaded: boolean;
}

interface PersistedDataV1 {
  version: 1;
  placements: CardPlacement[];
  hvacConfig: HvacConfig;
  vehicleProfile?: VehicleProfileMode;
}

const STORAGE_FILE_NAME = 'dashboard-config-v1.json';
const WEB_STORAGE_KEY = 'electrified_dashboard_config_v1';
/**
 * Primärer Schlüssel in AsyncStorage (überlebt App-Updates zuverlässig,
 * gleicher Store wie Bluetooth-Adapter-Präferenzen). Die JSON-Datei unter
 * documentDirectory bleibt als Zweit-Speicher/Migration von älteren Builds.
 */
const ASYNC_STORAGE_KEY = 'bimmerlive.dashboard-config.v1';

async function readFilePersisted(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(WEB_STORAGE_KEY);
      }
      return null;
    }
    const fs = await import('expo-file-system/legacy');
    if (!fs.documentDirectory) return null;
    const path = fs.documentDirectory + STORAGE_FILE_NAME;
    const info = await fs.getInfoAsync(path);
    if (!info.exists) return null;
    return await fs.readAsStringAsync(path);
  } catch {
    return null;
  }
}

async function writeFilePersisted(raw: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(WEB_STORAGE_KEY, raw);
      }
      return;
    }
    const fs = await import('expo-file-system/legacy');
    if (!fs.documentDirectory) return;
    const path = fs.documentDirectory + STORAGE_FILE_NAME;
    await fs.writeAsStringAsync(path, raw);
  } catch {
    // Datei-Fehler tolerieren – AsyncStorage ist Primärquelle
  }
}

/**
 * Liest Dashboard-Config: zuerst AsyncStorage, dann alte Datei.
 * Findet nur die Datei (z. B. frisches Update, noch nie nach AsyncStorage
 * gemigriert), wird sie nach AsyncStorage migriert, damit der nächste
 * Start nicht wieder Defaults lädt.
 */
async function readPersistedJson(): Promise<string | null> {
  try {
    const fromAsync = await AsyncStorage.getItem(ASYNC_STORAGE_KEY);
    if (fromAsync) return fromAsync;
  } catch {
    // AsyncStorage-Fehler → weiter auf Datei prüfen
  }

  const fromFile = await readFilePersisted();
  if (fromFile) {
    try {
      await AsyncStorage.setItem(ASYNC_STORAGE_KEY, fromFile);
    } catch {
      // Migration fehlgeschlagen – Datei-Inhalt trotzdem verwenden
    }
    return fromFile;
  }
  return null;
}

/** Schreibt in AsyncStorage (primär) und parallel in die alte Datei (Backup). */
async function writePersistedJson(raw: string): Promise<void> {
  try {
    await AsyncStorage.setItem(ASYNC_STORAGE_KEY, raw);
  } catch {
    // In-Memory bleibt aktiv; nächster Speicherversuch erneut
  }
  await writeFilePersisted(raw);
}

function sanitizeAddress(addr: string, fallback: string): string {
  const cleaned = addr.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
  return cleaned.length === 3 ? cleaned : fallback;
}

function sanitizePid(pid: string, fallback: string): string {
  const hex = pid.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
  if (hex.length === 6 && hex.startsWith('22')) {
    return `${hex.slice(0, 2)} ${hex.slice(2, 4)} ${hex.slice(4, 6)}`;
  }
  if (hex.length === 4) {
    return `22 ${hex.slice(0, 2)} ${hex.slice(2, 4)}`;
  }
  return fallback;
}

function normalizePlacements(saved: unknown): CardPlacement[] {
  if (!Array.isArray(saved)) return createDefaultPlacements();

  const validTabs = new Set<DashboardTab>(['car', 'battery', 'charger']);
  const validSizes = new Set<CardSize>(['small', 'large']);
  const seen = new Set<string>();
  const result: CardPlacement[] = [];

  for (const entry of saved) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Partial<CardPlacement>;
    if (!raw.id || typeof raw.id !== 'string' || !CATALOG_MAP[raw.id] || seen.has(raw.id)) {
      continue;
    }
    seen.add(raw.id);
    const cat = CATALOG_MAP[raw.id];
    result.push({
      id: raw.id,
      tab: raw.tab && validTabs.has(raw.tab) ? raw.tab : cat.defaultTab,
      size: raw.size && validSizes.has(raw.size) ? raw.size : cat.defaultSize,
      hidden: Boolean(raw.hidden),
    });
  }

  // Neue Katalog-Karten (z. B. nach Updates) automatisch an passender Stelle ergänzen
  for (const cat of CARD_CATALOG) {
    if (!seen.has(cat.id)) {
      const item: CardPlacement = {
        id: cat.id,
        tab: cat.defaultTab,
        size: cat.defaultSize,
        hidden: false,
      };
      if (cat.defaultTab === 'car') {
        const vinIdx = result.findIndex((p) => p.id === 'vin' && p.tab === 'car');
        if (vinIdx >= 0) {
          result.splice(vinIdx, 0, item);
          continue;
        }
      }
      result.push(item);
    }
  }

  return result;
}

function normalizeHvacConfig(saved: unknown): HvacConfig {
  if (!saved || typeof saved !== 'object') return { ...DEFAULT_HVAC_CONFIG };
  const raw = saved as Partial<HvacConfig>;
  const validModes = new Set<HvacSourceMode>(['auto', 'bmw_ihka', 'esp32', 'custom']);
  const validPFormulas = new Set<PressureFormula>([
    'ihka_d8d9',
    'u16_div10',
    'u8_div5',
    'u8_raw',
  ]);
  const validEFormulas = new Set<EvapFormula>([
    'ihka_evap',
    'temp_div2_m40',
    's16_div10',
  ]);

  return {
    mode: raw.mode && validModes.has(raw.mode) ? raw.mode : DEFAULT_HVAC_CONFIG.mode,
    pressureAddress: sanitizeAddress(
      raw.pressureAddress ?? '',
      DEFAULT_HVAC_CONFIG.pressureAddress
    ),
    pressurePid: sanitizePid(raw.pressurePid ?? '', DEFAULT_HVAC_CONFIG.pressurePid),
    pressureFormula:
      raw.pressureFormula && validPFormulas.has(raw.pressureFormula)
        ? raw.pressureFormula
        : DEFAULT_HVAC_CONFIG.pressureFormula,
    evapAddress: sanitizeAddress(raw.evapAddress ?? '', DEFAULT_HVAC_CONFIG.evapAddress),
    evapPid: sanitizePid(raw.evapPid ?? '', DEFAULT_HVAC_CONFIG.evapPid),
    evapFormula:
      raw.evapFormula && validEFormulas.has(raw.evapFormula)
        ? raw.evapFormula
        : DEFAULT_HVAC_CONFIG.evapFormula,
  };
}

function normalizeVehicleProfile(saved: unknown): VehicleProfileMode {
  if (saved === 'gen3_4' || saved === 'gen5' || saved === 'auto') {
    return saved;
  }
  return 'auto';
}

export interface ResolvedCard extends CardCatalogItem {
  tab: DashboardTab;
  size: CardSize;
  hidden: boolean;
}

class DashboardConfigStore {
  private snapshot: DashboardSnapshot = {
    placements: createDefaultPlacements(),
    hvacConfig: { ...DEFAULT_HVAC_CONFIG },
    vehicleProfile: 'auto',
    editMode: false,
    loaded: false,
  };

  private listeners = new Set<() => void>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private initStarted = false;

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (!this.initStarted) {
      this.initStarted = true;
      void this.loadFromDisk();
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): DashboardSnapshot {
    return this.snapshot;
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }

  /** true, solange loadFromDisk noch läuft – verhindert, dass Defaults die gespeicherte Anordnung überschreiben. */
  private pendingPersistAfterLoad = false;

  private update(partial: Partial<DashboardSnapshot>, persist = true): void {
    this.snapshot = {
      ...this.snapshot,
      ...partial,
    };
    this.emit();
    if (persist) {
      if (!this.snapshot.loaded) {
        // Laden läuft noch: Persistenz aufschieben, statt Defaults zu schreiben.
        this.pendingPersistAfterLoad = true;
        return;
      }
      this.schedulePersist();
    }
  }

  private async loadFromDisk(): Promise<void> {
    let restored = false;
    const raw = await readPersistedJson();
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<PersistedDataV1>;
        this.update(
          {
            placements: normalizePlacements(parsed.placements),
            hvacConfig: normalizeHvacConfig(parsed.hvacConfig),
            vehicleProfile: normalizeVehicleProfile(parsed.vehicleProfile),
            loaded: true,
          },
          false
        );
        restored = true;
      } catch {
        restored = false;
      }
    }
    if (!restored) {
      this.update({ loaded: true }, false);
    }
    // Änderungen, die während des Ladens kamen, jetzt speichern.
    if (this.pendingPersistAfterLoad) {
      this.pendingPersistAfterLoad = false;
      this.schedulePersist();
    }
  }

  private schedulePersist(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      const payload: PersistedDataV1 = {
        version: 1,
        placements: this.snapshot.placements,
        hvacConfig: this.snapshot.hvacConfig,
        vehicleProfile: this.snapshot.vehicleProfile,
      };
      void writePersistedJson(JSON.stringify(payload));
    }, 180);
  }

  // MARK: - Edit Mode

  setEditMode(editMode: boolean): void {
    if (this.snapshot.editMode === editMode) return;
    this.update({ editMode }, false);
  }

  toggleEditMode(): void {
    this.update({ editMode: !this.snapshot.editMode }, false);
  }

  // MARK: - Abfragen je Tab

  getCardsForTab(tab: DashboardTab): ResolvedCard[] {
    const out: ResolvedCard[] = [];
    for (const p of this.snapshot.placements) {
      if (p.tab !== tab || p.hidden) continue;
      const cat = CATALOG_MAP[p.id];
      if (!cat) continue;
      out.push({
        ...cat,
        tab: p.tab,
        size: p.size,
        hidden: Boolean(p.hidden),
      });
    }
    // Kategorien-Ordnung: Final oben, dann Unsicher, dann Nicht gefunden.
    // stabile Sortierung → Reihenfolge innerhalb einer Kategorie bleibt erhalten.
    out.sort(
      (a, b) =>
        CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
    );
    return out;
  }

  getHiddenCards(): ResolvedCard[] {
    const out: ResolvedCard[] = [];
    for (const p of this.snapshot.placements) {
      if (!p.hidden) continue;
      const cat = CATALOG_MAP[p.id];
      if (!cat) continue;
      out.push({
        ...cat,
        tab: p.tab,
        size: p.size,
        hidden: true,
      });
    }
    return out;
  }

  // MARK: - Kästchen bearbeiten (Größe, Reihenfolge, Tab-Wechsel, Sichtbarkeit)

  toggleCardSize(id: string): void {
    const next = this.snapshot.placements.map((p) =>
      p.id === id ? { ...p, size: (p.size === 'small' ? 'large' : 'small') as CardSize } : p
    );
    this.update({ placements: next });
  }

  setCardSize(id: string, size: CardSize): void {
    const next = this.snapshot.placements.map((p) =>
      p.id === id ? { ...p, size } : p
    );
    this.update({ placements: next });
  }

  /** Setzt die exakte Reihenfolge der sichtbaren Karten eines Tabs (für Drag & Drop). */
  reorderTabCards(tab: DashboardTab, orderedIds: string[]): void {
    const byId = new Map<string, CardPlacement>();
    for (const p of this.snapshot.placements) {
      byId.set(p.id, p);
    }

    const tabVisibleSet = new Set(
      this.snapshot.placements
        .filter((p) => p.tab === tab && !p.hidden)
        .map((p) => p.id)
    );

    const reorderedTabItems: CardPlacement[] = [];
    for (const id of orderedIds) {
      if (tabVisibleSet.has(id)) {
        const item = byId.get(id);
        if (item) reorderedTabItems.push(item);
        tabVisibleSet.delete(id);
      }
    }
    // Sicherheitsnetz, falls IDs fehlten
    for (const id of tabVisibleSet) {
      const item = byId.get(id);
      if (item) reorderedTabItems.push(item);
    }

    let tabCursor = 0;
    const next = this.snapshot.placements.map((p) => {
      if (p.tab === tab && !p.hidden) {
        return reorderedTabItems[tabCursor++] ?? p;
      }
      return p;
    });

    this.update({ placements: next });
  }

  /** Verschiebt eine Karte um -1 (nach vorne) oder +1 (nach hinten) innerhalb ihres Tabs. */
  moveCardStep(id: string, delta: -1 | 1): void {
    const target = this.snapshot.placements.find((p) => p.id === id);
    if (!target || target.hidden) return;
    const tabIds = this.snapshot.placements
      .filter((p) => p.tab === target.tab && !p.hidden)
      .map((p) => p.id);
    const idx = tabIds.indexOf(id);
    if (idx < 0) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= tabIds.length) return;
    const copy = [...tabIds];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    this.reorderTabCards(target.tab, copy);
  }

  /** Verschiebt eine Karte in einen anderen Tab (ans Ende dieses Tabs). */
  moveCardToTab(id: string, targetTab: DashboardTab): void {
    const existing = this.snapshot.placements.find((p) => p.id === id);
    if (!existing) return;
    const without = this.snapshot.placements.filter((p) => p.id !== id);
    without.push({
      ...existing,
      tab: targetTab,
      hidden: false,
    });
    this.update({ placements: without });
  }

  setCardHidden(id: string, hidden: boolean, restoreToTab?: DashboardTab): void {
    const existing = this.snapshot.placements.find((p) => p.id === id);
    if (!existing) return;
    if (!hidden && restoreToTab) {
      this.moveCardToTab(id, restoreToTab);
      return;
    }
    const next = this.snapshot.placements.map((p) =>
      p.id === id ? { ...p, hidden } : p
    );
    this.update({ placements: next });
  }

  resetLayoutToDefault(): void {
    this.update({ placements: createDefaultPlacements() });
  }

  // MARK: - HVAC OBD Konfiguration

  setHvacConfig(partial: Partial<HvacConfig>): void {
    const merged = normalizeHvacConfig({
      ...this.snapshot.hvacConfig,
      ...partial,
    });
    this.update({ hvacConfig: merged });
  }

  setVehicleProfile(profile: VehicleProfileMode): void {
    const normalized = normalizeVehicleProfile(profile);
    if (this.snapshot.vehicleProfile === normalized) return;
    this.update({ vehicleProfile: normalized });
  }
}

export const dashboardConfigStore = new DashboardConfigStore();
