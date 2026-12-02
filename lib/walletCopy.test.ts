import assert from "node:assert/strict";
import test from "node:test";
import { readMessage } from "./commandChat.ts";
import { copySlotEnd, COPY_BUY_WAIT_MS, hasSold, walletChanges, type CopySlot, type Holdings } from "./walletCopy.ts";

const W = "3yZVBTqN5Tz1d5r7XTGgXAkbqkV9WkMqP3s7q8EZxhxM";

test("copy requests, in a trader's words", () => {
  assert.deepEqual(readMessage(`when ${W} buys a coin, buy it for $5 and sell it immediately after it sells or with 20% profit`), {
    kind: "copy",
    rule: { wallet: W, chains: ["solana"], usd: 5, minutes: 60, maxCopies: 3, atOnce: 1, followSells: true, takeProfit: 1.2, stopLossPct: undefined },
  });
  assert.deepEqual(readMessage(`copy ${W} for 2 hours, $10 each, up to 5 coins, sell at 2x`), {
    kind: "copy",
    rule: { wallet: W, chains: ["solana"], usd: 10, minutes: 120, maxCopies: 5, atOnce: 1, followSells: false, takeProfit: 2, stopLossPct: undefined },
  });
  // No exit named: it sells when the wallet sells.
  const r = readMessage(`follow ${W}`);
  assert.equal(r.kind, "ask");
  if (r.kind === "ask") {
    const f = readMessage("$5", r.template);
    assert.deepEqual(f, { kind: "copy", rule: { wallet: W, chains: ["solana"], usd: 5, minutes: 60, maxCopies: 3, atOnce: 1, followSells: true, takeProfit: undefined, stopLossPct: undefined } });
  }
});

test("asked to copy without a wallet: asks which, then the pasted address fills it", () => {
  const r = readMessage("copy a wallet");
  assert.equal(r.kind, "ask");
  if (r.kind !== "ask") return;
  const next = readMessage(W, r.template);
  assert.equal(next.kind, "ask");
  if (next.kind === "ask") assert.equal(next.text, "How much should I buy each time that wallet buys?");
});

test("copying refuses too many coins, plainly", () => {
  assert.equal(readMessage(`copy ${W}, buy $5, up to 50 coins`).kind, "error");
});

test("a wallet's buys and sells between two reads", () => {
  const before: Holdings = new Map([
    ["A", BigInt(100)],
    ["B", BigInt(50)],
    ["So11111111111111111111111111111111111111112", BigInt(5)],
  ]);
  const after: Holdings = new Map([
    ["A", BigInt(100)],
    ["B", BigInt(10)],
    ["C", BigInt(7)],
    ["So11111111111111111111111111111111111111112", BigInt(9)],
  ]);
  assert.deepEqual(walletChanges(before, after), { bought: ["C"], less: ["B"] });
  assert.equal(hasSold(BigInt(100), BigInt(60)), false);
  assert.equal(hasSold(BigInt(100), BigInt(50)), true);
  assert.equal(hasSold(BigInt(100), BigInt(0)), true);
});

const E = "0x627C5aaC31a203565e52945e8c8bc66dFdC85afe";
const copyOf = (said: string) => {
  const r = readMessage(said);
  assert.equal(r.kind, "copy", `${said} → ${JSON.stringify(r)}`);
  return r.kind === "copy" ? r.rule : null!;
};

test("live 2026-12-02: a pasted KOL wallet in a trader's words is copied, never bought as a coin, and the 30% is kept", () => {
  const a = copyOf(`${W} buy when he buys and sell with 30% profit, $10`);
  assert.deepEqual([a.wallet, a.usd, a.takeProfit, a.atOnce], [W, 10, 1.3, 1]);
  const b = copyOf(`buy when ${W} buys, $10, tp 30%`);
  assert.equal(b.takeProfit, 1.3);
  assert.equal(copyOf(`${W} copy $5 tp 30`).takeProfit, 1.3);
  const c = copyOf(`ape what ${W} apes with 10 bucks, take profit 2x, stop loss 25%`);
  assert.deepEqual([c.takeProfit, c.stopLossPct], [2, 25]);
  const d = copyOf(`this is a kol ${W}, buy $5 whenever he buys and sell when he sells`);
  assert.equal(d.followSells, true);
  const e = copyOf(`copy ${W} $5 sl 15, tp 40`);
  assert.deepEqual([e.takeProfit, e.stopLossPct], [1.4, 15]);
  // No amount: asked, with the exits kept in the answer.
  const ask = readMessage(`${W} buy when he buys and sell with 30% profit`);
  assert.equal(ask.kind, "ask");
  if (ask.kind === "ask") assert.equal(copyOf(ask.options![1].command).takeProfit, 1.3);
});

test("a 0x wallet is copied on every EVM chain, or the one named", () => {
  const all = copyOf(`${E} buy $5 when this wallet buys, sell at 1.3x`);
  assert.deepEqual(all.chains, ["base", "bnb", "robinhood"]);
  assert.equal(all.takeProfit, 1.3);
  assert.deepEqual(copyOf(`copy ${E} on bsc, $10 each, tp 50% sl 20%`).chains, ["bnb"]);
});

test("one coin at a time unless told how many; a take profit it can't read is said, not dropped", () => {
  assert.equal(copyOf(`follow ${W} $5`).atOnce, 1);
  assert.equal(copyOf(`follow ${W} $5, 2 coins at a time, up to 6 coins`).atOnce, 2);
  assert.equal(readMessage(`copy ${W} $5, tp at moon`).kind, "error");
  // A coin's address with "when it gets 50k volume" is not a copy.
  assert.notEqual(readMessage(`buy ${E} when it gets 50k volume`).kind, "copy");
});

test("a copied coin frees its slot once sold, or when its buy never shows up", () => {
  const slot = (): CopySlot => ({ chain: "bnb", coin: "0xAbC", startedAt: 1_000, seen: false });
  const pos = (sold: string) => ({ chain: "bsc" as const, coin: "0xabc", boughtUsd6: "5000000", boughtUnits: "100", soldUsd6: "0", soldUnits: sold, updatedAt: 1 });
  const s = slot();
  assert.equal(copySlotEnd(s, [], [], 2_000), null);
  assert.equal(copySlotEnd(s, [pos("0")], [], 3_000), null);
  assert.equal(s.seen, true);
  assert.equal(copySlotEnd(s, [pos("100")], [], 4_000), "sold");
  assert.equal(copySlotEnd(slot(), [], [{ chain: "bsc", coin: "0xABC", boughtUsd6: "1", soldUsd6: "2", closedAt: 5_000 }], 5_000), "sold");
  // An older close of the same coin doesn't count.
  assert.equal(copySlotEnd(slot(), [], [{ chain: "bsc", coin: "0xabc", boughtUsd6: "1", soldUsd6: "2", closedAt: 500 }], 5_000), null);
  assert.equal(copySlotEnd(slot(), [], [], 1_000 + COPY_BUY_WAIT_MS + 1), "failed");
});
