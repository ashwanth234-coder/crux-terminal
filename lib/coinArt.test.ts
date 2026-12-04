import { test } from "node:test";
import assert from "node:assert/strict";
import { abiString, pictureUrl, resolveStored } from "./coinArt.ts";

test("IPFS addresses and blocked public gateways become Filebase links", () => {
  assert.equal(pictureUrl("ipfs://bafkabc"), "https://ipfs.filebase.io/ipfs/bafkabc");
  assert.equal(pictureUrl("ipfs://ipfs/Qm1"), "https://ipfs.filebase.io/ipfs/Qm1");
  assert.equal(pictureUrl("https://ipfs.io/ipfs/Qm2"), "https://ipfs.filebase.io/ipfs/Qm2");
  assert.equal(pictureUrl("https://gateway.pinata.cloud/ipfs/bafk3"), "https://ipfs.filebase.io/ipfs/bafk3");
  assert.equal(pictureUrl("https://example.com/a.png"), "https://example.com/a.png");
  assert.equal(pictureUrl("http://example.com/a.png"), null);
  assert.equal(pictureUrl("data:image/svg+xml;base64,PHN2Zz4="), null);
  assert.equal(pictureUrl(""), null);
});

test("an eth_call string result decodes", () => {
  const s = "ipfs://bafk";
  const hex = Buffer.from(s).toString("hex");
  const word = (n: number) => n.toString(16).padStart(64, "0");
  assert.equal(abiString(`0x${word(32)}${word(s.length)}${hex.padEnd(64, "0")}`), s);
  assert.equal(abiString("0x"), null);
  assert.equal(abiString(undefined), null);
});

test("inline JSON gives its picture", async () => {
  const json = JSON.stringify({ description: "Pump AMM", image: "https://ipfs.io/ipfs/QmbM1" });
  assert.equal(await resolveStored(`data:application/json;base64,${Buffer.from(json).toString("base64")}`), "https://ipfs.filebase.io/ipfs/QmbM1");
  assert.equal(await resolveStored(`data:application/json,${encodeURIComponent(json)}`), "https://ipfs.filebase.io/ipfs/QmbM1");
  assert.equal(await resolveStored(json), "https://ipfs.filebase.io/ipfs/QmbM1");
  assert.equal(await resolveStored("https://example.com/logo.webp"), "https://example.com/logo.webp");
});
