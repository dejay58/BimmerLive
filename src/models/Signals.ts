import type { EvapFormula, PressureFormula } from './DashboardLayout';
import { PROBE_TILES } from './DashboardLayout';
import { OBDSignal, OBDSignalAvailable, OBDSignalUnavailable } from './OBDSignal';

function toInt16(hi: number, lo: number): number {
  const val = ((hi & 0xff) << 8) | (lo & 0xff);
  return val >= 0x8000 ? val - 0x10000 : val;
}

/**
 * Dekodiert den hochdruckseitigen Klimakompressor-Druck [bar].
 * - `ihka_d8d9`: BMW IHKA `22 D8 D9` (`STAT_BUS_IN_KAELTEKREISLAUF_DRUCK_WERT` in Byte 7,
 *   mit Fallback auf 2-Byte uint16/10 bzw. 1-Byte Direktwert bei Kurzantworten)
 * - `u16_div10`: ESP32 / Custom 2-Byte Big-Endian in 0,1 bar (z. B. 0x007D = 12,5 bar)
 * - `u8_div5`: 1-Byte in 0,2-bar-Schritten (0,0 .. 50,8 bar)
 * - `u8_raw`: 1-Byte ganzzahlig in bar
 */
export function decodePressureByFormula(
  d: number[],
  formula: PressureFormula
): number | null {
  if (d.length === 0) return null;
  switch (formula) {
    case 'ihka_d8d9':
      if (d.length >= 8) {
        return d[7] >= 0xfe ? null : d[7];
      }
      if (d.length === 2) {
        const raw = ((d[0] & 0xff) << 8) | (d[1] & 0xff);
        return raw >= 0xfffe ? null : raw / 10.0;
      }
      return d[0] >= 0xfe ? null : d[0];
    case 'u16_div10':
      if (d.length >= 2) {
        const raw = ((d[0] & 0xff) << 8) | (d[1] & 0xff);
        return raw >= 0xfffe ? null : raw / 10.0;
      }
      return d[0] >= 0xff ? null : d[0] / 5.0;
    case 'u8_div5':
      return d[0] >= 0xff ? null : (d[0] & 0xff) / 5.0;
    case 'u8_raw':
      return d[0] >= 0xff ? null : d[0] & 0xff;
  }
}

/**
 * Dekodiert die Verdampfer- bzw. Kältemitteltemperatur [°C].
 * - `ihka_evap`: BMW IHKA `22 D8 D7` Byte 0 (`STAT_TEMP_VERDAMPFER_WERT` = raw / 5 - 10 °C)
 * - `temp_div2_m40`: ESP32-Standardcodierung wie Außen-/Innen-/Motortemp. (raw / 2 - 40 °C,
 *   oder bei ≥2 Bytes signed int16 / 10 °C)
 * - `s16_div10`: 2-Byte signed Big-Endian in 0,1 °C
 */
export function decodeEvapByFormula(
  d: number[],
  formula: EvapFormula
): number | null {
  if (d.length === 0) return null;
  switch (formula) {
    case 'ihka_evap':
      return d[0] >= 0xfe ? null : (d[0] & 0xff) / 5.0 - 10.0;
    case 'temp_div2_m40':
      if (d.length >= 2) {
        const raw = toInt16(d[0], d[1]);
        return raw <= -32760 || raw >= 32760 ? null : raw / 10.0;
      }
      return d[0] >= 0xff ? null : (d[0] & 0xff) / 2.0 - 40.0;
    case 's16_div10':
      if (d.length < 2) return null;
      return toInt16(d[0], d[1]) / 10.0;
  }
}

/**
 * Definition eines Fahrzeug-Signals: welches OBD-Request es liefert,
 * wie die Antwortbytes dekodiert werden und welche Einheit/Darstellung es hat.
 */
export interface SignalDef {
  id: string; // eindeutiger Schlüssel, z. B. "speed"
  request: string; // Standard-OBD-Request, z. B. "22 D1 07"
  address: string; // Standard-CAN-Adresse, z. B. "660"
  unit: string; // Einheit für die Anzeige
  digits: number; // Nachkommastellen für die Anzeige
  tab: SignalTab; // Standard-Tab
  /** Dekodierung der Antwortdatenbytes (groß-endian HEX-Werte, nicht die Frame-Hülle). */
  decode: (data: number[]) => number | null;
}

export type SignalTab = 'car' | 'battery' | 'charger';

/** Alle Live-Signale des Fahrzeugs. */
export const SignalRegistry: SignalDef[] = [
  // ── Tab: Car ─────────────────────────────────────────────
  {
    id: 'speed',
    request: '22 D1 07',
    address: '660',
    unit: 'km/h',
    digits: 0,
    tab: 'car',
    decode: (d) => (d.length >= 2 ? ((d[0] << 8) | d[1]) / 10.0 : null),
  },
  {
    id: 'auTemp',
    request: '22 D1 12',
    address: '660',
    unit: '°C',
    digits: 1,
    tab: 'car',
    decode: (d) => (d.length >= 1 ? d[0] / 2.0 - 40.0 : null),
  },
  {
    id: 'interiorTemp',
    request: '22 D8 5C',
    address: '678',
    unit: '°C',
    digits: 1,
    tab: 'car',
    // IHKA signed int8 direkt °C; 0x80/0xFF = kein Wert (gleich Engine-Handler D85C).
    // Achtung: frueher falsch als 660/D113 (byte0/2-40) registriert – D113 ist die KOMBI-Uhr.
    decode: (d) => {
      if (d.length < 1) return null;
      const raw = d[0] & 0xff;
      if (raw === 0x80 || raw === 0xff) return null;
      return raw >= 0x80 ? raw - 0x100 : raw;
    },
  },
  {
    id: 'motorTemp',
    // Primär 61A DEA6 (OBDb I3_EM_T_1/T2, s16×39/2500). D114 nur Engine-Fallback.
    request: '22 DE A6',
    address: '61A',
    unit: '°C',
    digits: 1,
    tab: 'car',
    decode: (d) => {
      if (d.length < 2) return null;
      const t = (toInt16(d[0], d[1]) * 39) / 2500.0;
      return t > -40 && t < 250 && Math.abs(t) > 0.01 ? t : null;
    },
  },
  {
    id: 'motorTemp2',
    // 61A DEA6 Slot2 (OBDb I3_EM_T_2, "Drive motor temperature 2") – zweiter
    // Maschinensensor, Probe (12.12.2026): T1 stieg nachts beim Laden an →
    // T1/T2-Vergleich zeigt, ob es eine Sensorposition betrifft oder alles.
    request: '22 DE A6',
    address: '61A',
    unit: '°C',
    digits: 1,
    tab: 'car',
    decode: (d) => {
      if (d.length < 4) return null;
      const t = (toInt16(d[2], d[3]) * 39) / 2500.0;
      return t > -40 && t < 250 && Math.abs(t) > 0.01 ? t : null;
    },
  },
  {
    id: 'acPressure',
    request: '22 D8 D9', // BMW i3 IHKA (678) bzw. 22 D1 15 auf ESP32 (660)
    address: '678',
    unit: 'bar',
    digits: 1,
    tab: 'car',
    decode: (d) => decodePressureByFormula(d, 'ihka_d8d9'),
  },
  {
    id: 'evapTemp',
    request: '22 D8 D7', // BMW i3 IHKA (678) bzw. 22 D1 16 auf ESP32 (660)
    address: '678',
    unit: '°C',
    digits: 1,
    tab: 'car',
    decode: (d) => decodeEvapByFormula(d, 'ihka_evap'),
  },
  {
    id: 'acCompressor',
    request: '22 D8 C5', // BMW IHKA (678) D8C5/D8DB, BDC (640) D906 bzw. ESP32 (660) D118
    address: '678',
    unit: '',
    digits: 0,
    tab: 'car',
    decode: (d) => (d.length >= 1 ? (d[0] > 0 ? 1 : 0) : null),
  },
  {
    id: 'airRecirc',
    request: '22 D9 31', // BMW IHKA (678) D930 (AUC) + D931 (Umluft) + A122 (Klappe) bzw. ESP32 D117
    address: '678',
    unit: '',
    digits: 0,
    tab: 'car',
    decode: (d) => (d.length >= 1 ? d[0] : null),
  },
  {
    id: 'auxPower',
    request: '22 D1 11', // BMW KOMBI (660) D111 Bytes 10..11 ÷ 100 (I3_AUX_PWR) bzw. HV − Antrieb
    address: '660',
    unit: 'kW',
    digits: 2,
    tab: 'car',
    decode: (d) => {
      if (d.length >= 12) {
        const raw = ((d[10] & 0xff) << 8) | (d[11] & 0xff);
        return raw >= 0xfffe ? null : raw / 100.0;
      }
      return null;
    },
  },
  {
    id: 'drivePower',
    request: '22 DE A7', // BMW EME (61A) DEA7 bzw. HV-Entnahmeleistung − Nebenverbraucher
    address: '61A',
    unit: 'kW',
    digits: 1,
    tab: 'battery',
    decode: () => null,
  },
  {
    id: 'vin',
    request: '22 F1 90',
    address: '640',
    unit: '',
    digits: 0,
    tab: 'car',
    decode: () => null, // VIN ist ein String → eigener Pfad in OBDEngine
  },

  // ── Tab: Battery ──────────────────────────────────────────
  {
    id: 'soc', // Anzeige: "SOC Netto"
    request: '22 DD BC',
    address: '607',
    unit: '%',
    digits: 1,
    tab: 'battery',
    decode: (d) => (d.length >= 6 ? ((d[0] << 8) | d[1]) / 10.0 : null),
  },
  {
    id: 'socHv', // Anzeige: "SOC Brutto"
    request: '22 DD C4',
    address: '607',
    unit: '%',
    digits: 1,
    tab: 'battery',
    decode: (d) => (d.length >= 3 ? ((d[0] << 8) | d[1]) / 100.0 : null),
  },
  {
    id: 'socHvMax',
    request: '22 DD BC',
    address: '607',
    unit: '%',
    digits: 1,
    tab: 'battery',
    decode: (d) => (d.length >= 6 ? ((d[2] << 8) | d[3]) / 10.0 : null),
  },
  {
    id: 'socHvMin',
    request: '22 DD BC',
    address: '607',
    unit: '%',
    digits: 1,
    tab: 'battery',
    decode: (d) => (d.length >= 6 ? ((d[4] << 8) | d[5]) / 10.0 : null),
  },
  {
    id: 'soh', // Anzeige: "SOH"
    request: '22 63 35',
    address: '607',
    unit: '%',
    digits: 0,
    tab: 'battery',
    decode: (d) => (d.length >= 4 ? d[3] : null),
  },
  {
    id: 'batteryVoltage',
    request: '22 DD 68',
    address: '607',
    unit: 'V',
    digits: 1,
    tab: 'battery',
    decode: (d) => (d.length >= 2 ? ((d[0] << 8) | d[1]) / 100.0 : null),
  },
  {
    // OBDb I3_OBC_KL30_V (615 DE86, bix 48, len 8, div 10): OBC misst KL30/12V.
    // Roh sess_new15: Byte6=0x92 → 14.6 V (DC/DC aktiv). Plausibel 9–16 V.
    id: 'volt12',
    request: '22 DE 86',
    address: '615',
    unit: 'V',
    digits: 1,
    tab: 'battery',
    decode: (d) => (d.length >= 7 ? d[6] / 10.0 : null),
  },
  {
    id: 'batteryCurrent',
    request: '22 DD 69',
    address: '607',
    unit: 'A',
    digits: 1,
    tab: 'battery',
    decode: (d) =>
      d.length >= 4
        ? (() => {
            const raw =
              ((d[0] & 0xff) << 24) |
              ((d[1] & 0xff) << 16) |
              ((d[2] & 0xff) << 8) |
              (d[3] & 0xff);
            // als vorzeichenbehaftetes Int32 interpretieren (Wert kann negativ sein, z. B. Ladestrom)
            const signed = raw >= 0x80000000 ? raw - 0x100000000 : raw;
            return signed / 100.0;
          })()
        : null,
  },
  {
    id: 'batteryPower',
    request: '22 DD 69',
    address: '607',
    unit: 'kW',
    digits: 1,
    tab: 'battery',
    decode: () => null, // aus Spannung × Strom berechnet (OBDEngine)
  },
  {
    id: 'batteryCapacity',
    request: '22 DF A0',
    address: '607',
    unit: 'Ah',
    digits: 1,
    tab: 'battery',
    decode: (d) => (d.length >= 30 ? ((d[4] << 8) | d[5]) / 100.0 : null),
  },
  {
    id: 'batteryTempMin',
    request: '22 DD C0',
    address: '607',
    unit: '°C',
    digits: 1,
    tab: 'battery',
    // /100 (Referenz i3 Battery Check: 09 0E 09 58 09 3E → s16 2318/2392/2366 → ≈23.6 °C)
    decode: (d) => (d.length >= 6 ? toInt16(d[0], d[1]) / 100.0 : null),
  },
  {
    id: 'batteryTempMax',
    request: '22 DD C0',
    address: '607',
    unit: '°C',
    digits: 1,
    tab: 'battery',
    decode: (d) => (d.length >= 6 ? toInt16(d[2], d[3]) / 100.0 : null),
  },
  {
    id: 'batteryTempAvg',
    request: '22 DD C0',
    address: '607',
    unit: '°C',
    digits: 1,
    tab: 'battery',
    decode: (d) => (d.length >= 6 ? toInt16(d[4], d[5]) / 100.0 : null),
  },
  {
    id: 'cellVoltageMin',
    request: '22 DD BF',
    address: '607',
    unit: 'V',
    digits: 3,
    tab: 'battery',
    decode: (d) => (d.length >= 2 ? ((d[0] << 8) | d[1]) / 1000.0 : null),
  },
  {
    id: 'cellVoltageMax',
    request: '22 DD BF',
    address: '607',
    unit: 'V',
    digits: 3,
    tab: 'battery',
    decode: (d) => (d.length >= 4 ? ((d[2] << 8) | d[3]) / 1000.0 : null),
  },
  {
    id: 'cellVoltageAvg',
    request: '22 DF A0',
    address: '607',
    unit: 'V',
    digits: 3,
    tab: 'battery',
    decode: (d) => (d.length >= 30 ? ((d[10] << 8) | d[11]) / 10000.0 : null),
  },
  {
    id: 'odometer',
    request: '22 D1 0D',
    address: '660',
    unit: 'km',
    digits: 0,
    tab: 'car',
    // OBDb I3_ODO1: u32 BE Kilometerstand.
    decode: (d) =>
      d.length >= 4
        ? (((d[0] << 24) | (d[1] << 16) | (d[2] << 8) | d[3]) >>> 0) || null
        : null,
  },
  {
    id: 'rangeElectric', // Anzeige: "Reichweite"
    request: '22 D1 11',
    address: '660',
    unit: 'km',
    digits: 0,
    tab: 'battery',
    decode: (d) => (d.length >= 6 ? ((d[0] << 8) | d[1]) / 10.0 : null),
  },

  // ── Tab: Charger ──────────────────────────────────────────
  {
    id: 'chargingState',
    request: '22 DE 84',
    address: '615',
    unit: '',
    digits: 0,
    tab: 'charger',
    decode: (d) => (d.length >= 10 ? d[9] : null),
  },
  {
    id: 'noOfPhases',
    request: '22 DF 25',
    address: '615',
    unit: '',
    digits: 0,
    tab: 'charger',
    decode: (d) => (d.length >= 1 ? d[0] : null),
  },
  {
    id: 'chargerVoltage1',
    request: '22 DE 86',
    address: '615',
    unit: 'V',
    digits: 1,
    tab: 'charger',
    decode: (d) => (d.length >= 5 ? (d[0] << 8) | d[1] : null),
  },
  {
    id: 'chargerCurrent1',
    request: '22 DE 87',
    address: '615',
    unit: 'A',
    digits: 1,
    tab: 'charger',
    decode: (d) => (d.length >= 5 ? ((d[0] << 8) | d[1]) / 10.0 : null),
  },
  {
    id: 'chargerPower',
    request: '22 DF BB',
    address: '615',
    unit: 'kW',
    digits: 1,
    tab: 'charger',
    decode: () => null, // berechnet aus Phasenstrom × Spannung (OBDEngine)
  },
  {
    id: 'chargerFinishTime',
    request: '22 DE 6E',
    address: '61A',
    unit: '',
    digits: 0,
    tab: 'charger',
    decode: () => null, // String HH:mm → eigener Pfad in OBDEngine
  },

  // ── Temporäre Diagnose-Probe-Signale (Klima-Korrektur) ──────
  // Rohwert Byte 0 für quick-look: zeigt, ob das ECU das DID beantwortet
  // und welchen ersten Wert es liefert. Vollständige Bytes via Debug-Log.
  ...PROBE_TILES.map((p) => ({
    id: p.id,
    request: p.request,
    address: p.address,
    unit: p.unit,
    digits: p.digits,
    tab: 'car' as SignalTab,
    // Wie OBDEngine-Probe-Handler: erster nicht-null u16 BE
    // (DE85/86/87 beginnen mit 00 00 — Byte0 wäre immer 0).
    decode: (d: number[]) => {
      if (d.length < 1) return null;
      for (let i = 0; i + 1 < d.length; i += 2) {
        const v = ((d[i] & 0xff) << 8) | (d[i + 1] & 0xff);
        if (v !== 0) return v;
      }
      return d[0] & 0xff;
    },
  })),
];

/** Schnellzugriff per Signal-ID. */
export function signalDef(id: string): SignalDef | undefined {
  return SignalRegistry.find((s) => s.id === id);
}

/**
 * Zentraler Speicher aller aktuellen Signalwerte.
 * `OBDEngine` schreibt hier ein; die Views lesen reaktiv (useSyncExternalStore).
 */
export class SignalStore {
  private values: Record<string, OBDSignal> = {};
  vin = '-.-';
  chargerFinishTime = '-.-';
  capacityUnit: 'Ah' | 'kWh' = 'Ah';

  private listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  setSignal(id: string, signal: OBDSignal): void {
    // Store fresh object reference so React 19 useSyncExternalStore detects updates reliably
    this.values[id] = { value: signal.value, status: signal.status };
    this.notify();
  }

  getSignal(id: string): OBDSignal {
    return this.values[id] ?? OBDSignalUnavailable;
  }

  /** Liefert alle aktuell gültigen numerischen Signale als flaches Objekt für Diagnose-Uploads. */
  getAvailableSignalMap(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [key, sig] of Object.entries(this.values)) {
      if (sig && sig.status === 1 && Number.isFinite(sig.value)) {
        out[key] = Math.round(sig.value * 1000) / 1000;
      }
    }
    return out;
  }

  setVin(vin: string): void {
    this.vin = vin;
    this.notify();
  }

  setChargerFinishTime(time: string): void {
    this.chargerFinishTime = time;
    this.notify();
  }

  setCapacityUnit(unit: 'Ah' | 'kWh'): void {
    if (this.capacityUnit === unit) return;
    this.capacityUnit = unit;
    this.notify();
  }

  /** Nutzt die Dekodierung aus der Registry; gibt unavailable, wenn ungültig. */
  setFromRegistry(def: SignalDef, data: number[]): void {
    const value = def.decode(data);
    this.setSignal(
      def.id,
      value === null ? OBDSignalUnavailable : { value, status: 1 }
    );
  }
}

export const signalAvailable = OBDSignalAvailable;
export { OBDSignalUnavailable };
