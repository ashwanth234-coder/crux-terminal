import { test } from "node:test";
import assert from "node:assert/strict";
import { chainOfCoin, coinsByAddress } from "./bnbCoins.ts";
import { deepestPair } from "./solanaCoins.ts";
import { quietPairsOf } from "./quietMarket.ts";

const POOL = `0xad0a${"0".repeat(60)}`;
const SMALL = `0xd840${"0".repeat(60)}`;
const pool = (coin: string, address: string, reserve: string, chain = "elysium") => ({
  attributes: { address, base_token_price_usd: "0.0000025", fdv_usd: "2585.9", market_cap_usd: null, reserve_in_usd: reserve, pool_created_at: "2026-11-27T21:51:51Z", volume_usd: { h24: "0.0" }, price_change_percentage: { h24: "0" } },
  relationships: { base_token: { data: { id: `${chain}_${coin}` } }, quote_token: { data: { id: `${chain}_0x0000000000000000000000000000000000000000` } }, dex: { data: { id: "montra" } } },
});
const answer = (coin: string, chain = "elysium") => ({ data: [pool(coin, SMALL, "4.07", chain), pool(coin, POOL, "2838.5", chain)], included: [{ id: `${chain}_${coin}`, attributes: { address: coin, name: "Verso", symbol: "VERSO" } }] });

/** DexScreener knows nothing; GeckoTerminal answers `gecko` (null: refuses); `code`: the nodes (by url) with a contract. */
async function world(gecko: unknown, run: () => Promise<void>, code: (url: string) => boolean = () => false) {
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string | URL | Request) => {
    const url = String(u);
    if (url.includes("dexscreener.com/latest")) return Response.json({ pairs: [] });
    if (url.includes("dexscreener.com")) return Response.json([]);
    if (url.includes("geckoterminal.com")) return gecko === null ? new Response("", { status: 429 }) : Response.json(gecko);
    return Response.json({ result: code(url) ? "0x6080" : "0x" });
  }) as typeof fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = real;
  }
}

test("live 2027-01-01: a quiet coin DexScreener dropped opens on its own chain (VERSO on Elysium opened as Base)", async () => {
  const coin = "0xc8d3090fb9b24bc697c0d1361b5c95073de9edda";
  await world(answer(coin), async () => {
    const found = await coinsByAddress(coin);
    assert.deepEqual(found.map((f) => [f.chain, f.coin.symbol, f.coin.liquidity]), [["elysium", "VERSO", 2838.5]]);
    assert.equal(await chainOfCoin(coin), "elysium");
    assert.equal(await chainOfCoin(coin, "base"), "elysium");
    assert.equal((await deepestPair("elysium", coin))?.pairAddress, POOL);
    assert.equal(await deepestPair("bsc", coin), null);
  });
});

test("only this exact coin, on a chain Crux trades", () => {
  const coin = "0x1111111111111111111111111111111111111111";
  assert.equal(quietPairsOf(answer(coin), "0x2222222222222222222222222222222222222222").length, 0);
  assert.equal(quietPairsOf(answer(coin, "pulsechain"), coin).length, 0);
});

test("a market that couldn't be read is never 'no market'", async () => {
  await world(null, async () => {
    await assert.rejects(deepestPair("elysium", "0x3333333333333333333333333333333333333333"));
  });
});

test("no market anywhere: the chain its contract is on, the page's own chain first; nothing there is null", async () => {
  const none = { data: [] };
  await world(none, async () => assert.equal(await chainOfCoin("0x4444444444444444444444444444444444444444"), "elysium"), (u) => u.includes("elysium"));
  await world(none, async () => assert.equal(await chainOfCoin("0x5555555555555555555555555555555555555555", "bnb"), "bnb"), () => true);
  await world(none, async () => assert.equal(await chainOfCoin("0x6666666666666666666666666666666666666666"), null));
});
