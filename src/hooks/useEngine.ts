import { useSyncExternalStore } from 'react';
import {
  BluetoothAdapterMode,
  BluetoothConstants,
  bluetoothManager,
  BluetoothState,
  FoundPeripheral,
} from '../engine/BluetoothManager';
import { ConnectState, obdEngine, signalStore } from '../engine/OBDEngine';
import { otaUpdateManager, OtaSnapshot } from '../engine/OtaUpdateManager';
import { ftpLogUploader, FtpUploaderSnapshot } from '../engine/FtpLogUploader';
import { signalHistoryStore } from '../engine/SignalHistoryStore';
import { telemetryLogger, TelemetrySnapshot } from '../engine/TelemetryLogger';
import {
  dashboardConfigStore,
  DashboardSnapshot,
} from '../models/DashboardLayout';
import { OBDSignal } from '../models/OBDSignal';
import { SignalStore } from '../models/Signals';

/** Liest einen einzelnen Signalwert reaktiv (wie @ObservedObject in SwiftUI). */
export function useSignal(id: string): OBDSignal {
  return useSyncExternalStore(
    (cb) => signalStore.subscribe(cb),
    () => signalStore.getSignal(id),
    () => signalStore.getSignal(id)
  );
}

/** Liest die VIN reaktiv. */
export function useVin(): string {
  return useSyncExternalStore(
    (cb) => signalStore.subscribe(cb),
    () => signalStore.vin,
    () => signalStore.vin
  );
}

/** Liest die Ladeende-Zeit reaktiv. */
export function useChargerFinishTime(): string {
  return useSyncExternalStore(
    (cb) => signalStore.subscribe(cb),
    () => signalStore.chargerFinishTime,
    () => signalStore.chargerFinishTime
  );
}

/** Liefert den SignalStore. */
export function useSignalStore(): SignalStore {
  return signalStore;
}

/** Liefert den ConnectState der Engine reaktiv. */
export function useConnectState(): ConnectState {
  return useSyncExternalStore(
    (cb) => obdEngine.subscribe(cb),
    () => obdEngine.connectState,
    () => obdEngine.connectState
  );
}

/** Liefert den Log-Text der Engine reaktiv. */
export function useLogText(): string {
  return useSyncExternalStore(
    (cb) => obdEngine.subscribe(cb),
    () => obdEngine.logText,
    () => obdEngine.logText
  );
}

/** Liefert den Debug-Logging-Status der Engine reaktiv. */
export function useDebugLogging(): boolean {
  return useSyncExternalStore(
    (cb) => obdEngine.subscribe(cb),
    () => obdEngine.debugLogging,
    () => obdEngine.debugLogging
  );
}

/** Liefert den Schnell-Update-Status der Engine reaktiv. */
export function useFastUpdateEnabled(): boolean {
  return useSyncExternalStore(
    (cb) => obdEngine.subscribe(cb),
    () => obdEngine.fastUpdateEnabled,
    () => obdEngine.fastUpdateEnabled
  );
}

/** Liefert den FTP-Uploader-Snapshot reaktiv. */
export function useFtpUploader(): FtpUploaderSnapshot {
  return useSyncExternalStore(
    (cb) => ftpLogUploader.subscribe(cb),
    () => ftpLogUploader.getSnapshot(),
    () => ftpLogUploader.getSnapshot()
  );
}

/** Liefert den BLE-Status reaktiv. */
export function useBluetoothState(): BluetoothState {
  return useSyncExternalStore(
    (cb) => bluetoothManager.subscribe(cb),
    () => bluetoothManager.state,
    () => bluetoothManager.state
  );
}

/** Liefert gefundene BLE-Interfaces reaktiv. */
export function useFoundPeripherals(): FoundPeripheral[] {
  return useSyncExternalStore(
    (cb) => bluetoothManager.subscribe(cb),
    () => bluetoothManager.foundPeripherals,
    () => bluetoothManager.foundPeripherals
  );
}

/** Liefert den letzten BLE-Fehlertext reaktiv. */
export function useBluetoothError(): string | null {
  return useSyncExternalStore(
    (cb) => bluetoothManager.subscribe(cb),
    () => bluetoothManager.lastError,
    () => bluetoothManager.lastError
  );
}

/** Liefert den Service-Filter-Schalter reaktiv. */
export function useBluetoothServiceFilter(): boolean {
  return useSyncExternalStore(
    (cb) => bluetoothManager.subscribe(cb),
    () => bluetoothManager.filterByService,
    () => bluetoothManager.filterByService
  );
}

/** Liefert den aktuellen OTA-Update-Status reaktiv. */
export function useOtaSnapshot(): OtaSnapshot {
  return useSyncExternalStore(
    (cb) => otaUpdateManager.subscribe(cb),
    () => otaUpdateManager.getSnapshot(),
    () => otaUpdateManager.getSnapshot()
  );
}

/** Liefert das aktuelle Dashboard-Layout & die Klima-Konfiguration reaktiv. */
export function useDashboardSnapshot(): DashboardSnapshot {
  return useSyncExternalStore(
    (cb) => dashboardConfigStore.subscribe(cb),
    () => dashboardConfigStore.getSnapshot(),
    () => dashboardConfigStore.getSnapshot()
  );
}

/** Liefert die automatisch erkannte Klima-Quelle ('bmw_ihka' | 'esp32' | null). */
export function useDetectedHvacSource(): 'bmw_ihka' | 'esp32' | null {
  return useSyncExternalStore(
    (cb) => obdEngine.subscribe(cb),
    () => obdEngine.detectedHvacSource,
    () => obdEngine.detectedHvacSource
  );
}

/** Liefert den gewählten BLE-Adapter-Erkennungsmodus ('auto' | 'manual'). */
export function useBluetoothAdapterMode(): BluetoothAdapterMode {
  return useSyncExternalStore(
    (cb) => bluetoothManager.subscribe(cb),
    () => BluetoothConstants.adapterMode,
    () => BluetoothConstants.adapterMode
  );
}

/** Liefert das zuletzt automatisch erkannte GATT-Adapter-Profil. */
export function useBluetoothDetectedProfile(): string | null {
  return useSyncExternalStore(
    (cb) => bluetoothManager.subscribe(cb),
    () => bluetoothManager.detectedProfileLabel,
    () => bluetoothManager.detectedProfileLabel
  );
}

/** Liefert den aktuellen Diagnose-/Telemetrie-Upload-Status reaktiv. */
export function useTelemetrySnapshot(): TelemetrySnapshot {
  return useSyncExternalStore(
    (cb) => telemetryLogger.subscribe(cb),
    () => telemetryLogger.getSnapshot(),
    () => telemetryLogger.getSnapshot()
  );
}

/** Liefert einen Versionszähler für Live-Updates im Verlaufs-Diagramm. */
export function useSignalHistoryVersion(): number {
  return useSyncExternalStore(
    (cb) => signalHistoryStore.subscribe(cb),
    () => signalHistoryStore.getVersion(),
    () => signalHistoryStore.getVersion()
  );
}

export { signalStore, obdEngine, dashboardConfigStore };
