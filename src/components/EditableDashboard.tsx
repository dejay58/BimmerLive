import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  LayoutChangeEvent,
  LayoutRectangle,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useChargerFinishTime,
  useDashboardSnapshot,
  useSignal,
  useVin,
} from '../hooks/useEngine';
import {
  CARD_CATALOG,
  CATEGORY_META,
  dashboardConfigStore,
  DashboardTab,
  ResolvedCard,
} from '../models/DashboardLayout';
import { formatSignal, isAvailable, OBDSignal } from '../models/OBDSignal';
import { signalStore } from '../engine/OBDEngine';
import { AppTheme, spacing } from '../theme';
import { SignalChartModal } from './SignalChartModal';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
const GRID_GAP = spacing.md; // 12px

const TAB_META: Record<DashboardTab, { label: string; short: string }> = {
  car: { label: 'Car', short: 'Car' },
  battery: { label: 'Batterie', short: 'Batt.' },
  charger: { label: 'Ladegerät', short: 'Ladeg.' },
};

const ALL_TABS: DashboardTab[] = ['car', 'battery', 'charger'];

/** Ladezustand-Texte analog zur bestehenden Ladegerät-Ansicht. */
function formatChargingState(state: OBDSignal | undefined): string {
  if (!isAvailable(state)) return '-.-';
  switch (Math.round(state!.value)) {
    case 1:
      return 'NOCHARGING';
    case 2:
      return 'CHARGING';
    case 3:
      return 'DERATING';
    case 4:
      return 'PAUSED';
    case 5:
      return 'ERROR';
    case 6:
      return 'CRASH';
    case 7:
      return 'MODECHANGE';
    case 8:
    case 9:
      return 'INITIALIZING';
    case 10:
      return 'DC CHARGING';
    default:
      return 'INVALID';
  }
}

/**
 * Label-Färbung nach Kategorie: `unknown` → gelb „unsicher", `missing` →
 * orange „noch nicht gefunden", `final` → Standardfarbe.
 */
function labelColor(card: ResolvedCard): { color: string } | undefined {
  if (card.category === 'unknown') return { color: AppTheme.yellow };
  if (card.category === 'missing') return { color: AppTheme.orange };
  return undefined;
}

// ── Einzelne Telemetrie-Inhalte (reaktiv je Signal abonniert) ─────────────

function SignalValueBody({ card }: { card: ResolvedCard }) {
  const signal = useSignal(card.id);
  const available = isAvailable(signal);
  const formatted = formatSignal(signal, card.digits);
  // Batteriekapazität: Einheit hängt von der ermittelten Plattform ab (Ah bei Gen 3/4, kWh bei Gen 5)
  const displayUnit =
    card.id === 'batteryCapacity' ? signalStore.capacityUnit : card.unit;

  if (card.size === 'large') {
    const activeColor = card.heroAccent ? AppTheme.accent : AppTheme.foreground;
    return (
      <View style={styles.largeBody}>
        <Text style={[styles.labelCenter, labelColor(card)]} numberOfLines={1}>
          {card.label.toUpperCase()}
        </Text>
        <Text
          style={[
            styles.bigValue,
            { color: available ? activeColor : AppTheme.foregroundDim },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatted}
        </Text>
        {displayUnit.length > 0 && <Text style={styles.bigUnit}>{displayUnit}</Text>}
      </View>
    );
  }

  return (
    <View style={styles.smallBody}>
      <Text style={[styles.label, labelColor(card)]} numberOfLines={2}>
        {card.label.toUpperCase()}
      </Text>
      <View style={styles.valueRow}>
        <Text
          style={[
            styles.smallValue,
            { color: available ? AppTheme.foreground : AppTheme.foregroundDim },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatted}
        </Text>
        {displayUnit.length > 0 && <Text style={styles.smallUnit}>{displayUnit}</Text>}
      </View>
    </View>
  );
}

function ChargingStateBody({ card }: { card: ResolvedCard }) {
  const chargingState = useSignal('chargingState');
  const noOfPhases = useSignal('noOfPhases');
  const available = isAvailable(chargingState);
  const text = formatChargingState(chargingState);

  if (card.size === 'large') {
    return (
      <View style={styles.largeBody}>
        <Text style={[styles.labelCenter, labelColor(card)]}>{card.label.toUpperCase()}</Text>
        <Text
          style={[
            styles.stateLargeValue,
            { color: available ? AppTheme.accent : AppTheme.foregroundDim },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {text}
        </Text>
        {isAvailable(noOfPhases) && (
          <Text style={styles.phasesText}>
            Phasen: {Math.round(noOfPhases.value)}
          </Text>
        )}
      </View>
    );
  }

  return (
    <View style={styles.smallBody}>
      <Text style={[styles.label, labelColor(card)]} numberOfLines={1}>
        {card.label.toUpperCase()}
      </Text>
      <Text
        style={[
          styles.infoSmallValue,
          { color: available ? AppTheme.accent : AppTheme.foregroundDim },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {text}
      </Text>
      {isAvailable(noOfPhases) && (
        <Text style={styles.phasesSmallText}>
          Phasen: {Math.round(noOfPhases.value)}
        </Text>
      )}
    </View>
  );
}

function VinBody({ card }: { card: ResolvedCard }) {
  const vin = useVin();
  const dim = vin === '-.-';

  if (card.size === 'large') {
    return (
      <View style={styles.infoLargeBody}>
        <Text style={[styles.label, labelColor(card)]}>{card.label.toUpperCase()}</Text>
        <Text
          style={[
            styles.infoLargeValue,
            { color: dim ? AppTheme.foregroundDim : AppTheme.foreground },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {vin}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.smallBody}>
      <Text style={[styles.label, labelColor(card)]}>{card.label.toUpperCase()}</Text>
      <Text
        style={[
          styles.vinSmallValue,
          { color: dim ? AppTheme.foregroundDim : AppTheme.foreground },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {vin}
      </Text>
    </View>
  );
}

function FinishTimeBody({ card }: { card: ResolvedCard }) {
  const finishTime = useChargerFinishTime();
  const dim = finishTime === '-.-';

  if (card.size === 'large') {
    return (
      <View style={styles.largeBody}>
        <Text style={[styles.labelCenter, labelColor(card)]}>{card.label.toUpperCase()}</Text>
        <Text
          style={[
            styles.stateLargeValue,
            { color: dim ? AppTheme.foregroundDim : AppTheme.foreground },
          ]}
        >
          {finishTime}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.smallBody}>
      <Text style={[styles.label, labelColor(card)]}>{card.label.toUpperCase()}</Text>
      <Text
        style={[
          styles.smallValue,
          { color: dim ? AppTheme.foregroundDim : AppTheme.foreground },
        ]}
      >
        {finishTime}
      </Text>
    </View>
  );
}

function AcCompressorBody({ card }: { card: ResolvedCard }) {
  const comp = useSignal('acCompressor');
  const pwm = useSignal('acCompressorPwm');
  const available = isAvailable(comp);
  const isRunning = available && Math.round(comp.value) > 0;
  const statusText = !available ? '-.-' : isRunning ? 'LÄUFT' : 'AUS';
  const statusColor = !available
    ? AppTheme.foregroundDim
    : isRunning
      ? AppTheme.accent
      : AppTheme.foregroundDim;
  const subText =
    available && isAvailable(pwm) ? `Ansteuerung: ${Math.round(pwm.value)} %` : null;

  if (card.size === 'large') {
    return (
      <View style={styles.largeBody}>
        <Text style={[styles.labelCenter, labelColor(card)]}>{card.label.toUpperCase()}</Text>
        <View style={styles.statusInlineRow}>
          {available && (
            <View
              style={[
                styles.statusDotLarge,
                { backgroundColor: isRunning ? AppTheme.accent : '#6B7280' },
              ]}
            />
          )}
          <Text style={[styles.stateLargeValue, { color: statusColor }]}>
            {statusText}
          </Text>
        </View>
        {subText && <Text style={styles.phasesText}>{subText}</Text>}
      </View>
    );
  }

  return (
    <View style={styles.smallBody}>
      <Text style={[styles.label, labelColor(card)]} numberOfLines={1}>
        {card.label.toUpperCase()}
      </Text>
      <View style={styles.statusInlineRow}>
        {available && (
          <View
            style={[
              styles.statusDotSmall,
              { backgroundColor: isRunning ? AppTheme.accent : '#6B7280' },
            ]}
          />
        )}
        <Text
          style={[styles.infoSmallValue, { color: statusColor }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {statusText}
        </Text>
      </View>
      {subText && <Text style={styles.phasesSmallText}>{subText}</Text>}
    </View>
  );
}

function AirRecircBody({ card }: { card: ResolvedCard }) {
  const recirc = useSignal('airRecirc');
  const flap = useSignal('airRecircFlap');
  const available = isAvailable(recirc);
  const code = available ? Math.round(recirc.value) : -1;
  const isRecirc = code === 1 || code === 3;
  const isAuc = code === 2 || code === 3;

  const mainText = !available ? '-.-' : isRecirc ? 'UMLUFT' : 'FRISCHLUFT';
  const mainColor = !available
    ? AppTheme.foregroundDim
    : isRecirc
      ? AppTheme.orange
      : AppTheme.accent;

  const badgeParts: string[] = [];
  if (available) {
    badgeParts.push(isAuc ? 'AUC aktiv' : 'Manuell');
    if (isAvailable(flap)) {
      badgeParts.push(`Klappe ${Math.round(flap.value)} %`);
    }
  }
  const subText = badgeParts.length > 0 ? badgeParts.join(' · ') : null;

  if (card.size === 'large') {
    return (
      <View style={styles.largeBody}>
        <Text style={[styles.labelCenter, labelColor(card)]}>{card.label.toUpperCase()}</Text>
        <Text
          style={[styles.stateLargeValue, { color: mainColor }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {mainText}
        </Text>
        {subText && <Text style={styles.phasesText}>{subText}</Text>}
      </View>
    );
  }

  return (
    <View style={styles.smallBody}>
      <Text style={[styles.label, labelColor(card)]} numberOfLines={1}>
        {card.label.toUpperCase()}
      </Text>
      <Text
        style={[styles.infoSmallValue, { color: mainColor }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {mainText}
      </Text>
      {subText && (
        <Text style={styles.phasesSmallText} numberOfLines={1}>
          {subText}
        </Text>
      )}
    </View>
  );
}

function CardBody({ card }: { card: ResolvedCard }) {
  switch (card.kind) {
    case 'chargingState':
      return <ChargingStateBody card={card} />;
    case 'acCompressor':
      return <AcCompressorBody card={card} />;
    case 'airRecirc':
      return <AirRecircBody card={card} />;
    case 'vin':
      return <VinBody card={card} />;
    case 'chargerFinishTime':
      return <FinishTimeBody card={card} />;
    default:
      return <SignalValueBody card={card} />;
  }
}

// ── Einzelnes Kästchen im Edit- & Live-Modus ──────────────────────────────

interface DashboardTileProps {
  card: ResolvedCard;
  index: number;
  total: number;
  currentTab: DashboardTab;
  editMode: boolean;
  pixelWidth: number | undefined;
  isDragged: boolean;
  isDropTarget: boolean;
  onLayoutCard: (id: string, rect: LayoutRectangle) => void;
  onBeginDrag: (id: string) => void;
  onMoveDrag: (dx: number, dy: number) => void;
  onEndDrag: () => void;
  onMoveToTabWithToast: (card: ResolvedCard, targetTab: DashboardTab) => void;
  onHideWithToast: (card: ResolvedCard) => void;
  onOpenChart: (card: ResolvedCard) => void;
}

function DashboardTile({
  card,
  index,
  total,
  currentTab,
  editMode,
  pixelWidth,
  isDragged,
  isDropTarget,
  onLayoutCard,
  onBeginDrag,
  onMoveDrag,
  onEndDrag,
  onMoveToTabWithToast,
  onHideWithToast,
  onOpenChart,
}: DashboardTileProps) {
  const callbacksRef = useRef({
    id: card.id,
    onBeginDrag,
    onMoveDrag,
    onEndDrag,
  });
  callbacksRef.current = {
    id: card.id,
    onBeginDrag,
    onMoveDrag,
    onEndDrag,
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => {
          callbacksRef.current.onBeginDrag(callbacksRef.current.id);
        },
        onPanResponderMove: (_evt, gestureState) => {
          callbacksRef.current.onMoveDrag(gestureState.dx, gestureState.dy);
        },
        onPanResponderRelease: () => {
          callbacksRef.current.onEndDrag();
        },
        onPanResponderTerminate: () => {
          callbacksRef.current.onEndDrag();
        },
      }),
    []
  );

  const widthStyle =
    pixelWidth !== undefined
      ? { width: pixelWidth }
      : card.size === 'large'
        ? styles.fallbackLargeWidth
        : styles.fallbackSmallWidth;

  const otherTabs = ALL_TABS.filter((t) => t !== currentTab);

  if (!editMode) {
    const canShowChart =
      card.kind !== 'vin' && card.kind !== 'chargerFinishTime';
    return (
      <Pressable
        onLayout={(e) => onLayoutCard(card.id, e.nativeEvent.layout)}
        onPress={canShowChart ? () => onOpenChart(card) : undefined}
        onLongPress={() => dashboardConfigStore.setEditMode(true)}
        delayLongPress={420}
        style={({ pressed }) => [
          styles.tileBase,
          card.size === 'large' ? styles.tileLarge : styles.tileSmall,
          widthStyle,
          pressed && styles.tilePressed,
        ]}
      >
        <CardBody card={card} />
      </Pressable>
    );
  }

  return (
    <View
      onLayout={(e) => onLayoutCard(card.id, e.nativeEvent.layout)}
      style={[
        styles.tileBase,
        card.size === 'large' ? styles.tileLarge : styles.tileSmall,
        styles.tileEditing,
        widthStyle,
        isDragged && styles.tileDraggedPlaceholder,
        isDropTarget && styles.tileDropTarget,
      ]}
    >
      {/* Obere Edit-Leiste: Zieh-Griff + Größe (Klein/Groß) + Ausblenden */}
      <View style={styles.editTopRow}>
        <View {...panResponder.panHandlers} style={styles.dragHandle}>
          <Text style={styles.dragGripIcon}>⠿</Text>
          <Text style={styles.dragHandleText}>Ziehen</Text>
        </View>

        <View style={styles.editTopRight}>
          <Pressable
            onPress={() => dashboardConfigStore.toggleCardSize(card.id)}
            style={({ pressed }) => [
              styles.sizeChip,
              card.size === 'large' && styles.sizeChipActive,
              pressed && { opacity: 0.75 },
            ]}
          >
            <Text
              style={[
                styles.sizeChipText,
                card.size === 'large' && styles.sizeChipTextActive,
              ]}
            >
              {card.size === 'large' ? 'Groß' : 'Klein'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => onHideWithToast(card)}
            hitSlop={6}
            style={({ pressed }) => [styles.hideBtn, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.hideBtnText}>✕</Text>
          </Pressable>
        </View>
      </View>

      {/* Live-Wert-Vorschau */}
      <CardBody card={card} />

      {/* Untere Schnellleiste: Positionspfeile + Tab-Wechsel */}
      <View style={styles.editBottomRow}>
        <View style={styles.stepGroup}>
          <Pressable
            disabled={index === 0}
            onPress={() => dashboardConfigStore.moveCardStep(card.id, -1)}
            style={({ pressed }) => [
              styles.stepBtn,
              index === 0 && styles.stepBtnDisabled,
              pressed && index > 0 && { opacity: 0.7 },
            ]}
          >
            <Text style={styles.stepBtnText}>◀</Text>
          </Pressable>
          <Pressable
            disabled={index >= total - 1}
            onPress={() => dashboardConfigStore.moveCardStep(card.id, 1)}
            style={({ pressed }) => [
              styles.stepBtn,
              index >= total - 1 && styles.stepBtnDisabled,
              pressed && index < total - 1 && { opacity: 0.7 },
            ]}
          >
            <Text style={styles.stepBtnText}>▶</Text>
          </Pressable>
        </View>

        <View style={styles.tabMoveGroup}>
          {otherTabs.map((targetTab) => (
            <Pressable
              key={targetTab}
              onPress={() => onMoveToTabWithToast(card, targetTab)}
              style={({ pressed }) => [
                styles.tabMoveChip,
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text style={styles.tabMoveChipText}>
                → {TAB_META[targetTab].short}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

// ── Hauptkomponente: Frei konfigurierbares Dashboard pro Tab ──────────────

interface UndoAction {
  message: string;
  undo: () => void;
}

export function EditableDashboard({ tab }: { tab: DashboardTab }) {
  const snapshot = useDashboardSnapshot();
  const editMode = snapshot.editMode;

  const cards = useMemo(() => dashboardConfigStore.getCardsForTab(tab), [snapshot, tab]);
  const hiddenCards = useMemo(() => dashboardConfigStore.getHiddenCards(), [snapshot]);
  const otherTabCards = useMemo(() => {
    const out: ResolvedCard[] = [];
    for (const p of snapshot.placements) {
      if (p.tab === tab || p.hidden) continue;
      const cat = CARD_CATALOG.find((c) => c.id === p.id);
      if (!cat) continue;
      out.push({
        ...cat,
        tab: p.tab,
        size: p.size,
        hidden: false,
      });
    }
    return out;
  }, [snapshot, tab]);

  const [gridWidth, setGridWidth] = useState(0);
  const [showCatalogDrawer, setShowCatalogDrawer] = useState(false);
  const [undoToast, setUndoToast] = useState<UndoAction | null>(null);
  const [chartCard, setChartCard] = useState<ResolvedCard | null>(null);

  // Drag & Drop State
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hoverTab, setHoverTab] = useState<DashboardTab | null>(null);

  const panX = useRef(new Animated.Value(0)).current;
  const panY = useRef(new Animated.Value(0)).current;

  // Gemessene Layouts innerhalb von `boardRoot`
  const gridRectRef = useRef<LayoutRectangle>({ x: 0, y: 0, width: 0, height: 0 });
  const dropBarRectRef = useRef<LayoutRectangle>({ x: 0, y: 0, width: 0, height: 0 });
  const tabPillRectsRef = useRef<Partial<Record<DashboardTab, LayoutRectangle>>>({});
  const cardRectsRef = useRef<Record<string, LayoutRectangle>>({});

  const liveDragRef = useRef<{
    activeId: string | null;
    startRect: LayoutRectangle | null;
    hoverIdx: number | null;
    hoverTargetTab: DashboardTab | null;
    cards: ResolvedCard[];
    currentTab: DashboardTab;
  }>({
    activeId: null,
    startRect: null,
    hoverIdx: null,
    hoverTargetTab: null,
    cards,
    currentTab: tab,
  });
  liveDragRef.current.cards = cards;
  liveDragRef.current.currentTab = tab;

  const smallPixelWidth =
    gridWidth > 0 ? Math.floor((gridWidth - GRID_GAP) / 2) : undefined;
  const largePixelWidth = gridWidth > 0 ? gridWidth : undefined;

  const handleGridLayout = (e: LayoutChangeEvent) => {
    const rect = e.nativeEvent.layout;
    gridRectRef.current = rect;
    if (Math.abs(rect.width - gridWidth) >= 1) {
      setGridWidth(rect.width);
    }
  };

  const handleCardLayout = (id: string, rect: LayoutRectangle) => {
    cardRectsRef.current[id] = rect;
  };

  const showUndo = (action: UndoAction) => {
    setUndoToast(action);
  };

  const handleMoveToTabWithToast = (card: ResolvedCard, targetTab: DashboardTab) => {
    const prevTab = card.tab;
    const prevOrder = cards.map((c) => c.id);
    dashboardConfigStore.moveCardToTab(card.id, targetTab);
    showUndo({
      message: `„${card.label}" → ${TAB_META[targetTab].label}`,
      undo: () => {
        dashboardConfigStore.moveCardToTab(card.id, prevTab);
        dashboardConfigStore.reorderTabCards(prevTab, prevOrder);
        setUndoToast(null);
      },
    });
  };

  const handleHideWithToast = (card: ResolvedCard) => {
    dashboardConfigStore.setCardHidden(card.id, true);
    showUndo({
      message: `„${card.label}" ausgeblendet`,
      undo: () => {
        dashboardConfigStore.setCardHidden(card.id, false);
        setUndoToast(null);
      },
    });
  };

  const beginDrag = (id: string) => {
    const rect = cardRectsRef.current[id];
    if (!rect) return;
    const startIdx = liveDragRef.current.cards.findIndex((c) => c.id === id);
    panX.setValue(0);
    panY.setValue(0);
    liveDragRef.current.activeId = id;
    liveDragRef.current.startRect = rect;
    liveDragRef.current.hoverIdx = startIdx >= 0 ? startIdx : null;
    liveDragRef.current.hoverTargetTab = null;
    setDraggedId(id);
    setHoverIndex(startIdx >= 0 ? startIdx : null);
    setHoverTab(null);
  };

  const moveDrag = (dx: number, dy: number) => {
    const st = liveDragRef.current;
    if (!st.activeId || !st.startRect) return;

    panX.setValue(dx);
    panY.setValue(dy);

    const gridRect = gridRectRef.current;
    const dropBarRect = dropBarRectRef.current;

    // Mittelpunkt des gezogenen Kästchens in boardRoot-Koordinaten
    const centerBoardX = gridRect.x + st.startRect.x + st.startRect.width / 2 + dx;
    const centerBoardY = gridRect.y + st.startRect.y + st.startRect.height / 2 + dy;
    // Auch Oberkante prüfen, damit die Tab-Leiste oben mühelos erreicht wird
    const topBoardY = gridRect.y + st.startRect.y + 18 + dy;

    // 1. Prüfen, ob auf einen anderen Tab in der oberen Drop-Leiste gezogen wird
    let detectedTab: DashboardTab | null = null;
    const probeY = topBoardY <= dropBarRect.y + dropBarRect.height + 10 ? topBoardY : centerBoardY;
    if (
      dropBarRect.height > 0 &&
      probeY >= dropBarRect.y - 24 &&
      probeY <= dropBarRect.y + dropBarRect.height + 12
    ) {
      const localX = centerBoardX - dropBarRect.x;
      for (const candidateTab of ALL_TABS) {
        if (candidateTab === st.currentTab) continue;
        const pill = tabPillRectsRef.current[candidateTab];
        if (pill && localX >= pill.x - 6 && localX <= pill.x + pill.width + 6) {
          detectedTab = candidateTab;
          break;
        }
      }
    }

    if (detectedTab !== st.hoverTargetTab) {
      st.hoverTargetTab = detectedTab;
      setHoverTab(detectedTab);
    }

    if (detectedTab) {
      if (st.hoverIdx !== null) {
        st.hoverIdx = null;
        setHoverIndex(null);
      }
      return;
    }

    // 2. Nächstgelegenen Slot im aktuellen Grid finden
    const gx = centerBoardX - gridRect.x;
    const gy = centerBoardY - gridRect.y;

    let bestIdx: number | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;

    for (let i = 0; i < st.cards.length; i++) {
      const c = st.cards[i];
      const r = cardRectsRef.current[c.id];
      if (!r) continue;
      const rcx = r.x + r.width / 2;
      const rcy = r.y + r.height / 2;
      const distSq = (gx - rcx) * (gx - rcx) + (gy - rcy) * (gy - rcy);
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestIdx = i;
      }
    }

    if (bestIdx !== st.hoverIdx) {
      st.hoverIdx = bestIdx;
      setHoverIndex(bestIdx);
    }
  };

  const endDrag = () => {
    const st = liveDragRef.current;
    const activeId = st.activeId;
    const targetTab = st.hoverTargetTab;
    const targetIdx = st.hoverIdx;
    const currentCards = st.cards;

    st.activeId = null;
    st.startRect = null;
    st.hoverIdx = null;
    st.hoverTargetTab = null;

    setDraggedId(null);
    setHoverIndex(null);
    setHoverTab(null);

    if (!activeId) return;
    const draggedCard = currentCards.find((c) => c.id === activeId);
    if (!draggedCard) return;

    if (targetTab && targetTab !== st.currentTab) {
      handleMoveToTabWithToast(draggedCard, targetTab);
      return;
    }

    const fromIdx = currentCards.findIndex((c) => c.id === activeId);
    if (fromIdx >= 0 && targetIdx !== null && targetIdx !== fromIdx) {
      const ids = currentCards.map((c) => c.id);
      const [moved] = ids.splice(fromIdx, 1);
      ids.splice(targetIdx, 0, moved);
      dashboardConfigStore.reorderTabCards(st.currentTab, ids);
    }
  };

  const confirmReset = () => {
    if (Platform.OS === 'web') {
      dashboardConfigStore.resetLayoutToDefault();
      setUndoToast(null);
      return;
    }
    Alert.alert(
      'Layout zurücksetzen?',
      'Alle Kästchen in Car, Batterie und Ladegerät werden auf die Standard-Anordnung und -Größe zurückgesetzt.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Zurücksetzen',
          style: 'destructive',
          onPress: () => {
            dashboardConfigStore.resetLayoutToDefault();
            setUndoToast(null);
          },
        },
      ]
    );
  };

  const draggedCardObj = draggedId ? cards.find((c) => c.id === draggedId) : undefined;
  const draggedStartRect = draggedId ? cardRectsRef.current[draggedId] : undefined;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      scrollEnabled={draggedId === null}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.boardRoot}>
        {/* Edit-Steuerzentrale + Tab-Drop-Leiste */}
        {editMode && (
          <View style={styles.editHeaderBox}>
            <View style={styles.editBannerTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.editBannerTitle}>Layout anpassen</Text>
                <Text style={styles.editBannerHint}>
                  Am Griff (⠿) frei ziehen, Klein/Groß wählen oder auf einen Tab ziehen.
                </Text>
              </View>
              <View style={styles.editBannerActions}>
                <Pressable
                  onPress={confirmReset}
                  style={({ pressed }) => [
                    styles.resetBtn,
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <Text style={styles.resetBtnText}>↺ Standard</Text>
                </Pressable>
                <Pressable
                  onPress={() => dashboardConfigStore.setEditMode(false)}
                  style={({ pressed }) => [
                    styles.doneBtn,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Text style={styles.doneBtnText}>✓ Fertig</Text>
                </Pressable>
              </View>
            </View>

            {/* Tab-Drop-Ziele für Drag & Drop über Tabs hinweg */}
            <View
              onLayout={(e) => {
                dropBarRectRef.current = e.nativeEvent.layout;
              }}
              style={styles.tabDropBar}
            >
              {ALL_TABS.map((t) => {
                const isCurrent = t === tab;
                const isHovered = hoverTab === t;
                return (
                  <View
                    key={t}
                    onLayout={(e) => {
                      tabPillRectsRef.current[t] = e.nativeEvent.layout;
                    }}
                    style={[
                      styles.tabDropPill,
                      isCurrent && styles.tabDropPillCurrent,
                      isHovered && styles.tabDropPillHovered,
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabDropPillText,
                        isCurrent && styles.tabDropPillTextCurrent,
                        isHovered && styles.tabDropPillTextHovered,
                      ]}
                      numberOfLines={1}
                    >
                      {isCurrent
                        ? `● ${TAB_META[t].label}`
                        : draggedId
                          ? `⬇ ${TAB_META[t].label}`
                          : TAB_META[t].label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Undo-Hinweis nach Tab-Wechsel oder Ausblenden */}
        {undoToast && (
          <View style={styles.undoBar}>
            <Text style={styles.undoText} numberOfLines={1}>
              {undoToast.message}
            </Text>
            <View style={styles.undoButtons}>
              <Pressable onPress={undoToast.undo} style={styles.undoActionBtn}>
                <Text style={styles.undoActionText}>Rückgängig</Text>
              </Pressable>
              <Pressable onPress={() => setUndoToast(null)} hitSlop={8}>
                <Text style={styles.undoCloseText}>✕</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Leerer Tab Hinweis */}
        {cards.length === 0 && (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Keine Kästchen auf diesem Tab</Text>
            <Text style={styles.emptySubtitle}>
              Füge unten beliebige Anzeigen hinzu oder setze das Layout zurück.
            </Text>
            <Pressable
              onPress={() => {
                dashboardConfigStore.setEditMode(true);
                setShowCatalogDrawer(true);
              }}
              style={styles.emptyBtn}
            >
              <Text style={styles.emptyBtnText}>+ Kästchen auswählen</Text>
            </Pressable>
          </View>
        )}

        {/* 2-Spalten-Raster mit freier Mischung aus Klein (50 %) & Groß (100 %)
            Kacheln sind nach Kategorie sortiert (Final → Unsicher → Nicht gefunden);
            vor jeder neuen Kategorie kommt ein Abschnitts-Header. */}
        <View onLayout={handleGridLayout} style={styles.gridContainer}>
          {cards.map((card, idx) => (
            <React.Fragment key={card.id}>
              {(idx === 0 || cards[idx - 1].category !== card.category) && (
                <View style={styles.categoryHeader}>
                  <Text style={styles.categoryHeaderTitle}>
                    {CATEGORY_META[card.category].label}
                  </Text>
                  <Text style={styles.categoryHeaderHint}>
                    {CATEGORY_META[card.category].hint}
                  </Text>
                </View>
              )}
              <DashboardTile
                card={card}
                index={idx}
                total={cards.length}
                currentTab={tab}
                editMode={editMode}
                pixelWidth={card.size === 'large' ? largePixelWidth : smallPixelWidth}
                isDragged={draggedId === card.id}
                isDropTarget={
                  draggedId !== null && draggedId !== card.id && hoverIndex === idx
                }
                onLayoutCard={handleCardLayout}
                onBeginDrag={beginDrag}
                onMoveDrag={moveDrag}
                onEndDrag={endDrag}
                onMoveToTabWithToast={handleMoveToTabWithToast}
                onHideWithToast={handleHideWithToast}
                onOpenChart={setChartCard}
              />
            </React.Fragment>
          ))}
        </View>

        {/* Schwebendes Ghost-Kästchen während Drag & Drop */}
        {draggedCardObj && draggedStartRect && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.tileBase,
              draggedCardObj.size === 'large' ? styles.tileLarge : styles.tileSmall,
              styles.floatingGhost,
              {
                left: gridRectRef.current.x + draggedStartRect.x,
                top: gridRectRef.current.y + draggedStartRect.y,
                width: draggedStartRect.width,
                transform: [
                  { translateX: panX },
                  { translateY: panY },
                  { scale: 1.03 },
                ],
              },
            ]}
          >
            <View style={styles.ghostHeader}>
              <Text style={styles.ghostHeaderText}>
                {hoverTab
                  ? `Verschieben nach ${TAB_META[hoverTab].label} …`
                  : `⠿ ${draggedCardObj.label}`}
              </Text>
            </View>
            <CardBody card={draggedCardObj} />
          </Animated.View>
        )}
      </View>

      {/* Im Edit-Modus: Schublade zum Hinzufügen aus anderen Tabs oder Ausgeblendeten */}
      {editMode && (
        <View style={styles.drawerSection}>
          <Pressable
            onPress={() => setShowCatalogDrawer((v) => !v)}
            style={({ pressed }) => [
              styles.drawerToggleBtn,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={styles.drawerToggleText}>
              {showCatalogDrawer ? '▾' : '▸'} Kästchen hierher holen / Ausgeblendete (
              {hiddenCards.length} ausgeblendet)
            </Text>
          </Pressable>

          {showCatalogDrawer && (
            <View style={styles.drawerBody}>
              {hiddenCards.length > 0 && (
                <View style={styles.drawerGroup}>
                  <Text style={styles.drawerGroupTitle}>AUSGEBLENDETE KÄSTCHEN</Text>
                  <View style={styles.drawerChipsWrap}>
                    {hiddenCards.map((hc) => (
                      <Pressable
                        key={hc.id}
                        onPress={() => dashboardConfigStore.setCardHidden(hc.id, false, tab)}
                        style={({ pressed }) => [
                          styles.addChip,
                          styles.addChipHighlight,
                          pressed && { opacity: 0.75 },
                        ]}
                      >
                        <Text style={styles.addChipText}>+ {hc.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.drawerGroup}>
                <Text style={styles.drawerGroupTitle}>
                  KÄSTCHEN AUS ANDEREN TABS HIERHER HOLEN
                </Text>
                <View style={styles.drawerChipsWrap}>
                  {otherTabCards.map((oc) => (
                    <Pressable
                      key={oc.id}
                      onPress={() => handleMoveToTabWithToast(oc, tab)}
                      style={({ pressed }) => [
                        styles.addChip,
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      <Text style={styles.addChipText}>
                        + {oc.label} ({TAB_META[oc.tab].short})
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>
          )}
        </View>
      )}
      <SignalChartModal
        card={chartCard}
        visible={chartCard !== null}
        onClose={() => setChartCard(null)}
      />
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
    paddingBottom: spacing.xl + 16,
    gap: spacing.lg,
  },
  boardRoot: {
    position: 'relative',
    gap: spacing.md,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
    alignItems: 'stretch',
  },
  categoryHeader: {
    width: '100%',
    marginTop: spacing.sm,
    marginBottom: 2,
  },
  categoryHeaderTitle: {
    color: AppTheme.foreground,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  categoryHeaderHint: {
    color: AppTheme.foregroundDim,
    fontSize: 11,
    marginTop: 2,
  },
  fallbackSmallWidth: {
    width: '48%',
  },
  fallbackLargeWidth: {
    width: '100%',
  },
  tileBase: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    justifyContent: 'space-between',
  },
  tileSmall: {
    minHeight: 96,
  },
  tileLarge: {
    borderRadius: 18,
    paddingVertical: spacing.lg + 4,
  },
  tilePressed: {
    opacity: 0.9,
  },
  tileEditing: {
    borderColor: AppTheme.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  tileDraggedPlaceholder: {
    opacity: 0.25,
    borderStyle: 'dashed',
    borderColor: AppTheme.accent,
  },
  tileDropTarget: {
    borderColor: AppTheme.accent,
    borderWidth: 2,
    backgroundColor: 'rgba(64, 214, 196, 0.12)',
  },
  floatingGhost: {
    position: 'absolute',
    zIndex: 999,
    elevation: 12,
    borderColor: AppTheme.accent,
    borderWidth: 2,
    backgroundColor: '#222831',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  ghostHeader: {
    marginBottom: spacing.xs,
  },
  ghostHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: AppTheme.accent,
  },

  // ── Typografie in den Kästchen ─────────────────────────────────────────
  smallBody: {
    gap: 4,
  },
  largeBody: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  infoLargeBody: {
    gap: spacing.xs,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: AppTheme.foregroundDim,
  },
  labelCenter: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: AppTheme.foregroundDim,
    textAlign: 'center',
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  smallValue: {
    fontSize: 28,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  smallUnit: {
    fontSize: 14,
    color: AppTheme.foregroundDim,
  },
  bigValue: {
    fontSize: 60,
    fontWeight: '800',
    fontFamily: MONO_FONT,
    marginTop: spacing.xs,
  },
  bigUnit: {
    fontSize: 19,
    color: AppTheme.foregroundDim,
    marginTop: 2,
  },
  stateLargeValue: {
    fontSize: 34,
    fontWeight: '800',
    fontFamily: MONO_FONT,
    marginTop: spacing.xs,
  },
  infoLargeValue: {
    fontSize: 21,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  infoSmallValue: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: MONO_FONT,
  },
  vinSmallValue: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: MONO_FONT,
    marginTop: 4,
  },
  phasesText: {
    fontSize: 15,
    color: AppTheme.foregroundDim,
    marginTop: spacing.xs,
  },
  phasesSmallText: {
    fontSize: 12,
    color: AppTheme.foregroundDim,
  },

  // ── Edit-Controls je Kästchen ──────────────────────────────────────────
  editTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  dragHandle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  dragGripIcon: {
    fontSize: 14,
    color: AppTheme.accent,
    fontWeight: '700',
  },
  dragHandleText: {
    fontSize: 11,
    fontWeight: '600',
    color: AppTheme.foreground,
  },
  editTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sizeChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: AppTheme.border,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  sizeChipActive: {
    borderColor: AppTheme.accent,
    backgroundColor: 'rgba(64, 214, 196, 0.16)',
  },
  sizeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: AppTheme.foregroundDim,
  },
  sizeChipTextActive: {
    color: AppTheme.accent,
  },
  hideBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  hideBtnText: {
    fontSize: 11,
    color: AppTheme.foregroundDim,
    fontWeight: '700',
  },
  editBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AppTheme.border,
  },
  stepGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  stepBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  stepBtnDisabled: {
    opacity: 0.28,
  },
  stepBtnText: {
    fontSize: 11,
    color: AppTheme.foreground,
    fontWeight: '700',
  },
  tabMoveGroup: {
    flexDirection: 'row',
    gap: 4,
    flexWrap: 'wrap',
  },
  tabMoveChip: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(64, 214, 196, 0.12)',
  },
  tabMoveChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: AppTheme.accent,
  },

  // ── Obere Edit-Banner & Tab-Drop-Leiste ────────────────────────────────
  editHeaderBox: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(64, 214, 196, 0.35)',
    gap: spacing.md,
  },
  editBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  editBannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: AppTheme.accent,
  },
  editBannerHint: {
    fontSize: 12,
    color: AppTheme.foregroundDim,
    marginTop: 2,
  },
  editBannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  resetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  resetBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppTheme.foreground,
  },
  doneBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: AppTheme.accent,
  },
  doneBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#111214',
  },
  tabDropBar: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  tabDropPill: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppTheme.border,
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
  },
  tabDropPillCurrent: {
    borderColor: 'rgba(64, 214, 196, 0.45)',
    backgroundColor: 'rgba(64, 214, 196, 0.10)',
  },
  tabDropPillHovered: {
    borderColor: AppTheme.accent,
    borderWidth: 2,
    backgroundColor: 'rgba(64, 214, 196, 0.28)',
  },
  tabDropPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppTheme.foregroundDim,
  },
  tabDropPillTextCurrent: {
    color: AppTheme.accent,
    fontWeight: '700',
  },
  tabDropPillTextHovered: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  // ── Undo-Leiste & Leer-Zustand ─────────────────────────────────────────
  undoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#262930',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: AppTheme.border,
    gap: spacing.sm,
  },
  undoText: {
    flex: 1,
    fontSize: 12,
    color: AppTheme.foreground,
  },
  undoButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  undoActionBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(64, 214, 196, 0.16)',
  },
  undoActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: AppTheme.accent,
  },
  undoCloseText: {
    fontSize: 13,
    color: AppTheme.foregroundDim,
  },
  emptyBox: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: AppTheme.foreground,
  },
  emptySubtitle: {
    fontSize: 13,
    color: AppTheme.foregroundDim,
    textAlign: 'center',
  },
  emptyBtn: {
    marginTop: spacing.xs,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: AppTheme.accent,
  },
  emptyBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111214',
  },

  // ── Katalog-Schublade & Fußzeilen-Button ───────────────────────────────
  drawerSection: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.md,
    gap: spacing.md,
  },
  drawerToggleBtn: {
    paddingVertical: 4,
  },
  drawerToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: AppTheme.accent,
  },
  drawerBody: {
    gap: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AppTheme.border,
  },
  drawerGroup: {
    gap: spacing.xs,
  },
  drawerGroupTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: AppTheme.foregroundDim,
  },
  drawerChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  addChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: AppTheme.border,
  },
  addChipHighlight: {
    borderColor: AppTheme.accent,
    backgroundColor: 'rgba(64, 214, 196, 0.14)',
  },
  addChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppTheme.foreground,
  },
  statusInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  statusDotSmall: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  statusDotLarge: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: spacing.xs,
  },
});
