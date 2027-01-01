import { test } from "node:test";
import assert from "node:assert/strict";
import { MOST_SAVED, parseSaved, savedFacts, savedHref, toggled, type SavedCoin } from "./savedCoins.ts";

const ely: SavedCoin = { chain: "elysium", address: "0xAbCdEf0000000000000000000000000000000001", symbol: "VERSO" };
const sol: SavedCoin = { chain: "solana", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", symbol: "BONK" };

test("the star saves a coin first in the list, and takes it out again whatever the address's case", () => {
  const one = toggled([sol], ely);
  assert.deepEqual(one.map((c) => c.symbol), ["VERSO", "BONK"]);
  assert.deepEqual(toggled(one, { ...ely, address: ely.address.toLowerCase() }), [sol]);
  assert.equal(toggled(Array.from({ length: MOST_SAVED }, (_, i) => ({ ...ely, address: `0x${String(i).padStart(40, "0")}` })), sol).length, MOST_SAVED);
});

test("a saved coin opens on its own chain", () => {
  assert.equal(savedHref(ely), `/ely/${ely.address}`);
  assert.equal(savedHref({ ...ely, chain: "bsc" }), `/bnb/${ely.address}`);
});

test("damaged storage is an empty list, never a broken page", () => {
  assert.deepEqual(parseSaved(null), []);
  assert.deepEqual(parseSaved("{oops"), []);
  assert.deepEqual(parseSaved('{"a":1}'), []);
  assert.deepEqual(parseSaved(JSON.stringify([ely, null, { chain: "doge", address: ely.address, symbol: "X" }, { ...ely, address: "../evil" }])), [ely]);
});

test("facts come from each coin's deepest market; a chain that can't be read leaves the others", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string) =>
    String(u).includes("/solana/")
      ? new Response("", { status: 500 })
      : Response.json([
          { baseToken: { address: ely.address }, marketCap: 10, priceChange: { h1: 1 }, liquidity: { usd: 5 } },
          { baseToken: { address: ely.address }, marketCap: 20, priceChange: { h1: 2 }, liquidity: { usd: 50 } },
        ])) as typeof fetch;
  try {
    const f = await savedFacts([ely, sol]);
    assert.deepEqual(Object.keys(f), [`elysium:${ely.address.toLowerCase()}`]);
    assert.equal(Object.values(f)[0].mcap, 20);
  } finally {
    globalThis.fetch = real;
  }
});
