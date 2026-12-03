import assert from "node:assert/strict";
import test from "node:test";
import { closedStats, closedTotals, closedTrades, entryPrice, pnlOf, pnlText, todayResult, type Position } from "./pnl.ts";

const pos = (usd6: number, units: string): Position => ({ chain: "solana", coin: "M", boughtUsd6: String(usd6), boughtUnits: units, soldUsd6: "0", soldUnits: "0", updatedAt: 0 });

test("entry price per whole coin", () => {
  // $1 for 64.17 coins of 6 decimals.
  assert.ok(Math.abs(entryPrice(pos(1_000_000, "64170000"), 6)! - 0.015584) < 1e-6);
  assert.equal(entryPrice(pos(0, "1"), 6), undefined);
});

test("profit / loss on the holding", () => {
  const p = pnlOf(64.17, 0.01781, 0.015584);
  assert.ok(Math.abs(p.pct - 14.28) < 0.05);
  assert.equal(pnlText(p), "+$0.14 (+14.3%)");
  assert.equal(pnlText(pnlOf(10, 0.9, 1)), "−$1.00 (−10.0%)");
});

test("closed trades: coins sold out, newest first, with what came back (live 2026-11-29: BEA, $1 in, $0.0000014 out)", () => {
  const bea: Position = { chain: "bsc", coin: "0x7139B46F2174361eEcDC72fdaFb223EB983B4556", boughtUsd6: "1000000", boughtUnits: "3267053759826033500000", soldUsd6: "1", soldUnits: "3267053759826033500000", updatedAt: 2_000 };
  const open: Position = { chain: "solana", coin: "HELD", boughtUsd6: "5000000", boughtUnits: "1000", soldUsd6: "0", soldUnits: "0", updatedAt: 3_000 };
  const won: Position = { chain: "solana", coin: "WON", boughtUsd6: "1000000", boughtUnits: "1000", soldUsd6: "1300000", soldUnits: "995", updatedAt: 1_000 };
  const c = closedTrades([won, open, bea]);
  assert.deepEqual(c.map((x) => x.coin), [bea.coin, "WON"]);
  assert.equal(c[0].paidUsd, 1);
  assert.equal(pnlText(c[0].pnl), "−$1.00 (−100.0%)");
  assert.equal(pnlText(c[1].pnl), "+$0.30 (+30.0%)");
});

test("every closed trade the server kept is listed, with older lingering records, newest first (founder 2026-12-01)", () => {
  const orange = { chain: "solana" as const, coin: "ORNG", boughtUsd6: "1000000", soldUsd6: "1103400", openedAt: 10, closedAt: 50 };
  const froggie = { chain: "bsc" as const, coin: "0xF", boughtUsd6: "1000000", soldUsd6: "810000", closedAt: 40 };
  const old: Position = { chain: "base", coin: "0xB", boughtUsd6: "1000000", boughtUnits: "100", soldUsd6: "900000", soldUnits: "99", updatedAt: 45 };
  const many = Array.from({ length: 40 }, (_, i) => ({ ...froggie, coin: "0x" + i, closedAt: i }));
  const c = closedTrades([old], [froggie, orange, ...many]);
  assert.equal(c.length, 43, "no cap: all of them");
  assert.deepEqual(c.slice(0, 3).map((x) => x.coin), ["ORNG", "0xB", "0xF"]);
  assert.equal(c[0].openedAt, 10);
  assert.equal(pnlText(c[0].pnl), "+$0.10 (+10.3%)");
  const t = closedTotals(c.slice(0, 3));
  assert.deepEqual([t.count, t.won], [3, 1]);
  assert.equal(pnlText(t.pnl), "−$0.19 (−6.2%)");
});

test("todayResult: only trades closed since midnight, losses counted like wins", () => {
  const now = new Date(2026, 11, 3, 15, 0).getTime();
  const at = (h: number, d = 3) => new Date(2026, 11, d, h).getTime();
  const c = closedTrades([], [
    { chain: "solana", coin: "A", boughtUsd6: "5000000", soldUsd6: "9200000", closedAt: at(10) },
    { chain: "base", coin: "B", boughtUsd6: "10000000", soldUsd6: "4000000", closedAt: at(12) },
    { chain: "solana", coin: "C", boughtUsd6: "1000000", soldUsd6: "9000000", closedAt: at(22, 2) },
  ]);
  const t = todayResult(c, now)!;
  assert.equal(t.count, 2);
  assert.equal(+t.usd.toFixed(2), -1.8);
  assert.equal(todayResult(c.slice(2), now), null);
});

test("closedStats: the timeframe picks the trades; win rate and best trade from them", () => {
  const now = Date.UTC(2026, 11, 3, 12);
  const c = closedTrades([], [
    { chain: "solana", coin: "A", boughtUsd6: "5000000", soldUsd6: "9000000", closedAt: now - 3_600_000 },
    { chain: "base", coin: "B", boughtUsd6: "10000000", soldUsd6: "4000000", closedAt: now - 2 * 86_400_000 },
    { chain: "solana", coin: "C", boughtUsd6: "1000000", soldUsd6: "9000000", closedAt: now - 30 * 86_400_000 },
  ]);
  const day = closedStats(c, "24h", now);
  assert.deepEqual([day.trades.length, day.winRate, day.best?.coin], [1, 1, "A"]);
  const week = closedStats(c, "7d", now);
  assert.deepEqual([week.trades.length, week.winRate, +week.totals.pnl.usd.toFixed(2)], [2, 0.5, -2]);
  assert.equal(closedStats(c, "all", now).best?.coin, "C");
  assert.equal(closedStats([], "all", now).winRate, null);
});
