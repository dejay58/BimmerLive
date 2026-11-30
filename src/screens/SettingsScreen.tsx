import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AdapterPreferences,
  BluetoothConstants,
  bluetoothManager,
  ConnectState,
  ftpLogUploader,
  obdEngine,
  otaUpdateManager,
  telemetryLogger,
} from '../engine';
import {
  dashboardConfigStore,
  useBluetoothAdapterMode,
  useBluetoothDetectedProfile,
  useConnectState,
  useDashboardSnapshot,
  useDebugLogging,
  useDetectedHvacSource,
  useFastUpdateEnabled,
  useFtpUploader,
  useOtaSnapshot,
  useTelemetrySnapshot,
} from '../hooks/useEngine';
import { useKeepScreenOn } from '../hooks/useKeepScreenOn';
import {
  EvapFormula,
  HvacSourceMode,
  PressureFormula,
  VehicleProfileMode,
} from '../models/DashboardLayout';
import { AppTheme, spacing } from '../theme';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const HVAC_MODES: Array<{
  mode: HvacSourceMode;
  title: string;
  desc: string;
}> = [
  {
    mode: 'auto',
    title: 'Auto (IHKA + ESP32)',
    desc: 'Erkennt BMW IHKA (678) und ESP32 (660) automatisch für Klimakompressor, Umluft/AUC, Hochdruck & Verdampfertemp.',
  },
  {
    mode: 'bmw_ihka',
    title: 'BMW IHKA (678)',
    desc: 'Direktabfrage Klimasteuergerät: D8C5/D906 (Kompressor), D930/D931/A122 (AUC & Umluft), D8D9 (Druck) & D8D7 (Verdampfer).',
  },
  {
    mode: 'esp32',
    title: 'ESP32 Gateway (660)',
    desc: 'Custom-PIDs auf Adresse 660: D115 (Druck), D116 (Verdampfer), D117 (Umluft/AUC), D118 (Kompressor) & D119 (Verbraucher).',
  },
  {
    mode: 'custom',
    title: 'Eigene PIDs',
    desc: 'Frei einstellbare CAN-Adresse, UDS-PID und Umrechnungsformel für Druck & Temperatur.',
  },
];

const PRESSURE_FORMULAS: Array<{ key: PressureFormula; label: string }> = [
  { key: 'ihka_d8d9', label: 'IHKA Byte 7 (bar)' },
  { key: 'u16_div10', label: 'uint16 ÷ 10 (bar)' },
  { key: 'u8_div5', label: 'uint8 ÷ 5 (bar)' },
  { key: 'u8_raw', label: 'uint8 direkt (bar)' },
];

const EVAP_FORMULAS: Array<{ key: EvapFormula; label: string }> = [
  { key: 'ihka_evap', label: 'IHKA Byte0÷5−10 (°C)' },
  { key: 'temp_div2_m40', label: 'Byte0÷2−40 (°C)' },
  { key: 's16_div10', label: 'int16 ÷ 10 (°C)' },
];

const PROFILE_MODES: Array<{
  mode: VehicleProfileMode;
  title: string;
  desc: string;
}> = [
  {
    mode: 'auto',
    title: 'Auto (erkennen)',
    desc: 'Erkennt Gen 5 (i4/iX/iX3/iX1/i5) anhand der SME-E5-DIDs automatisch und wählt die passende Kombi/Headunit-Adresse (660 bzw. 663 bei iX1/iX2).',
  },
  {
    mode: 'gen3_4',
    title: 'Gen 3/4 (i3 / MINI SE)',
    desc: 'BMW i3 / MINI SE mit SME-DD-DIDs und ESP32-Gateway (660).',
  },
  {
    mode: 'gen5',
    title: 'Gen 5 (i4/iX/iX1/i5)',
    desc: 'BMW i4 / iX / iX3 / iX1 / i5 mit SME-E5-DIDs, 3-Phasen-Lader (DE85/86/87) und CCS-DC-Erkennung.',
  },
];

/** Tab „Einstellungen": Verbindung, Dashboard-Layout, Klima-OBD-Quelle, OTA-Updates, Anzeige, BLE-UUIDs. */
export function SettingsScreen({
  onOpenManual,
  onOpenAbout,
  onStartLayoutEdit,
  onOpenReport,
}: {
  onOpenManual: () => void;
  onOpenAbout: () => void;
  onStartLayoutEdit?: () => void;
  onOpenReport?: () => void;
}) {
  const connectState = useConnectState();
  const ota = useOtaSnapshot();
  const dashSnap = useDashboardSnapshot();
  const detectedHvac = useDetectedHvacSource();
  const btAdapterMode = useBluetoothAdapterMode();
  const btDetectedProfile = useBluetoothDetectedProfile();
  const telemetry = useTelemetrySnapshot();
  const debugLogging = useDebugLogging();
  const fastUpdateEnabled = useFastUpdateEnabled();
  const ftp = useFtpUploader();
  const hvac = dashSnap.hvacConfig;

  const [testerNameDraft, setTesterNameDraft] = useState(telemetry.testerName);
  useEffect(() => {
    setTesterNameDraft(telemetry.testerName);
  }, [telemetry.testerName]);

  // Lokaler Edit-Puffer für FTP-Server-Konfiguration
  const [hostDraft, setHostDraft] = useState(ftp.host);
  const [portDraft, setPortDraft] = useState(String(ftp.port));
  const [userDraft, setUserDraft] = useState(ftp.user);
  const [passDraft, setPassDraft] = useState(ftpLogUploader.getConfig().password);
  const [remoteDraft, setRemoteDraft] = useState(ftp.remotePath);
  useEffect(() => {
    setHostDraft(ftp.host);
    setPortDraft(String(ftp.port));
    setUserDraft(ftp.user);
    setRemoteDraft(ftp.remotePath);
  }, [ftp.host, ftp.port, ftp.user, ftp.remotePath]);

  const [keepScreenOn, setKeepScreenOn] = useKeepScreenOn();
  const [serviceUuid, setServiceUuid] = useState(BluetoothConstants.serviceUuid);
  const [writeUuid, setWriteUuid] = useState(BluetoothConstants.writeCharacteristicUuid);
  const [notifyUuid, setNotifyUuid] = useState(BluetoothConstants.notifyCharacteristicUuid);
  const [autoConnect, setAutoConnect] = useState(true);
  const [autoConnectLoaded, setAutoConnectLoaded] = useState(false);
  const [hasStoredAdapter, setHasStoredAdapter] = useState(false);

  // Adapter-Gedächtnis & Auto-Connect-Einstellung laden
  useEffect(() => {
    let active = true;
    void (async () => {
      const pref = await bluetoothManager.loadPreferredAdapter();
      const enabled = await AdapterPreferences.isAutoConnectEnabled();
      if (!active) return;
      if (pref) {
        setHasStoredAdapter(true);
      }
      setAutoConnect(enabled);
      setAutoConnectLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);
  const [savedUuid, setSavedUuid] = useState(false);

  // Lokaler Edit-Puffer für Custom-HVAC-PIDs
  const [pAddr, setPAddr] = useState(hvac.pressureAddress);
  const [pPid, setPPid] = useState(hvac.pressurePid);
  const [pFormula, setPFormula] = useState<PressureFormula>(hvac.pressureFormula);
  const [eAddr, setEAddr] = useState(hvac.evapAddress);
  const [ePid, setEPid] = useState(hvac.evapPid);
  const [eFormula, setEFormula] = useState<EvapFormula>(hvac.evapFormula);
  const [savedHvac, setSavedHvac] = useState(false);

  useEffect(() => {
    setPAddr(hvac.pressureAddress);
    setPPid(hvac.pressurePid);
    setPFormula(hvac.pressureFormula);
    setEAddr(hvac.evapAddress);
    setEPid(hvac.evapPid);
    setEFormula(hvac.evapFormula);
  }, [
    hvac.pressureAddress,
    hvac.pressurePid,
    hvac.pressureFormula,
    hvac.evapAddress,
    hvac.evapPid,
    hvac.evapFormula,
  ]);

  const carCount = dashSnap.placements.filter((p) => p.tab === 'car' && !p.hidden).length;
  const batCount = dashSnap.placements.filter((p) => p.tab === 'battery' && !p.hidden).length;
  const chgCount = dashSnap.placements.filter((p) => p.tab === 'charger' && !p.hidden).length;
  const hiddenCount = dashSnap.placements.filter((p) => p.hidden).length;

  const statusText = (() => {
    switch (connectState) {
      case ConnectState.NotConnected:
        return 'Nicht verbunden.';
      case ConnectState.Connecting:
      case ConnectState.Listening:
        return 'Verbindung wird aufgebaut …';
      case ConnectState.Connected:
      case ConnectState.CommunicatingSuccessful:
      case ConnectState.CycleSuccessful:
        return 'Live-Daten werden gelesen.';
      case ConnectState.CommunicatingError:
        return 'Kommunikationsfehler – die ECU ist nicht erreichbar.';
      case ConnectState.CycleError:
        return 'Zyklusfehler, wird neu gestartet.';
      default:
        return 'Nicht verbunden.';
    }
  })();

  const handleSaveUuids = () => {
    BluetoothConstants.serviceUuid = serviceUuid.trim();
    BluetoothConstants.writeCharacteristicUuid = writeUuid.trim();
    BluetoothConstants.notifyCharacteristicUuid = notifyUuid.trim();
    setSavedUuid(true);
    setTimeout(() => setSavedUuid(false), 1800);
  };

  const handleSaveCustomHvac = () => {
    dashboardConfigStore.setHvacConfig({
      mode: 'custom',
      pressureAddress: pAddr,
      pressurePid: pPid,
      pressureFormula: pFormula,
      evapAddress: eAddr,
      evapPid: ePid,
      evapFormula: eFormula,
    });
    setSavedHvac(true);
    setTimeout(() => setSavedHvac(false), 1800);
  };

  const handleResetLayout = () => {
    if (Platform.OS === 'web') {
      dashboardConfigStore.resetLayoutToDefault();
      return;
    }
    Alert.alert(
      'Standard-Layout wiederherstellen?',
      'Alle Kästchen in Car, Batterie und Ladegerät werden auf ihre Werks-Reihenfolge und -Größe zurückgesetzt.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Zurücksetzen',
          style: 'destructive',
          onPress: () => dashboardConfigStore.resetLayoutToDefault(),
        },
      ]
    );
  };

  const isCheckingOta =
    ota.status === 'checking' ||
    ota.status === 'downloading' ||
    ota.status === 'reloading';

  const activeModeInfo = HVAC_MODES.find((m) => m.mode === hvac.mode) ?? HVAC_MODES[0];
  const activeProfileInfo =
    PROFILE_MODES.find((m) => m.mode === dashSnap.vehicleProfile) ?? PROFILE_MODES[0];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* VERBINDUNG */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>VERBINDUNG</Text>
        <View style={styles.card}>
          {connectState === ConnectState.NotConnected ? (
            <Text style={styles.cardText}>
              Nicht verbunden. Zum Verbinden die „Verbinden"-Schaltfläche oben nutzen.
            </Text>
          ) : (
            <View style={styles.connectedRow}>
              <Text style={styles.connectedText}>
                Verbunden mit {bluetoothManager.connectedPeripheralName ?? 'Interface'}
              </Text>
              <Pressable onPress={() => void obdEngine.stop()}>
                <Text style={styles.disconnectText}>Trennen</Text>
              </Pressable>
            </View>
          )}
          <Text style={styles.cardText}>{statusText}</Text>
        </View>
      </View>

      {/* DASHBOARD & KÄSTCHEN-LAYOUT */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>DASHBOARD & KÄSTCHEN-LAYOUT</Text>
        <View style={styles.card}>
          <Text style={styles.hintText}>
            Aktive Kästchen: Car ({carCount}) • Batterie ({batCount}) • Ladegerät ({chgCount})
            {hiddenCount > 0 ? ` • Ausgeblendet (${hiddenCount})` : ''}
          </Text>

          {onStartLayoutEdit ? (
            <Pressable style={styles.saveButton} onPress={onStartLayoutEdit}>
              <Text style={styles.saveButtonText}>✎ Kästchen-Layout jetzt bearbeiten</Text>
            </Pressable>
          ) : null}

          <Pressable style={styles.secondaryButton} onPress={handleResetLayout}>
            <Text style={styles.secondaryButtonText}>↺ Standard-Layout wiederherstellen</Text>
          </Pressable>

          <Text style={styles.hintText}>
            Tipp: Du kannst auch jederzeit auf jedem Tab oben auf „✎ Layout" tippen oder ein Kästchen kurz gedrückt halten.
          </Text>
        </View>
      </View>

      {/* FAHRZEUG-PROFIL (Gen 3/4 i3 / MINI SE  vs.  Gen 5 i4/iX/iX1/i5) */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>FAHRZEUG-PROFIL</Text>
        <View style={styles.card}>
          <Text style={styles.hintText}>
            Automatisch erkennen lässt BimmerLive die verbauten Steuergeräte (SME, Kombi/Headunit,
            3-Phasen-Lader, CCS-DC) selbst ermitteln. Manuelle Wahl kann helfen, wenn die
            automatische Erkennung schwankt.
          </Text>
          <View style={styles.modeGrid}>
            {PROFILE_MODES.map((item) => {
              const selected = dashSnap.vehicleProfile === item.mode;
              return (
                <Pressable
                  key={item.mode}
                  onPress={() => dashboardConfigStore.setVehicleProfile(item.mode)}
                  style={[styles.modeChip, selected && styles.modeChipSelected]}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      selected && styles.modeChipTextSelected,
                    ]}
                  >
                    {item.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hintText}>{activeProfileInfo.desc}</Text>
          <View style={styles.otaMetaRow}>
            <Text style={styles.hintText}>Erkannt:</Text>
            <Text style={styles.otaMetaValue}>
              {obdEngine.detectedPlatform === 'gen5'
                ? 'Gen 5 (i4/iX/iX3/iX1/i5)'
                : obdEngine.detectedPlatform === 'gen3_4'
                  ? 'Gen 3/4 (i3 / MINI SE)'
                  : 'Wird bei Verbindung erkannt'}
              {'  ·  '}
              {obdEngine.kombiAddress === '663' ? 'HU 663' : 'Kombi 660'}
            </Text>
          </View>
        </View>
      </View>

      {/* KLIMAANLAGE (OBD-QUELLE & PIDS) */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>KLIMAANLAGE (OBD-QUELLE & PIDS)</Text>
        <View style={styles.card}>
          <Text style={styles.cardText}>Quelle für Kompressordruck & Verdampfertemp.:</Text>
          <View style={styles.modeGrid}>
            {HVAC_MODES.map((item) => {
              const selected = hvac.mode === item.mode;
              return (
                <Pressable
                  key={item.mode}
                  onPress={() => dashboardConfigStore.setHvacConfig({ mode: item.mode })}
                  style={[styles.modeChip, selected && styles.modeChipSelected]}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      selected && styles.modeChipTextSelected,
                    ]}
                  >
                    {item.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.hintText}>{activeModeInfo.desc}</Text>

          {hvac.mode === 'auto' && (
            <View style={styles.otaMetaRow}>
              <Text style={styles.hintText}>Erkannte Quelle:</Text>
              <Text style={styles.otaMetaValue}>
                {detectedHvac === 'bmw_ihka'
                  ? 'BMW i3 IHKA (678)'
                  : detectedHvac === 'esp32'
                    ? 'ESP32 Gateway (660)'
                    : 'Wird bei Verbindung erkannt'}
              </Text>
            </View>
          )}

          {hvac.mode === 'custom' && (
            <View style={styles.customHvacBox}>
              <Text style={styles.subLabel}>KOMPRESSORDRUCK (HOCHDRUCK [bar])</Text>
              <View style={styles.inlineInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tinyLabel}>CAN-Adr. (3 Hex)</Text>
                  <TextInput
                    style={styles.uuidInput}
                    value={pAddr}
                    onChangeText={setPAddr}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={3}
                    placeholder="678"
                    placeholderTextColor={AppTheme.foregroundDim}
                  />
                </View>
                <View style={{ flex: 2 }}>
                  <Text style={styles.tinyLabel}>UDS-Request</Text>
                  <TextInput
                    style={styles.uuidInput}
                    value={pPid}
                    onChangeText={setPPid}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    placeholder="22 D8 D9"
                    placeholderTextColor={AppTheme.foregroundDim}
                  />
                </View>
              </View>
              <View style={styles.formulaRow}>
                {PRESSURE_FORMULAS.map((f) => {
                  const active = pFormula === f.key;
                  return (
                    <Pressable
                      key={f.key}
                      onPress={() => setPFormula(f.key)}
                      style={[styles.formulaChip, active && styles.formulaChipActive]}
                    >
                      <Text
                        style={[
                          styles.formulaChipText,
                          active && styles.formulaChipTextActive,
                        ]}
                      >
                        {f.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.subLabel, { marginTop: spacing.sm }]}>
                VERDAMPFER- / KÄLTEMITTELTEMPERATUR [°C]
              </Text>
              <View style={styles.inlineInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tinyLabel}>CAN-Adr. (3 Hex)</Text>
                  <TextInput
                    style={styles.uuidInput}
                    value={eAddr}
                    onChangeText={setEAddr}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={3}
                    placeholder="678"
                    placeholderTextColor={AppTheme.foregroundDim}
                  />
                </View>
                <View style={{ flex: 2 }}>
                  <Text style={styles.tinyLabel}>UDS-Request</Text>
                  <TextInput
                    style={styles.uuidInput}
                    value={ePid}
                    onChangeText={setEPid}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    placeholder="22 D8 D7"
                    placeholderTextColor={AppTheme.foregroundDim}
                  />
                </View>
              </View>
              <View style={styles.formulaRow}>
                {EVAP_FORMULAS.map((f) => {
                  const active = eFormula === f.key;
                  return (
                    <Pressable
                      key={f.key}
                      onPress={() => setEFormula(f.key)}
                      style={[styles.formulaChip, active && styles.formulaChipActive]}
                    >
                      <Text
                        style={[
                          styles.formulaChipText,
                          active && styles.formulaChipTextActive,
                        ]}
                      >
                        {f.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable style={styles.saveButton} onPress={handleSaveCustomHvac}>
                <Text style={styles.saveButtonText}>
                  {savedHvac ? 'Klima-PIDs gespeichert ✓' : 'Eigene Klima-PIDs übernehmen'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>

      {/* APP-UPDATES (OVER-THE-AIR) */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>APP-UPDATES (OVER-THE-AIR)</Text>
        <View style={styles.card}>
          <View style={styles.otaMetaRow}>
            <Text style={styles.hintText}>Aktive Version:</Text>
            <Text style={styles.otaMetaValue}>
              {ota.isEmbeddedLaunch || !ota.runningUpdateId
                ? 'Basis-Build 6 (eingebettet)'
                : `OTA ${ota.runningUpdateId.slice(0, 8)}`}
            </Text>
          </View>
          <View style={styles.otaMetaRow}>
            <Text style={styles.hintText}>Kanal / Runtime:</Text>
            <Text style={styles.otaMetaValue}>
              {ota.channel} • v{ota.runtimeVersion}
            </Text>
          </View>
          {ota.runningCreatedAt ? (
            <View style={styles.otaMetaRow}>
              <Text style={styles.hintText}>Stand:</Text>
              <Text style={styles.otaMetaValue}>{ota.runningCreatedAt}</Text>
            </View>
          ) : null}

          {ota.statusMessage ? (
            <Text
              style={[
                styles.otaStatusText,
                ota.status === 'error'
                  ? { color: AppTheme.orange }
                  : ota.status === 'ready'
                    ? { color: AppTheme.accent }
                    : null,
              ]}
            >
              {ota.statusMessage}
            </Text>
          ) : null}

          {ota.status === 'ready' ? (
            <Pressable
              style={styles.saveButton}
              onPress={() => void otaUpdateManager.applyUpdate()}
            >
              <Text style={styles.saveButtonText}>Geladenes Update jetzt starten</Text>
            </Pressable>
          ) : (
            <Pressable
              style={[styles.saveButton, isCheckingOta ? { opacity: 0.65 } : null]}
              disabled={isCheckingOta}
              onPress={() => void otaUpdateManager.checkAndDownload({ silent: false })}
            >
              <Text style={styles.saveButtonText}>
                {ota.status === 'checking'
                  ? 'Prüfe auf Updates …'
                  : ota.status === 'downloading'
                    ? 'Lade Update …'
                    : 'Nach Update suchen'}
              </Text>
            </Pressable>
          )}
          <Text style={styles.hintText}>
            Neue Funktionen & Fixes werden direkt per Over-The-Air-Overlay geladen – ganz ohne neuen TestFlight-Build.
          </Text>
        </View>
      </View>

      {/* ANZEIGE */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>ANZEIGE</Text>
        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <Text style={styles.cardText}>Bildschirm an halten</Text>
            <Switch
              value={keepScreenOn}
              onValueChange={setKeepScreenOn}
              trackColor={{ false: AppTheme.divider, true: AppTheme.accent }}
            />
          </View>
          <Text style={styles.hintText}>
            Sperrt den Schlafmodus – sinnvoll, wenn die App als Dashboard im Auto läuft.
          </Text>
        </View>
      </View>

      {/* OBD-ADAPTER (BLUETOOTH LE) */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>OBD-ADAPTER (BLUETOOTH LE)</Text>
        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardText}>
                Automatisch verbinden (Adapter-Gedächtnis)
              </Text>
              <Text style={styles.hintText}>
                Der einmal gewählte Adapter wird gespeichert. Beim nächsten
                App-Start verbindet sich die App automatisch, sobald der
                Adapter in Reichweite ist.
              </Text>
            </View>
            <Switch
              value={autoConnect}
              onValueChange={async (v) => {
                setAutoConnect(v);
                await AdapterPreferences.setAutoConnectEnabled(v);
              }}
              trackColor={{ false: AppTheme.divider, true: AppTheme.accent }}
            />
          </View>

          {autoConnectLoaded && hasStoredAdapter ? (
            <Pressable
              style={styles.forgetRow}
              onPress={() => {
                Alert.alert(
                  'Adapter-Gedächtnis entfernen?',
                  'Beim nächsten Start muss der Adapter dann erneut gewählt werden.',
                  [
                    {
                      text: 'Entfernen',
                      style: 'destructive',
                      onPress: async () => {
                        await bluetoothManager.clearPreferredAdapter();
                        setHasStoredAdapter(false);
                      },
                    },
                    { text: 'Abbrechen', style: 'cancel' },
                  ]
                );
              }}
            >
              <Text style={styles.forgetText}>Adapter-Gedächtnis entfernen</Text>
            </Pressable>
          ) : null}

          <Text style={styles.cardText}>Adapter-Erkennung:</Text>
          <View style={styles.modeGrid}>
            <Pressable
              onPress={() => bluetoothManager.setAdapterMode('auto')}
              style={[
                styles.modeChip,
                btAdapterMode === 'auto' && styles.modeChipSelected,
              ]}
            >
              <Text
                style={[
                  styles.modeChipText,
                  btAdapterMode === 'auto' && styles.modeChipTextSelected,
                ]}
              >
                Automatisch (alle OBD-Adapter)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => bluetoothManager.setAdapterMode('manual')}
              style={[
                styles.modeChip,
                btAdapterMode === 'manual' && styles.modeChipSelected,
              ]}
            >
              <Text
                style={[
                  styles.modeChipText,
                  btAdapterMode === 'manual' && styles.modeChipTextSelected,
                ]}
              >
                Manuelle UUIDs
              </Text>
            </Pressable>
          </View>

          {btAdapterMode === 'auto' ? (
            <>
              <View style={styles.otaMetaRow}>
                <Text style={styles.hintText}>Erkanntes Profil:</Text>
                <Text style={styles.otaMetaValue}>
                  {btDetectedProfile ?? 'Wird beim Verbinden erkannt'}
                </Text>
              </View>
              <Text style={styles.hintText}>
                Erkennt das eigene ESP32-Interface sowie OBDLink CX, Vgate iCar Pro BLE 4.0, Veepeak BLE/BLE+, Carista, Viecar, LELink, Nordic UART u.v.m. vollautomatisch anhand der Bluetooth-GATT-Dienste.
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.cardText}>Service-UUID:</Text>
              <TextInput
                style={styles.uuidInput}
                value={serviceUuid}
                onChangeText={setServiceUuid}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={styles.cardText}>Write-Characteristic:</Text>
              <TextInput
                style={styles.uuidInput}
                value={writeUuid}
                onChangeText={setWriteUuid}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={styles.cardText}>Notify-Characteristic:</Text>
              <TextInput
                style={styles.uuidInput}
                value={notifyUuid}
                onChangeText={setNotifyUuid}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Pressable style={styles.saveButton} onPress={handleSaveUuids}>
                <Text style={styles.saveButtonText}>
                  {savedUuid ? 'UUIDs gespeichert ✓' : 'UUIDs übernehmen'}
                </Text>
              </Pressable>
              <Text style={styles.hintText}>
                Erzwingt feste GATT-UUIDs statt der automatischen Adapter-Erkennung.
              </Text>
            </>
          )}
        </View>
      </View>

      {/* DIAGNOSE & FEHLERANALYSE */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>DIAGNOSE & FEHLERANALYSE</Text>
        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <Text style={styles.cardText}>Automatische Diagnose-Übertragung</Text>
            <Switch
              value={telemetry.enabled}
              onValueChange={(v) => telemetryLogger.setEnabled(v)}
              trackColor={{ false: AppTheme.divider, true: AppTheme.accent }}
            />
          </View>

          <View style={styles.toggleRow}>
            <Text style={styles.cardText}>Debug: Alle Frames loggen</Text>
            <Switch
              value={debugLogging}
              onValueChange={(v) => void obdEngine.setDebugLogging(v)}
              trackColor={{ false: AppTheme.divider, true: AppTheme.accent }}
            />
          </View>

          <View style={styles.toggleRow}>
            <Text style={styles.cardText}>Schnell-Update für Live-Werte (Test)</Text>
            <Switch
              value={fastUpdateEnabled}
              onValueChange={(v) => void obdEngine.setFastUpdateEnabled(v)}
              trackColor={{ false: AppTheme.divider, true: AppTheme.accent }}
            />
          </View>

          <Text style={styles.cardText}>Tester-Name / Fahrzeug:</Text>
          <TextInput
            style={styles.uuidInput}
            value={testerNameDraft}
            onChangeText={setTesterNameDraft}
            onBlur={() => telemetryLogger.setTesterName(testerNameDraft)}
            onSubmitEditing={() => telemetryLogger.setTesterName(testerNameDraft)}
            placeholder="z. B. Lukas – i3 120Ah"
            placeholderTextColor={AppTheme.foregroundDim}
            autoCorrect={false}
          />

          <View style={styles.otaMetaRow}>
            <Text style={styles.hintText}>Session-Code:</Text>
            <Text style={styles.otaMetaValue}>#{telemetry.shortCode}</Text>
          </View>
          <View style={styles.otaMetaRow}>
            <Text style={styles.hintText}>Status:</Text>
            <Text style={styles.otaMetaValue}>
              {telemetry.uploading
                ? 'Sende …'
                : `${telemetry.sentBatches} Pakete gesendet${telemetry.queuedBatches > 0 ? ` · ${telemetry.queuedBatches} gepuffert` : ''}`}
            </Text>
          </View>
          {telemetry.lastSentAt ? (
            <View style={styles.otaMetaRow}>
              <Text style={styles.hintText}>Letzter Upload:</Text>
              <Text style={styles.otaMetaValue}>{telemetry.lastSentAt}</Text>
            </View>
          ) : null}

          {onOpenReport ? (
            <Pressable
              style={styles.saveButton}
              onPress={() => {
                telemetryLogger.setTesterName(testerNameDraft);
                onOpenReport();
              }}
            >
              <Text style={styles.saveButtonText}>
                🐞 Problem / Diagnose-Schnappschuss senden
              </Text>
            </Pressable>
          ) : null}

          <Text style={styles.hintText}>
            Überträgt Live-Signale, erkannte BLE-GATT-Profile, Steuergeräte-Antworten und Fehlerprotokolle (inkl. Offline-Puffer bei fehlendem Empfang) an den Diagnose-Server. Der Debug-Schalter protokolliert zusätzlich alle gesendeten und empfangenen Frames im Log-Tab (zur Fehleranalyse – melde die Raw-Hex-Werte nach Bedarf). Das Schnell-Update erhöht die Abfragerate von Geschwindigkeit und SOC (Test-Feature, erhöht die Zyklusdauer).
          </Text>
        </View>
      </View>

      {/* FTP-LOG-UPLOAD */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>FTP-LOG-UPLOAD</Text>
        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <Text style={styles.cardText}>Protokoll auf FTP-Server uploaden</Text>
            <Switch
              value={ftp.enabled}
              onValueChange={(v) => ftpLogUploader.setEnabled(v)}
              trackColor={{ false: AppTheme.divider, true: AppTheme.accent }}
            />
          </View>

          <Text style={styles.cardText}>Server:</Text>
          <TextInput
            style={styles.uuidInput}
            value={hostDraft}
            onChangeText={setHostDraft}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Host"
            placeholderTextColor={AppTheme.foregroundDim}
          />
          <TextInput
            style={styles.uuidInput}
            value={portDraft}
            onChangeText={setPortDraft}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numeric"
            placeholder="Port"
            placeholderTextColor={AppTheme.foregroundDim}
          />

          <Text style={styles.cardText}>Benutzer:</Text>
          <TextInput
            style={styles.uuidInput}
            value={userDraft}
            onChangeText={setUserDraft}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="FTP-User"
            placeholderTextColor={AppTheme.foregroundDim}
          />
          <TextInput
            style={styles.uuidInput}
            value={passDraft}
            onChangeText={setPassDraft}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            placeholder="Passwort"
            placeholderTextColor={AppTheme.foregroundDim}
          />

          <Text style={styles.cardText}>Remote-Verzeichnis:</Text>
          <TextInput
            style={styles.uuidInput}
            value={remoteDraft}
            onChangeText={setRemoteDraft}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="/Bimmerlive/logs"
            placeholderTextColor={AppTheme.foregroundDim}
          />

          <Pressable
            style={styles.saveButton}
            onPress={() => {
              const portNum = parseInt(portDraft, 10);
              const current = ftpLogUploader.getConfig();
              ftpLogUploader.setConfig({
                host: hostDraft.trim(),
                port: Number.isFinite(portNum) && portNum > 0 ? portNum : 21,
                user: userDraft.trim(),
                password: passDraft.trim() !== '' ? passDraft : current.password,
                remotePath: remoteDraft.trim() || '/Bimmerlive/logs',
              });
            }}
          >
            <Text style={styles.saveButtonText}>FTP-Konfiguration speichern</Text>
          </Pressable>

          <View style={styles.otaMetaRow}>
            <Text style={styles.hintText}>Status:</Text>
            <Text style={styles.otaMetaValue}>
              {ftp.uploading
                ? 'Upload läuft …'
                : `${ftp.uploads} Uploads${ftp.failedUploads > 0 ? ` · ${ftp.failedUploads} fehlgeschlagen` : ''}`}
            </Text>
          </View>
          {ftp.lastUploadAt ? (
            <View style={styles.otaMetaRow}>
              <Text style={styles.hintText}>Letzter Upload:</Text>
              <Text style={styles.otaMetaValue}>{ftp.lastUploadAt}</Text>
            </View>
          ) : null}
          {ftp.lastFileName ? (
            <View style={styles.otaMetaRow}>
              <Text style={styles.hintText}>Datei:</Text>
              <Text style={styles.otaMetaValue}>{ftp.lastFileName}</Text>
            </View>
          ) : null}
          {ftp.lastError ? (
            <Text style={styles.hintText}>{ftp.lastError}</Text>
          ) : null}

          <Text style={styles.hintText}>
            Lädt das Engine-Protokoll in regelmäßigen Abständen (ca. 60 s, ggf. sofort beim App-Background) als Log-Datei auf den FTP-Server hoch.
          </Text>
        </View>
      </View>

      {/* INFO */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>INFO</Text>
        <View style={styles.card}>
          <Pressable style={styles.linkRow} onPress={onOpenManual}>
            <Text style={styles.linkText}>📖 Handbuch</Text>
          </Pressable>
          <Pressable style={[styles.linkRow, styles.linkRowLast]} onPress={onOpenAbout}>
            <Text style={styles.linkText}>ℹ️ Über BimmerLive</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AppTheme.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: AppTheme.foregroundDim,
  },
  card: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardText: {
    color: AppTheme.foreground,
    fontSize: 15,
  },
  connectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  connectedText: {
    color: AppTheme.foreground,
    fontSize: 15,
    fontWeight: '500',
  },
  disconnectText: {
    color: AppTheme.orange,
    fontWeight: '600',
    fontSize: 14,
  },
  hintText: {
    color: AppTheme.foregroundDim,
    fontSize: 13,
    lineHeight: 18,
  },
  otaMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  otaMetaValue: {
    color: AppTheme.foreground,
    fontSize: 13,
    fontFamily: MONO_FONT,
  },
  otaStatusText: {
    color: AppTheme.foreground,
    fontSize: 13,
    marginTop: spacing.xs,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  forgetRow: {
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  forgetText: {
    color: AppTheme.orange,
    fontSize: 13,
    fontWeight: '600',
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 2,
  },
  modeChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: AppTheme.background,
    borderWidth: 1,
    borderColor: AppTheme.border,
  },
  modeChipSelected: {
    borderColor: AppTheme.accent,
    backgroundColor: 'rgba(64, 214, 196, 0.16)',
  },
  modeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppTheme.foregroundDim,
  },
  modeChipTextSelected: {
    color: AppTheme.accent,
    fontWeight: '700',
  },
  customHvacBox: {
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AppTheme.divider,
    gap: spacing.xs,
  },
  subLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: AppTheme.accent,
  },
  tinyLabel: {
    fontSize: 11,
    color: AppTheme.foregroundDim,
    marginBottom: 3,
  },
  inlineInputs: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  formulaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  formulaChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: AppTheme.background,
    borderWidth: 1,
    borderColor: AppTheme.border,
  },
  formulaChipActive: {
    borderColor: AppTheme.accent,
    backgroundColor: 'rgba(64, 214, 196, 0.16)',
  },
  formulaChipText: {
    fontSize: 11,
    color: AppTheme.foregroundDim,
    fontWeight: '600',
  },
  formulaChipTextActive: {
    color: AppTheme.accent,
  },
  uuidInput: {
    color: AppTheme.accent,
    fontSize: 12,
    fontFamily: MONO_FONT,
    backgroundColor: AppTheme.background,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
  },
  saveButton: {
    backgroundColor: AppTheme.accent,
    borderRadius: 10,
    paddingVertical: spacing.sm + 2,
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  saveButtonText: {
    color: AppTheme.background,
    fontWeight: '700',
    fontSize: 14,
  },
  secondaryButton: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 10,
    paddingVertical: spacing.sm + 1,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: AppTheme.border,
  },
  secondaryButtonText: {
    color: AppTheme.foreground,
    fontWeight: '600',
    fontSize: 13,
  },
  linkRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.divider,
  },
  linkRowLast: {
    borderBottomWidth: 0,
  },
  linkText: {
    color: AppTheme.accent,
    fontSize: 16,
    fontWeight: '500',
  },
});
