import { Platform } from 'react-native';

export type DashboardTab = 'car' | 'battery' | 'charger';
export type CardSize = 'small' | 'large';
export type CardKind =
  | 'signal'
  | 'vin'
  | 'chargingState'
  | 'chargerFinishTime'
  | 'acCompressor'
  | 'airRecirc';

export interface CardCatalogItem {
  id: string;
  label: string;
  unit: string;
  digits: number;
  kind: CardKind;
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
  // ── 678 IHKA (Klimasteuergerät) ────────────────────────────
  { id: 'probe_678_D85C', label: 'Probe 678 D85C', request: '22 D8 5C', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C5', label: 'Probe 678 D8C5', request: '22 D8 C5', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D7', label: 'Probe 678 D8D7', request: '22 D8 D7', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D8', label: 'Probe 678 D8D8', request: '22 D8 D8', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D9', label: 'Probe 678 D8D9', request: '22 D8 D9', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8DA', label: 'Probe 678 D8DA', request: '22 D8 DA', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8DB', label: 'Probe 678 D8DB', request: '22 D8 DB', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8DC', label: 'Probe 678 D8DC', request: '22 D8 DC', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8DD', label: 'Probe 678 D8DD', request: '22 D8 DD', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8DE', label: 'Probe 678 D8DE', request: '22 D8 DE', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8DF', label: 'Probe 678 D8DF', request: '22 D8 DF', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D906', label: 'Probe 678 D906', request: '22 D9 06', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D92C', label: 'Probe 678 D92C', request: '22 D9 2C', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D930', label: 'Probe 678 D930', request: '22 D9 30', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D931', label: 'Probe 678 D931', request: '22 D9 31', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D96B', label: 'Probe 678 D96B', request: '22 D9 6B', address: '678', unit: 'raw', digits: 0 },
  // ── 640 JBE (Drucksensor-Eingang) ─────────────────────────
  { id: 'probe_640_D905', label: 'Probe 640 D905', request: '22 D9 05', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D906', label: 'Probe 640 D906', request: '22 D9 06', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D907', label: 'Probe 640 D907', request: '22 D9 07', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D920', label: 'Probe 640 D920', request: '22 D9 20', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D921', label: 'Probe 640 D921', request: '22 D9 21', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D922', label: 'Probe 640 D922', request: '22 D9 22', address: '640', unit: 'raw', digits: 0 },
  // ── 660 KOMBI / ESP32-Gateway ──────────────────────────────
  { id: 'probe_660_D113', label: 'Probe 660 D113', request: '22 D1 13', address: '660', unit: 'raw', digits: 0 },
  { id: 'probe_660_D115', label: 'Probe 660 D115', request: '22 D1 15', address: '660', unit: 'raw', digits: 0 },
  { id: 'probe_660_D116', label: 'Probe 660 D116', request: '22 D1 16', address: '660', unit: 'raw', digits: 0 },
  { id: 'probe_660_D118', label: 'Probe 660 D118', request: '22 D1 18', address: '660', unit: 'raw', digits: 0 },
  { id: 'probe_660_D119', label: 'Probe 660 D119', request: '22 D1 19', address: '660', unit: 'raw', digits: 0 },
  { id: 'probe_660_D11A', label: 'Probe 660 D11A', request: '22 D1 1A', address: '660', unit: 'raw', digits: 0 },
  { id: 'probe_660_D11B', label: 'Probe 660 D11B', request: '22 D1 1B', address: '660', unit: 'raw', digits: 0 },
  { id: 'probe_660_D11C', label: 'Probe 660 D11C', request: '22 D1 1C', address: '660', unit: 'raw', digits: 0 },
];

/**
 * Vollständiger Katalog aller Dashboard-Kästchen.
 * Reihenfolge innerhalb eines defaultTab entspricht dem Werks-Layout.
 */
export const CARD_CATALOG: CardCatalogItem[] = [
  // ── Standard-Tab: Car ──────────────────────────────────────
  {
    id: 'speed',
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
    label: 'Außentemperatur',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'interiorTemp',
    label: 'Innenraumtemp.',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'acPressure',
    label: 'Klimakompressor Druck (HD)',
    unit: 'bar',
    digits: 1,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'evapTemp',
    label: 'Verdampfer- / Kältemitteltemp.',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'acCompressor',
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
    label: 'Lüftung / Umluft',
    unit: '',
    digits: 0,
    kind: 'airRecirc',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'auxPower',
    label: 'Verbraucher-Leistung',
    unit: 'kW',
    digits: 2,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'motorTemp',
    label: 'Motortemperatur',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'car',
    defaultSize: 'small',
  },
  {
    id: 'vin',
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
    label: 'SOC Netto',
    unit: '%',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'socHv',
    label: 'SOC Brutto',
    unit: '%',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'soh',
    label: 'SOH',
    unit: '%',
    digits: 0,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'rangeElectric',
    label: 'Reichweite',
    unit: 'km',
    digits: 0,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryVoltage',
    label: 'Spannung',
    unit: 'V',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryCurrent',
    label: 'Strom',
    unit: 'A',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryPower',
    label: 'Leistung',
    unit: 'kW',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'drivePower',
    label: 'Antriebsleistung',
    unit: 'kW',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryCapacity',
    label: 'Kapazität',
    unit: 'Ah',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryTempMin',
    label: 'Batt.-Temp. Min',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryTempMax',
    label: 'Batt.-Temp. Max',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'batteryTempAvg',
    label: 'Batt.-Temp. Ø',
    unit: '°C',
    digits: 1,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'cellVoltageMin',
    label: 'Zellspannung Min',
    unit: 'V',
    digits: 3,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'cellVoltageMax',
    label: 'Zellspannung Max',
    unit: 'V',
    digits: 3,
    kind: 'signal',
    defaultTab: 'battery',
    defaultSize: 'small',
  },
  {
    id: 'cellVoltageAvg',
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
    label: 'Ladeleistung',
    unit: 'kW',
    digits: 1,
    kind: 'signal',
    defaultTab: 'charger',
    defaultSize: 'small',
  },
  {
    id: 'chargerVoltage1',
    label: 'Ph1-Spannung',
    unit: 'V',
    digits: 1,
    kind: 'signal',
    defaultTab: 'charger',
    defaultSize: 'small',
  },
  {
    id: 'chargerCurrent1',
    label: 'Ph1-Strom',
    unit: 'A',
    digits: 1,
    kind: 'signal',
    defaultTab: 'charger',
    defaultSize: 'small',
  },
  {
    id: 'chargerFinishTime',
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

async function readPersistedJson(): Promise<string | null> {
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

async function writePersistedJson(raw: string): Promise<void> {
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
    // Schreibfehler ignorieren – In-Memory-Zustand bleibt aktiv
  }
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

  private update(partial: Partial<DashboardSnapshot>, persist = true): void {
    this.snapshot = {
      ...this.snapshot,
      ...partial,
    };
    this.emit();
    if (persist) {
      this.schedulePersist();
    }
  }

  private async loadFromDisk(): Promise<void> {
    const raw = await readPersistedJson();
    if (!raw) {
      this.update({ loaded: true }, false);
      return;
    }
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
    } catch {
      this.update({ loaded: true }, false);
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
