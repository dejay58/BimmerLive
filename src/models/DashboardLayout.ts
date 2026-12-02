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
  // ── 678 IHKA Broad-Scan: D8C0–D8E0 + D900–D91F ──────────
  // Systematischer Scan aller 678-DIDs in diesen Bereichen, um alle
  // vom IHKA angenommenen Adressen zu erfassen (Druck/Evap-Such).
  { id: 'probe_678_D8C0', label: 'Probe 678 D8C0', request: '22 D8 C0', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C1', label: 'Probe 678 D8C1', request: '22 D8 C1', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C2', label: 'Probe 678 D8C2', request: '22 D8 C2', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C3', label: 'Probe 678 D8C3', request: '22 D8 C3', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C4', label: 'Probe 678 D8C4', request: '22 D8 C4', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C6', label: 'Probe 678 D8C6', request: '22 D8 C6', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C7', label: 'Probe 678 D8C7', request: '22 D8 C7', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C8', label: 'Probe 678 D8C8', request: '22 D8 C8', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8C9', label: 'Probe 678 D8C9', request: '22 D8 C9', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8CA', label: 'Probe 678 D8CA', request: '22 D8 CA', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8CB', label: 'Probe 678 D8CB', request: '22 D8 CB', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8CC', label: 'Probe 678 D8CC', request: '22 D8 CC', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8CD', label: 'Probe 678 D8CD', request: '22 D8 CD', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8CE', label: 'Probe 678 D8CE', request: '22 D8 CE', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8CF', label: 'Probe 678 D8CF', request: '22 D8 CF', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D0', label: 'Probe 678 D8D0', request: '22 D8 D0', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D1', label: 'Probe 678 D8D1', request: '22 D8 D1', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D2', label: 'Probe 678 D8D2', request: '22 D8 D2', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D3', label: 'Probe 678 D8D3', request: '22 D8 D3', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D4', label: 'Probe 678 D8D4', request: '22 D8 D4', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D5', label: 'Probe 678 D8D5', request: '22 D8 D5', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8D6', label: 'Probe 678 D8D6', request: '22 D8 D6', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D8E0', label: 'Probe 678 D8E0', request: '22 D8 E0', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D900', label: 'Probe 678 D900', request: '22 D9 00', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D901', label: 'Probe 678 D901', request: '22 D9 01', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D902', label: 'Probe 678 D902', request: '22 D9 02', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D903', label: 'Probe 678 D903', request: '22 D9 03', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D904', label: 'Probe 678 D904', request: '22 D9 04', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D905', label: 'Probe 678 D905', request: '22 D9 05', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D907', label: 'Probe 678 D907', request: '22 D9 07', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D908', label: 'Probe 678 D908', request: '22 D9 08', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D909', label: 'Probe 678 D909', request: '22 D9 09', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D90A', label: 'Probe 678 D90A', request: '22 D9 0A', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D90B', label: 'Probe 678 D90B', request: '22 D9 0B', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D90C', label: 'Probe 678 D90C', request: '22 D9 0C', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D90D', label: 'Probe 678 D90D', request: '22 D9 0D', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D90E', label: 'Probe 678 D90E', request: '22 D9 0E', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D90F', label: 'Probe 678 D90F', request: '22 D9 0F', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D910', label: 'Probe 678 D910', request: '22 D9 10', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D911', label: 'Probe 678 D911', request: '22 D9 11', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D912', label: 'Probe 678 D912', request: '22 D9 12', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D913', label: 'Probe 678 D913', request: '22 D9 13', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D914', label: 'Probe 678 D914', request: '22 D9 14', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D915', label: 'Probe 678 D915', request: '22 D9 15', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D916', label: 'Probe 678 D916', request: '22 D9 16', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D917', label: 'Probe 678 D917', request: '22 D9 17', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D918', label: 'Probe 678 D918', request: '22 D9 18', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D919', label: 'Probe 678 D919', request: '22 D9 19', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D91A', label: 'Probe 678 D91A', request: '22 D9 1A', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D91B', label: 'Probe 678 D91B', request: '22 D9 1B', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D91C', label: 'Probe 678 D91C', request: '22 D9 1C', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D91D', label: 'Probe 678 D91D', request: '22 D9 1D', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D91E', label: 'Probe 678 D91E', request: '22 D9 1E', address: '678', unit: 'raw', digits: 0 },
  { id: 'probe_678_D91F', label: 'Probe 678 D91F', request: '22 D9 1F', address: '678', unit: 'raw', digits: 0 },
  // ── 640 JBE (Drucksensor-Eingang) ─────────────────────────
  { id: 'probe_640_D905', label: 'Probe 640 D905', request: '22 D9 05', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D906', label: 'Probe 640 D906', request: '22 D9 06', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D907', label: 'Probe 640 D907', request: '22 D9 07', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D920', label: 'Probe 640 D920', request: '22 D9 20', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D921', label: 'Probe 640 D921', request: '22 D9 21', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D922', label: 'Probe 640 D922', request: '22 D9 22', address: '640', unit: 'raw', digits: 0 },
  // ── 640 BDC/JBE — Drucksensor direkt angeschlossen (Broad-Scan) ──
  // Systematischer Scan: der Drucksensor ist am JBE/BDC angeschlossen, nicht
  // direkt an der IHKA. Damit wird der wirkliche Druck-DID gesucht.
  { id: 'probe_640_D900', label: 'Probe 640 D900', request: '22 D9 00', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D901', label: 'Probe 640 D901', request: '22 D9 01', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D902', label: 'Probe 640 D902', request: '22 D9 02', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D903', label: 'Probe 640 D903', request: '22 D9 03', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D904', label: 'Probe 640 D904', request: '22 D9 04', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D908', label: 'Probe 640 D908', request: '22 D9 08', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D909', label: 'Probe 640 D909', request: '22 D9 09', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D90A', label: 'Probe 640 D90A', request: '22 D9 0A', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D90B', label: 'Probe 640 D90B', request: '22 D9 0B', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D90C', label: 'Probe 640 D90C', request: '22 D9 0C', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D90D', label: 'Probe 640 D90D', request: '22 D9 0D', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D90E', label: 'Probe 640 D90E', request: '22 D9 0E', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D90F', label: 'Probe 640 D90F', request: '22 D9 0F', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D910', label: 'Probe 640 D910', request: '22 D9 10', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D911', label: 'Probe 640 D911', request: '22 D9 11', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D912', label: 'Probe 640 D912', request: '22 D9 12', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D913', label: 'Probe 640 D913', request: '22 D9 13', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D914', label: 'Probe 640 D914', request: '22 D9 14', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D915', label: 'Probe 640 D915', request: '22 D9 15', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D916', label: 'Probe 640 D916', request: '22 D9 16', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D917', label: 'Probe 640 D917', request: '22 D9 17', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D918', label: 'Probe 640 D918', request: '22 D9 18', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D919', label: 'Probe 640 D919', request: '22 D9 19', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D91A', label: 'Probe 640 D91A', request: '22 D9 1A', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D91B', label: 'Probe 640 D91B', request: '22 D9 1B', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D91C', label: 'Probe 640 D91C', request: '22 D9 1C', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D91D', label: 'Probe 640 D91D', request: '22 D9 1D', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D91E', label: 'Probe 640 D91E', request: '22 D9 1E', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D91F', label: 'Probe 640 D91F', request: '22 D9 1F', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D923', label: 'Probe 640 D923', request: '22 D9 23', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D924', label: 'Probe 640 D924', request: '22 D9 24', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D925', label: 'Probe 640 D925', request: '22 D9 25', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D926', label: 'Probe 640 D926', request: '22 D9 26', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D927', label: 'Probe 640 D927', request: '22 D9 27', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D928', label: 'Probe 640 D928', request: '22 D9 28', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D929', label: 'Probe 640 D929', request: '22 D9 29', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D92A', label: 'Probe 640 D92A', request: '22 D9 2A', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D92B', label: 'Probe 640 D92B', request: '22 D9 2B', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D92C', label: 'Probe 640 D92C', request: '22 D9 2C', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D92D', label: 'Probe 640 D92D', request: '22 D9 2D', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D92E', label: 'Probe 640 D92E', request: '22 D9 2E', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D92F', label: 'Probe 640 D92F', request: '22 D9 2F', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D930', label: 'Probe 640 D930', request: '22 D9 30', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D931', label: 'Probe 640 D931', request: '22 D9 31', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D932', label: 'Probe 640 D932', request: '22 D9 32', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D933', label: 'Probe 640 D933', request: '22 D9 33', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D934', label: 'Probe 640 D934', request: '22 D9 34', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D935', label: 'Probe 640 D935', request: '22 D9 35', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D936', label: 'Probe 640 D936', request: '22 D9 36', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D937', label: 'Probe 640 D937', request: '22 D9 37', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D938', label: 'Probe 640 D938', request: '22 D9 38', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D939', label: 'Probe 640 D939', request: '22 D9 39', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D93A', label: 'Probe 640 D93A', request: '22 D9 3A', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D93B', label: 'Probe 640 D93B', request: '22 D9 3B', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D93C', label: 'Probe 640 D93C', request: '22 D9 3C', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D93D', label: 'Probe 640 D93D', request: '22 D9 3D', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D93E', label: 'Probe 640 D93E', request: '22 D9 3E', address: '640', unit: 'raw', digits: 0 },
  { id: 'probe_640_D93F', label: 'Probe 640 D93F', request: '22 D9 3F', address: '640', unit: 'raw', digits: 0 },
  // ── 61A EDME (Expansionsventil-Steuerung) — Druck-DID-Kandidat ───
  // EDME steuert das Expansionsventil und erhält das Drucksensor-Signal.
  { id: 'probe_61A_DE00', label: 'Probe 61A DE00', request: '22 DE 00', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE01', label: 'Probe 61A DE01', request: '22 DE 01', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE02', label: 'Probe 61A DE02', request: '22 DE 02', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE03', label: 'Probe 61A DE03', request: '22 DE 03', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE04', label: 'Probe 61A DE04', request: '22 DE 04', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE05', label: 'Probe 61A DE05', request: '22 DE 05', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE06', label: 'Probe 61A DE06', request: '22 DE 06', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE07', label: 'Probe 61A DE07', request: '22 DE 07', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE08', label: 'Probe 61A DE08', request: '22 DE 08', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE09', label: 'Probe 61A DE09', request: '22 DE 09', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE0A', label: 'Probe 61A DE0A', request: '22 DE 0A', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE0B', label: 'Probe 61A DE0B', request: '22 DE 0B', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE0C', label: 'Probe 61A DE0C', request: '22 DE 0C', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE0D', label: 'Probe 61A DE0D', request: '22 DE 0D', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE0E', label: 'Probe 61A DE0E', request: '22 DE 0E', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE0F', label: 'Probe 61A DE0F', request: '22 DE 0F', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE10', label: 'Probe 61A DE10', request: '22 DE 10', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE11', label: 'Probe 61A DE11', request: '22 DE 11', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE12', label: 'Probe 61A DE12', request: '22 DE 12', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE13', label: 'Probe 61A DE13', request: '22 DE 13', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE14', label: 'Probe 61A DE14', request: '22 DE 14', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE15', label: 'Probe 61A DE15', request: '22 DE 15', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE16', label: 'Probe 61A DE16', request: '22 DE 16', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE17', label: 'Probe 61A DE17', request: '22 DE 17', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE18', label: 'Probe 61A DE18', request: '22 DE 18', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE19', label: 'Probe 61A DE19', request: '22 DE 19', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE1A', label: 'Probe 61A DE1A', request: '22 DE 1A', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE1B', label: 'Probe 61A DE1B', request: '22 DE 1B', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE1C', label: 'Probe 61A DE1C', request: '22 DE 1C', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE1D', label: 'Probe 61A DE1D', request: '22 DE 1D', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE1E', label: 'Probe 61A DE1E', request: '22 DE 1E', address: '61A', unit: 'raw', digits: 0 },
  { id: 'probe_61A_DE1F', label: 'Probe 61A DE1F', request: '22 DE 1F', address: '61A', unit: 'raw', digits: 0 },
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
