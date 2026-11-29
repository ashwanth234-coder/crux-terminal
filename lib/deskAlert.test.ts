import { test } from "node:test";
import assert from "node:assert/strict";
import { alertWords, asksAlertList, readAlert } from "./deskAlert.ts";
import { readMessage } from "./commandChat.ts";

test("desk alerts: plain words into a market-cap, price or % alert", () => {
  assert.deepEqual(readAlert("tell me when DC hits $50k"), { coin: "DC", watch: "mcap", op: "above", value: 50_000 });
  assert.deepEqual(readAlert("alert me if BONK drops 20%"), { coin: "BONK", watch: "move", op: "below", value: 20 });
  assert.deepEqual(readAlert("notify me when WIF goes below $1"), { coin: "WIF", watch: "price", op: "below", value: 1 });
  assert.deepEqual(readAlert("ping me when $PEPE does a 2x"), { coin: "PEPE", watch: "move", op: "above", value: 100 });
  assert.deepEqual(readAlert("let me know when the market cap of TOSHI reaches 1.5m on base"), { coin: "TOSHI", chain: "base", watch: "mcap", op: "above", value: 1_500_000 });
  assert.deepEqual(readAlert("alert me when it pumps 50%"), { coin: "it", watch: "move", op: "above", value: 50 });
  assert.deepEqual(readAlert("set an alert for BONK price 0.00002"), { coin: "BONK", watch: "price", op: "above", value: 0.00002 });
  assert.equal(readAlert("buy $5 of BONK"), null, "not an alert");
  assert.equal(readAlert("tell me about BONK"), null, "a question");
  assert.equal(readAlert("tell me what $5 of BONK gets me"), null);
  assert.equal(readAlert("let me buy $5 of BONK"), null);
  assert.ok("ask" in (readAlert("alert me about BONK") as object), "an alert with nothing to watch asks what");
  assert.ok("ask" in (readAlert("alert me if BONK drops 100%") as object));
  assert.ok(asksAlertList("my alerts") && asksAlertList("show my alerts") && !asksAlertList("alerts for bonk"));
  assert.equal(alertWords({ watch: "mcap", op: "above", value: 50_000 }, "DC"), "$DC's market cap reaches $50k");
  assert.equal(alertWords({ watch: "move", op: "above", value: 100 }, "PEPE"), "$PEPE does a 2x");
});

test("desk alerts: the desk reads them before trades, and asks for the coin when it's missing", () => {
  const r = readMessage("tell me when DC hits $50k");
  assert.equal(r.kind, "alert");
  const it = readMessage("alert me if it drops 20%", undefined, "0xc7Da7Cb610064F97d12a8DCFfc1467C4520c5AFe");
  assert.ok(it.kind === "alert" && it.coin === "0xc7Da7Cb610064F97d12a8DCFfc1467C4520c5AFe");
  assert.equal(readMessage("alert me if it drops 20%").kind, "ask");
  assert.equal(readMessage("my alerts").kind, "alerts");
  assert.equal(readMessage("buy $5 of BONK").kind, "plan", "trades still read as trades");
  assert.equal(readMessage("tell me about BONK").kind, "lookup");
  const answered = readMessage("BONK", "alert me if it drops 20%, coin {}");
  assert.ok(answered.kind === "alert" && answered.coin === "BONK", "the answer to which coin");
});
