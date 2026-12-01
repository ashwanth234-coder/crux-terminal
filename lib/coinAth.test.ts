import assert from "node:assert/strict";
import test from "node:test";
import { coinAth } from "./coinAth.ts";

test("coinAth: the highest 1-minute close across a coin's two busiest markets", async () => {
  const f = (async (url: string) => {
    const body = url.includes("/tokens/")
      ? { data: [{ attributes: { address: "P1" } }, { attributes: { address: "P2" } }, { attributes: { address: "P3" } }] }
      : url.includes("/pools/P1/")
        ? { data: { attributes: { ohlcv_list: [[1, 1, 9, 1, 2, 5], [2, 2, 3, 2, 3, 5]] } } }
        : { data: { attributes: { ohlcv_list: [[1, 1, 1, 1, 2.5, 5]] } } };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  assert.equal(await coinAth("solana", "MINT", f), 3, "closes, not the 9 wick");
  assert.equal(await coinAth("bnb", "0xabc", (async () => new Response("", { status: 429 })) as typeof fetch), null);
});
