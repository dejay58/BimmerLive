import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Keyboard,
  LayoutChangeEvent,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { ReportIssueModal } from './components/ReportIssueModal';
import { ConnectionPill } from './components/UI';
import { UpdateOverlay } from './components/UpdateOverlay';
import {
  BluetoothConstants,
  bluetoothManager,
  ConnectState,
  ftpLogUploader,
  obdEngine,
  otaUpdateManager,
  signalHistoryStore,
  telemetryLogger,
} from './engine';
import {
  dashboardConfigStore,
  useBluetoothAdapterMode,
  useBluetoothError,
  useBluetoothServiceFilter,
  useBluetoothState,
  useConnectState,
  useDashboardSnapshot,
  useFoundPeripherals,
} from './hooks/useEngine';
import { useKeepScreenOn } from './hooks/useKeepScreenOn';
import { AboutScreen } from './screens/AboutScreen';
import { BatteryScreen } from './screens/BatteryScreen';
import { CarScreen } from './screens/CarScreen';
import { ChargerScreen } from './screens/ChargerScreen';
import { LogScreen } from './screens/LogScreen';
import { ManualScreen } from './screens/ManualScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { AppTheme, spacing } from './theme';

type TabKey = 'car' | 'battery' | 'charger' | 'log' | 'settings';
type SubScreen = 'manual' | 'about' | null;

const TABS: Array<{ key: TabKey; title: string; icon: string; cycleTab?: number }> = [
  { key: 'car', title: 'Car', icon: '🚗', cycleTab: 0 },
  { key: 'battery', title: 'Batterie', icon: '🔋', cycleTab: 1 },
  { key: 'charger', title: 'Ladegerät', icon: '⚡', cycleTab: 2 },
  { key: 'log', title: 'Log', icon: '📋' },
  { key: 'settings', title: 'Einstellungen', icon: '⚙️' },
];

/** Geräteauswahl: Automatische OBD-Adapter-Erkennung (ESP32, OBDLink, Vgate, Veepeak …). */
function DevicePicker({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const btState = useBluetoothState();
  const peripherals = useFoundPeripherals();
  const btError = useBluetoothError();
  const filterByService = useBluetoothServiceFilter();
  const adapterMode = useBluetoothAdapterMode();
  const scanning = btState === 'scanning';

  const handleClose = () => {
    bluetoothManager.stopScanning();
    onClose();
  };

  const handleScan = async () => {
    if (scanning) {
      bluetoothManager.stopScanning();
      return;
    }
    const granted = await bluetoothManager.requestPermissions();
    if (!granted) {
      Alert.alert(
        'Bluetooth',
        bluetoothManager.lastError ?? 'Die Bluetooth-Genehmigung wurde nicht erteilt.'
      );
      return;
    }
    await bluetoothManager.startScanning();
  };

  const handleToggleFilter = (enabled: boolean) => {
    bluetoothManager.setFilterByService(enabled);
    if (scanning) {
      void bluetoothManager.startScanning();
    }
  };

  const handleConnect = (id: string) => {
    bluetoothManager.stopScanning();
    obdEngine.connect(id);
    onClose();
  };

  // Adapter-Gedächtnis anzeigen
  const preferred = bluetoothManager.preferredAdapter;
  const handleForget = async () => {
    await bluetoothManager.clearPreferredAdapter();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.modalSafe}>
        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>OBD-Adapter verbinden</Text>
            <Pressable onPress={handleClose} style={styles.closeButton} hitSlop={8}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>
          <ScrollView style={styles.modalBody} contentContainerStyle={styles.modalBodyContent}>
            <View style={styles.filterCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.filterTitle}>
                  {adapterMode === 'auto'
                    ? 'Nur erkannte OBD-Adapter zeigen'
                    : 'Nur manuelle Service-UUID filtern'}
                </Text>
                <Text style={styles.filterSub} numberOfLines={2}>
                  {adapterMode === 'auto'
                    ? 'Automatische GATT-Erkennung: ESP32, OBDLink CX, Vgate iCar Pro, Veepeak, Carista u.v.m.'
                    : BluetoothConstants.serviceUuid}
                </Text>
              </View>
              <Switch
                value={filterByService}
                onValueChange={handleToggleFilter}
                trackColor={{ false: AppTheme.divider, true: AppTheme.accent }}
              />
            </View>

            {btError ? (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{btError}</Text>
              </View>
            ) : null}

            <Pressable style={styles.scanButton} onPress={() => void handleScan()}>
              <Text style={styles.scanButtonText}>
                {scanning ? 'Suche läuft … (Tippen zum Stoppen)' : 'Adapter suchen'}
              </Text>
            </Pressable>

            {preferred ? (
              <Pressable style={styles.forgetCard} onPress={() => void handleForget()}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.forgetTitle}>
                    ✓ gemerkt: {preferred.name ?? preferred.id.slice(0, 8)}
                  </Text>
                  <Text style={styles.forgetSub}>
                    Beim nächsten Start verbindet die App sich automatisch.
                  </Text>
                </View>
                <Text style={styles.forgetText}>Vergessen</Text>
              </Pressable>
            ) : null}

            {peripherals.length === 0 ? (
              <Text style={styles.emptyText}>
                {scanning
                  ? 'Suche nach OBD-Adaptern & ESP32-Interfaces in Reichweite …'
                  : 'Starte die Suche. BimmerLive erkennt das passende Bluetooth-Protokoll beim Verbinden automatisch (bei eigenem Bluetooth-Namen ggf. oben den Filter deaktivieren).'}
              </Text>
            ) : (
              peripherals.map((p) => (
                <Pressable
                  key={p.id}
                  style={styles.deviceRow}
                  onPress={() => handleConnect(p.id)}
                >
                  <Text style={styles.deviceIcon}>
                    {preferred && p.id === preferred.id ? '★' : '◉'}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.deviceName}>
                      {p.name ?? 'Unbekanntes Gerät'}
                    </Text>
                    <View style={styles.deviceMetaRow}>
                      {p.adapterHint ? (
                        <Text style={styles.deviceHintBadge}>{p.adapterHint}</Text>
                      ) : null}
                      {preferred && p.id === preferred.id ? (
                        <Text style={styles.rememberedBadge}>gemerkt</Text>
                      ) : null}
                      <Text style={styles.deviceId}>{p.id.slice(0, 8)}</Text>
                    </View>
                  </View>
                  <Text style={styles.deviceRssi}>{p.rssi} dBm</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function DashboardShell() {
  const { width: windowWidth } = useWindowDimensions();
  const [pagerWidth, setPagerWidth] = useState(0);
  const pageWidth = pagerWidth > 0 ? pagerWidth : windowWidth;

  const [activeTab, setActiveTab] = useState<TabKey>('car');
  const [subScreen, setSubScreen] = useState<SubScreen>(null);
  const [showDevicePicker, setShowDevicePicker] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [keepScreenOn, setKeepScreenOn] = useKeepScreenOn();
  const connectState = useConnectState();
  const dashboardSnap = useDashboardSnapshot();

  const pagerRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const activeTabRef = useRef<TabKey>('car');
  activeTabRef.current = activeTab;

  const isDataTab =
    subScreen === null &&
    (activeTab === 'car' || activeTab === 'battery' || activeTab === 'charger');

  useEffect(() => {
    const tab = TABS.find((t) => t.key === activeTab);
    if (tab?.cycleTab !== undefined) {
      obdEngine.setTab(tab.cycleTab);
    }
  }, [activeTab]);

  // Bei Breitenänderung (z. B. Rotation oder Rückkehr aus SubScreen) Pager synchron ausrichten
  useEffect(() => {
    if (subScreen !== null || pageWidth <= 0) return;
    const idx = TABS.findIndex((t) => t.key === activeTabRef.current);
    if (idx >= 0) {
      requestAnimationFrame(() => {
        pagerRef.current?.scrollTo({ x: idx * pageWidth, animated: false });
      });
    }
  }, [pageWidth, subScreen]);

  // Auto-Connect: wenn ein Adapter im Gedächtnis liegt, ONCE nach App-Start
  // automatisch suchen und verbinden. NICHT bei jedem Abbruch triggern –
  // das verursacht eine Verbindungs-Flapping-Schleife (Connect/NotConnect
  // im Rapport), die den Datenfluss kaputt macht.
  const autoConnectFiredRef = useRef(false);
  useEffect(() => {
    if (autoConnectFiredRef.current) return;
    if (connectState !== ConnectState.NotConnected) return;
    autoConnectFiredRef.current = true;
    void bluetoothManager.autoConnectToPreferred();
  }, [connectState]);

  // Automatische OTA-Update-Prüfung, Verlaufs-Aufzeichnung & Diagnose-Logger nach dem App-Start
  useEffect(() => {
    void signalHistoryStore.start();
    void telemetryLogger.start();

    // FTP-Log-Upload: Log-Quelle binden und periodischen Upload starten
    ftpLogUploader.bind(
      () => obdEngine.logText,
      () => telemetryLogger.getSnapshot().sessionId
    );
    ftpLogUploader.start();

    const startupTimer = setTimeout(() => {
      void otaUpdateManager.autoCheck();
    }, 1500);

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        // Schutz vor RN 0.88 TextInput-Background-Crash (expo#54200)
        Keyboard.dismiss();
        void signalHistoryStore.persistNow();
        void telemetryLogger.flush('app_background');
        void ftpLogUploader.flush('app_background');
      } else {
        void otaUpdateManager.autoCheck();
        void telemetryLogger.flush('app_foreground');
        void ftpLogUploader.flush('app_foreground');
      }
    });

    return () => {
      clearTimeout(startupTimer);
      sub.remove();
      signalHistoryStore.stopTimers();
      telemetryLogger.stopTimer();
      ftpLogUploader.stopTimer();
    };
  }, []);

  const selectTab = (key: TabKey, animate = true) => {
    Keyboard.dismiss();
    const wasInSubScreen = subScreen !== null;
    setSubScreen(null);
    setActiveTab(key);
    const idx = TABS.findIndex((t) => t.key === key);
    if (idx >= 0 && pageWidth > 0) {
      if (wasInSubScreen) {
        requestAnimationFrame(() => {
          pagerRef.current?.scrollTo({ x: idx * pageWidth, animated: false });
        });
      } else {
        pagerRef.current?.scrollTo({ x: idx * pageWidth, animated: animate });
      }
    }
  };

  const handlePagerLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== pagerWidth) {
      setPagerWidth(w);
    }
  };

  const syncTabFromScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (pageWidth <= 0) return;
    const rawIdx = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
    const clampedIdx = Math.max(0, Math.min(TABS.length - 1, rawIdx));
    const nextKey = TABS[clampedIdx].key;
    if (nextKey !== activeTabRef.current) {
      Keyboard.dismiss();
      setActiveTab(nextKey);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.container}>
        {/* Verbindungsleiste */}
        <View style={styles.connectionBar}>
          <ConnectionPill state={connectState} />
          <View style={{ flex: 1, minWidth: 2 }} />
          {isDataTab && (
            <Pressable
              style={[
                styles.layoutToggleBtn,
                dashboardSnap.editMode && styles.layoutToggleBtnActive,
              ]}
              onPress={() => dashboardConfigStore.toggleEditMode()}
            >
              <Text
                style={[
                  styles.layoutToggleText,
                  dashboardSnap.editMode && styles.layoutToggleTextActive,
                ]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
              >
                {dashboardSnap.editMode ? '✓ Fertig' : '✎ Layout'}
              </Text>
            </Pressable>
          )}
          {connectState === ConnectState.NotConnected ? (
            <Pressable
              style={styles.connectButton}
              onPress={() => setShowDevicePicker(true)}
            >
              <Text
                style={styles.connectButtonText}
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
              >
                Verbinden
              </Text>
            </Pressable>
          ) : (
            <Pressable
              style={styles.disconnectBtn}
              onPress={() => void obdEngine.stop()}
            >
              <Text
                style={styles.disconnectText}
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
              >
                Trennen
              </Text>
            </Pressable>
          )}
          <Pressable
            style={styles.iconCircleBtn}
            onPress={() => setShowReportModal(true)}
            hitSlop={6}
          >
            <Text style={styles.reportIcon} maxFontSizeMultiplier={1}>
              🐞
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.iconCircleBtn,
              keepScreenOn && styles.iconCircleBtnActive,
            ]}
            onPress={() => setKeepScreenOn(!keepScreenOn)}
            hitSlop={6}
          >
            <Text
              style={[
                styles.screenIcon,
                { color: keepScreenOn ? AppTheme.accent : AppTheme.foregroundDim },
              ]}
              maxFontSizeMultiplier={1}
            >
              {keepScreenOn ? '◉' : '○'}
            </Text>
          </Pressable>
        </View>

        {/* Zurück-Leiste für Handbuch / Über die App */}
        {subScreen !== null ? (
          <View style={styles.subHeader}>
            <Pressable
              onPress={() => setSubScreen(null)}
              style={styles.backBtn}
              hitSlop={8}
            >
              <Text style={styles.backText}>‹ Zurück</Text>
            </Pressable>
            <Text style={styles.subHeaderTitle}>
              {subScreen === 'manual' ? 'Handbuch' : 'Über BimmerLive'}
            </Text>
            <View style={styles.backBtn} />
          </View>
        ) : null}

        {/* Aktiver Tab-Inhalt mit horizontalem Wischen (Swipe) zwischen den 5 Bildschirmen */}
        <View style={styles.screenBody} onLayout={handlePagerLayout}>
          {subScreen === 'manual' ? (
            <ManualScreen />
          ) : subScreen === 'about' ? (
            <AboutScreen />
          ) : (
            <ScrollView
              ref={pagerRef}
              horizontal
              pagingEnabled
              bounces={false}
              directionalLockEnabled
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              scrollEnabled={!dashboardSnap.editMode}
              scrollEventThrottle={32}
              onMomentumScrollEnd={syncTabFromScroll}
              onScrollEndDrag={(e) => {
                const vx = e.nativeEvent.velocity?.x ?? 0;
                if (Math.abs(vx) < 0.05) {
                  syncTabFromScroll(e);
                }
              }}
              style={styles.pager}
            >
              <View style={{ width: pageWidth, flex: 1 }}>
                <CarScreen />
              </View>
              <View style={{ width: pageWidth, flex: 1 }}>
                <BatteryScreen />
              </View>
              <View style={{ width: pageWidth, flex: 1 }}>
                <ChargerScreen />
              </View>
              <View style={{ width: pageWidth, flex: 1 }}>
                <LogScreen
                  isActive={activeTab === 'log'}
                  onOpenReport={() => setShowReportModal(true)}
                />
              </View>
              <View style={{ width: pageWidth, flex: 1 }}>
                <SettingsScreen
                  onOpenManual={() => setSubScreen('manual')}
                  onOpenAbout={() => setSubScreen('about')}
                  onOpenReport={() => setShowReportModal(true)}
                  onStartLayoutEdit={() => {
                    dashboardConfigStore.setEditMode(true);
                    selectTab('car');
                  }}
                />
              </View>
            </ScrollView>
          )}
        </View>

        {/* Schwebendes Over-The-Air Update-Overlay */}
        <UpdateOverlay />

        {/* Untere Tab-Navigation */}
        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const focused = activeTab === tab.key && subScreen === null;
            return (
              <Pressable
                key={tab.key}
                style={styles.tabItem}
                onPress={() => selectTab(tab.key)}
              >
                <Text
                  style={[
                    styles.tabIcon,
                    { opacity: focused ? 1 : 0.6 },
                  ]}
                  maxFontSizeMultiplier={1.05}
                >
                  {tab.icon}
                </Text>
                <Text
                  style={[
                    styles.tabLabel,
                    { color: focused ? AppTheme.accent : AppTheme.foregroundDim },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  maxFontSizeMultiplier={1.05}
                >
                  {tab.title}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <DevicePicker
          visible={showDevicePicker}
          onClose={() => setShowDevicePicker(false)}
        />

        <ReportIssueModal
          visible={showReportModal}
          onClose={() => setShowReportModal(false)}
        />
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <DashboardShell />
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: AppTheme.background,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight ?? 0 : 0,
  },
  container: {
    flex: 1,
    backgroundColor: AppTheme.background,
  },
  connectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: AppTheme.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppTheme.divider,
  },
  layoutToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: AppTheme.cardBackground,
    borderWidth: 1,
    borderColor: AppTheme.border,
    flexShrink: 0,
  },
  layoutToggleBtnActive: {
    backgroundColor: AppTheme.accent,
    borderColor: AppTheme.accent,
  },
  layoutToggleText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: AppTheme.foreground,
  },
  layoutToggleTextActive: {
    color: AppTheme.background,
    fontWeight: '700',
  },
  connectButton: {
    backgroundColor: AppTheme.accent,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    flexShrink: 0,
  },
  connectButtonText: {
    color: AppTheme.background,
    fontWeight: '700',
    fontSize: 13,
  },
  disconnectBtn: {
    backgroundColor: 'rgba(255, 159, 67, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 159, 67, 0.45)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 18,
    flexShrink: 0,
  },
  disconnectText: {
    color: AppTheme.orange,
    fontWeight: '700',
    fontSize: 12.5,
  },
  iconCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: AppTheme.cardBackground,
    borderWidth: 1,
    borderColor: AppTheme.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconCircleBtnActive: {
    borderColor: 'rgba(64, 214, 196, 0.45)',
    backgroundColor: 'rgba(64, 214, 196, 0.12)',
  },
  screenIcon: {
    fontSize: 16,
    lineHeight: 19,
  },
  reportIcon: {
    fontSize: 14,
    lineHeight: 18,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: AppTheme.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.divider,
  },
  backBtn: {
    minWidth: 72,
  },
  backText: {
    color: AppTheme.accent,
    fontSize: 16,
    fontWeight: '600',
  },
  subHeaderTitle: {
    color: AppTheme.foreground,
    fontSize: 15,
    fontWeight: '700',
  },
  screenBody: {
    flex: 1,
  },
  pager: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: AppTheme.cardBackground,
    borderTopWidth: 1,
    borderTopColor: AppTheme.divider,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    gap: 2,
  },
  tabIcon: {
    fontSize: 17,
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  modalSafe: {
    flex: 1,
    backgroundColor: AppTheme.background,
  },
  modal: {
    flex: 1,
    backgroundColor: AppTheme.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.divider,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: AppTheme.foreground,
  },
  closeButton: {
    padding: spacing.xs,
  },
  closeText: {
    fontSize: 20,
    color: AppTheme.foregroundDim,
  },
  modalBody: {
    flex: 1,
  },
  modalBodyContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  filterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 12,
    padding: spacing.md,
  },
  filterTitle: {
    color: AppTheme.foreground,
    fontSize: 14,
    fontWeight: '600',
  },
  filterSub: {
    color: AppTheme.foregroundDim,
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  errorCard: {
    backgroundColor: 'rgba(255, 159, 67, 0.14)',
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: AppTheme.orange,
  },
  errorText: {
    color: AppTheme.orange,
    fontSize: 13,
    lineHeight: 18,
  },
  scanButton: {
    backgroundColor: AppTheme.accent,
    paddingVertical: spacing.md,
    borderRadius: 12,
    alignItems: 'center',
  },
  scanButtonText: {
    color: AppTheme.background,
    fontWeight: '700',
    fontSize: 15,
  },
  emptyText: {
    color: AppTheme.foregroundDim,
    fontSize: 14,
    textAlign: 'center',
    marginTop: spacing.lg,
    lineHeight: 20,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 12,
    padding: spacing.lg,
  },
  deviceIcon: {
    color: AppTheme.accent,
    fontSize: 18,
  },
  deviceName: {
    color: AppTheme.foreground,
    fontSize: 16,
    fontWeight: '600',
  },
  deviceMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  deviceHintBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: AppTheme.accent,
    backgroundColor: 'rgba(64, 214, 196, 0.14)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  deviceId: {
    color: AppTheme.foregroundDim,
    fontSize: 12,
  },
  deviceRssi: {
    color: AppTheme.accent,
    fontSize: 13,
    fontWeight: '600',
  },
  forgetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: 'rgba(64, 214, 196, 0.12)',
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(64, 214, 196, 0.35)',
  },
  forgetTitle: {
    color: AppTheme.accent,
    fontSize: 13,
    fontWeight: '600',
  },
  forgetSub: {
    color: AppTheme.foregroundDim,
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  forgetText: {
    color: AppTheme.orange,
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 0,
  },
  rememberedBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: AppTheme.background,
    backgroundColor: AppTheme.accent,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
});
