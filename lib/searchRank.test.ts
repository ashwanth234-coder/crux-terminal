import { test } from "node:test";
import assert from "node:assert/strict";
import { bySearchRank, searchWorthy } from "./searchRank.ts";

// Jupiter's answer for "jellykit", 2026-12-03 (the real coin first, then a few of its ~20 copies).
const real = { name: "real", liquidity: 40_552, volume24h: 7_753_763 };
const copies = [
  { name: "copy-a", liquidity: 477, volume24h: 441_754 },
  { name: "copy-b", liquidity: 23_118, volume24h: 1_744 },
  { name: "copy-c", liquidity: 2_129, volume24h: 19_956 },
];

test("a name search lists the real coin (a real pool and real trading), not copies with a dust pool or no trading", () => {
  const listed = [...copies, real].filter(searchWorthy);
  assert.deepEqual(listed.map((c) => c.name), ["real"]);
});

test("a name search: verified or a deep pool is listed on its own", () => {
  assert.equal(searchWorthy({ verified: true, liquidity: 0 }), true);
  assert.equal(searchWorthy({ liquidity: 60_000, volume24h: 0 }), true);
  // A dust pool is never listed, however much it trades (wash-traded copies).
  assert.equal(searchWorthy({ liquidity: 4_000, volume24h: 5_000_000 }), false);
});

test("a name search: verified first, then the most traded, then the deepest pool", () => {
  const list = [
    { name: "deep-quiet", liquidity: 900_000, volume24h: 10_000 },
    { name: "hot", liquidity: 40_000, volume24h: 7_000_000 },
    { name: "verified", liquidity: 100_000, volume24h: 0, verified: true },
  ].sort(bySearchRank);
  assert.deepEqual(list.map((c) => c.name), ["verified", "hot", "deep-quiet"]);
});

test("a name search: a small pool trading hard is listed (the $PQC a trader held, 2026-12-03); a small quiet one isn't", () => {
  assert.equal(searchWorthy({ liquidity: 8_381, volume24h: 1_375_629 }), true);
  assert.equal(searchWorthy({ liquidity: 4_949, volume24h: 94_418 }), false);
  assert.equal(searchWorthy({ liquidity: 9_045, volume24h: 53_314 }), false);
});
