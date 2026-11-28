import { useSyncExternalStore } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

const KEEP_AWAKE_TAG = 'electrified-live-dashboard';

/**
 * Gemeinsamer State für den „Bildschirm an halten"-Toggle (Dashboard-Modus).
 * Wird von der Verbindungsleiste und den Einstellungen gemeinsam genutzt.
 */
class KeepScreenOnStore {
  private on = false;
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

  get value(): boolean {
    return this.on;
  }

  async set(on: boolean): Promise<void> {
    this.on = on;
    this.notify();
    try {
      if (on) {
        await activateKeepAwakeAsync(KEEP_AWAKE_TAG);
      } else {
        await deactivateKeepAwake(KEEP_AWAKE_TAG);
      }
    } catch {
      // Auf nicht unterstützten Umgebungen (z. B. Web-Vorschau) ignorieren
    }
  }
}

export const keepScreenOnStore = new KeepScreenOnStore();

/** React-Hook für den gemeinsamen Screen-Hold-State. */
export function useKeepScreenOn(): [boolean, (on: boolean) => void] {
  const value = useSyncExternalStore(
    (cb) => keepScreenOnStore.subscribe(cb),
    () => keepScreenOnStore.value,
    () => keepScreenOnStore.value
  );
  return [value, (on: boolean) => void keepScreenOnStore.set(on)];
}
