/**
 * Ein einzelnes Fahrzeug-Signal (wie in der Android-App: OBDsignal).
 * status === 1 (AVAILABLE): Wert gültig; status === 0 (NOT_AVAILABLE): nicht verfügbar.
 */
export interface OBDSignal {
  value: number;
  status: number;
}

export const OBDSignalAvailable: OBDSignal = { value: 0, status: 1 };
export const OBDSignalUnavailable: OBDSignal = { value: 0, status: 0 };

export function isAvailable(signal: OBDSignal | undefined | null): boolean {
  return !!signal && signal.status === 1;
}

/** Formatiert den Wert mit Nachkommastellen, zeigt „-.-" wenn nicht verfügbar. */
export function formatSignal(signal: OBDSignal | undefined | null, digits = 1): string {
  if (!isAvailable(signal)) return '-.-';
  return signal!.value.toFixed(digits);
}
