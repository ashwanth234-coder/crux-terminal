import { test } from "node:test";
import assert from "node:assert/strict";
import { snipersOf, stripOf, top10Of } from "./safetyStrip.ts";
import type { CoinTrade } from "./coinMarket.ts";

const t = (time: number, trader: string, amount: number, side: "buy" | "sell" = "buy"): CoinTrade => ({ id: `${time}${trader}`, time, side, usd: 1, amount, price: 1, trader, tx: `${time}${trader}` });

test("top 10 leaves pools out and counts the 10 biggest wallets", () => {
  const holders = [{ owner: "pool", pct: 30, kind: "pool" as const }, ...Array.from({ length: 12 }, (_, i) => ({ owner: `w${i}`, pct: 2, kind: "wallet" as const }))];
  assert.equal(top10Of(holders), 20);
});

test("snipers: wallets other than the creator buying in the first 15 seconds, and the share they still hold", () => {
  // a bought 15 and sold 5 later; b bought 20 and sold it all; c came after the window.
  const trades = [t(1_000, "DEV", 50), t(2_000, "a", 10), t(9_000, "b", 20), t(9_500, "a", 5), t(30_000, "c", 100), t(5_000, "d", 7, "sell"), t(40_000, "a", 5, "sell"), t(41_000, "b", 20, "sell")];
  const s = snipersOf(trades, 1_000, 1_000, "dev")!;
  assert.equal(s.wallets, 2);
  assert.ok(Math.abs(s.pct - 1) < 1e-9);
});

test("snipers: bots buying and selling over and over in the first seconds aren't counted as owning the supply (live 2026-12-03: '100%')", () => {
  const flips = Array.from({ length: 40 }, (_, i) => [t(1_000 + i * 100, `bot${i % 4}`, 100), t(1_050 + i * 100, `bot${i % 4}`, 100, "sell")]).flat();
  const s = snipersOf(flips, 1_000, 1_000)!;
  assert.equal(s.wallets, 4);
  assert.equal(s.pct, 0);
});

test("snipers: what they hold comes from the holder list when there is one", () => {
  const trades = [t(1_000, "A", 900), t(2_000, "B", 900)];
  const holders = [{ owner: "pool", pct: 60, kind: "pool" as const }, { owner: "a", pct: 2.5, kind: "wallet" as const }, { owner: "z", pct: 9, kind: "wallet" as const }];
  const s = snipersOf(trades, 1_000, 1_000, null, holders)!;
  assert.equal(s.wallets, 2);
  assert.equal(s.pct, 2.5);
});

test("snipers stay unknown when Crux's trades don't reach the start", () => {
  assert.equal(snipersOf([t(10 * 60_000, "a", 1)], 0, 1_000), null);
  assert.equal(snipersOf([], 0, 1_000), null);
  assert.equal(snipersOf([t(0, "a", 1)], 0, 0), null);
});

test("the strip: dev from its holder row, else the market's figure; no holders means unknown, not zero", () => {
  const s = stripOf({ holders: [{ owner: "X", pct: 4, kind: "creator" }], devPct: 9, trades: [], supply: 1, creator: "x" });
  assert.equal(s.dev, 4);
  assert.deepEqual(s.bundle, { wallets: 0, pct: 0 });
  const u = stripOf({ holders: null, devPct: 9, trades: [], supply: 1 });
  assert.equal(u.dev, 9);
  assert.equal(u.top10, undefined);
  assert.equal(u.bundle, undefined);
});
