import { test } from "node:test";
import assert from "node:assert/strict";
import { firstMarketAt, tradingSince } from "./coinAge.ts";

const H = 3_600_000;

test("a market created empty that traded hours later: age counts from its first traded hour", () => {
  // $POLO: market created 06:27, first trade in the 10:00 hour.
  assert.equal(tradingSince({ marketCreatedAt: 6.45 * H, firstAt: 10 * 3_600 }), 10 * H);
});

test("a market that traded from its creation keeps the creation time (its first hour is the same hour)", () => {
  assert.equal(tradingSince({ marketCreatedAt: 6.45 * H, firstAt: 6 * 3_600 }), 6.45 * H);
});

test("a pump.fun coin starts at its first curve trade, before its market existed", () => {
  assert.equal(tradingSince({ marketCreatedAt: 100 * H, firstAt: 100 * 3_600, launchFirst: 99.9 * H }), 99.9 * H);
});

test("history not read back to its start yet says nothing about it", () => {
  assert.equal(tradingSince({ marketCreatedAt: 1 * H, firstAt: undefined }), 1 * H);
  assert.equal(tradingSince({}), undefined);
});

test("age counts from the coin's first market, not today's busiest one; empty pools don't date it", () => {
  // $PONS on Robinhood Chain, as listed 2027-01-01.
  const main = { pairAddress: "0xmain", dexId: "aero", pairCreatedAt: Date.parse("2026-10-22T00:00:00Z"), liquidity: { usd: 267_900 } };
  const first = { pairAddress: "0xfirst", dexId: "uniswap", pairCreatedAt: Date.parse("2026-07-13T20:42:00Z"), liquidity: { usd: 1_223_912 } };
  const empty = { pairAddress: "0xempty", dexId: "uniswap", pairCreatedAt: Date.parse("2026-01-01T00:00:00Z"), liquidity: { usd: 3 } };
  assert.equal(firstMarketAt([main, empty, first], "0xmain"), first.pairCreatedAt);
  assert.equal(firstMarketAt([main, empty], "0xmain"), main.pairCreatedAt);
  assert.equal(firstMarketAt([{ ...main, liquidity: undefined }], "0xmain"), main.pairCreatedAt, "its own market always counts");
  assert.equal(firstMarketAt([main, { ...empty, dexId: "pumpfun" }], "0xmain"), empty.pairCreatedAt, "a launch curve is where it began");
  assert.equal(firstMarketAt([{ pairAddress: "0xmain" }], "0xmain"), undefined);
});

test("an earlier market wins over this one's own start, and a launch curve over both", () => {
  assert.equal(tradingSince({ marketCreatedAt: 100 * H, firstAt: 105 * 3_600, earlierAt: 20 * H }), 20 * H);
  assert.equal(tradingSince({ marketCreatedAt: 100 * H, earlierAt: 20 * H, launchFirst: 19 * H }), 19 * H);
  // The same market: a start hours after its creation still counts.
  assert.equal(tradingSince({ marketCreatedAt: 6.45 * H, firstAt: 10 * 3_600, earlierAt: 6.45 * H }), 10 * H);
});
