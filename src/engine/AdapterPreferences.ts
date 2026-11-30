import AsyncStorage from '@react-native-async-storage/async-storage';

/** Merk sich den einmal gewählten OBD-Adapter, damit neu gewählt werden muss. */

export interface AdapterPreference {
  id: string;
  name: string | null;
  adapterHint: string | null;
  savedAt: number;
}

const KEY_ADAPTER = 'bluetooth.preferredAdapter';
const KEY_AUTO = 'bluetooth.autoConnect';

export const AdapterPreferences = {
  async load(): Promise<AdapterPreference | null> {
    try {
      const raw = await AsyncStorage.getItem(KEY_ADAPTER);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AdapterPreference;
      if (!parsed?.id) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  async save(pref: AdapterPreference): Promise<void> {
    try {
      await AsyncStorage.setItem(KEY_ADAPTER, JSON.stringify(pref));
    } catch {
      // Persistenz-Fehler nicht kritisch: Adapter bleibt trotzdem diese session
    }
  },

  async clear(): Promise<void> {
    try {
      await AsyncStorage.removeItem(KEY_ADAPTER);
    } catch {
      // ignore
    }
  },

  async isAutoConnectEnabled(): Promise<boolean> {
    try {
      const raw = await AsyncStorage.getItem(KEY_AUTO);
      // Standard: TRUE (automatischer Connect gewünscht)
      return raw === null ? true : raw === 'true';
    } catch {
      return true;
    }
  },

  async setAutoConnectEnabled(enabled: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(KEY_AUTO, enabled ? 'true' : 'false');
    } catch {
      // ignore
    }
  },
};
