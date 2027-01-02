"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { formatUnits, getAddress, zeroAddress, type Address } from "viem";
import { useConnection } from "wagmi";
import { usePoolSwaps } from "@/hooks/usePoolSwaps";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { DESTINATION_SETTLER, useLaunchMarket } from "@/hooks/useLaunchMarket";
import { useTokenTransfers } from "@/hooks/useTokenTransfers";
import { useStandingOrders } from "@/hooks/useStandingOrders";
import { useCreatorVestingDays } from "@/hooks/useCreatorVesting";
import { barTime, graduationPoint, markBarTime, markTrades, type MarkWho } from "@/lib/chartMarks";
import { devMarks } from "@/lib/devMarks";
import { useCoinCreator } from "@/hooks/useCoinCreator";
import { useSavedWallets } from "@/hooks/useSavedWallets";
import { useKolTrades } from "@/hooks/useKolTrades";
import { kolMarks } from "@/lib/kols";
import { chainOf, eventMarks, savedMarks } from "@/lib/savedWallets";
import { buildHolders } from "@/lib/holders";
import { CRUX_SOLVERS, PREVIOUS_SETTLERS, SETTLER } from "@/lib/intents";
import { EMPTY_CONTEXT, computeInstance, flowByCandle, holdersByCandle, paramsOf, poolByCandle, top10ByCandle, type StudyContext, type StudyId } from "@/lib/indicators";
import { useQuery } from "@tanstack/react-query";
import { topPool } from "@/lib/solanaCoins";
import { INTERVALS, toCandles, type Candle, type Fill } from "@/lib/candles";
import { chartPrice, openingInterval, withLatestTrades } from "@/lib/chartView";
import { useThrottled } from "@/hooks/useThrottled";
import { useFeedCandles } from "@/hooks/useFeed";
import { feedHasTx, type FeedCandle } from "@/lib/feed";

/**
 * How many of the newest candles the chart holds: 20,000–25,000 from 1-minute candles up (two weeks of them), and
 * 5,000–6,250 of seconds (83 minutes of 1-second candles), where a busy launch fills every one and each indicator
 * costs a redraw per trade. The start moves in steps, not candle by candle: indicators start from the first candle,
 * so every shift would change all their values and redraw them in full on each trade.
 */
/** The most candles the chart holds: the newest this many traded periods, however long ago they traded. */
const MAX_CANDLES = 5_000;
import { studyById } from "@/lib/indicators";
import { fmtTokenPrice } from "@/lib/launchTrade";
import { PRICE_DECIMALS, type AuctionV2 } from "@/lib/launchV2";
import { openingTrade } from "@/lib/openingTrade";
import { BottomBar } from "./BottomBar";
import { ContextMenu, ScaleMenu, type ContextAt } from "./ContextMenu";
import { ChartEngine } from "./engine";
import { useHistory } from "./history";
import { AxisCountdown, HoverLegend, valueStore } from "./liveParts";
import { DrawingBar } from "./DrawingBar";
import { DrawingPalette, TOOL_INFO, TOOL_KEYS } from "./DrawingPalette";
import { PATTERN_LABELS, TOOL_POINTS, defaultStop, isPattern, type DrawPart, type DrawPoint, type DrawTool, type Drawing } from "./drawings";
import { OverlaysButton } from "./OverlaysBar";
import { SymbolSwitch } from "./SymbolSwitch";
import { requestOrderAt } from "@/lib/chartOrders";
import { dropPendingTrade, usePendingTrades, watchPendingTrades, type PendingTrade } from "@/lib/pendingTrades";
import { clusterBadges, graduationTime, matchExecutions, withPendingTrades, type BadgeFill } from "@/lib/chartLive";
import type { Badge } from "./badges";
import { FACTORY_V9 } from "@/lib/v9";
import { timingMark } from "@/lib/tradeTiming";
import { TemplatesButton } from "./Templates";
import { DEFAULT_CONFIG, DEFAULT_SETTINGS, loadLayout, loadSettings, palette, saveSettings, SETTINGS_EVENT, type ChartConfig,
  type ChartSettings, type ScaleMode } from "./settings";
import { SettingsModal } from "./SettingsModal";
import { CompareButton, CompareFeed } from "./Compare";
import type { SyncBus, SyncOptions } from "./sync";
import { StudySettings } from "./StudySettings";
import { chartSnapshot, shareImage } from "./snapshot";
import { TableView } from "./TableView";
import { useChartAlerts } from "./useChartAlerts";
import { useChartLayoutSync } from "./useChartLayoutSync";
import { SIMPLE_RANGES, simpleInterval } from "@/lib/simpleChart";
import { Toolbar } from "./Toolbar";
import { NETWORK_LONG, NETWORK_NAME } from "@/lib/network";
import { useRemoteChart, type RemoteCoin } from "@/hooks/useRemoteChart";
import { useChartDrafts, useChartEntry } from "@/lib/chartEntry";

/** A new chart in a multi-chart layout starts on a different timeframe: auto, 1 minute, 15 minutes, 1 hour. */
const SLOT_INTERVALS: (number | "auto")[] = ["auto", 60, 900, 3_600];


/** How each kind of marked trader shows on the bars. */

const MARK_STYLE: Record<MarkWho, { color: string; buy: string; sell: string }> = {
  focus: { color: "#ff9d6e", buy: "B", sell: "S" },
  me: { color: "#2fd67b", buy: "B", sell: "S" },
  dev: { color: "#c792ea", buy: "DB", sell: "DS" },
  whale: { color: "#4cc9f0", buy: "WB", sell: "WS" },
  top: { color: "#ffd166", buy: "TB", sell: "TS" },
  saved: { color: "#ff9d00", buy: "★B", sell: "★S" },
  kol: { color: "#ff4fd8", buy: "KB", sell: "KS" },
};

const compactUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });

/**
 * A site colour token as #rrggbb. The chart adds a transparency suffix to some (`${chrome}33`), which needs the full
 * six digits: the site's "#fff" became "#fff33", an invalid colour that threw in the area styles. #rgb is expanded and
 * rgb() converted; anything else falls back.
 */
export function hex6(value: string, fallback: string): string {
  const v = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(v);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(v);
  if (rgb) return `#${[rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
  return fallback;
}
const css = (name: string, fallback: string) => hex6(getComputedStyle(document.documentElement).getPropertyValue(name), fallback);
/** The chart's colours from the site's tokens, so it follows the light / dark switch. */
const chartTheme = () => ({
  bg: css("--color-panel", "#111113"),
  line: css("--color-line", "#1f1f1f"),
  text: css("--color-muted", "#a3a3a3"),
  chrome: css("--color-chrome", "#ffffff"),
  dim: css("--color-dim", "#7a7a7a"),
});

/** "$140.6K", "0.000141", "1.2m" → a number (K / M / B suffixes, $ and commas ignored), or null. */
function parseAmount(s: string): number | null {
  const m = s.trim().replace(/[$,\s]/g, "").match(/^(\d*\.?\d+(?:e-?\d+)?)([kmb])?$/i);
  if (!m) return null;
  const mult = { k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? "").toLowerCase() as "k" | "m" | "b"] ?? 1;
  const v = Number(m[1]) * mult;
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Re-reads "is the screen wide" when the window is resized. */
const subscribeWide = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

/**
 * The CRUX Pro chart for a graduated launch: candles from every trade on its liquidity (the batch pool's fills during
 * an anti-sniper window, then Uniswap V2 swaps), on lightweight-charts. Timeframes from 1 second, six chart styles,
 * overlay and pane indicators, price or market cap, %, log and auto scales, range presets, a live OHLCV legend, a
 * right-click menu, a table view, price alerts, undo / redo, a branded snapshot and fullscreen.
 */
export function ProChart({
  auction,
  symbol,
  name,
  factory,
  id,
  focus = null,
  onFocus,
  slot = 0,
  layoutSlot,
  sync,
  external: externalProp = false,
  remote,
  simple = false,
}: {
  auction: AuctionV2;
  symbol: string;
  name: string | null;
  factory: Address;
  id: string;
  /** A wallet picked in the desk: only its trades are marked while set. */
  focus?: Address | null;
  onFocus?: (a: Address | null) => void;
  /** Which chart of a multi-chart layout this is: each slot keeps its own saved layout. */
  slot?: number;
  /**
   * A token that isn't a Crux launch (lib/externalPools): `auction` carries only its token, pool and supply. Its
   * transfers aren't read (a partial window would show wrong holders), so there are no trader marks.
   */
  external?: boolean;
  /**
   * A coin on another chain (Solana, BNB Chain): candles and trades come from its deepest pool there (hooks/useRemoteChart)
   * instead of Base. Drawn like any outside token: every tool, indicator and layout, no launch milestones or holder marks.
   */
  remote?: RemoteCoin;
  /** Phones: a plain price line with time ranges, none of the tools (the saved layout is untouched). */
  simple?: boolean;
  /** The layout picker, shown in the toolbar. */
  layoutSlot?: ReactNode;
  /** In a multi-chart layout: what the charts share (crosshair, time range, timeframe). */
  sync?: { bus: SyncBus; opts: SyncOptions };
}) {
  // The sync settings as of the last render, for the chart's own (mount-time) event callbacks.
  const syncRef = useRef(sync);
  // A chart's slot never changes; the mount-time callbacks read it from here.
  const slotRef = useRef(slot);
  useEffect(() => {
    syncRef.current = sync;
  }, [sync]);
  /** When another chart last moved this one, so applying its move isn't published back. */
  const remoteAt = useRef(0);
  const external = externalProp || remote !== undefined;
  const swaps = usePoolSwaps(remote ? zeroAddress : auction.pair, auction.settledAt, true);
  // The same reads as the Holders tab (shared queries): who holds what, and every transfer to rebuild their trades.
  const transfers = useTokenTransfers(auction.token, factory, BigInt(id), auction.startTime - 86_400, !external);
  const market = useLaunchMarket(remote ? zeroAddress : auction.token, remote ? zeroAddress : auction.pair);
  // The launch's own milestones, marked on the bars: graduation, the anti-sniper window closing, the creator's unlock.
  const vestDays = useCreatorVestingDays(external ? null : factory, external ? null : BigInt(id), 4);
  const { address: wallet } = useConnection();
  const crux = useCruxAccount();
  const { orders: standingOrders } = useStandingOrders();
  // Your trades in flight: on the chart from the moment Buy is pressed, until they fill (lib/pendingTrades).
  const pending = usePendingTrades(auction.token);
  const frame = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<ChartEngine | null>(null);
  // This token's chart as it was left in this browser (drawings, indicators, timeframe…), or the defaults.
  const layoutKey = slot === 0 ? auction.token : `${auction.token}#${slot}`;
  const [initialConfig] = useState(
    () => (typeof window === "undefined" ? null : loadLayout(layoutKey)) ?? { ...DEFAULT_CONFIG, interval: SLOT_INTERVALS[slot] ?? DEFAULT_CONFIG.interval },
  );
  const { state: layout, set, undo, redo, replace, canUndo, canRedo } = useHistory(initialConfig);
  const [simpleRange, setSimpleRange] = useState<number>(86_400);
  const [openedAt] = useState(() => Math.floor(Date.now() / 1000));
  const simpleStep = simpleInterval(simpleRange, auction.settledAt > 0 ? openedAt - auction.settledAt : null);
  const config = useMemo<ChartConfig>(
    () => (simple ? { ...DEFAULT_CONFIG, interval: simpleStep, type: "area", units: "price" } : layout),
    [simple, simpleStep, layout],
  );
  const [savedSettings, setSettingsState] = useState<ChartSettings>(() => (typeof window === "undefined" ? DEFAULT_SETTINGS : loadSettings()));
  const [scale, setScale] = useState<ScaleMode>("normal");
  const [view, setView] = useState<"chart" | "table">("chart");
  const settings = useMemo<ChartSettings>(
    () => (simple ? { ...savedSettings, grid: false, volume: false, countdown: false, clearingLine: false, watermark: false, scaleSide: "right", background: "default", lastPriceLine: true } : savedSettings),
    [simple, savedSettings],
  );
  const [marksOff, setMarksHidden] = useState(false);
  const marksHidden = marksOff || simple;
  const [full, setFull] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ctx, setCtx] = useState<ContextAt | null>(null);
  // The price scale's own menu (right-click on the axis), its upside-down mode, and whether the newest bar is in view.
  const [scaleMenu, setScaleMenu] = useState<{ x: number; y: number } | null>(null);
  const [inverted, setInverted] = useState(false);
  const [scrolledBack, setScrolledBack] = useState(false);
  // Which axis the pointer is over: drag (or scroll) the price axis to stretch prices, the time axis to zoom time.
  const [overAxis, setOverAxis] = useState<"price" | "time" | null>(null);
  // The hovered bar and "the view moved", outside React: the crosshair and panning change them on every frame, and
  // only the legend and the countdown follow them. (Each used to re-render this whole component.)
  const hover = useMemo(() => valueStore<number | null>(null), []);
  const viewMoved = useMemo(() => valueStore(0), []);
  // The badge under the pointer, with its trades listed (`seenAt`: when, for their ages).
  const [tip, setTip] = useState<{ x: number; y: number; flip: boolean; below: boolean; badge: Badge; seenAt: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Drawing: the palette, the active tool, its first point and where the cursor is (for the live preview).
  // The drawing toolbar starts open on wide screens, folded away on phones. Read after the page loads (the server's
  // first draw has it folded): reading the width up front made the server's chart and the browser's differ, and React
  // threw the whole chart away and drew it again on every coin page (2026-12-03 speed check).
  const wideScreen = useSyncExternalStore(subscribeWide, () => window.innerWidth >= 1024, () => false);
  const [paletteChoice, setPaletteOpen] = useState<boolean | null>(null);
  const paletteOpen = paletteChoice ?? wideScreen;
  // Box zoom (drag a box to zoom into it), the sticker to place, and a brush stroke being drawn.
  const [zoomMode, setZoomMode] = useState(false);
  const [zoomBox, setZoomBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [sticker, setSticker] = useState("🚀");
  const [stroke, setStroke] = useState<DrawPoint[] | null>(null);
  const [tool, setTool] = useState<DrawTool | null>(null);
  const [points, setPoints] = useState<DrawPoint[]>([]);
  const [cursor, setCursor] = useState<DrawPoint | null>(null);
  // Editing drawings: the selected one, the one being dragged (shown live, committed as one undo step on release),
  // whether they're hidden, the text note being typed and what the pointer is over.
  const [selected, setSelected] = useState<string | null>(null);
  const [dragged, setDragged] = useState<Drawing | null>(null);
  const [drawHidden, setDrawHidden] = useState(false);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const [hoverPart, setHover] = useState<DrawPart | null>(null);
  const drag = useRef<{ orig: Drawing; part: DrawPart; x: number; y: number; moved: boolean; last: Drawing | null } | null>(null);
  const area = useRef<HTMLDivElement>(null);
  // Where the last drawing point was clicked: a second click on the same spot doesn't finish a zero-size drawing.
  const lastClick = useRef<{ x: number; y: number } | null>(null);
  // Bumped when the visible range moves, so the locked time line follows the candles.
  const [, setRangeTick] = useState(0);
  const followsView = useRef(false);
  // Whether the price scale fits itself to the data (off once it was stretched by hand).
  const [autoOn, setAutoOn] = useState(true);

  // A setting changed elsewhere on the page (the trades list's "★ on chart" switch) shows here at once.
  useEffect(() => {
    const on = () => setSettingsState(loadSettings());
    window.addEventListener(SETTINGS_EVENT, on);
    return () => window.removeEventListener(SETTINGS_EVENT, on);
  }, []);
  const setSettings = (s: ChartSettings) => {
    setSettingsState(s);
    saveSettings(s);
  };
  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2_200);
  }, []);

  // ---------------------------------------------------------------- data

  const supply = Number(auction.totalSupply) / 1e18;
  const k = config.units === "mcap" ? supply : 1;
  const gradPrice = Number(formatUnits(auction.clearingPrice, PRICE_DECIMALS));
  // A trade reaches the candles the frame after it arrives (was at most four redraws a second, which held a trade back
  // up to 250 ms here and as much again on the feed's candles below).
  const redrawMs = 16;
  // The shared feed's candles (crux-solver feedhub.ts): made once on the server for every viewer and kept current by
  // its frames, so the page neither reads the chain nor buckets trades. A pool it doesn't serve (another DEX's), or
  // while it's down, falls back to bucketing the trades here.
  // "Auto" picks a timeframe once, when the chart opens (1s for a young token), and keeps it while the page is open.
  // A launch time not read yet (0) would look decades old and pick 1D: treat it as new instead.
  // Another chain's coin learns its age a moment after the chart opens (from its market's listing): until then "Auto"
  // shows 1-minute candles, then picks once from the real age. (Picking at once took every such coin for a new one and
  // opened a 5-hour-old coin on 1-second candles, of which only its last few hundred trades exist: a mostly empty chart.)
  const pickNow = () => openingInterval(auction.settledAt, Math.floor(Date.now() / 1000));
  const [autoPickState, setAutoPick] = useState<number | null>(() => (auction.settledAt > 0 ? pickNow() : external ? null : 1));
  if (autoPickState === null && auction.settledAt > 0) setAutoPick(pickNow());
  // A coin whose market isn't listed anywhere yet never learns its age: after a few seconds it's taken as new (1s).
  // One with a listed market but no date (CASHCAT, six months old, 2026-12-28) opens on 15m, not a 1s chart of its last minutes.
  const undated = useQuery({ queryKey: ["coin-pool-addr", remote?.network, remote?.token], queryFn: () => topPool(remote!.network, remote!.token), enabled: !!remote, staleTime: 60_000 }).data;
  useEffect(() => {
    if (autoPickState !== null) return;
    const t = setTimeout(() => setAutoPick((p) => p ?? (undated ? 900 : 1)), undated ? 2_500 : 5_000);
    return () => clearTimeout(t);
  }, [autoPickState, undated]);
  const autoPick = autoPickState ?? 60;
  // A trade never changes the timeframe. (On "Auto" every Buy or Sell used to switch the chart to 1-second candles
  // for a minute, then back: each switch re-subscribed the feed and refitted the axis, and the chart jumped twice.)
  const [, setPickedAt] = useState(0);
  const trading = false;
  const pickedInterval = config.interval === "auto" ? autoPick : config.interval;
  // Each feed frame is drawn straight from the socket (onFeedFrame below), before React renders it.
  const feedTick = useRef<(cs: FeedCandle[]) => void>(() => {});
  const onFeedFrame = useCallback((cs: FeedCandle[]) => feedTick.current(cs), []);
  const feed = useFeedCandles(external ? null : auction.pair, pickedInterval, onFeedFrame);
  // Another chain's coin: its candles and trades from its own pool there.
  // On "Auto", its candles wait for the coin's age (the timeframe): asked at the stand-in 1m first, 1,000 one-minute
  // candles loaded, then the real timeframe's, and the view stayed fitted to the first (2026-12-03: a 56-day coin's
  // daily candles squeezed into the middle of an empty chart).
  const rc = useRemoteChart(remote ?? null, pickedInterval, config.interval !== "auto" || autoPickState !== null);
  // Another chain's coin: who made it, for its DB / DS badges.
  const coinCreator = useCoinCreator(remote?.network ?? null, remote?.token ?? null);
  // Another chain's coin: the wallets the trader saved, for their ★ badges.
  const savedWallets = useSavedWallets();
  const savedIndex = savedWallets.index;
  const savedEvents = savedWallets.events;
  const kols = useKolTrades(remote?.network ?? null, remote?.token ?? null);
  // Another chain's coin: your average entry from its ticket (lib/chartEntry), while you hold it.
  const remoteEntry = useChartEntry(remote?.network ?? null, remote?.token ?? null);
  // The order being set up in its ticket (buy the dip, take profit, stop loss): where it would trade, as you slide it.
  const draftLines = useChartDrafts(remote?.network ?? null, remote?.token ?? null);
  const kolTrades = kols.trades;
  const loadOlder = useRef(() => {});
  useEffect(() => {
    loadOlder.current = rc.loadOlder;
  }, [rc.loadOlder]);
  const rcGraduatedAt = remote ? rc.graduatedAt : null;
  const swapData = useThrottled(remote ? rc.swapData : swaps.data, redrawMs);
  const tradesPending = remote ? rc.isPending : swaps.isPending;
  const tradesLoaded = remote ? rc.candles !== undefined : swaps.data !== undefined;
  const feedLive = feed.usable;
  const feedCandles = feedLive ? feed.candles : null;
  // The opening, the token's first trade (lib/openingTrade): a launch whose only activity is its opening still draws.
  const opening = useMemo(() => (external ? null : openingTrade(auction)), [external, auction]);
  // Oldest first (the scan is newest first), so the candles needn't sort; the opening comes first of all.
  const fills = useMemo(() => {
    const trades = feedLive ? [] : (swapData?.trades ?? []);
    const lead = opening && (trades.length === 0 || trades[trades.length - 1].time >= opening.time) ? 1 : 0;
    const out: Fill[] = new Array(trades.length + lead);
    if (lead) out[0] = { time: opening!.time, price: opening!.price, usdc: opening!.usdc };
    for (let i = 0; i < trades.length; i++) {
      const t = trades[trades.length - 1 - i];
      out[i + lead] = { time: t.time, price: chartPrice(t), usdc: t.usdc };
    }
    return out;
  }, [swapData, feedLive, opening]);
  const interval = pickedInterval;
  // Only periods that traded get a candle, side by side as trading terminals draw a thin token: quiet hours aren't
  // stretches of empty axis (or rows of flat bars). Each candle still opens at the previous one's close.
  // The newest MAX_CANDLES traded periods, counted, not a clock window: on a 1-second chart a token that last traded an
  // hour ago still shows its recent trades side by side, as Axiom and Padre draw it, not one lone candle.
  const fromFeed = useCallback(
    (feedCandles: FeedCandle[]): Candle[] => {
      const cut = Math.max(0, feedCandles.length - MAX_CANDLES);
      const kept: Candle[] = cut > 0 ? feedCandles.slice(cut) : [...feedCandles];
      // The very first candle opens at the auction's clearing price, as the chart's own bucketing does.
      const firstBucket = feed.firstTime !== null ? Math.floor(feed.firstTime / interval) * interval : null;
      if (kept.length && kept[0].time === firstBucket && gradPrice > 0) {
        const c = kept[0];
        kept[0] = { ...c, open: gradPrice, high: Math.max(c.high, gradPrice), low: Math.min(c.low, gradPrice) };
      }
      // The opening's own candle, its whole raise at the clearing price: the feed counts pool trades only.
      if (opening && cut === 0) {
        const at = Math.floor(opening.time / interval) * interval;
        const volume = Number(opening.usdc) / 1e6;
        if (kept.length && kept[0].time === at) kept[0] = { ...kept[0], volume: kept[0].volume + volume, trades: kept[0].trades + 1 };
        else if (kept.length === 0 || kept[0].time > at) {
          kept.unshift({ time: at, open: opening.price, high: opening.price, low: opening.price, close: opening.price, volume, trades: 1 });
        }
      }
      // Trades reach the page a moment before the candle frame that counts them (two feed messages), so a trade's mark
      // showed before its candle moved. A trade newer than the newest candle's last update moves that candle (or opens
      // the next) now; the feed's own candle replaces it a moment later with the same prices.
      return withLatestTrades(kept, swapData?.trades ?? [], interval);
    },
    [feed.firstTime, interval, gradPrice, opening, swapData],
  );
  const allCandles = useMemo(() => {
    if (remote) {
      const r = rc.candles ?? [];
      return r.length > MAX_CANDLES ? r.slice(-MAX_CANDLES) : r;
    }
    if (feedCandles) return fromFeed(feedCandles);
    // Every trade bucketed (only periods that traded become candles), then the newest MAX_CANDLES.
    const all = toCandles(fills, interval, gradPrice > 0 ? gradPrice : null);
    return all.length > MAX_CANDLES ? all.slice(-MAX_CANDLES) : all;
  }, [fills, feedCandles, fromFeed, interval, gradPrice, remote, rc.candles]);
  // Bar replay: the chart as it stood at `index`, played forward a candle at a time. Off: every candle, live.
  const [replay, setReplay] = useState<{ index: number | null; playing: boolean; speed: number } | null>(null);
  const replayIndex = replay?.index ?? null;
  const replaying = replay !== null;
  const candles = useMemo(
    () => (replayIndex !== null ? allCandles.slice(0, Math.min(allCandles.length, replayIndex + 1)) : allCandles),
    [allCandles, replayIndex],
  );
  useEffect(() => {
    if (!replay?.playing || replay.index === null) return;
    const t = setInterval(() => {
      setReplay((r) => {
        if (!r || r.index === null) return r;
        if (r.index >= allCandles.length - 1) return { ...r, playing: false };
        return { ...r, index: r.index + 1 };
      });
    }, 1_000 / replay.speed);
    return () => clearInterval(t);
  }, [replay?.playing, replay?.speed, replay?.index, allCandles.length]);
  // Never "NaN" on the axis, the legend or the crosshair label: a value that isn't a number shows as a dash.
  const fmt = useCallback((v: number) => (!Number.isFinite(v) ? "—" : config.units === "mcap" ? compactUsd.format(v) : fmtTokenPrice(v)), [config.units]);
  const minMove = config.units === "mcap" ? 0.01 : 1e-15;
  // What the on-chain studies read: USDC bought / sold per candle, and holders at each close (only when shown).
  const studyCtx = useMemo<StudyContext>(() => {
    if (config.studies.length === 0) return EMPTY_CONTEXT;
    const times = candles.map((c) => c.time);
    const shown = (id: StudyId) => config.studies.some((s) => s.id === id && !s.hidden);
    // Buy and sell flow: the feed's candles carry it; otherwise it walks every trade, so only for the studies that draw it.
    const flow = feedCandles
      ? { buyUsd: candles.map((c) => (c as Partial<FeedCandle>).bought ?? 0), sellUsd: candles.map((c) => (c as Partial<FeedCandle>).sold ?? 0) }
      : shown("netflow") || shown("buypressure")
        ? flowByCandle(
            times,
            interval,
            (swapData?.trades ?? []).map((t) => ({ time: t.time, side: t.side, usd: Number(t.usdc) / 1e6 })),
          )
        : { buyUsd: [], sellUsd: [] };
    const poolUsd =
      shown("liquidity") && market.reserves
        ? poolByCandle(
            times,
            interval,
            Number(market.reserves.usdc) / 1e6,
            (swapData?.trades ?? []).map((t) => ({ time: t.time, side: t.side, usd: Number(t.usdc) / 1e6 })),
          )
        : [];
    if ((!shown("holders") && !shown("top10")) || !transfers.data) return { ...flow, holders: [], poolUsd };
    const exclude = new Set(
      [auction.pair, factory, ...CRUX_SOLVERS, DESTINATION_SETTLER, SETTLER, ...PREVIOUS_SETTLERS.map((p) => p.address), market.batchPool ?? "", "0x000000000000000000000000000000000000dEaD", "0x0000000000000000000000000000000000000000"]
        .filter(Boolean)
        .map((a) => a.toLowerCase()),
    );
    const moves = transfers.data.items.filter((t) => t.kind === "transfer");
    return {
      ...flow,
      poolUsd,
      holders: shown("holders") ? holdersByCandle(times, interval, moves, exclude) : [],
      top10: shown("top10") ? top10ByCandle(times, interval, moves, exclude, auction.totalSupply) : [],
    };
  }, [config.studies, candles, interval, swapData, feedCandles, transfers.data, auction.pair, auction.totalSupply, factory, market.batchPool, market.reserves]);
  // Every study the trader added, with their settings; hidden ones keep their place in the legend but aren't drawn.
  const computedStudies = useMemo(
    () =>
      config.studies.map((inst) => {
        const study = studyById(inst.id);
        const p = paramsOf(inst);
        return { inst, study, title: study.title(p), lines: inst.hidden ? [] : computeInstance(inst, candles, studyCtx), levels: study.levels?.(p) ?? [], widths: inst.widths };
      }),
    [config.studies, candles, studyCtx],
  );
  const drawnStudies = useMemo(() => computedStudies.filter((c) => !c.inst.hidden), [computedStudies]);
  const [editing_study, setEditingStudy] = useState<StudyId | null>(null);
  const updateStudy = (id: StudyId, fn: (s: (typeof config.studies)[number]) => (typeof config.studies)[number] | null) =>
    set((c) => ({ ...c, studies: c.studies.flatMap((s) => (s.id === id ? (fn(s) ? [fn(s)!] : []) : [s])) }));
  const intervalLabel = INTERVALS.find((i) => i.seconds === interval)?.label ?? `${interval}s`;

  // ------------------------------------------------------- overlays

  const me = useMemo(() => [wallet, crux.account].filter((a): a is Address => Boolean(a)).map((a) => getAddress(a)), [wallet, crux.account]);
  // Who holds what (for the trade marks and your average entry) walks every trade and transfer: a busy launch's 100k
  // trades cost ~100 ms, so there it's refreshed every few seconds, not on every redraw. A launch with a few thousand
  // costs next to nothing: its marks follow each trade within a quarter second, with the candle.
  const heavy = (swapData?.trades.length ?? 0) + (transfers.data?.items.length ?? 0) > 5_000;
  // The badges' marks follow each trade the frame after it arrives (a launch with 5,000+ trades still every 3 s).
  const slowTrades = useThrottled(swapData, heavy ? 3_000 : 16);
  const slowTransfers = useThrottled(transfers.data, heavy ? 3_000 : 16);
  const holders = useMemo(() => {
    if (!slowTransfers || !slowTrades) return [];
    return buildHolders(slowTransfers.items, slowTrades.trades, {
      totalSupply: auction.totalSupply,
      clearingPrice: gradPrice,
      creator: auction.creator,
      factory,
      pair: auction.pair,
      solver: CRUX_SOLVERS,
      destinationSettler: DESTINATION_SETTLER,
      me: me[0],
      batchPool: market.batchPool,
    });
  }, [slowTransfers, slowTrades, auction, gradPrice, factory, me, market.batchPool]);
  /** Your average entry and balance across your wallet and your Crux account. */
  const mine = useMemo(() => {
    const rows = holders.filter((h) => me.includes(getAddress(h.address)));
    const bal = rows.reduce((s, h) => s + Number(h.balance) / 1e18, 0);
    const priced = rows.filter((h) => h.entry !== null);
    const pricedBal = priced.reduce((s, h) => s + Number(h.balance) / 1e18, 0);
    const entry = pricedBal > 0 ? priced.reduce((s, h) => s + (h.entry as number) * (Number(h.balance) / 1e18), 0) / pricedBal : null;
    return { balance: bal, entry };
  }, [holders, me]);
  const marks = useMemo(() => {
    // Another chain's coin: its creator's buys and sells (DB / DS) from the coin's trades list.
    if (remote) {
      const trades = (swapData?.trades ?? []).map((t) => ({ time: t.time, side: t.side, usd: Number(t.usdc) / 1e6, price: t.price, trader: t.to, tx: t.txHash }));
      const fromList = savedMarks(trades, chainOf(remote.network), savedIndex);
      // Solana: the wallet watcher's trades too (the coin's live trades don't always say who traded).
      const watched = remote.network === "solana" ? eventMarks(savedEvents, remote.token, savedIndex, new Set(fromList.map((m) => m.txHash))) : [];
      return [...devMarks(trades, coinCreator), ...fromList, ...watched, ...kolMarks(kolTrades)].sort((a, b) => a.time - b.time);
    }
    if (!transfers.data || candles.length === 0) return [];
    const system = new Set(["pool", "auction", "solver", "settler", "burn"]);
    const people = holders.filter((h) => !h.tags.some((t) => system.has(t)));
    const times = candles.map((c) => c.time);
    const venues = [auction.pair, ...(market.batchPool ? [market.batchPool] : [])];
    return markTrades(
      transfers.data.items,
      {
        sources: [...venues, ...CRUX_SOLVERS],
        sinks: [...venues, SETTLER, ...PREVIOUS_SETTLERS.map((p) => p.address)],
        me,
        dev: auction.creator,
        whales: people.filter((h) => h.tags.includes("whale")).map((h) => h.address),
        top: people.filter((h) => getAddress(h.address) !== getAddress(auction.creator)).slice(0, 10).map((h) => h.address),
        focus,
      },
      (time) => {
        const bt = barTime(times, time);
        return bt === null ? null : (candles.find((c) => c.time === bt)?.close ?? null);
      },
    );
  }, [transfers.data, candles, holders, me, auction.pair, auction.creator, market.batchPool, focus, remote, swapData, coinCreator, savedIndex, savedEvents, kolTrades]);
  // A wallet picked in the desk shows alone, every trade of it, whatever the overlay switches say.
  const replayEnd = replayIndex !== null && candles.length ? candles[candles.length - 1].time + interval : null;
  const shownMarks = useMemo(
    () =>
      focus
        ? marks.filter((m) => m.who === "focus" && (replayEnd === null || m.time < replayEnd))
        : marks.filter(
            (m) =>
              (replayEnd === null || m.time < replayEnd) &&
              m.usd >= settings.minUsd &&
              (m.who === "me" ? settings.marks.mine : m.who === "top" ? settings.marks.top : m.who === "saved" ? settings.marks.saved !== false : m.who === "kol" ? settings.marks.kol !== false : settings.marks.dev),
          ),
    [marks, settings.minUsd, settings.marks, focus, replayEnd],
  );
  /** Your trades' badges shown ahead of their marks (see the overlays effect). */
  const ownBadges = useRef<{ id: number; time: number; side: "buy" | "sell"; who: MarkWho; at: number; filled: boolean; until: number; usd: number | null; tokens: number | null }[]>([]);
  const markCounts = useMemo(
    () => ({ mine: marks.filter((m) => m.who === "me").length, dev: marks.filter((m) => m.who === "dev" || m.who === "whale").length, top: marks.filter((m) => m.who === "top").length, saved: marks.filter((m) => m.who === "saved").length, kol: marks.filter((m) => m.who === "kol").length }),
    [marks],
  );
  const last = candles.length ? candles[candles.length - 1] : null;
  // Your trades on their way, in the chart's own candles from the click (not an overlay next to them): each moves the
  // newest bar (or opens the next, once its time is up) to the price it should leave, with its volume and count, so the
  // real candle body grows at once. One whose own trade is already in the swaps (by its hash) isn't added again, so the
  // real trade replaces it without a double count or a blink; one that fails leaves the list, and the bar goes back.
  // `candles` and `last` stay the real ones (everything else reads them).
  const onChartTx = useMemo(() => new Set((swapData?.trades ?? []).map((t) => t.txHash.toLowerCase())), [swapData]);
  // When it graduated, for its mark on the bars. A curve launch (V9) graduates while it trades: at its first trade in
  // the pool, which arrives over the feed like any other, so the mark appears live. Earlier launches graduate at their
  // auction's settlement.
  const isCurveLaunch = factory.toLowerCase() === FACTORY_V9.toLowerCase();
  const graduatedAt = useMemo(() => (isCurveLaunch ? graduationTime(swapData?.trades ?? []) : auction.settledAt), [isCurveLaunch, swapData, auction.settledAt]);
  // What each marked trade really traded at: its own swap (lib/chartLive matchExecutions), for the badge's hover list.
  const executions = useMemo(() => {
    const shown = shownMarks.slice(-300);
    const swaps = (slowTrades?.trades ?? []).slice(0, 3_000).map((t) => ({ time: t.time, side: t.side, usdc: Number(t.usdc) / 1e6, tokens: Number(t.tokens) / 1e18, txHash: t.txHash }));
    const found = matchExecutions(shown, swaps);
    return new Map(shown.map((m, i) => [m, found[i]]));
  }, [shownMarks, slowTrades]);

  // -------------------------------------------------------------- engine

  // The site's theme switch (ThemeToggle) recolours the chart in place.
  useEffect(() => {
    if (!engine) return;
    const recolour = () => engine.setTheme(chartTheme());
    window.addEventListener("crux-theme", recolour);
    return () => window.removeEventListener("crux-theme", recolour);
  }, [engine]);

  useEffect(() => {
    let disposed = false;
    let created: ChartEngine | null = null;
    void (async () => {
      const lc = await import("lightweight-charts");
      if (disposed || !host.current) return;
      created = new ChartEngine(
        lc,
        host.current,
        chartTheme(),
        loadSettings(),
      );
      created.onCrosshair((p) => {
        const time = typeof p.time === "number" ? p.time : null;
        hover.set(time);
        // Only the trader's own pointer is shared; crosshairs placed from other charts carry no source event.
        const s = syncRef.current;
        if (s?.opts.crosshair && p.sourceEvent !== undefined) s.bus.publish({ kind: "crosshair", from: slotRef.current, time });
        else if (s?.opts.crosshair && time === null && p.point === undefined) s.bus.publish({ kind: "crosshair", from: slotRef.current, time: null });
      });
      created.onRange((bars) => {
        viewMoved.set(viewMoved.get() + 1);
        // Scrolled near the oldest candle: read the ones before it.
        if (bars && bars.from < 250) loadOlder.current();
        // Only what's pinned to a bar (the locked time line, a selected drawing's bar, a note being typed) needs this
        // component to follow the view; panning an empty chart re-rendered all of it on every frame.
        if (followsView.current) setRangeTick((n) => n + 1);
        const s = syncRef.current;
        if (!s?.opts.time || Date.now() - remoteAt.current < 250) return;
        const r = created?.visibleTimes();
        if (r) s.bus.publish({ kind: "range", from: slotRef.current, start: r.start, end: r.end });
      });
      setEngine(created);
    })();
    return () => {
      disposed = true;
      // A page the site hides to keep (and shows again on Back) runs this too: the next show builds a new chart, and
      // nothing uses this one meanwhile.
      const old = created;
      old?.remove();
      setEngine((e) => (e === old ? null : e));
    };
  }, [hover, viewMoved]);

  useEffect(() => {
    engine?.applySettings(settings);
  }, [engine, settings]);

  useEffect(() => {
    engine?.setType(config.type);
  }, [engine, config.type]);

  useEffect(() => {
    engine?.setScale(scale);
  }, [engine, scale]);

  const marksDev = settings.marks.dev;
  const marksMine = settings.marks.mine;
  // Whether anything pinned to a bar is on screen (see onRange above).
  useEffect(() => {
    followsView.current = config.lockedTime !== null || selected !== null || editing !== null;
  }, [config.lockedTime, selected, editing]);
  /**
   * Draws the candles and their trade badges, straight onto the chart: `real` candles with the live bar and
   * `pendingNow` (your trades on their way) in them. Called from three places: the pending-trade store, in the same
   * task as the click, so the candle moves on the next frame before React has rendered anything (it used to wait for
   * this component to re-render, 100–250 ms when the tape and the panel re-rendered with it); each feed frame, from
   * the socket; and after a render, when anything else it reads changed. Drawing the same thing twice costs nothing:
   * the engine sends only what differs.
   */
  const paintLive = useCallback(
    (pendingNow: readonly PendingTrade[], real: Candle[]) => {
      if (!engine) return;
      // Only real trades make candles (each opens at its own first trade; a period without one stays a gap), plus
      // your own trades on their way, until their confirmed trade replaces them.
      const drawn = replaying ? real : withPendingTrades(real, pendingNow, onChartTx, interval, feedHasTx);
      engine.setData(drawn, k, fmt, minMove);

      const newest = real.length ? real[real.length - 1] : null;
      const times = real.map((c) => c.time);
      // A sell's badge goes on the red candle its sale made (markBarTime).
      const downAt = new Set(real.filter((c) => c.close < c.open).map((c) => c.time));
      const isDown = (time: number) => downAt.has(time);
      // Each candle's marked trades (clustered into one buy badge and one sell badge below).
      const columns = new Map<number, BadgeFill[]>();
      const add = (time: number, fill: BadgeFill) => {
        const col = columns.get(time);
        if (col) col.push(fill);
        else columns.set(time, [fill]);
      };
      if (!marksHidden) {
        for (const m of shownMarks.slice(-300)) {
          // Badges for the creator (DB / DS) and you (B / S) only, or the wallet picked in the desk.
          if (m.who !== "dev" && m.who !== "me" && m.who !== "focus" && m.who !== "saved" && m.who !== "kol") continue;
          const time = markBarTime(times, m.time, m.side, isDown, interval);
          if (time === null) continue;
          const style = MARK_STYLE[m.who];
          // Its own swap's amount and price where that's known; otherwise its size at the candle's close, and no price.
          const exec = executions.get(m) ?? null;
          add(time, { who: m.who, side: m.side, label: m.side === "buy" ? style.buy : style.sell, usd: exec ? exec.usd : m.usd > 0 ? m.usd : null, tokens: m.tokens, price: exec ? exec.price : m.who === "kol" && m.tokens > 0 && m.usd > 0 ? m.usd / m.tokens : null, at: m.time * 1000, name: m.name });
        }
      }
      // Your own trade's badge (DB / DS for the creator, B / S with "My trades" on) the moment you press Buy or Sell,
      // on the candle it moves, and kept on the real one until its mark arrives from the chain (a second or two
      // later). Every trade you press counts at the click (DB×3 becomes DB×4 at once). Each kind's instant badges give
      // way, oldest first, to that kind's real marks newer than their click, one for one, so the count never drops or
      // doubles at the hand-over. A trade that fails, or never came back, takes its badge away at once; one that
      // filled keeps it until its mark lands (3 s at most).
      const nowMs = Date.now();
      const isDev = me.some((a) => a.toLowerCase() === auction.creator.toLowerCase());
      const ownWho: MarkWho | null = marksHidden || focus ? null : isDev && marksDev ? "dev" : marksMine ? "me" : null;
      for (const q of pendingNow) {
        if (!ownWho || ownBadges.current.some((o) => o.id === q.id)) continue;
        const nowS = Math.floor(q.at / 1000);
        const time = newest && nowS < newest.time + interval ? newest.time : Math.floor(nowS / interval) * interval;
        ownBadges.current = [...ownBadges.current, { id: q.id, time, side: q.side, who: ownWho, at: q.at, filled: false, until: nowMs + 20_000, usd: null, tokens: null }];
      }
      for (const o of ownBadges.current) {
        const q = pendingNow.find((x) => x.id === o.id);
        if (q) {
          if (q.tx !== undefined) o.filled = true; // its fill came back (with or without a swap)
          if (q.usdc !== undefined && Number.isFinite(q.usdc)) o.usd = q.usdc;
          if (q.tokens !== undefined && Number.isFinite(q.tokens)) o.tokens = q.tokens;
        } else if (!o.filled) {
          o.until = 0; // failed, or never came back: gone now
        } else o.until = Math.min(o.until, nowMs + 3_000);
      }
      const landed = new Set<number>();
      for (const who of ["dev", "me"] as MarkWho[]) {
        for (const side of ["buy", "sell"] as const) {
          const mine = ownBadges.current.filter((o) => o.who === who && o.side === side && o.until > nowMs).sort((a, b) => a.at - b.at);
          if (mine.length === 0) continue;
          // Real marks of this kind since the oldest instant one was pressed (block times are whole seconds).
          const real = shownMarks.filter((m) => m.who === who && m.side === side && m.time * 1000 >= mine[0].at - 2_000).length;
          for (const o of mine.slice(0, real)) landed.add(o.id);
        }
      }
      ownBadges.current = ownBadges.current.filter((o) => o.until > nowMs && !landed.has(o.id));
      for (const o of ownBadges.current) {
        const style = MARK_STYLE[o.who];
        // On its own bar while its trade is on the way (drawn in that candle); once filled, on the bar markBarTime
        // gives the newest trade, where its real mark will land, so the hand-over never moves it.
        const instant = pendingNow.some((x) => x.id === o.id);
        const time = instant ? o.time : (markBarTime(times, Math.max(o.time, newest?.time ?? o.time), o.side, isDown, interval) ?? o.time);
        const price = o.usd !== null && o.tokens !== null && o.tokens > 0 && o.usd > 0 ? o.usd / o.tokens : null;
        add(time, { who: o.who, side: o.side, label: o.side === "buy" ? style.buy : style.sell, usd: o.usd, tokens: o.tokens, price, at: o.at, pending: instant });
      }
      // One badge for a candle's buys, over its high, and one for its sells, under its low: the candle as drawn, with
      // your trades on their way in it.
      const barOf = new Map(drawn.map((c) => [c.time, c]));
      engine.setBadges(
        clusterBadges(columns).flatMap((c) => {
          const bar = barOf.get(c.time);
          const high = bar?.high ?? newest?.close;
          const low = bar?.low ?? newest?.close;
          if (high === undefined || low === undefined || !Number.isFinite(high) || !Number.isFinite(low)) return [];
          return [{ time: c.time, high: high * k, low: low * k, label: c.label, side: c.side, count: c.count, fills: c.fills }];
        }),
      );
    },
    [engine, replaying, interval, onChartTx, k, fmt, minMove, marksHidden, shownMarks, executions, me, auction.creator, focus, marksDev, marksMine],
  );
  // The newest of what the direct paths read, for a click or a feed frame that comes before the next render.
  const paintRef = useRef(paintLive);
  const pendingRef = useRef<readonly PendingTrade[]>(pending);
  const candlesRef = useRef(candles);
  const tradingRef = useRef(trading);
  const intervalRef = useRef(interval);
  useEffect(() => {
    intervalRef.current = interval;
    paintRef.current = paintLive;
    pendingRef.current = pending;
    candlesRef.current = candles;
    tradingRef.current = trading;
    feedTick.current = (cs) => {
      if (!feedLive || replaying) return;
      const real = fromFeed(cs);
      candlesRef.current = real;
      paintLive(pendingRef.current, real);
    };
    paintLive(pending, candles);
    // `config.type` and `settings`: a new style or palette makes a new, empty series (the effects above), filled here.
  }, [paintLive, pending, candles, trading, interval, feedLive, replaying, fromFeed, config.type, settings]);
  // The click's own path: the store calls this in the task that pressed Buy or Sell.
  const pressSeen = useRef(0);
  useEffect(() => {
    if (!engine) return;
    return watchPendingTrades(auction.token, (trades) => {
      pendingRef.current = trades;
      const newest = trades.length ? trades[trades.length - 1] : null;
      if (newest && newest.id > pressSeen.current) {
        pressSeen.current = newest.id;
        // Looking at older bars on your own timeframe: a trade doesn't take the view away (to 1s candles at the
        // newest bar). It's drawn where it belongs, and "Jump to live" brings you to it.
        if (!tradingRef.current && engine.scrolledBack()) setPickedAt(Date.now());
        // A price scale stretched by hand (a scroll over the axis does it) on which the newest candles no longer
        // read, or the price has left: fitted again, so the trade you just pressed can be seen.
        if (engine.cramped()) {
          engine.autoScale();
          setAutoOn(true);
        }
        requestAnimationFrame(() => timingMark(newest.id, "canvasDrawnPending"));
      }
      paintRef.current(trades, candlesRef.current);
    });
  }, [engine, auction.token]);

  // The wall clock's own path: when a period ends, the live bar moves on to the next one, drawn from a timer with no
  // render at all (this component used to re-render every second for it).
  useEffect(() => {
    if (!engine) return;
    let timer: ReturnType<typeof setTimeout>;
    let bucket = -1;
    const tick = () => {
      const now = Math.floor(Date.now() / 1000);
      const at = Math.floor(now / intervalRef.current) * intervalRef.current;
      if (at !== bucket) {
        bucket = at;
        paintRef.current(pendingRef.current, candlesRef.current);
      }
      timer = setTimeout(tick, 1_000 - (Date.now() % 1_000) + 4);
    };
    timer = setTimeout(tick, 1_000 - (Date.now() % 1_000) + 4);
    return () => clearTimeout(timer);
  }, [engine]);

  // Studies and lines: whenever the candles, units, style, settings or studies change.
  useEffect(() => {
    if (!engine) return;
    engine.setStudies(drawnStudies, candles, k, fmt, minMove);
    const lines: { price: number; color: string; title: string; style?: number }[] = [];
    if (settings.clearingLine && !marksHidden && gradPrice > 0) lines.push({ price: gradPrice * k, color: "#f3f3f080", title: "Auction clear" });
    for (const a of config.alerts) lines.push({ price: a * k, color: "#ffd166", title: "Alert", style: 1 });
    // Your average entry while you hold: just the line, named, its price on the axis (the profit is in the position
    // panel). Shown whether or not your swaps are marked on the candles.
    if (!marksHidden && mine.balance > 0 && mine.entry !== null) {
      lines.push({ price: mine.entry * k, color: "#4cc9f0", title: "Avg entry" });
    } else if (!marksHidden && remote && remoteEntry !== null) {
      lines.push({ price: remoteEntry * k, color: "#4cc9f0", title: "Avg entry" });
    }
    // Your standing orders on this token, where they'd fire (a trailing stop where it stands now).
    if (settings.showOrders && !marksHidden) {
      for (const o of standingOrders ?? []) {
        if (o.status !== "open" || o.token.toLowerCase() !== auction.token.toLowerCase()) continue;
        const at = o.kind === "trailing stop" ? Math.max(o.triggerUsd, (o.peak ?? 0) * (1 - (o.trailBps ?? 0) / 10_000)) : o.triggerUsd;
        const look =
          o.kind === "take profit"
            ? { color: "#5cc08c", title: "TP" }
            : o.kind === "stop loss"
              ? { color: "#e5484d", title: "SL" }
              : o.kind === "trailing stop"
                ? { color: "#ff9d6e", title: "Trail" }
                : { color: "#4cc9f0", title: "Dip buy" };
        lines.push({ price: at * k, color: look.color, title: look.title, style: 0 });
      }
    }
    for (const d of remote ? draftLines : []) {
      const look = d.kind === "dip" ? { color: "#4cc9f0", title: "Buy the dip" } : d.kind === "takeProfit" ? { color: "#5cc08c", title: "Take profit" } : { color: "#e5484d", title: "Stop loss" };
      lines.push({ price: d.price * k, color: look.color, title: look.title, style: 2 });
    }
    engine.setPriceLines(lines);

    const times = candles.map((c) => c.time);
    const milestones: { time: number; text: string; color: string; price?: number }[] = [];
    // Graduation pinned where it happened: on its candle, at the price (market cap) the coin left its curve at.
    const graduated = (at: number) => {
      const p = graduationPoint(candles, at);
      return p ? { time: p.time, text: `Graduated · ${fmt(p.price * k)}`, color: "#f3f3f0", price: p.price * k } : { time: at, text: "Graduated", color: "#f3f3f0" };
    };
    if (!external && !marksHidden && graduatedAt !== null && graduatedAt > 0) milestones.push(graduated(graduatedAt));
    // Another chain's coin that left its launch curve (a pump.fun coin's move to its market): where its chart joins.
    if (remote && !marksHidden && rcGraduatedAt) milestones.push(graduated(rcGraduatedAt));
    if (!external && !marksHidden && auction.settledAt > 0) {
      if (market.protectedUntil && market.protectedUntil > auction.settledAt) milestones.push({ time: market.protectedUntil, text: "Anti-sniper ends", color: "#5cc08c" });
      if (vestDays) milestones.push({ time: auction.settledAt + vestDays * 86_400, text: "Creator unlocked", color: "#ffd166" });
    }
    // Each on its bar as a line down the pane with its name at the top (badges.ts), clear of the badges on the candles.
    // Only within the candles: a milestone still to come has no bar to sit on yet.
    engine.setMarkers([]);
    engine.setEvents(
      milestones.flatMap((m) => {
        if (times.length === 0 || m.time < times[0] || m.time > times[times.length - 1] + interval) return [];
        const time = barTime(times, m.time);
        return time === null ? [] : [{ time, text: m.text, color: m.color, price: m.price }];
      }),
    );
  }, [engine, candles, k, fmt, minMove, config.type, drawnStudies, config.alerts, settings, marksHidden, gradPrice, mine, standingOrders, auction.token, auction.settledAt, graduatedAt, external, market.protectedUntil, vestDays, interval, remote, rcGraduatedAt, remoteEntry, draftLines]);

  // Your trades on their way are drawn in the candles themselves (drawnCandles above), so the separate overlay candle
  // stays off. This takes each one off the list once its real trade is on the chart: the moment a trade with its hash
  // is in the swaps, or, for a fill that came back without a swap (from the solver's stock), when the newest candle
  // moves (the oldest of those, as many as landed). One still on its way (no reply yet) is never taken away by a guess.
  const seenLast = useRef<{ time: number | null; close: number | null; trades: number | null } | null>(null);
  useEffect(() => {
    if (!engine) return;
    engine.setPending(null, k);
    if (pending.length === 0) {
      seenLast.current = null;
      return;
    }
    const now = { time: last?.time ?? null, close: last?.close ?? null, trades: last?.trades ?? null };
    const was = seenLast.current;
    seenLast.current = now;
    // A trade goes the moment its own swap is on the chart: its fill came back with that swap's tx hash. Guessing from
    // the newest candle moving (as it used to, for every trade) misfired with several in flight and kept a pending
    // trade drawn over the real ones for seconds (seen in a screen recording).
    const onChart = new Set((swapData?.trades ?? []).map((t) => t.txHash.toLowerCase()));
    const gone = pending.filter((p) => p.tx !== undefined && p.tx !== "none" && onChart.has(p.tx.toLowerCase()));
    // A fill that came back without a swap (from the solver's stock): the newest candle moving takes the oldest of
    // those away, as many as landed. One still on its way (no reply yet) is never taken away by a guess.
    if (was && last && (now.time !== was.time || now.close !== was.close || now.trades !== was.trades)) {
      const landed =
        now.time !== was.time ? Math.max(1, now.trades ?? 1) : now.trades !== null && was.trades !== null ? Math.max(1, now.trades - was.trades) : 1;
      gone.push(...pending.filter((p) => p.tx === "none" && !gone.includes(p)).slice(0, landed));
    }
    for (const g of gone) dropPendingTrade(g.id);
    // Timed (lib/tradeTiming) once the frame with the real candle is painted; the newest one still on its way was
    // drawn in this commit's candles (the frame after it was pressed).
    if (gone.length) requestAnimationFrame(() => gone.forEach((g) => timingMark(g.id, "realCandleDrawn")));
  }, [engine, pending, last, interval, k, swapData]);

  useChartAlerts({ external, slot, crux, auction, symbol, interval, gradPrice, config, set, candles, last, studyCtx, fmt, k, flash, replaying });

  // A synced layout: apply the other charts' crosshair, time range and timeframe.
  const kRef = useRef(k);
  useEffect(() => {
    kRef.current = k;
  }, [k]);
  const fromRemoteInterval = useRef(false);
  useEffect(() => {
    if (!sync || !engine) return;
    return sync.bus.subscribe((e) => {
      if (e.from === slot) return;
      if (e.kind === "crosshair" && sync.opts.crosshair) {
        if (e.time === null) return engine.showCrosshair(null, null);
        const cs = candlesRef.current;
        const bt = barTime(
          cs.map((c) => c.time),
          e.time,
        );
        const c = cs.find((x) => x.time === bt);
        engine.showCrosshair(bt, c ? c.close * kRef.current : null);
      } else if (e.kind === "range" && sync.opts.time) {
        remoteAt.current = Date.now();
        engine.showRange(e.start, e.end);
      } else if (e.kind === "interval" && sync.opts.interval) {
        fromRemoteInterval.current = true;
        set((c) => (c.interval === e.interval ? c : { ...c, interval: e.interval }));
      }
    });
  }, [sync, engine, slot, set]);
  useEffect(() => {
    if (fromRemoteInterval.current) {
      fromRemoteInterval.current = false;
      return;
    }
    if (syncRef.current?.opts.interval) syncRef.current.bus.publish({ kind: "interval", from: slot, interval: config.interval });
  }, [config.interval, slot]);

  // The symbol behind the candles, when wanted.
  useEffect(() => {
    engine?.setWatermark(settings.watermark ? symbol.replace(/^\$/, "") : null);
  }, [engine, settings.watermark, symbol]);

  // Compared tokens: each one's candles at this timeframe, fed by an invisible CompareFeed.
  const [compareData, setCompareData] = useState<Record<string, Candle[]>>({});
  const onCompareCandles = useCallback((pair: Address, c: Candle[]) => setCompareData((d) => (d[pair] === c ? d : { ...d, [pair]: c })), []);
  useEffect(() => {
    if (!engine) return;
    engine.setCompare(
      config.compare.map((c) => ({ key: c.pair, color: c.color, candles: compareData[c.pair] ?? [] })),
      k,
      fmt,
      minMove,
    );
  }, [engine, config.compare, compareData, k, fmt, minMove]);
  const setCompare = (next: typeof config.compare) => {
    // Comparing only reads right on a % scale: everything starts at 0% at the first visible bar.
    if (config.compare.length === 0 && next.length > 0) setScale("percent");
    if (next.length === 0 && scale === "percent") setScale("normal");
    set((c) => ({ ...c, compare: next }));
  };

  // The volume profile, when it's on: the visible range's volume by price, from the same flow as the on-chain studies.
  const profileInst = config.studies.find((s) => s.id === "vprofile" && !s.hidden);
  useEffect(() => {
    if (!engine) return;
    if (!profileInst) return engine.profile.set(null);
    const p = paramsOf(profileInst);
    const { up, down } = palette(settings);
    engine.profile.set({ candles, buyUsd: studyCtx.buyUsd, sellUsd: studyCtx.sellUsd, k, rows: p.rows, width: p.width, va: p.va, up, down });
  }, [engine, profileInst, candles, studyCtx, k, settings]);

  // Drawings: the frame they map through (times, interval, units), the saved ones and the one being placed.
  const draft = useMemo<Drawing | null>(() => {
    if (!tool) return null;
    if (tool === "brush") return stroke && stroke.length > 1 ? { id: "draft", tool, a: stroke[0], path: stroke } : null;
    if (tool === "emoji") return cursor ? { id: "draft", tool, a: cursor, text: sticker } : null;
    if (isPattern(tool)) {
      const path = cursor ? [...points, cursor] : points;
      return path.length > 0 ? { id: "draft", tool, a: path[0], path } : null;
    }
    const [p0, p1] = points;
    if (!p0) return cursor && TOOL_POINTS[tool] === 1 && tool !== "text" ? { id: "draft", tool, a: cursor } : null;
    if (!p1) {
      const b = cursor ?? p0;
      return { id: "draft", tool, a: p0, b, ...(tool === "long" || tool === "short" ? { c: defaultStop(p0, b) } : {}) };
    }
    return { id: "draft", tool, a: p0, b: p1, c: cursor ?? p1 };
  }, [tool, points, cursor, stroke, sticker]);
  const shownDrawings = useMemo(() => (dragged ? config.drawings.map((d) => (d.id === dragged.id ? dragged : d)) : config.drawings), [config.drawings, dragged]);
  useEffect(() => {
    if (!engine) return;
    engine.drawings.setFrame(candles, interval, k, fmt, palette(settings));
    engine.drawings.setDrawings(shownDrawings, draft, selected, drawHidden);
  }, [engine, candles, interval, k, fmt, settings, shownDrawings, draft, selected, drawHidden]);

  useChartLayoutSync({ slot, crux, auction, layoutKey, config: layout, replace });
  // The simple line fills its range edge to edge, again as new bars arrive (nothing here is dragged or zoomed by hand).
  useEffect(() => {
    engine?.setStill(simple);
  }, [engine, simple]);
  useEffect(() => {
    if (simple) engine?.fillSince(simpleRange === 0 ? 0 : Math.floor(Date.now() / 1000) - simpleRange);
  }, [engine, simple, simpleRange, interval, candles.length, settings]);
  // While a tool is active, clicks place points instead of panning the chart.
  useEffect(() => {
    const free = tool === null && !zoomMode;
    engine?.chart.applyOptions({ handleScroll: free, handleScale: free });
  }, [engine, tool, zoomMode]);

  // The price axis, as on a trading terminal: drag it (the library's own) or scroll over it to squeeze or stretch
  // prices; double-click it, or press auto, to fit them again. `autoOn` keeps the bottom bar's auto button in step.
  useEffect(() => {
    const el = area.current;
    if (!engine || !el || view !== "chart") return;
    const onWheel = (e: globalThis.WheelEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const axis = engine.axisWidth();
      const onAxis = settings.scaleSide === "left" ? x < axis : x > r.width - axis;
      if (!onAxis || e.deltaY === 0) return;
      e.preventDefault();
      e.stopPropagation();
      engine.zoomPrice(Math.pow(1.0015, e.deltaY), e.clientY - r.top);
      setAutoOn(false);
    };
    const sync = () => setTimeout(() => setAutoOn(engine.isAutoScale()), 0);
    el.addEventListener("wheel", onWheel, { passive: false, capture: true });
    el.addEventListener("pointerup", sync);
    el.addEventListener("dblclick", sync);
    el.addEventListener("touchend", sync);
    return () => {
      el.removeEventListener("wheel", onWheel, { capture: true });
      el.removeEventListener("pointerup", sync);
      el.removeEventListener("dblclick", sync);
      el.removeEventListener("touchend", sync);
    };
  }, [engine, view, settings.scaleSide]);

  useEffect(() => {
    engine?.setInverted(inverted);
  }, [engine, inverted]);
  // The "scroll to the newest bar" button shows only while the newest bar is out of view.
  useEffect(() => {
    if (!engine) return;
    const check = () => setScrolledBack(engine.scrolledBack());
    check();
    return engine.onViewChange(check);
  }, [engine]);

  // Fit the view when the timeframe changes or the first candles arrive.
  const fitKey = `${remote ? `${remote.network}:${remote.token}` : auction.pair}:${interval}:${candles.length > 0}`;
  useEffect(() => {
    engine?.fit();
  }, [engine, fitKey]);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // ------------------------------------------------------------- actions

  const reset = () => {
    engine?.reset();
    setScale("normal");
    setInverted(false);
    setAutoOn(true);
  };
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frame.current?.requestFullscreen();
  };
  const snapshot = async () => {
    if (!engine || !last) return;
    const change = candles.length > 1 ? (last.close / candles[0].open - 1) * 100 : null;
    const blob = await chartSnapshot(engine.screenshot(), {
      title: `${name ?? symbol} (${symbol}) · ${intervalLabel}`,
      value: `${config.units === "mcap" ? "MCap " : ""}${fmt(last.close * k)}`,
      change: change === null ? null : `${change >= 0 ? "+" : ""}${change.toFixed(2)}% shown`,
      up: (change ?? 0) >= 0,
      sub: `CRUX Pro · ${NETWORK_LONG} · ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
    });
    const how = await shareImage(blob, `${symbol.replace(/^\$/, "")}-${intervalLabel}.png`);
    flash(how === "copied" ? "Chart copied: paste it into X" : "Chart image downloaded");
  };
  /** Alerts at these prices (USDC per token); asks for notification permission the first time. */
  const alertAt = (prices: number[]) => {
    set((c) => ({ ...c, alerts: [...c.alerts, ...prices.filter((p) => p > 0 && !c.alerts.includes(p))] }));
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
    } catch {
      // ignore
    }
  };
  const addAlert = (value: string) => {
    const v = parseAmount(value);
    if (v === null) return "Enter a number, e.g. 140K or 0.00014.";
    alertAt([v / k]);
    return null;
  };
  const onRange = (seconds: number) => {
    if (!engine) return;
    if (trading) setPickedAt(Date.now()); // back to your timeframe first: a range on the 1s view showed nothing new
    const nowS = Math.floor(Date.now() / 1000);
    if (seconds === 0) engine.showAll();
    else engine.showRange(nowS - seconds, nowS);
  };
  const onContext = (e: MouseEvent<HTMLDivElement>) => {
    if (!engine || view !== "chart" || simple) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const axis = engine.axisWidth();
    if (settings.scaleSide === "left" ? x < axis : x > r.width - axis) {
      setCtx(null);
      setScaleMenu({ x: Math.max(4, Math.min(x - 224, r.width - 232)), y: Math.min(y, r.height - 250) });
      return;
    }
    setScaleMenu(null);
    const bar = engine.barAt(x);
    const time = bar === null || candles.length === 0 ? null : candles[Math.max(0, Math.min(candles.length - 1, bar))].time;
    setCtx({ x: Math.min(x, r.width - 248), y: Math.min(y, r.height - 280), price: engine.priceAt(y), time });
  };
  const pickTool = (t: DrawTool | null) => {
    setTool(t);
    setPoints([]);
    setCursor(null);
    if (t) setSelected(null);
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const r = area.current?.getBoundingClientRect();
    return r ? { x: e.clientX - r.left, y: e.clientY - r.top } : null;
  };
  const pointer = (e: { clientX: number; clientY: number }) => {
    const at = local(e);
    return engine && at ? engine.pointAt(at.x, at.y, settings.snap) : null;
  };
  const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const addDrawing = (d: Drawing) => {
    set((c) => ({ ...c, drawings: [...c.drawings, d] }));
    setSelected(d.id);
    if (d.tool === "text" || d.tool === "callout") setEditing({ id: d.id, value: d.text ?? "" });
  };
  const updateDrawing = (id: string, fn: (d: Drawing) => Drawing) => set((c) => ({ ...c, drawings: c.drawings.map((d) => (d.id === id ? fn(d) : d)) }));
  const removeDrawing = (id: string) => {
    set((c) => ({ ...c, drawings: c.drawings.filter((d) => d.id !== id) }));
    setSelected(null);
  };
  const onChartClick = (e: MouseEvent<HTMLDivElement>) => {
    if (replay && replay.index === null && engine && view === "chart") {
      // Picking where the replay starts.
      const at = local(e);
      const bar = at ? engine.barAt(at.x) : null;
      if (bar !== null && allCandles.length > 1) setReplay({ index: Math.max(0, Math.min(allCandles.length - 2, bar)), playing: false, speed: replay.speed });
      return;
    }
    if (!tool || view !== "chart") return;
    const p = pointer(e);
    if (!p) return;
    const at = local(e);
    const prev = lastClick.current;
    if (points.length > 0 && at && prev && Math.hypot(at.x - prev.x, at.y - prev.y) < 4) return;
    lastClick.current = at;
    const all = [...points, p];
    if (all.length < TOOL_POINTS[tool]) {
      setPoints(all);
      return;
    }
    const [a, b, c] = all;
    if (tool === "brush") return;
    if (isPattern(tool)) {
      addDrawing({ id: newId(), tool, a, path: all });
      pickTool(null);
      return;
    }
    addDrawing({
      id: newId(),
      tool,
      a,
      ...(b ? { b } : {}),
      ...(c ? { c } : tool === "long" || tool === "short" ? { c: defaultStop(a, b!) } : {}),
      ...(tool === "emoji" ? { text: sticker } : {}),
    });
    pickTool(null);
  };
  // Pressing on a drawing grabs it (a handle moves that point, the body moves it all) instead of panning the chart.
  const onPointerDownCapture = (e: PointerEvent<HTMLDivElement>) => {
    if (!engine || view !== "chart" || e.button !== 0) return;
    // The palette, the drawing bar, menus and the note editor handle their own clicks.
    if ((e.target as HTMLElement).closest("[role=toolbar],[role=menu],[role=dialog],input,button")) return;
    const start = local(e);
    if (start && (zoomMode || tool === "brush")) {
      // Box zoom and the brush both follow a drag; the chart doesn't pan meanwhile.
      e.stopPropagation();
      e.preventDefault();
      const path: DrawPoint[] = [];
      const first = engine.pointAt(start.x, start.y, false);
      if (first) path.push(first);
      const move = (ev: globalThis.PointerEvent) => {
        const cur = local(ev);
        if (!cur) return;
        if (zoomMode) {
          setZoomBox({ x1: start.x, y1: start.y, x2: cur.x, y2: cur.y });
          return;
        }
        const p = engine.pointAt(cur.x, cur.y, false);
        if (p) {
          path.push(p);
          setStroke([...path]);
        }
      };
      const up = (ev: globalThis.PointerEvent) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        const end = local(ev);
        if (zoomMode) {
          if (end && Math.abs(end.x - start.x) > 8 && Math.abs(end.y - start.y) > 8) engine.zoomTo(start.x, end.x, start.y, end.y);
          setZoomBox(null);
          setZoomMode(false);
          return;
        }
        // Thin the stroke to at most ~200 points so it stays light in the saved layout.
        const step = Math.max(1, Math.ceil(path.length / 200));
        const thin = path.filter((_, i) => i % step === 0 || i === path.length - 1);
        if (thin.length > 1) set((c) => ({ ...c, drawings: [...c.drawings, { id: newId(), tool: "brush", a: thin[0], path: thin }] }));
        setStroke(null);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      return;
    }
    if (tool) return;
    const at = start;
    const hit = at ? engine.drawings.drawingAt(at.x, at.y) : null;
    if (!hit || !at) {
      setSelected(null);
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    frame.current?.focus();
    setSelected(hit.id);
    const orig = config.drawings.find((d) => d.id === hit.id);
    // Locked drawings can be selected (to delete or recolour) but not moved.
    if (!orig || settings.drawLocked) return;
    drag.current = { orig, part: hit.part, x: at.x, y: at.y, moved: false, last: null };
    const move = (ev: globalThis.PointerEvent) => {
      const cur = local(ev);
      const d = drag.current;
      if (!cur || !d) return;
      const dx = cur.x - d.x;
      const dy = cur.y - d.y;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      d.moved = true;
      d.last = engine.drawings.moved(d.orig, d.part, dx, dy);
      setDragged(d.last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const d = drag.current;
      drag.current = null;
      const last = d?.moved ? d.last : null;
      if (last) updateDrawing(last.id, () => last);
      setDragged(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const onAreaMove = (e: MouseEvent<HTMLDivElement>) => {
    if (tool) {
      setCursor(pointer(e));
      return;
    }
    if (!engine || drag.current) return;
    const at = local(e);
    const box = area.current?.getBoundingClientRect();
    const axis = engine.axisWidth();
    const onPrice = at && box ? (settings.scaleSide === "left" ? at.x < axis : at.x > box.width - axis) : false;
    // The time axis is the strip under the candles (the library's own, about 28 px).
    const onTime = at && box ? !onPrice && at.y > box.height - 28 : false;
    const next = onPrice ? "price" : onTime ? "time" : null;
    if (next !== overAxis) setOverAxis(next);
    const part = at && !next ? (engine.drawings.drawingAt(at.x, at.y)?.part ?? null) : null;
    if (part !== hoverPart) setHover(part);
    // A badge under the pointer lists its trades.
    const paneLeft = settings.scaleSide === "left" ? axis : 0;
    const hit = at && box && !next ? engine.badgeAt(at.x - paneLeft, at.y) : null;
    if (!hit) {
      if (tip) setTip(null);
    } else if (!tip || tip.badge.time !== hit.badge.time || tip.badge.side !== hit.badge.side || tip.badge.count !== hit.badge.count) {
      const x = hit.x + paneLeft;
      setTip({ x, y: hit.y, flip: box ? x > box.width - 260 : false, below: hit.y < 150, badge: hit.badge, seenAt: Date.now() });
    }
  };
  const onDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    const at = local(e);
    const hit = engine && at ? engine.drawings.drawingAt(at.x, at.y) : null;
    const d = hit && config.drawings.find((x) => x.id === hit.id);
    if (d?.tool === "text" || d?.tool === "callout") setEditing({ id: d.id, value: d.text ?? "" });
  };
  const commitText = () => {
    if (!editing) return;
    const value = editing.value.trim();
    if (value) updateDrawing(editing.id, (d) => ({ ...d, text: value.slice(0, 120) }));
    else removeDrawing(editing.id);
    setEditing(null);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    if (e.key === "Escape" && (tool || selected || zoomMode)) {
      pickTool(null);
      setSelected(null);
      setZoomMode(false);
    } else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
      e.preventDefault();
      removeDrawing(selected);
    } else if (e.altKey && !mod && TOOL_KEYS[e.key.toLowerCase()]) {
      e.preventDefault();
      const t = TOOL_KEYS[e.key.toLowerCase()];
      setPaletteOpen(true);
      pickTool(tool === t ? null : t);
    } else if (e.altKey && e.key.toLowerCase() === "r") {
      e.preventDefault();
      reset();
    } else if (e.altKey && !mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      engine?.autoScale();
      setAutoOn(true);
    } else if (e.altKey && !mod && e.key.toLowerCase() === "i") {
      e.preventDefault();
      setInverted((v) => !v);
    } else if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
      e.preventDefault();
      redo();
    }
  };

  const lockedX = config.lockedTime !== null && engine ? engine.xOf(config.lockedTime) : null;

  // Time left in the current candle, on the price axis under the last price (it follows the axis on its own).
  const countdown =
    settings.countdown && !replay && last && engine ? (
      <AxisCountdown view={viewMoved} engine={engine} price={last.close * k} interval={interval} side={settings.scaleSide} />
    ) : null;

  // The selected drawing's bar, just above its first point (kept inside the chart).
  const sel = selected ? config.drawings.find((d) => d.id === selected) : undefined;
  const selAt = sel && engine ? engine.drawings.screenOf(sel.a) : null;
  const selectedBar =
    sel && selAt ? (
      <DrawingBar
        drawing={sel}
        x={Math.max(4, selAt.x - 40)}
        y={Math.max(4, selAt.y - 44)}
        onColor={(color) => updateDrawing(sel.id, (d) => ({ ...d, color }))}
        onAlert={
          sel.tool === "hline" || sel.tool === "ray"
            ? () => {
                alertAt([sel.a.price]);
                flash(`Alert set at ${fmt(sel.a.price * k)}`);
              }
            : (sel.tool === "long" || sel.tool === "short") && sel.b
              ? () => {
                  const stop = sel.c ?? defaultStop(sel.a, sel.b!);
                  alertAt([sel.b!.price, stop.price]);
                  flash(`Alerts at target ${fmt(sel.b!.price * k)} and stop ${fmt(stop.price * k)}`);
                }
              : null
        }
        onEditText={sel.tool === "text" || sel.tool === "callout" ? () => setEditing({ id: sel.id, value: sel.text ?? "" }) : null}
        onDuplicate={() => {
          const shift = engine?.drawings.moved(sel, "body", 24, 24) ?? sel;
          addDrawing({ ...shift, id: newId() });
        }}
        onDelete={() => removeDrawing(sel.id)}
      />
    ) : null;
  const editAt = editing && engine ? (() => {
    const d = config.drawings.find((x) => x.id === editing.id);
    return d ? engine.drawings.screenOf(d.tool === "callout" && d.b ? d.b : d.a) : null;
  })() : null;
  const textEditor = editing && editAt ? (
    <input
      autoFocus
      aria-label="Note text"
      value={editing.value}
      maxLength={120}
      placeholder="Type a note, Enter to save"
      onChange={(e) => setEditing({ ...editing, value: e.target.value })}
      onKeyDown={(e) => {
        if (e.key === "Enter") commitText();
        if (e.key === "Escape") {
          if (!config.drawings.find((d) => d.id === editing.id)?.text) removeDrawing(editing.id);
          setEditing(null);
        }
      }}
      onBlur={commitText}
      onPointerDownCapture={(e) => e.stopPropagation()}
      style={{ left: editAt.x - 4, top: editAt.y - 12 }}
      className="absolute z-30 w-56 rounded-md border border-signal/60 bg-panel-2 px-2 py-1 text-[12px] text-chrome outline-none placeholder:text-dim"
    />
  ) : null;
  const live = remote ? tradesLoaded && !rc.isError : swaps.data !== undefined && !swaps.isError;

  return (
    // A terminal frame, as on TradingView: one toolbar on top, the drawing rail on the left, the bottom bar under it all.
    <div ref={frame} tabIndex={-1} onKeyDown={onKey} className={`flex h-full min-h-[inherit] flex-col overflow-hidden bg-panel outline-none ${full ? "" : "rounded-2xl"}`}>
      {!simple && (
      <Toolbar
        config={config}
        set={set}
        liveInterval={trading ? pickedInterval : undefined}
        onPickInterval={() => setPickedAt(Date.now())}
        undo={undo}
        redo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        view={view}
        setView={setView}
        full={full}
        onFull={toggleFull}
        onSnapshot={() => void snapshot()}
        onSettings={() => setSettingsOpen(true)}
        onAddAlert={addAlert}
        formatInput={last ? fmt(last.close * k) : ""}
        live={live && !replay}
        feed={remote ? rc.feed : null}
        replaying={replay !== null}
        compareSlot={<CompareButton current={auction.pair} items={config.compare} onChange={setCompare} />}
        symbolSlot={<SymbolSwitch symbol={symbol} />}
        templatesSlot={<TemplatesButton config={config} set={set} />}
        overlaysSlot={<OverlaysButton settings={settings} onChange={setSettings} counts={markCounts} devOnly={!!remote} />}
        layoutSlot={layoutSlot}
        onReplay={() => setReplay((r) => (r ? null : { index: null, playing: false, speed: 1 }))}
      />
      )}

      <div className="relative flex min-h-0 flex-1">
      {view === "chart" && !simple && (
        // The drawing tools' own column: they never cover the candles.
        <div className={`relative z-20 shrink-0 border-r border-line bg-panel transition-[width] ${paletteOpen ? "w-11" : "w-3.5"}`}>
          <DrawingPalette
            open={paletteOpen}
            setOpen={setPaletteOpen}
            tool={tool}
            setTool={pickTool}
            count={config.drawings.length}
            onClear={() => set((c) => ({ ...c, drawings: [] }))}
            settings={settings}
            onSettings={setSettings}
            zoom={zoomMode}
            onZoom={() => {
              pickTool(null);
              setZoomMode((z) => !z);
            }}
            sticker={sticker}
            onSticker={setSticker}
            hidden={drawHidden}
            onHidden={() => setDrawHidden((h) => !h)}
          />
        </div>
      )}
      <div
        ref={area}
        // On phones the chart grows by a pane's height for each indicator pane, so panes never squeeze the candles.
        style={{ "--chart-min": `${300 + 110 * computedStudies.filter((c) => c.study.pane === "pane").length}px` } as CSSProperties}
        className={`relative min-w-0 flex-1 overflow-hidden ${simple ? "touch-pan-y" : "touch-none max-lg:min-h-[var(--chart-min)] lg:min-h-0"} ${
          tool || zoomMode
            ? "cursor-crosshair"
            : dragged
              ? "cursor-grabbing"
              : overAxis === "price"
                ? "cursor-ns-resize"
                : overAxis === "time"
                  ? "cursor-ew-resize"
                  : hoverPart === "body"
                    ? "cursor-move"
                    : hoverPart
                      ? "cursor-grab"
                      : ""
        }`}
        onContextMenu={onContext}
        onMouseDown={() => frame.current?.focus()}
        onPointerDownCapture={onPointerDownCapture}
        // A drawing being dragged keeps the chart from panning under it (mouse and touch).
        onMouseDownCapture={(e) => drag.current && e.stopPropagation()}
        onTouchStartCapture={(e) => drag.current && e.stopPropagation()}
        onClick={onChartClick}
        onDoubleClick={onDoubleClick}
        onMouseMove={onAreaMove}
        onMouseLeave={() => {
          setHover(null);
          setOverAxis(null);
          setTip(null);
        }}
      >
        <div
          ref={host}
          className={`absolute inset-0 ${view === "table" ? "invisible" : ""}`}
          aria-label={`${symbol} chart`}
          role="img"
          // The shared feed's state (live, reconnecting, …; "unavailable": this page reads the chain) and the newest close.
          data-feed={feed.status}
          data-close={candles.at(-1)?.close}
        />
        {view === "chart" && !simple && (
          <HoverLegend
            hover={hover}
            candles={candles}
            inset={false}
            title={`${name ?? symbol} · ${intervalLabel} · CRUX`}
            k={k}
            fmt={fmt}
            studies={computedStudies.map((c) => ({ id: c.inst.id, title: c.title, hidden: Boolean(c.inst.hidden), priced: c.study.priced, lines: c.lines }))}
            onSettings={setEditingStudy}
            onToggle={(id) => updateStudy(id, (s) => ({ ...s, hidden: !s.hidden }))}
            onRemove={(id) => updateStudy(id, () => null)}
            show={settings.status}
            compares={config.compare.map((c) => ({
              key: c.pair,
              label: c.symbol,
              color: c.color,
              onRemove: () => setCompare(config.compare.filter((x) => x.pair !== c.pair)),
            }))}
          />
        )}
        {view === "chart" && lockedX !== null && (
          <div className="pointer-events-none absolute bottom-7 top-0 z-[5] w-px border-l border-dashed border-[#4cc9f0]/70" style={{ left: lockedX }} aria-hidden="true" />
        )}
        {view === "chart" && !drawHidden && !tool && !dragged && selectedBar}
        {view === "chart" && editing && textEditor}
        {zoomBox && (
          <div
            className="pointer-events-none absolute z-20 border border-[#4cc9f0] bg-[#4cc9f0]/10"
            style={{ left: Math.min(zoomBox.x1, zoomBox.x2), top: Math.min(zoomBox.y1, zoomBox.y2), width: Math.abs(zoomBox.x2 - zoomBox.x1), height: Math.abs(zoomBox.y2 - zoomBox.y1) }}
            aria-hidden="true"
          />
        )}
        {focus && view === "chart" && (
          <button
            type="button"
            onClick={() => onFocus?.(null)}
            title="Show every marked trade again"
            className="absolute right-16 top-2 z-20 inline-flex items-center gap-1.5 rounded-lg border border-[#ff9d6e]/50 bg-panel-2/95 px-2 py-0.5 font-mono text-[11px] text-[#ff9d6e] hover:bg-[#ff9d6e]/15"
          >
            Trades of {focus.slice(0, 6)}…{focus.slice(-4)} · {shownMarks.length} <span aria-hidden="true">×</span>
          </button>
        )}
        {tool && (
          <p className="pointer-events-none absolute left-1/2 top-2 z-20 -translate-x-1/2 rounded-lg border border-line-2 bg-panel-2/95 px-2.5 py-1 text-[11.5px] text-muted">
            {TOOL_INFO[tool].label}:{" "}
            {tool === "brush"
              ? "drag to draw"
              : isPattern(tool)
                ? `click point ${points.length + 1} of ${TOOL_POINTS[tool]}${PATTERN_LABELS[tool]?.[points.length] ? ` (${PATTERN_LABELS[tool]![points.length]})` : ""}`
                : tool === "callout"
                  ? points.length === 0
                    ? "click what it points at"
                    : "click where the note goes"
                  : tool === "fibext" && points.length > 0
                    ? points.length === 1
                      ? "click the end of the move (B)"
                      : "click where the extension starts (C)"
                    : tool === "curve" && points.length > 0
                      ? points.length === 1
                        ? "click where it ends"
                        : "click where it bends toward"
                      : tool === "circle" && points.length === 0
                        ? "click the centre"
                  : tool === "pitchfork" && points.length > 0
                    ? points.length === 1
                      ? "click the first swing"
                      : "click the second swing"
                    : TOOL_POINTS[tool] === 1
              ? "click to place it"
              : points.length === 0
                ? tool === "long" || tool === "short"
                  ? "click the entry"
                  : "click the first point"
                : points.length === 1
                  ? tool === "long" || tool === "short"
                    ? "click the target (the stop starts at 2 : 1, drag it after)"
                    : tool === "channel"
                      ? "click the end of the base line"
                      : "click the second point"
                  : "click where the parallel line runs"}{" "}
            · {settings.snap ? "magnet on · " : ""}Esc to cancel
          </p>
        )}
        {view === "chart" && countdown}
        {view === "table" && <TableView candles={candles} k={k} fmt={fmt} />}
        {view === "chart" && !simple && engine && !autoOn && (
          // As on a trading terminal: once the price axis was stretched by hand, "A" fits it to the data again.
          <button
            type="button"
            onClick={() => {
              engine.autoScale();
              setAutoOn(true);
            }}
            title="Auto (fits data to screen)"
            aria-label="Fit the price scale to the data"
            style={{ width: 22, ...(settings.scaleSide === "left" ? { left: Math.max(4, engine.axisWidth() / 2 - 11) } : { right: Math.max(4, engine.axisWidth() / 2 - 11) }) }}
            className="absolute bottom-8 z-20 grid h-[22px] place-items-center rounded-lg border border-line-2 bg-panel-2/95 font-mono text-[11px] font-semibold text-signal shadow hover:border-signal/60"
          >
            A
          </button>
        )}
        {view === "chart" && !simple && engine && scrolledBack && (
          // Looking at older bars: new trades don't pull the view back; this does.
          <button
            type="button"
            onClick={() => engine.scrollToLatest()}
            title="Back to the newest bar"
            style={settings.scaleSide === "left" ? { right: 8 } : { right: engine.axisWidth() + 8 }}
            className="absolute bottom-8 z-20 inline-flex h-[22px] items-center gap-1 rounded-full border border-line-2 bg-panel-2/95 px-2.5 font-mono text-[10.5px] text-chrome shadow hover:border-chrome/50"
          >
            Jump to live <span aria-hidden="true">→</span>
          </button>
        )}
        {view === "chart" && tip && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-30 w-max max-w-[250px] rounded-lg border border-line-2 bg-panel-2/95 px-2 py-1.5 font-mono text-[10.5px] leading-relaxed text-muted shadow-lg"
            style={{ left: tip.flip ? undefined : tip.x + 12, right: tip.flip ? `calc(100% - ${tip.x - 12}px)` : undefined, top: tip.below ? tip.y + 12 : undefined, bottom: tip.below ? undefined : `calc(100% - ${tip.y - 12}px)` }}
          >
            <p className={tip.badge.side === "buy" ? "text-up" : "text-down"}>
              {tip.badge.count} {tip.badge.side === "buy" ? "buy" : "sell"}
              {tip.badge.count === 1 ? "" : "s"} in this candle
            </p>
            {tip.badge.fills.slice(0, 8).map((f, i) => {
              const usd = f.usd !== null && Number.isFinite(f.usd) ? f.usd : null;
              const age = Math.max(0, Math.round((tip.seenAt - f.at) / 1000));
              return (
                <p key={i} className="flex gap-2 whitespace-nowrap">
                  <span className="w-6 text-chrome">{f.label}</span>
                  {f.name && <span className="max-w-[120px] truncate text-[#ff4fd8]">{f.name}</span>}
                  <span>{usd !== null ? `$${usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "…"}</span>
                  {f.price !== null && Number.isFinite(f.price) && f.price > 0 && <span>@ {fmt(f.price * k)}</span>}
                  <span className="ml-auto pl-2 text-dim">{f.pending ? "sending" : age < 60 ? `${age}s ago` : age < 3_600 ? `${Math.floor(age / 60)}m ago` : age < 86_400 ? `${Math.floor(age / 3_600)}h ago` : `${Math.floor(age / 86_400)}d ago`}</span>
                </p>
              );
            })}
            {tip.badge.fills.length > 8 && <p className="text-dim">+{tip.badge.fills.length - 8} more</p>}
          </div>
        )}
        {scaleMenu && (
          <ScaleMenu
            at={scaleMenu}
            onClose={() => setScaleMenu(null)}
            auto={autoOn}
            onAuto={() => {
              engine?.autoScale();
              setAutoOn(true);
            }}
            onReset={() => {
              engine?.autoScale();
              setAutoOn(true);
              setScale("normal");
              setInverted(false);
            }}
            scale={scale}
            setScale={setScale}
            inverted={inverted}
            onInvert={() => setInverted((v) => !v)}
          />
        )}
        {ctx && (
          <ContextMenu
            at={ctx}
            fmt={fmt}
            onClose={() => setCtx(null)}
            onReset={reset}
            onCopyPrice={(p) => {
              void navigator.clipboard?.writeText(fmt(p)).then(() => flash(`Copied ${fmt(p)}`));
            }}
            onLockTime={(time) => set((c) => ({ ...c, lockedTime: time }))}
            lockedTime={config.lockedTime}
            onTable={() => setView("table")}
            studies={config.studies.length}
            onRemoveStudies={() => set((c) => ({ ...c, studies: [] }))}
            marksHidden={marksHidden}
            onToggleMarks={() => setMarksHidden((m) => !m)}
            onSettings={() => setSettingsOpen(true)}
            drawings={config.drawings.length}
            onRemoveDrawings={() => set((c) => ({ ...c, drawings: [] }))}
            onResetLayout={() => {
              replace(DEFAULT_CONFIG);
              flash("Chart layout reset for this token");
            }}
            orders={
              external
                ? undefined
                : { last: last ? last.close * k : null, onOrder: (kind, at) => requestOrderAt({ token: auction.token, kind, price: at / k }) }
            }
          />
        )}
        {toast && (
          <p role="status" className="absolute bottom-8 left-1/2 z-40 -translate-x-1/2 rounded-lg border border-line-2 bg-panel-2 px-3 py-1.5 text-[12px] text-chrome shadow-lg">
            {toast}
          </p>
        )}
        {tradesPending && <p role="status" className="pointer-events-none absolute inset-x-0 top-1/2 z-10 text-center text-[12px] text-dim">{remote ? "Loading the chart…" : `Reading trades from ${NETWORK_NAME}…`}</p>}
        {remote && rc.historyLoading && allCandles.length > 0 && <p role="status" className="pointer-events-none absolute left-1/2 top-16 z-10 -translate-x-1/2 rounded-full bg-raise px-3 py-1 text-[12px] text-chrome">{allCandles.length < 20 ? "Getting this coin’s history…" : "Loading older candles…"}</p>}
        {remote && rc.launchLoading && !rc.historyLoading && allCandles.length > 0 && <p role="status" className="pointer-events-none absolute left-1/2 top-16 z-10 -translate-x-1/2 rounded-full bg-raise px-3 py-1 text-[12px] text-chrome">Loading this coin’s first trades…</p>}
        {remote && rc.isError && !tradesLoaded && <p role="status" className="pointer-events-none absolute inset-x-0 top-1/2 z-10 text-center text-[12px] text-dim">The chart is busy. Trying again…</p>}
        {tradesLoaded && candles.length === 0 && (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 z-10 px-6 text-center text-[12px] text-dim">
            {remote ? (interval < 60 ? "No trades in the last few minutes. Pick 1m or longer to see more." : "No trades yet.") : external ? "No swaps in this pool in the last few days." : `No trades since graduation. The pool opened at ${fmtTokenPrice(gradPrice)}.`}
          </p>
        )}
      </div>
      </div>
      {replay && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-[#4cc9f0]/[0.06] px-2 py-1.5 text-[11.5px]" role="toolbar" aria-label="Bar replay">
          <span className="font-mono text-[10.5px] text-[#4cc9f0]">Replay</span>
          {replay.index === null ? (
            <span className="text-muted">Click a candle to start from it.</span>
          ) : (
            <>
              <button type="button" onClick={() => setReplay({ ...replay, index: null, playing: false })} className="rounded-md px-1.5 py-0.5 text-muted hover:text-chrome" title="Pick another start">
                ⏮
              </button>
              <button
                type="button"
                onClick={() => setReplay({ ...replay, playing: !replay.playing })}
                className="rounded-md border border-[#4cc9f0]/50 px-2 py-0.5 text-[#4cc9f0] hover:bg-[#4cc9f0]/10"
              >
                {replay.playing ? "❚❚ Pause" : "▶ Play"}
              </button>
              <button
                type="button"
                disabled={replay.index >= allCandles.length - 1}
                onClick={() => setReplay({ ...replay, playing: false, index: Math.min(allCandles.length - 1, replay.index! + 1) })}
                className="rounded-md px-1.5 py-0.5 text-muted hover:text-chrome disabled:opacity-40"
                title="Next candle"
              >
                ⏭
              </button>
              <span className="flex gap-0.5" role="radiogroup" aria-label="Replay speed">
                {[1, 3, 10].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    role="radio"
                    aria-checked={replay.speed === sp}
                    onClick={() => setReplay({ ...replay, speed: sp })}
                    className={`rounded-md px-1.5 py-0.5 font-mono ${replay.speed === sp ? "bg-tint/[0.08] text-chrome" : "text-dim hover:text-chrome"}`}
                  >
                    {sp}×
                  </button>
                ))}
              </span>
              <span className="font-mono text-dim">
                {replay.index + 1} / {allCandles.length}
                {candles.length > 0 && ` · ${new Date(candles[candles.length - 1].time * 1000).toISOString().slice(5, 16).replace("T", " ")} UTC`}
              </span>
            </>
          )}
          <button type="button" onClick={() => setReplay(null)} className="ml-auto rounded-md px-1.5 py-0.5 text-muted hover:text-chrome">
            Back to live ✕
          </button>
        </div>
      )}
      {simple ? (
        <div role="group" aria-label="Time range" className="flex shrink-0 gap-1 px-3 pb-3 pt-2">
          {SIMPLE_RANGES.map((r) => (
            <button
              key={r.label}
              type="button"
              aria-pressed={simpleRange === r.seconds}
              onClick={() => setSimpleRange(r.seconds)}
              className="h-10 flex-1 rounded-full text-[14px] font-medium text-muted transition-colors aria-pressed:bg-raise aria-pressed:text-chrome"
            >
              {r.label}
            </button>
          ))}
        </div>
      ) : (
      <BottomBar
        onRange={onRange}
        scale={scale}
        setScale={setScale}
        auto={autoOn}
        onAuto={() => {
          engine?.autoScale();
          setAutoOn(true);
        }}
        note={
          <>
            {remote
              ? "Prices from the coin's deepest market; under a minute, candles are made from its latest trades."
              : external
              ? "Every swap in this Uniswap pool, its fee included."
              : "Every trade on the locked liquidity since graduation (batch fills during an anti-sniper window, then Uniswap V2 swaps), the 0.3% pool fee included."}{" "}
            {config.units === "mcap" ? "Market cap = price × total supply." : ""} Right-click the chart for more; Alt+R resets the view.
            {swaps.data?.truncated && " Only the last three days are shown."}
          </>
        }
      />
      )}
      {config.compare.map((c) => (
        <CompareFeed key={c.pair} item={c} interval={interval} onCandles={onCompareCandles} />
      ))}
      {editing_study && config.studies.some((s) => s.id === editing_study) && (
        <StudySettings
          inst={config.studies.find((s) => s.id === editing_study)!}
          rules={config.rules}
          onChange={(next) => updateStudy(next.id, () => next)}
          onRules={(rules) => set((c) => ({ ...c, rules }))}
          onRemove={() => {
            updateStudy(editing_study, () => null);
            set((c) => ({ ...c, rules: c.rules.filter((r) => r.study !== editing_study) }));
            setEditingStudy(null);
          }}
          onClose={() => setEditingStudy(null)}
          unitHint={config.units === "mcap" ? "market cap (USD)" : "USD per token"}
          k={k}
        />
      )}
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} onChange={setSettings} />
    </div>
  );
}
