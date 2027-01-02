import { test } from "node:test";
import assert from "node:assert/strict";
import { afterLaunch, candlesAround, curveCandles, joinedUp, joinLaunch, launchCandles, missingMinutes, withEarlierTrades } from "./launchHistory.ts";
import type { CoinTrade } from "./coinMarket.ts";

const tr = (sec: number, tx: string, price = 0.001, usd = 10): CoinTrade => ({ id: tx, time: sec * 1000, side: "buy", usd, amount: usd / price, price, trader: "w", tx });

test("launch trades join behind the market's, newest first, each once", () => {
  const market = [tr(500, "m2"), tr(400, "m1")];
  const launch = [tr(100, "l1"), tr(200, "l2"), tr(400, "m1")];
  assert.deepEqual(joinLaunch(market, launch).map((t) => t.tx), ["m2", "m1", "l2", "l1"]);
  assert.deepEqual(joinLaunch(market, null).map((t) => t.tx), ["m2", "m1"]);
});

test("launch candles cover only the time before the market's first candle", () => {
  const launch = [tr(0, "a", 0.001), tr(30, "b", 0.002), tr(65, "c", 0.003), tr(130, "d", 0.004)];
  const c = launchCandles(launch, 120, 60);
  assert.deepEqual(c.map((x) => [x.time, x.open > 0, x.high, x.close]), [[0, true, 0.002, 0.002], [60, true, 0.003, 0.003]]);
  assert.deepEqual(launchCandles(null, 120, 60), []);
  // A trade with no dollar price (SOL's price unknown) is left out rather than drawn at zero.
  assert.equal(launchCandles([tr(0, "z", 0)], 120, 60).length, 0);
});

test("a curve trade read from balances (no transaction) isn't counted twice beside its launch record copy", () => {
  const fromBalances = (sec: number): CoinTrade => ({ ...tr(sec, ""), id: `slot${sec}` });
  const launch = [tr(100, "l1"), tr(200, "l2")];
  const joined = joinLaunch([fromBalances(300), fromBalances(201), fromBalances(150)], launch);
  assert.deepEqual(joined.map((t) => t.tx || t.id), ["slot300", "l2", "l1"]);
});

test("the minutes between graduation and the page opening come from the market's own list, each trade once (2027-01-01, $ASI)", () => {
  const live = (sec: number): CoinTrade => ({ ...tr(sec, ""), id: `slot${sec}` });
  const feed = [live(310), live(300)];
  // The list also has the feed's first trade (its block a second earlier than the feed heard of it): kept once.
  const listed = [tr(299, "same"), tr(250, "b"), tr(200, "a"), tr(190, "unpriced", 0)];
  assert.deepEqual(withEarlierTrades(feed, listed).map((t) => t.tx || t.id), ["slot310", "slot300", "b", "a"]);
  // The feed hasn't answered yet, or the list hasn't: what there is.
  assert.deepEqual(withEarlierTrades([], listed).map((t) => t.tx), ["same", "b", "a"]);
  assert.equal(withEarlierTrades(feed, undefined).length, 2);
  // The feed replays an earlier visit's trades: what traded between that visit and this one is still filled in.
  assert.deepEqual(withEarlierTrades([live(900), live(100)], [tr(899, "same"), tr(500, "between"), tr(101, "same too")]).map((t) => t.tx || t.id), ["slot900", "between", "slot100"]);
});

test("minutes the market traded in and the chart has no trade for are found wherever they are (live 2027-01-01, $TURTLE)", () => {
  const m = (time: number, volume = 10) => ({ time, open: 1, high: 1, low: 1, close: 1, volume, trades: 1 });
  const minutes = [m(0), m(60), m(120), m(180, 0), m(240), m(300), m(360)];
  // Trades at the launch's end (70), then nothing until 320: 120 and 240 are missing. 180 didn't trade; 360 has its trade.
  assert.deepEqual(missingMinutes(minutes, [70, 320, 365], 70).map((c) => c.time), [120, 240]);
  // A trade the feed heard 2 s into the next minute isn't drawn a second time.
  assert.deepEqual(missingMinutes(minutes, [70, 182, 242, 302, 365], 70).map((c) => c.time), []);
  // No trade loaded since the crash, or only the launch's: the market's minutes are all drawn (live 2027-01-02, $GLOB).
  assert.deepEqual(missingMinutes(minutes, [], 0).map((c) => c.time), [60, 120, 240, 300, 360]);
  assert.deepEqual(missingMinutes(minutes, [10, 70], 70).map((c) => c.time), [120, 240, 300, 360]);
  assert.deepEqual(candlesAround([], missingMinutes(minutes, [], -Infinity), 1).map((c) => c.time), [0, 60, 120, 240, 300, 360]);
});

test("a graduated coin's launch trades never move its market's newest candle (live 2027-01-02, $GLOB's 4h)", () => {
  const list = [{ time: 900 }, { time: 130 }, { time: 120 }, { time: 60 }];
  const launch = { complete: true, trades: [tr(60, "a"), tr(120, "b")] };
  assert.deepEqual(afterLaunch(list, launch).map((t) => t.time), [900, 130]);
  // Still on its curve: its launch trades are its newest ones.
  assert.equal(afterLaunch(list, { ...launch, complete: false }).length, 4);
  assert.equal(afterLaunch(list, undefined).length, 4);
});

test("candles from different sources join up: each opens at the last one's close", () => {
  const c = (time: number, open: number, high: number, low: number, close: number) => ({ time, open, high, low, close, volume: 1, trades: 1 });
  const out = joinedUp([c(60, 1, 3, 1, 2), c(120, 5, 6, 4, 5.5), c(121, 5.5, 5.5, 5, 5)]);
  assert.deepEqual(out.map((x) => [x.open, x.high, x.low, x.close]), [[1, 3, 1, 2], [2, 6, 2, 5.5], [5.5, 5.5, 5, 5]]);
  assert.deepEqual(joinedUp([]), []);
});

test("curve candles: the launch curve's minutes draw before the market's first candle, merged at longer timeframes (2026-12-10)", () => {
  const list: [number, number, number, number, number, number][] = [
    [600, 3, 4, 2, 3.5, 10],
    [60, 1, 2, 0.5, 1.5, 5],
    [120, 1.5, 3, 1.4, 2.8, 7],
    [660, 3.5, 3.6, 3.4, 3.5, 1], // at/after the market's first candle: left out
  ];
  assert.deepEqual(curveCandles(list, 660, 1).map((c) => c.time), [60, 120, 600]);
  const fives = curveCandles(list, 660, 300);
  assert.deepEqual(fives.map((c) => [c.time, c.open, c.high, c.low, c.close, c.volume]), [[0, 1, 3, 0.5, 2.8, 12], [600, 3, 4, 2, 3.5, 10]]);
  assert.deepEqual(curveCandles(undefined, 660, 60), []);
});

test("candles on both sides of filled-in minutes: no wick back to the price before them (live 2027-01-01, $TURTLE)", () => {
  const f = (time: number, price: number) => ({ time, price, usdc: BigInt(1_000_000) });
  const m = (time: number, open: number, close: number) => ({ time, open, high: Math.max(open, close), low: Math.min(open, close), close, volume: 10, trades: 1 });
  const out = joinedUp(candlesAround([f(10, 20), f(40, 21), f(305, 5), f(340, 6)], [m(120, 15, 9), m(180, 9, 5)], 30));
  assert.deepEqual(out.map((c) => [c.time, c.open, c.high, c.low, c.close]), [[0, 20, 20, 20, 20], [30, 20, 21, 20, 21], [120, 21, 21, 9, 9], [180, 9, 9, 5, 5], [300, 5, 5, 5, 5], [330, 5, 6, 5, 6]]);
  assert.deepEqual(candlesAround([f(10, 20), f(40, 21)], [], 30).length, 2);
  assert.deepEqual(candlesAround([], [], 30), []);
});
