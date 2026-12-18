import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  HistoryPoint,
  HistoryQueryResult,
  HistoryRangeKey,
  signalHistoryStore,
} from '../engine/SignalHistoryStore';
import {
  signalStore,
  useSignal,
  useSignalHistoryVersion,
} from '../hooks/useEngine';
import {
  CARD_CATALOG,
  CardCatalogItem,
  DashboardTab,
  ResolvedCard,
} from '../models/DashboardLayout';
import { isAvailable } from '../models/OBDSignal';
import { AppTheme, spacing } from '../theme';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
const LEFT_AXIS_WIDTH = 52;
const RIGHT_AXIS_WIDTH = 48;
const PLOT_HEIGHT = 206;
const MAX_CURVES = 5;

/** Kontraststarke 5-Farben-Palette für das dunkle BimmerLive-Cockpit. */
const CURVE_COLORS = [
  '#40D6C4', // 1. Hauptkurve: Türkis / Cyan
  '#FF9F43', // 2. Kurve: Warm-Amber / Orange
  '#A78BFA', // 3. Kurve: Helles Violett
  '#3DDC84', // 4. Kurve: Smaragd-Grün
  '#FF6B8B', // 5. Kurve: Korall-Pink
] as const;

/** Kontextbezogene Schnell-Vorschläge je Hauptkachel. */
const SMART_SUGGESTIONS: Record<string, string[]> = {
  soc: ['batteryTempAvg', 'rangeElectric', 'socHv', 'drivePower', 'auxPower'],
  socHv: ['soc', 'batteryTempAvg', 'rangeElectric', 'batteryVoltage'],
  rangeElectric: ['soc', 'batteryTempAvg', 'drivePower', 'auxPower', 'speed'],
  soh: ['batteryCapacity', 'soc', 'cellVoltageMin', 'cellVoltageMax'],
  batteryPower: ['drivePower', 'auxPower', 'speed', 'soc', 'batteryCurrent'],
  drivePower: ['auxPower', 'batteryPower', 'speed', 'soc', 'motorTemp'],
  auxPower: ['acCompressor', 'evapTemp', 'acPressure', 'interiorTemp', 'auTemp'],
  acCompressor: ['evapTemp', 'acPressure', 'auxPower', 'interiorTemp', 'auTemp'],
  airRecirc: ['acCompressor', 'interiorTemp', 'auTemp', 'evapTemp'],
  acPressure: ['evapTemp', 'acCompressor', 'auxPower', 'auTemp'],
  evapTemp: ['acPressure', 'acCompressor', 'interiorTemp', 'auTemp', 'auxPower'],
  speed: ['drivePower', 'batteryPower', 'soc', 'rangeElectric', 'motorTemp'],
  auTemp: ['interiorTemp', 'batteryTempAvg', 'evapTemp', 'auxPower'],
  interiorTemp: ['auTemp', 'evapTemp', 'auxPower', 'acCompressor', 'airRecirc'],
  motorTemp: ['motorTemp2', 'drivePower', 'speed', 'batteryTempMax', 'auTemp'],
  motorTemp2: ['motorTemp', 'drivePower', 'speed', 'batteryTempMax'],
  batteryTempAvg: ['batteryTempMin', 'batteryTempMax', 'auTemp', 'batteryPower', 'soc'],
  batteryTempMin: ['batteryTempAvg', 'batteryTempMax', 'auTemp', 'soc'],
  batteryTempMax: ['batteryTempAvg', 'batteryTempMin', 'batteryPower', 'chargerPower'],
  cellVoltageMin: ['cellVoltageMax', 'cellVoltageAvg', 'batteryCurrent', 'soc'],
  cellVoltageMax: ['cellVoltageMin', 'cellVoltageAvg', 'batteryCurrent', 'soc'],
  cellVoltageAvg: ['cellVoltageMin', 'cellVoltageMax', 'batteryVoltage', 'soc'],
  batteryVoltage: ['batteryCurrent', 'soc', 'cellVoltageAvg', 'batteryPower'],
  batteryCurrent: ['batteryVoltage', 'batteryPower', 'drivePower', 'cellVoltageMin'],
  chargerPower: ['soc', 'chargerVoltage1', 'chargerCurrent1', 'batteryTempMax'],
  chargerVoltage1: ['chargerCurrent1', 'chargerPower', 'soc'],
  chargerCurrent1: ['chargerVoltage1', 'chargerPower', 'soc'],
  chargingState: ['chargerPower', 'soc', 'chargerCurrent1', 'batteryTempMax'],
};

const GRAPHABLE_CARDS: CardCatalogItem[] = CARD_CATALOG.filter(
  (c) => c.kind !== 'vin' && c.kind !== 'chargerFinishTime'
);

const CATALOG_BY_ID: Record<string, CardCatalogItem> = {};
for (const c of GRAPHABLE_CARDS) {
  CATALOG_BY_ID[c.id] = c;
}

/** Batteriekapazität: Einheit hängt von der ermittelten Plattform ab (Ah bei Gen 3/4, kWh bei Gen 5). */
function getDisplayUnit(item: CardCatalogItem): string {
  return item.id === 'batteryCapacity' ? signalStore.capacityUnit : item.unit;
}

function isDiscreteKind(item: CardCatalogItem): boolean {
  return (
    item.kind === 'acCompressor' ||
    item.kind === 'airRecirc' ||
    item.kind === 'chargingState'
  );
}

/** Gruppiert Signale mit gleicher physikalischer Einheit & Größenordnung auf eine gemeinsame Y-Achse. */
function getScaleGroupKey(item: CardCatalogItem): string {
  if (item.kind === 'acCompressor') return 'state_comp';
  if (item.kind === 'airRecirc') return 'state_recirc';
  if (item.kind === 'chargingState') return 'state_charge';
  if (item.id.startsWith('cellVoltage')) return 'unit_V_cell';
  return `unit_${getDisplayUnit(item) || item.id}`;
}

function formatValueForItem(item: CardCatalogItem, val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '-.-';
  if (item.kind === 'acCompressor') {
    return Math.round(val) > 0 ? 'LÄUFT' : 'AUS';
  }
  if (item.kind === 'airRecirc') {
    switch (Math.round(val)) {
      case 0:
        return 'FRISCH';
      case 1:
        return 'UMLUFT';
      case 2:
        return 'FRI (AUC)';
      case 3:
        return 'UML (AUC)';
      default:
        return String(Math.round(val));
    }
  }
  if (item.kind === 'chargingState') {
    switch (Math.round(val)) {
      case 1:
        return 'IDLE';
      case 2:
        return 'CHARGING';
      case 3:
        return 'DERATING';
      case 4:
        return 'PAUSED';
      case 5:
        return 'ERROR';
      case 10:
        return 'DC';
      default:
        return `ST ${Math.round(val)}`;
    }
  }
  return val.toFixed(item.digits);
}

function formatClockTime(tsMs: number, includeSeconds = false, showDate = false): string {
  const d = new Date(tsMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const timePart = includeSeconds
    ? `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (showDate) {
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}. ${timePart}`;
  }
  return timePart;
}

function formatDurationMinutes(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  if (totalSec < 60) return `${totalSec} Sek.`;
  const totalMin = Math.round(totalSec / 60);
  if (totalMin < 60) return `${totalMin} Min.`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h} Std. ${m} Min.` : `${h} Std.`;
}

function formatEnergy(kwh: number): string {
  const abs = Math.abs(kwh);
  const sign = kwh < -0.001 ? '−' : '';
  if (abs < 1.0) {
    return `${sign}${Math.round(abs * 1000)} Wh`;
  }
  return `${sign}${abs.toFixed(2)} kWh`;
}

function findNearestPoint(
  points: HistoryPoint[],
  targetTsMs: number,
  maxDeltaMs: number
): HistoryPoint | null {
  if (points.length === 0) return null;
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].tsMs < targetTsMs) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  let best = points[lo];
  if (
    lo > 0 &&
    Math.abs(points[lo - 1].tsMs - targetTsMs) < Math.abs(best.tsMs - targetTsMs)
  ) {
    best = points[lo - 1];
  }
  return Math.abs(best.tsMs - targetTsMs) <= maxDeltaMs ? best : null;
}

interface ScaleDomain {
  groupKey: string;
  unitLabel: string;
  color: string;
  yMin: number;
  yMax: number;
  ticks: Array<{ val: number; label: string }>;
}

function buildScaleDomain(
  groupKey: string,
  repItem: CardCatalogItem,
  color: string,
  groupMin: number | null,
  groupMax: number | null
): ScaleDomain {
  if (groupKey === 'state_comp') {
    return {
      groupKey,
      unitLabel: '',
      color,
      yMin: -0.15,
      yMax: 1.15,
      ticks: [
        { val: 1, label: 'LÄUFT' },
        { val: 0, label: 'AUS' },
      ],
    };
  }
  if (groupKey === 'state_recirc') {
    return {
      groupKey,
      unitLabel: '',
      color,
      yMin: -0.25,
      yMax: 3.25,
      ticks: [
        { val: 3, label: 'UML·A' },
        { val: 2, label: 'FRI·A' },
        { val: 1, label: 'UML' },
        { val: 0, label: 'FRISCH' },
      ],
    };
  }

  let lo = groupMin ?? 0;
  let hi = groupMax ?? 10;

  if (lo < 0 && hi > 0) {
    const span = Math.max(1, hi - lo);
    lo -= span * 0.1;
    hi += span * 0.1;
  } else if (Math.abs(hi - lo) < 0.001) {
    const pad = Math.max(1, Math.abs(hi) * 0.1);
    lo -= pad;
    hi += pad;
  } else {
    const span = hi - lo;
    if (lo >= 0 && lo < span * 0.35) {
      lo = 0;
    } else {
      lo -= span * 0.1;
    }
    hi += span * 0.1;
  }

  const step = (hi - lo) / 3;
  const digits =
    repItem.digits >= 3
      ? 3
      : step < 0.5
        ? Math.max(1, repItem.digits)
        : repItem.digits > 0
          ? 1
          : 0;

  return {
    groupKey,
    unitLabel: getDisplayUnit(repItem),
    color,
    yMin: lo,
    yMax: hi,
    ticks: [
      { val: hi, label: hi.toFixed(digits) },
      { val: lo + step * 2, label: (lo + step * 2).toFixed(digits) },
      { val: lo + step, label: (lo + step).toFixed(digits) },
      { val: lo, label: lo.toFixed(digits) },
    ],
  };
}

interface LineSegmentGeom {
  key: string;
  cx: number;
  cy: number;
  len: number;
  angleRad: number;
  color: string;
  thickness: number;
}

const GROUP_TITLES: Array<{ tab: DashboardTab; title: string }> = [
  { tab: 'battery', title: 'BATTERIE & ANTRIEB' },
  { tab: 'car', title: 'CAR, KLIMA & VERBRAUCHER' },
  { tab: 'charger', title: 'LADEGERÄT (AC)' },
];

export function SignalChartModal({
  card,
  visible,
  onClose,
}: {
  card: ResolvedCard | null;
  visible: boolean;
  onClose: () => void;
}) {
  const historyVersion = useSignalHistoryVersion();
  const primaryLiveSig = useSignal(card?.id ?? 'speed');

  const [rangeKey, setRangeKey] = useState<HistoryRangeKey>(() =>
    signalHistoryStore.getDefaultRangeKey()
  );
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [showAllPicker, setShowAllPicker] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [scrubTsMs, setScrubTsMs] = useState<number | null>(null);
  const [isTouchScrubbing, setIsTouchScrubbing] = useState(false);

  // Beim Öffnen gespeicherte Zusatz-Kurven für diese Hauptkachel laden
  useEffect(() => {
    if (visible && card) {
      setRangeKey(signalHistoryStore.getDefaultRangeKey());
      setExtraIds(signalHistoryStore.getSavedOverlays(card.id));
      setScrubTsMs(null);
      setIsTouchScrubbing(false);
      setShowAllPicker(false);
    } else if (!visible) {
      signalHistoryStore.setActiveChartSignals([]);
    }
  }, [visible, card?.id]);

  // Aktive Kurven an OBDEngine melden, damit auch tab-fremde Kurven live abgefragt werden!
  useEffect(() => {
    if (visible && card) {
      signalHistoryStore.setActiveChartSignals([card.id, ...extraIds]);
    } else {
      signalHistoryStore.setActiveChartSignals([]);
    }
  }, [visible, card?.id, extraIds]);

  // Beim Unmount sicherheitshalber aktive Chart-Signale abmelden
  useEffect(() => {
    return () => {
      signalHistoryStore.setActiveChartSignals([]);
    };
  }, []);

  const toggleExtraCurve = (sigId: string) => {
    if (!card || sigId === card.id) return;
    setExtraIds((prev) => {
      let next: string[];
      if (prev.includes(sigId)) {
        next = prev.filter((id) => id !== sigId);
      } else {
        if (prev.length >= MAX_CURVES - 1) {
          return prev; // Max. 5 Kurven gleichzeitig (1 Haupt + 4 Zusatz)
        }
        next = [...prev, sigId];
      }
      signalHistoryStore.setSavedOverlays(card.id, next);
      return next;
    });
  };

  const clearExtraCurves = () => {
    if (!card) return;
    setExtraIds([]);
    signalHistoryStore.setSavedOverlays(card.id, []);
  };

  const handleSelectRange = (next: HistoryRangeKey) => {
    setRangeKey(next);
    setScrubTsMs(null);
  };

  const sessionMeta = useMemo(
    () => signalHistoryStore.getSessionMeta(),
    [historyVersion, visible]
  );

  // Alle aktiven Kurven-Definitionen (1..5)
  const activeCurves = useMemo(() => {
    if (!card) return [];
    const ids = [card.id, ...extraIds].slice(0, MAX_CURVES);
    return ids
      .map((id, idx) => {
        const meta = CATALOG_BY_ID[id] ?? card;
        return {
          id,
          meta,
          color: CURVE_COLORS[idx % CURVE_COLORS.length],
          isPrimary: idx === 0,
          scaleGroup: getScaleGroupKey(meta),
        };
      });
  }, [card, extraIds]);

  // Verlaufsdaten für alle aktiven Kurven abfragen
  const seriesResults = useMemo(() => {
    if (!visible || activeCurves.length === 0) return [];
    const now = Date.now();
    return activeCurves.map((curve) => ({
      ...curve,
      query: signalHistoryStore.query(
        curve.id,
        rangeKey,
        now,
        activeCurves.length > 2 ? 92 : 110
      ),
    }));
  }, [visible, activeCurves, rangeKey, historyVersion]);

  // Gemeinsame Zeitachse über alle aktiven Kurven bestimmen
  const { winStartMs, winEndMs } = useMemo(() => {
    if (seriesResults.length === 0) {
      const now = Date.now();
      return { winStartMs: now - 600_000, winEndMs: now };
    }
    const primaryQ = seriesResults[0].query;
    if (rangeKey === 'current_session' || rangeKey === 'last_session') {
      let earliest = Number.POSITIVE_INFINITY;
      let latest = Number.NEGATIVE_INFINITY;
      for (const s of seriesResults) {
        const pts = s.query.rawPoints;
        if (pts.length > 0) {
          if (pts[0].tsMs < earliest) earliest = pts[0].tsMs;
          if (pts[pts.length - 1].tsMs > latest) latest = pts[pts.length - 1].tsMs;
        }
      }
      if (Number.isFinite(earliest) && Number.isFinite(latest)) {
        const end =
          rangeKey === 'current_session' && sessionMeta.isLiveConnected
            ? Math.max(latest, primaryQ.windowEndMs)
            : latest;
        return { winStartMs: earliest, winEndMs: Math.max(earliest + 5_000, end) };
      }
    }
    return {
      winStartMs: primaryQ.windowStartMs,
      winEndMs: Math.max(primaryQ.windowStartMs + 5_000, primaryQ.windowEndMs),
    };
  }, [seriesResults, rangeKey, sessionMeta.isLiveConnected]);

  const winSpanMs = Math.max(1_000, winEndMs - winStartMs);

  // Skalen-Gruppen berechnen (gleiche Einheit teilt sich automatisch die Y-Skala;
  // 2. Einheit bekommt eine eigene rechte Y-Achse!)
  const { scaleMap, primaryScale, secondaryScale } = useMemo(() => {
    const map = new Map<string, ScaleDomain>();
    const groupOrder: string[] = [];
    const groupBounds = new Map<
      string,
      { min: number | null; max: number | null; rep: CardCatalogItem; color: string }
    >();

    for (const s of seriesResults) {
      const gk = s.scaleGroup;
      if (!groupBounds.has(gk)) {
        groupOrder.push(gk);
        groupBounds.set(gk, {
          min: s.query.stats.min,
          max: s.query.stats.max,
          rep: s.meta,
          color: s.color,
        });
      } else {
        const prev = groupBounds.get(gk)!;
        if (s.query.stats.min !== null) {
          prev.min = prev.min === null ? s.query.stats.min : Math.min(prev.min, s.query.stats.min);
        }
        if (s.query.stats.max !== null) {
          prev.max = prev.max === null ? s.query.stats.max : Math.max(prev.max, s.query.stats.max);
        }
      }
    }

    for (const gk of groupOrder) {
      const b = groupBounds.get(gk)!;
      map.set(gk, buildScaleDomain(gk, b.rep, b.color, b.min, b.max));
    }

    const first = groupOrder.length > 0 ? map.get(groupOrder[0]) ?? null : null;
    const second = groupOrder.length > 1 ? map.get(groupOrder[1]) ?? null : null;
    return { scaleMap: map, primaryScale: first, secondaryScale: second };
  }, [seriesResults]);

  const hasRightAxis = secondaryScale !== null;
  const plotWidth = Math.max(
    110,
    canvasWidth - LEFT_AXIS_WIDTH - (hasRightAxis ? RIGHT_AXIS_WIDTH : 8)
  );

  const scrubRef = useRef<{
    allTimestamps: number[];
    winStart: number;
    winSpan: number;
    plotWidth: number;
  }>({
    allTimestamps: [],
    winStart: 0,
    winSpan: 1,
    plotWidth: 200,
  });

  // Für flüssiges Scrubbing: Hauptkurven-Zeitstempel (oder Vereinigung, falls Hauptkurve leer)
  const referenceTimestamps = useMemo(() => {
    for (const s of seriesResults) {
      if (s.query.rawPoints.length > 0) {
        return s.query.rawPoints.map((p) => p.tsMs);
      }
    }
    return [];
  }, [seriesResults]);

  scrubRef.current = {
    allTimestamps: referenceTimestamps,
    winStart: winStartMs,
    winSpan: winSpanMs,
    plotWidth,
  };

  const updateScrubAtX = (localX: number) => {
    const { allTimestamps, winStart, winSpan, plotWidth: pw } = scrubRef.current;
    if (pw <= 0) return;
    const ratio = Math.max(0, Math.min(1, localX / pw));
    const targetTs = winStart + ratio * winSpan;
    if (allTimestamps.length === 0) return;

    let lo = 0;
    let hi = allTimestamps.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (allTimestamps[mid] < targetTs) lo = mid + 1;
      else hi = mid;
    }
    let best = allTimestamps[lo];
    if (
      lo > 0 &&
      Math.abs(allTimestamps[lo - 1] - targetTs) < Math.abs(best - targetTs)
    ) {
      best = allTimestamps[lo - 1];
    }
    setScrubTsMs(best);
  };

  const chartPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          setIsTouchScrubbing(true);
          updateScrubAtX(evt.nativeEvent.locationX);
        },
        onPanResponderMove: (evt) => updateScrubAtX(evt.nativeEvent.locationX),
        onPanResponderRelease: () => setIsTouchScrubbing(false),
        onPanResponderTerminate: () => setIsTouchScrubbing(false),
      }),
    []
  );

  if (!card) return null;

  const toX = (tsMs: number) =>
    Math.max(0, Math.min(plotWidth, ((tsMs - winStartMs) / winSpanMs) * plotWidth));

  const toYForScale = (v: number, dom: ScaleDomain) => {
    const span = Math.max(1e-6, dom.yMax - dom.yMin);
    return Math.max(
      3,
      Math.min(PLOT_HEIGHT - 3, PLOT_HEIGHT - ((v - dom.yMin) / span) * PLOT_HEIGHT)
    );
  };

  const primaryHasZeroLine =
    primaryScale !== null &&
    !isDiscreteKind(card) &&
    primaryScale.yMin < 0 &&
    primaryScale.yMax > 0;
  const primaryZeroY =
    primaryHasZeroLine && primaryScale ? toYForScale(0, primaryScale) : PLOT_HEIGHT;

  // Vektor-Polylinien für ALLE aktiven Kurven (1..5) berechnen
  const segments: LineSegmentGeom[] = [];
  const areaBars: Array<{
    key: string;
    left: number;
    top: number;
    height: number;
    width: number;
    color: string;
  }> = [];
  const singleDots: Array<{ key: string; x: number; y: number; color: string }> = [];

  // Zusatzkurven zuerst, Hauptkurve zuletzt (damit Hauptkurve nie verdeckt wird – oder Hauptfläche unten + Linien nach Reihenfolge)
  for (let cIdx = seriesResults.length - 1; cIdx >= 0; cIdx--) {
    const s = seriesResults[cIdx];
    const dom = scaleMap.get(s.scaleGroup);
    if (!dom) continue;

    const pts = s.query.chartPoints;
    const discrete = isDiscreteKind(s.meta);
    const thickness = s.isPrimary ? 2.6 : 2.1;

    if (pts.length === 1) {
      singleDots.push({
        key: `dot_${s.id}`,
        x: toX(pts[0].tsMs),
        y: toYForScale(pts[0].value, dom),
        color: s.color,
      });
    }

    const barW = Math.max(2, Math.min(8, pts.length > 1 ? plotWidth / pts.length : 4));

    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const x2 = toX(pt.tsMs);
      const y2 = toYForScale(pt.value, dom);

      // Dezente Flächenfüllung nur für die Hauptkurve, damit bis zu 5 Kurven glasklar lesbar bleiben!
      if (s.isPrimary) {
        const isNeg = primaryHasZeroLine && pt.value < 0;
        const fillColor =
          seriesResults.length > 1
            ? 'rgba(64, 214, 196, 0.08)'
            : isNeg
              ? 'rgba(61, 220, 132, 0.16)'
              : 'rgba(64, 214, 196, 0.14)';
        const base = primaryHasZeroLine ? primaryZeroY : PLOT_HEIGHT;
        if (!discrete || pt.value > 0) {
          areaBars.push({
            key: `ab_${i}`,
            left: Math.max(0, x2 - barW / 2),
            top: Math.min(y2, base),
            height: Math.max(1, Math.abs(base - y2)),
            width: barW,
            color: fillColor,
          });
        }
      }

      if (i > 0 && !pt.gapBefore) {
        const prev = pts[i - 1];
        const x1 = toX(prev.tsMs);
        const y1 = toYForScale(prev.value, dom);

        if (discrete) {
          const hLen = Math.abs(x2 - x1);
          if (hLen >= 0.5) {
            segments.push({
              key: `sh_${s.id}_${i}`,
              cx: (x1 + x2) / 2,
              cy: y1,
              len: hLen + 1,
              angleRad: 0,
              color: s.color,
              thickness,
            });
          }
          const vLen = Math.abs(y2 - y1);
          if (vLen >= 0.5) {
            segments.push({
              key: `sv_${s.id}_${i}`,
              cx: x2,
              cy: (y1 + y2) / 2,
              len: vLen + 1,
              angleRad: Math.PI / 2,
              color: s.color,
              thickness,
            });
          }
        } else {
          const dx = x2 - x1;
          const dy = y2 - y1;
          const len = Math.hypot(dx, dy);
          if (len >= 0.5) {
            segments.push({
              key: `ln_${s.id}_${i}`,
              cx: (x1 + x2) / 2,
              cy: (y1 + y2) / 2,
              len: len + 1.1,
              angleRad: Math.atan2(dy, dx),
              color: s.color,
              thickness,
            });
          }
        }
      }
    }
  }

  // Scrubber-Punkte für alle aktiven Kurven zum gewählten Zeitpunkt ermitteln
  const scrubToleranceMs = Math.max(15_000, winSpanMs * 0.08);
  const scrubbedValues = seriesResults.map((s) => {
    const dom = scaleMap.get(s.scaleGroup);
    const pt =
      scrubTsMs !== null
        ? findNearestPoint(s.query.rawPoints, scrubTsMs, scrubToleranceMs)
        : null;
    return {
      id: s.id,
      meta: s.meta,
      color: s.color,
      point: pt,
      y: pt && dom ? toYForScale(pt.value, dom) : null,
    };
  });

  const scrubX = scrubTsMs !== null ? toX(scrubTsMs) : null;

  const handleCanvasLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== canvasWidth) {
      setCanvasWidth(w);
    }
  };

  // Zeitbereich-Buttons
  const rangeButtons: Array<{ key: HistoryRangeKey; label: string }> = [];
  if (sessionMeta.isLiveConnected) {
    rangeButtons.push({ key: 'current_session', label: 'Aktuelle Fahrt' });
    if (sessionMeta.previousSession && sessionMeta.previousSession.sampleCount > 0) {
      rangeButtons.push({ key: 'last_session', label: 'Letzte Fahrt' });
    }
  } else {
    rangeButtons.push({ key: 'last_session', label: 'Letzte Fahrt' });
  }
  rangeButtons.push(
    { key: '10m', label: '10 Min' },
    { key: '30m', label: '30 Min' },
    { key: '1h', label: '1 Std' },
    { key: '12h', label: '12 Std' }
  );

  const showDateOnAxis = winSpanMs > 3 * 3600 * 1000 || rangeKey === 'last_session';
  const primaryQuery: HistoryQueryResult | undefined = seriesResults[0]?.query;
  const primaryStats = primaryQuery?.stats;
  const anyHasData = seriesResults.some((s) => s.query.stats.count > 0);

  const livePrimaryText = isAvailable(primaryLiveSig)
    ? formatValueForItem(card, primaryLiveSig.value)
    : primaryStats?.latest !== null && primaryStats?.latest !== undefined
      ? formatValueForItem(card, primaryStats.latest)
      : '-.-';

  // Empfohlene Vergleichs-Kurven für diese Kachel
  const suggestedIds = (
    SMART_SUGGESTIONS[card.id] ?? ['soc', 'batteryTempAvg', 'rangeElectric', 'speed', 'auxPower']
  ).filter((id) => id !== card.id && Boolean(CATALOG_BY_ID[id]));

  const atLimit = activeCurves.length >= MAX_CURVES;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safe}>
        {/* Kopfleiste */}
        <View style={styles.header}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              style={styles.headerLabel}
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
            >
              VERLAUFS-DIAGRAMM ({activeCurves.length}/{MAX_CURVES} KURVEN)
            </Text>
            <Text
              style={styles.headerTitle}
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
            >
              {card.label}
            </Text>
          </View>

          <View style={styles.liveBadge}>
            <Text style={styles.liveBadgeVal} maxFontSizeMultiplier={1.1}>
              {livePrimaryText}
              {getDisplayUnit(card) ? ` ${getDisplayUnit(card)}` : ''}
            </Text>
          </View>

          <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
            <Text style={styles.closeText} maxFontSizeMultiplier={1.1}>
              ✕
            </Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!isTouchScrubbing}
        >
          {/* Zeitraum-Umschalter */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rangeRow}
          >
            {rangeButtons.map((btn) => {
              const active = rangeKey === btn.key;
              return (
                <Pressable
                  key={btn.key}
                  onPress={() => handleSelectRange(btn.key)}
                  style={[styles.rangeChip, active && styles.rangeChipActive]}
                >
                  <Text
                    style={[
                      styles.rangeChipText,
                      active && styles.rangeChipTextActive,
                    ]}
                  >
                    {btn.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Untertitel mit exaktem Zeitfenster */}
          <View style={styles.windowMetaRow}>
            <Text style={styles.windowMetaText}>
              {primaryQuery?.effectiveLabel ?? ''} ·{' '}
              {formatClockTime(winStartMs, false, showDateOnAxis)} –{' '}
              {formatClockTime(winEndMs, false, false)} ({formatDurationMinutes(winSpanMs)})
            </Text>
            {sessionMeta.isLiveConnected && rangeKey === 'current_session' ? (
              <Pressable
                onPress={() => {
                  signalHistoryStore.startNewDriveSession();
                  setScrubTsMs(null);
                }}
                hitSlop={6}
              >
                <Text style={styles.newTripLink}>↻ Neue Fahrt</Text>
              </Pressable>
            ) : (
              <Text style={styles.windowCountText}>
                {primaryStats?.count ?? 0} Pkt.
              </Text>
            )}
          </View>

          {/* Diagramm-Karte */}
          <View style={styles.chartCard} onLayout={handleCanvasLayout}>
            {/* Live-Legende & synchronisierte Scrubber-Werte für alle aktiven Kurven */}
            <View style={styles.legendSection}>
              <View style={styles.scrubHeaderRow}>
                <Text style={styles.scrubHint}>
                  {scrubTsMs !== null
                    ? `Zeitpunkt: ${formatClockTime(scrubTsMs, true, showDateOnAxis)}`
                    : anyHasData
                      ? 'Aktive Kurven (Finger über Diagramm ziehen für Zeitvergleich):'
                      : 'Warte auf Messwerte vom Fahrzeug …'}
                </Text>
                {scrubTsMs !== null && (
                  <Pressable onPress={() => setScrubTsMs(null)} hitSlop={8}>
                    <Text style={styles.scrubReset}>Live ✕</Text>
                  </Pressable>
                )}
              </View>

              <View style={styles.legendWrap}>
                {seriesResults.map((s, idx) => {
                  const scrubEntry = scrubbedValues[idx];
                  const liveSig = signalStore.getSignal(s.id);
                  const displayVal =
                    scrubTsMs !== null
                      ? scrubEntry?.point
                        ? formatValueForItem(s.meta, scrubEntry.point.value)
                        : '-.-'
                      : isAvailable(liveSig)
                        ? formatValueForItem(s.meta, liveSig.value)
                        : s.query.stats.latest !== null
                          ? formatValueForItem(s.meta, s.query.stats.latest)
                          : '-.-';

                  return (
                    <Pressable
                      key={s.id}
                      disabled={s.isPrimary}
                      onPress={() => toggleExtraCurve(s.id)}
                      style={[
                        styles.legendPill,
                        { borderColor: s.color },
                      ]}
                    >
                      <View
                        style={[styles.legendSwatch, { backgroundColor: s.color }]}
                      />
                      <Text style={styles.legendName} numberOfLines={1}>
                        {s.meta.label}
                      </Text>
                      <Text style={[styles.legendVal, { color: s.color }]}>
                        {displayVal}
                        {getDisplayUnit(s.meta) ? ` ${getDisplayUnit(s.meta)}` : ''}
                      </Text>
                      {!s.isPrimary && <Text style={styles.legendRemove}>✕</Text>}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {!anyHasData ? (
              <View style={styles.emptyChartBox}>
                <Text style={styles.emptyChartTitle}>
                  Noch keine Messpunkte in diesem Zeitraum
                </Text>
                <Text style={styles.emptyChartSub}>
                  Sobald BimmerLive mit dem Fahrzeug verbunden ist, wird der Verlauf aller
                  Signale automatisch alle 2 Sekunden aufgezeichnet (bis zu 12 Std. & letzte Fahrt).
                </Text>
              </View>
            ) : (
              <>
                {/* Achsen-Einheiten-Kopfzeile bei mehreren Einheiten */}
                <View style={styles.axisUnitHeader}>
                  <Text
                    style={[
                      styles.axisUnitLabel,
                      { color: primaryScale?.color ?? AppTheme.accent },
                    ]}
                  >
                    {primaryScale?.unitLabel ? `◀ ${primaryScale.unitLabel}` : ''}
                  </Text>
                  {secondaryScale ? (
                    <Text
                      style={[
                        styles.axisUnitLabel,
                        { color: secondaryScale.color },
                      ]}
                    >
                      {secondaryScale.unitLabel
                        ? `${secondaryScale.unitLabel} ▶`
                        : '2. Skala ▶'}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.plotRow}>
                  {/* Linke Y-Achse (Hauptkurven-Skala) */}
                  <View style={styles.yAxisLeftCol}>
                    {(primaryScale?.ticks ?? []).map((t, idx) => {
                      const topPos = primaryScale
                        ? Math.max(0, Math.min(PLOT_HEIGHT - 14, toYForScale(t.val, primaryScale) - 7))
                        : 0;
                      return (
                        <Text
                          key={`ly_${idx}`}
                          style={[
                            styles.yTickLabelRightAlign,
                            {
                              top: topPos,
                              color:
                                seriesResults.length > 1
                                  ? primaryScale?.color ?? AppTheme.foregroundDim
                                  : AppTheme.foregroundDim,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {t.label}
                        </Text>
                      );
                    })}
                  </View>

                  {/* Plot-Zeichenfläche mit Multi-Kurven & Touch-Scrubber */}
                  <View
                    style={[styles.plotCanvas, { width: plotWidth, height: PLOT_HEIGHT }]}
                    {...chartPanResponder.panHandlers}
                  >
                    {/* Horizontale Hilfslinien */}
                    {(primaryScale?.ticks ?? []).map((t, idx) => (
                      <View
                        key={`grid_${idx}`}
                        pointerEvents="none"
                        style={[
                          styles.gridLine,
                          {
                            top: primaryScale ? toYForScale(t.val, primaryScale) : 0,
                          },
                        ]}
                      />
                    ))}

                    {/* 0-Nulllinie */}
                    {primaryHasZeroLine && (
                      <View
                        pointerEvents="none"
                        style={[styles.zeroLine, { top: primaryZeroY }]}
                      />
                    )}

                    {/* Flächenfüllung der Hauptkurve */}
                    {areaBars.map((b) => (
                      <View
                        key={b.key}
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          left: b.left,
                          top: b.top,
                          width: b.width,
                          height: b.height,
                          backgroundColor: b.color,
                        }}
                      />
                    ))}

                    {/* Vektor-Polylinien aller 1..5 Kurven */}
                    {segments.map((seg) => (
                      <View
                        key={seg.key}
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          left: seg.cx - seg.len / 2,
                          top: seg.cy - seg.thickness / 2,
                          width: seg.len,
                          height: seg.thickness,
                          borderRadius: seg.thickness / 2,
                          backgroundColor: seg.color,
                          transform: [{ rotate: `${seg.angleRad}rad` }],
                        }}
                      />
                    ))}

                    {/* Einzelpunkte falls erst 1 Sample existiert */}
                    {singleDots.map((d) => (
                      <View
                        key={d.key}
                        pointerEvents="none"
                        style={[
                          styles.singlePointDot,
                          {
                            left: d.x - 5,
                            top: d.y - 5,
                            backgroundColor: d.color,
                          },
                        ]}
                      />
                    ))}

                    {/* Synchronisierter Multi-Kurven-Scrubber */}
                    {scrubX !== null && (
                      <>
                        <View
                          pointerEvents="none"
                          style={[styles.scrubLine, { left: scrubX }]}
                        />
                        {scrubbedValues.map((sv) =>
                          sv.y !== null ? (
                            <View
                              key={`sdot_${sv.id}`}
                              pointerEvents="none"
                              style={[
                                styles.scrubDot,
                                {
                                  left: scrubX - 5.5,
                                  top: sv.y - 5.5,
                                  backgroundColor: sv.color,
                                },
                              ]}
                            />
                          ) : null
                        )}
                      </>
                    )}
                  </View>

                  {/* Rechte Y-Achse (erscheint automatisch bei 2. Einheit, z. B. °C neben %) */}
                  {secondaryScale && (
                    <View style={styles.yAxisRightCol}>
                      {secondaryScale.ticks.map((t, idx) => {
                        const topPos = Math.max(
                          0,
                          Math.min(PLOT_HEIGHT - 14, toYForScale(t.val, secondaryScale) - 7)
                        );
                        return (
                          <Text
                            key={`ry_${idx}`}
                            style={[
                              styles.yTickLabelLeftAlign,
                              { top: topPos, color: secondaryScale.color },
                            ]}
                            numberOfLines={1}
                          >
                            {t.label}
                          </Text>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* X-Achse Zeitstempel — adaptiv unterteilt (≤45 min: 5 Teilstriche) */}
                <View
                  style={[
                    styles.xAxisRow,
                    {
                      paddingLeft: LEFT_AXIS_WIDTH,
                      paddingRight: hasRightAxis ? RIGHT_AXIS_WIDTH : 4,
                    },
                  ]}
                >
                  {(winSpanMs <= 45 * 60_000 ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1]).map(
                    (frac, i) => (
                      <Text key={`xt_${i}`} style={styles.xTickLabel}>
                        {formatClockTime(
                          winStartMs + winSpanMs * frac,
                          false,
                          showDateOnAxis && i === 0
                        )}
                      </Text>
                    )
                  )}
                </View>
              </>
            )}
          </View>

          {/* Kurven-Auswahl: Schnell-Vorschläge + Alle Signale (bis zu 5 Kurven) */}
          <View style={styles.overlayCard}>
            <View style={styles.overlayHeaderRow}>
              <Text style={styles.overlayTitle}>
                WEITERE KURVEN EINBLENDEN ({activeCurves.length}/{MAX_CURVES})
              </Text>
              {extraIds.length > 0 && (
                <Pressable onPress={clearExtraCurves} hitSlop={8}>
                  <Text style={styles.clearOverlaysBtn}>Nur Hauptkurve</Text>
                </Pressable>
              )}
            </View>

            {/* Empfohlene passende Signale als 1-Tap-Chips */}
            <View style={styles.chipsWrap}>
              {suggestedIds.map((sigId) => {
                const item = CATALOG_BY_ID[sigId];
                if (!item) return null;
                const activeIdx = activeCurves.findIndex((c) => c.id === sigId);
                const isSelected = activeIdx >= 0;
                const color = isSelected
                  ? CURVE_COLORS[activeIdx % CURVE_COLORS.length]
                  : undefined;
                const disabled = !isSelected && atLimit;

                return (
                  <Pressable
                    key={sigId}
                    disabled={disabled}
                    onPress={() => toggleExtraCurve(sigId)}
                    style={[
                      styles.curveToggleChip,
                      isSelected && {
                        borderColor: color,
                        backgroundColor: 'rgba(255,255,255,0.08)',
                      },
                      disabled && { opacity: 0.38 },
                    ]}
                  >
                    {isSelected && (
                      <View
                        style={[styles.chipColorDot, { backgroundColor: color }]}
                      />
                    )}
                    <Text
                      style={[
                        styles.curveToggleText,
                        isSelected && { color: color ?? AppTheme.foreground, fontWeight: '700' },
                      ]}
                    >
                      {isSelected ? '' : '+ '}
                      {item.label}
                      {getDisplayUnit(item) ? ` (${getDisplayUnit(item)})` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Ausklappbare Gesamtliste aller Signale */}
            <Pressable
              onPress={() => setShowAllPicker((v) => !v)}
              style={styles.allSignalsToggle}
            >
              <Text style={styles.allSignalsToggleText}>
                {showAllPicker
                  ? '▾ Alle verfügbaren Signale ausblenden'
                  : '▸ Alle verfügbaren Signale anzeigen'}
              </Text>
            </Pressable>

            {showAllPicker && (
              <View style={styles.allGroupsWrap}>
                {atLimit && (
                  <Text style={styles.limitHintText}>
                    Maximal {MAX_CURVES} Kurven aktiv – tippe eine aktive Kurve an, um sie abzuwählen.
                  </Text>
                )}
                {GROUP_TITLES.map((grp) => {
                  const groupItems = GRAPHABLE_CARDS.filter(
                    (c) => c.defaultTab === grp.tab && c.id !== card.id
                  );
                  return (
                    <View key={grp.tab} style={styles.pickerGroup}>
                      <Text style={styles.pickerGroupTitle}>{grp.title}</Text>
                      <View style={styles.chipsWrap}>
                        {groupItems.map((item) => {
                          const activeIdx = activeCurves.findIndex(
                            (c) => c.id === item.id
                          );
                          const isSelected = activeIdx >= 0;
                          const color = isSelected
                            ? CURVE_COLORS[activeIdx % CURVE_COLORS.length]
                            : undefined;
                          const disabled = !isSelected && atLimit;

                          return (
                            <Pressable
                              key={item.id}
                              disabled={disabled}
                              onPress={() => toggleExtraCurve(item.id)}
                              style={[
                                styles.curveToggleChip,
                                isSelected && {
                                  borderColor: color,
                                  backgroundColor: 'rgba(255,255,255,0.08)',
                                },
                                disabled && { opacity: 0.38 },
                              ]}
                            >
                              {isSelected && (
                                <View
                                  style={[
                                    styles.chipColorDot,
                                    { backgroundColor: color },
                                  ]}
                                />
                              )}
                              <Text
                                style={[
                                  styles.curveToggleText,
                                  isSelected && {
                                    color: color ?? AppTheme.foreground,
                                    fontWeight: '700',
                                  },
                                ]}
                              >
                                {isSelected ? '' : '+ '}
                                {item.label}
                                {getDisplayUnit(item) ? ` (${getDisplayUnit(item)})` : ''}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Vergleichs-Tabelle bei mehreren aktiven Kurven */}
          {anyHasData && seriesResults.length > 1 && (
            <View style={styles.compareCard}>
              <Text style={styles.overlayTitle}>KENNZAHLEN IM GEWÄHLTEN ZEITRAUM</Text>
              {seriesResults.map((s) => {
                const st = s.query.stats;
                const u = getDisplayUnit(s.meta) ? ` ${getDisplayUnit(s.meta)}` : '';
                const extraMetric =
                  st.energyKwh !== null
                    ? `Energie: ${formatEnergy(st.energyKwh)}`
                    : s.meta.kind === 'acCompressor'
                      ? `Aktiv: ${(st.activeRatioPct ?? 0).toFixed(0)} %`
                      : s.meta.kind === 'airRecirc'
                        ? `Umluft: ${(st.recircRatioPct ?? 0).toFixed(0)} % · AUC: ${(st.aucRatioPct ?? 0).toFixed(0)} %`
                        : st.delta !== null
                          ? `Δ ${st.delta >= 0 ? '+' : ''}${formatValueForItem(s.meta, st.delta)}${u}`
                          : '';

                return (
                  <View key={`cmp_${s.id}`} style={styles.compareRow}>
                    <View style={styles.compareTop}>
                      <View style={styles.compareNameRow}>
                        <View
                          style={[styles.legendSwatch, { backgroundColor: s.color }]}
                        />
                        <Text style={styles.compareName}>{s.meta.label}</Text>
                      </View>
                      <Text style={[styles.compareExtra, { color: s.color }]}>
                        {extraMetric}
                      </Text>
                    </View>
                    {!isDiscreteKind(s.meta) && st.count > 0 && (
                      <View style={styles.compareStatsLine}>
                        <Text style={styles.compareStatItem}>
                          Min: <Text style={styles.compareStatStrong}>{formatValueForItem(s.meta, st.min)}{u}</Text>
                        </Text>
                        <Text style={styles.compareStatItem}>
                          Ø: <Text style={styles.compareStatStrong}>{formatValueForItem(s.meta, st.avg)}{u}</Text>
                        </Text>
                        <Text style={styles.compareStatItem}>
                          Max: <Text style={styles.compareStatStrong}>{formatValueForItem(s.meta, st.max)}{u}</Text>
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}

          {/* Große Statistik-Kacheln für die Hauptkurve */}
          {anyHasData && primaryStats && primaryStats.count > 0 && (
            <View style={styles.statsGrid}>
              {card.kind === 'acCompressor' ? (
                <>
                  <View style={styles.statBox}>
                    <Text style={styles.statLabel}>ZULETZT</Text>
                    <Text style={styles.statValue}>
                      {formatValueForItem(card, primaryStats.latest)}
                    </Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statLabel}>EINSCHALTDAUER</Text>
                    <Text style={[styles.statValue, { color: AppTheme.accent }]}>
                      {(primaryStats.activeRatioPct ?? 0).toFixed(0)} %
                    </Text>
                  </View>
                </>
              ) : card.kind === 'airRecirc' ? (
                <>
                  <View style={styles.statBox}>
                    <Text style={styles.statLabel}>ZULETZT</Text>
                    <Text style={styles.statValue}>
                      {formatValueForItem(card, primaryStats.latest)}
                    </Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statLabel}>UMLUFT-ANTEIL</Text>
                    <Text style={[styles.statValue, { color: AppTheme.orange }]}>
                      {(primaryStats.recircRatioPct ?? 0).toFixed(0)} %
                    </Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statLabel}>AUC AKTIV</Text>
                    <Text style={[styles.statValue, { color: AppTheme.accent }]}>
                      {(primaryStats.aucRatioPct ?? 0).toFixed(0)} %
                    </Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.statBox}>
                    <Text style={styles.statLabel}>MINIMUM ({card.label.toUpperCase()})</Text>
                    <Text style={styles.statValue}>
                      {formatValueForItem(card, primaryStats.min)}
                      {getDisplayUnit(card) ? ` ${getDisplayUnit(card)}` : ''}
                    </Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statLabel}>DURCHSCHNITT (Ø)</Text>
                    <Text style={[styles.statValue, { color: AppTheme.accent }]}>
                      {formatValueForItem(card, primaryStats.avg)}
                      {getDisplayUnit(card) ? ` ${getDisplayUnit(card)}` : ''}
                    </Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statLabel}>MAXIMUM</Text>
                    <Text style={styles.statValue}>
                      {formatValueForItem(card, primaryStats.max)}
                      {getDisplayUnit(card) ? ` ${getDisplayUnit(card)}` : ''}
                    </Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statLabel}>
                      {primaryStats.energyKwh !== null
                        ? 'ENERGIE IM ZEITRAUM'
                        : 'Δ VERÄNDERUNG'}
                    </Text>
                    <Text style={styles.statValue}>
                      {primaryStats.energyKwh !== null
                        ? formatEnergy(primaryStats.energyKwh)
                        : `${(primaryStats.delta ?? 0) >= 0 ? '+' : ''}${formatValueForItem(
                            card,
                            primaryStats.delta
                          )}${getDisplayUnit(card) ? ` ${getDisplayUnit(card)}` : ''}`}
                    </Text>
                  </View>
                </>
              )}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: AppTheme.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.divider,
  },
  headerLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: AppTheme.foregroundDim,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: AppTheme.foreground,
    marginTop: 1,
  },
  liveBadge: {
    backgroundColor: 'rgba(64, 214, 196, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(64, 214, 196, 0.45)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  liveBadgeVal: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: AppTheme.accent,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  closeText: {
    fontSize: 20,
    color: AppTheme.foregroundDim,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xl + 16,
  },
  rangeRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  rangeChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: AppTheme.cardBackground,
    borderWidth: 1,
    borderColor: AppTheme.border,
  },
  rangeChipActive: {
    backgroundColor: AppTheme.accent,
    borderColor: AppTheme.accent,
  },
  rangeChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: AppTheme.foregroundDim,
  },
  rangeChipTextActive: {
    color: AppTheme.background,
    fontWeight: '800',
  },
  windowMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  windowMetaText: {
    fontSize: 12,
    color: AppTheme.foregroundDim,
  },
  windowCountText: {
    fontSize: 11.5,
    color: AppTheme.foregroundDim,
    fontFamily: MONO_FONT,
  },
  newTripLink: {
    fontSize: 12,
    fontWeight: '700',
    color: AppTheme.accent,
  },
  chartCard: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: AppTheme.border,
    gap: spacing.sm,
  },
  legendSection: {
    gap: 6,
  },
  scrubHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 18,
  },
  scrubHint: {
    fontSize: 11.5,
    color: AppTheme.foregroundDim,
  },
  scrubReset: {
    fontSize: 12,
    fontWeight: '700',
    color: AppTheme.accent,
  },
  legendWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  legendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  legendSwatch: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendName: {
    fontSize: 11.5,
    fontWeight: '600',
    color: AppTheme.foreground,
    maxWidth: 120,
  },
  legendVal: {
    fontFamily: MONO_FONT,
    fontSize: 11.5,
    fontWeight: '700',
  },
  legendRemove: {
    fontSize: 10.5,
    color: AppTheme.foregroundDim,
    marginLeft: 2,
  },
  axisUnitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    minHeight: 14,
  },
  axisUnitLabel: {
    fontSize: 10,
    fontFamily: MONO_FONT,
    fontWeight: '700',
  },
  emptyChartBox: {
    height: PLOT_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  emptyChartTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: AppTheme.foreground,
    textAlign: 'center',
  },
  emptyChartSub: {
    fontSize: 12.5,
    color: AppTheme.foregroundDim,
    textAlign: 'center',
    lineHeight: 18,
  },
  plotRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  yAxisLeftCol: {
    width: LEFT_AXIS_WIDTH,
    height: PLOT_HEIGHT,
    position: 'relative',
    paddingRight: 5,
  },
  yAxisRightCol: {
    width: RIGHT_AXIS_WIDTH,
    height: PLOT_HEIGHT,
    position: 'relative',
    paddingLeft: 5,
  },
  yTickLabelRightAlign: {
    position: 'absolute',
    right: 5,
    fontSize: 10,
    fontFamily: MONO_FONT,
  },
  yTickLabelLeftAlign: {
    position: 'absolute',
    left: 5,
    fontSize: 10,
    fontFamily: MONO_FONT,
  },
  plotCanvas: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 10,
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  zeroLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  singlePointDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  scrubLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.65)',
  },
  scrubDot: {
    position: 'absolute',
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
    borderColor: '#111214',
  },
  xAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  xTickLabel: {
    fontSize: 10.5,
    fontFamily: MONO_FONT,
    color: AppTheme.foregroundDim,
  },

  // ── Kurven-Auswahl & Vergleich ─────────────────────────────────────────
  overlayCard: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: AppTheme.border,
    gap: spacing.sm,
  },
  overlayHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  overlayTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: AppTheme.foregroundDim,
  },
  clearOverlaysBtn: {
    fontSize: 12,
    fontWeight: '700',
    color: AppTheme.accent,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  curveToggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: AppTheme.border,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  chipColorDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  curveToggleText: {
    fontSize: 12,
    fontWeight: '500',
    color: AppTheme.foregroundDim,
  },
  allSignalsToggle: {
    paddingTop: 4,
  },
  allSignalsToggleText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: AppTheme.accent,
  },
  allGroupsWrap: {
    gap: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AppTheme.border,
  },
  limitHintText: {
    fontSize: 11.5,
    color: AppTheme.orange,
  },
  pickerGroup: {
    gap: 6,
  },
  pickerGroupTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: AppTheme.foregroundDim,
  },
  compareCard: {
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 14,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: AppTheme.border,
    gap: spacing.sm,
  },
  compareRow: {
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AppTheme.border,
    gap: 4,
  },
  compareTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compareNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  compareName: {
    fontSize: 13,
    fontWeight: '700',
    color: AppTheme.foreground,
  },
  compareExtra: {
    fontSize: 12,
    fontFamily: MONO_FONT,
    fontWeight: '700',
  },
  compareStatsLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 14,
  },
  compareStatItem: {
    fontSize: 11.5,
    color: AppTheme.foregroundDim,
    fontFamily: MONO_FONT,
  },
  compareStatStrong: {
    color: AppTheme.foreground,
    fontWeight: '600',
  },

  // ── Haupt-Statistik-Kacheln ────────────────────────────────────────────
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statBox: {
    flexGrow: 1,
    minWidth: '45%',
    backgroundColor: AppTheme.cardBackground,
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: AppTheme.border,
    gap: 4,
  },
  statLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: AppTheme.foregroundDim,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: MONO_FONT,
    color: AppTheme.foreground,
  },
});
