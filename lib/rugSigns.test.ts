import assert from "node:assert/strict";
import test from "node:test";
import { creatorSoldOut, rugSigns, spanWords } from "./rugSigns.ts";
import type { CoinTrade } from "./coinMarket.ts";

const DEV = "2sDhJp9dMeVFeAzhzihao4UdKHmM4ZreG1HhTrCZeEW9";
const t = (time: number, side: "buy" | "sell", amount: number, trader: string): CoinTrade => ({ id: `${time}${side}${trader}`, time, side, usd: 1, amount, price: 1, trader, tx: `${time}${trader}` });

test("rug signs: $CALIMERO (2026-12-06), the creator dumped in 20 s, bots, graduated in 108 s", () => {
  const launch = 1_000_000;
  const trades = [
    t(launch, "buy", 290_991_871, DEV),
    t(launch + 1_000, "buy", 5_000_000, "someone"),
    ...Array.from({ length: 11 }, (_, i) => t(launch + 2_000 + i * 1_800, "sell", 290_991_871 / 11, DEV)),
  ];
  const sold = creatorSoldOut(trades, DEV);
  assert.deepEqual(sold, { afterMs: 20_000 });
  assert.deepEqual(rugSigns({ creatorSold: sold, organicPct: 0.14, volume1h: 640_000, createdAt: launch, graduatedAt: launch + 108_000 }), [
    "The creator sold everything 20 seconds after launch",
    "99% of its trading is bots, not real buyers",
    "It graduated 108 seconds after launch: too fast for real buyers",
  ]);
});

test("rug signs: a creator still holding, real trading and a slow graduation say nothing", () => {
  const trades = [t(0, "buy", 100, DEV), t(5_000, "sell", 50, DEV), t(6_000, "buy", 10, "x")];
  assert.equal(creatorSoldOut(trades, DEV), null);
  assert.equal(creatorSoldOut(trades, null), null);
  assert.equal(creatorSoldOut([t(0, "sell", 10, DEV)], DEV), null, "a sell without its buy in view can't tell");
  assert.deepEqual(rugSigns({ creatorSold: null, organicPct: 45, volume1h: 50_000, createdAt: 0, graduatedAt: 3 * 3_600_000 }), []);
  // Too little trading to judge bots.
  assert.deepEqual(rugSigns({ organicPct: 1, volume1h: 300 }), []);
});

test("rug signs: spans read plainly", () => {
  assert.equal(spanWords(1_000), "1 second");
  assert.equal(spanWords(108_000), "108 seconds");
  assert.equal(spanWords(4 * 60_000), "4 minutes");
  assert.equal(spanWords(3 * 3_600_000), "3 hours");
  assert.deepEqual(rugSigns({ creatorSold: { afterMs: 3 * 86_400_000 } }), ["The creator has sold all their coins"]);
});
