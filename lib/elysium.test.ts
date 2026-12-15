import assert from "node:assert/strict";
import test from "node:test";
import { parseCommand } from "./commandIntent.ts";
import { pageCoin } from "./askAi.ts";
import { coinHref } from "./coinHref.ts";
import { poolIdOk } from "./solanaCoins.ts";
import { otherMoney } from "./otherMoney.ts";
import { evmSafety } from "./tokenSafety.ts";
import { venueName } from "./coinMarket.ts";

const steps = (t: string) => {
  const r = parseCommand(t);
  if (!r.ok) throw new Error(`not understood: ${t}: ${r.error}`);
  return r.steps;
};

test("Desk words: 'on elysium' and 'on ely' name Elysium, never the coin", () => {
  assert.deepEqual(steps("buy $5 of PAI on elysium"), [{ kind: "buy", coin: "PAI", usd: 5, chain: "elysium" }]);
  assert.deepEqual(steps("buy $10 of pai on ely"), [{ kind: "buy", coin: "PAI", usd: 10, chain: "elysium" }]);
  assert.deepEqual(steps("buy $5 of HYPE"), [{ kind: "buy", coin: "HYPE", usd: 5, chain: undefined }]);
});

test("an Elysium coin opens at /ely/, and the Desk knows the coin on an /ely/ page", () => {
  assert.equal(coinHref({ chain: "elysium", address: "0xEe35F0F48f11d045013ea2bdBD58bcFb43320b63" }), "/ely/0xEe35F0F48f11d045013ea2bdBD58bcFb43320b63");
  assert.deepEqual(pageCoin("/ely/0xEe35F0F48f11d045013ea2bdBD58bcFb43320b63"), { chain: "elysium", coin: "0xEe35F0F48f11d045013ea2bdBD58bcFb43320b63" });
});

test("Elysium's V4 markets (32-byte pool ids) can be charted", () => {
  assert.equal(poolIdOk("elysium", "0x57bbbafdf6162426e8503f327fc0db19c79b56bbcc45b279916df48742ae1763"), true);
  assert.equal(poolIdOk("bsc", "0x57bbbafdf6162426e8503f327fc0db19c79b56bbcc45b279916df48742ae1763"), false);
});

test("HYPE a trader sent shows beside the balance, less Crux's own gas top-up", () => {
  const hype = (n: number) => BigInt(Math.round(n * 1e6)) * BigInt(1e12);
  assert.deepEqual(otherMoney({ hype: hype(0.5) }, { hype: 60 }), [{ chain: "elysium", symbol: "HYPE", amount: 0.496, usd: 0.496 * 60 }]);
  // Just Crux's gas drip: nothing to say.
  assert.deepEqual(otherMoney({ hype: hype(0.002) }, { hype: 60 }), []);
});

test("no scanner covers Elysium: every coin there is unknown, and nothing is asked of GoPlus", async () => {
  const before = globalThis.fetch;
  globalThis.fetch = (() => {
    throw new Error("asked the network");
  }) as typeof fetch;
  try {
    assert.deepEqual(await evmSafety("elysium", ["0xAbC0000000000000000000000000000000000001"]), { "0xabc0000000000000000000000000000000000001": null });
  } finally {
    globalThis.fetch = before;
  }
});

test("Elysium's launchpad shows by name, not as its pool contract", () => {
  assert.equal(venueName("0x5c54A7293D96B11a29A0256eE8dfdBC3059637Da"), "Eleos");
  assert.equal(venueName("montra"), "Montra");
});
