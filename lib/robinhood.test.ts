import assert from "node:assert/strict";
import test from "node:test";
import { parseCommand } from "./commandIntent.ts";
import { pageCoin } from "./askAi.ts";
import { readMessage } from "./commandChat.ts";
import { poolIdOk } from "./solanaCoins.ts";

const steps = (t: string) => {
  const r = parseCommand(t);
  if (!r.ok) throw new Error(`not understood: ${t}: ${r.error}`);
  return r.steps;
};

test("Desk words: 'on robinhood', 'on robinhood chain' and 'on rh' name Robinhood Chain, never the coin", () => {
  assert.deepEqual(steps("buy $5 of VRAX on robinhood"), [{ kind: "buy", coin: "VRAX", usd: 5, chain: "robinhood" }]);
  assert.deepEqual(steps("buy $5 of VRAX on robinhood chain"), [{ kind: "buy", coin: "VRAX", usd: 5, chain: "robinhood" }]);
  assert.deepEqual(steps("buy $5 of vrax on rh"), [{ kind: "buy", coin: "VRAX", usd: 5, chain: "robinhood" }]);
  // HOOD is a coin (Robinhood's stock token), not the chain.
  assert.deepEqual(steps("buy $5 of HOOD"), [{ kind: "buy", coin: "HOOD", usd: 5, chain: undefined }]);
  assert.deepEqual(steps("buy $2.50 of pepe on bnb"), [{ kind: "buy", coin: "PEPE", usd: 2.5, chain: "bnb" }]);
});

test("Desk chat: a lookup and trending on Robinhood Chain", () => {
  const look = readMessage("VRAX on rh");
  assert.equal(look.kind, "lookup");
  assert.equal((look as { chain?: string }).chain, "robinhood");
  const trend = readMessage("what's trending on robinhood");
  assert.equal(trend.kind, "trending");
  assert.equal((trend as { chain?: string }).chain, "robinhood");
});

test("the coin open on a /rh/ page is a Robinhood Chain coin", () => {
  assert.deepEqual(pageCoin("/rh/0x94641b97010608C3827fB058074889f19868FF33"), { chain: "robinhood", coin: "0x94641b97010608C3827fB058074889f19868FF33" });
  assert.deepEqual(pageCoin("/base/0x94641b97010608C3827fB058074889f19868FF33")?.chain, "base");
});

test("the chart follows Robinhood Chain's Uniswap V4 pools (32-byte ids) as well as its pair addresses", () => {
  assert.equal(poolIdOk("robinhood", "0x338fce553e60c8b0acccde1956bc378586ef6f2935339ebae5804d429d461e44"), true);
  assert.equal(poolIdOk("robinhood", "0x75ae79fd767a7cc410ab4eed13f8d3498e878d6a"), true);
  assert.equal(poolIdOk("bsc", "0x338fce553e60c8b0acccde1956bc378586ef6f2935339ebae5804d429d461e44"), false);
});

test("after a Desk buy, 'Open' goes to the coin's own page on its chain (a Crux launch to its launch page)", async () => {
  const { coinHref } = await import("./coinHref.ts");
  assert.equal(coinHref({ chain: "solana", address: "Ezt" }), "/sol/Ezt");
  assert.equal(coinHref({ chain: "base", address: "0xa" }), "/base/0xa");
  assert.equal(coinHref({ chain: "bnb", address: "0xb" }), "/bnb/0xb");
  assert.equal(coinHref({ chain: "robinhood", address: "0xc" }), "/rh/0xc");
  assert.equal(coinHref({ chain: "base", address: "0xd", crux: true }), "/terminal/0xd");
});
