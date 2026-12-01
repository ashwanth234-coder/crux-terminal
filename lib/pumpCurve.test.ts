import assert from "node:assert/strict";
import test from "node:test";
import { onPumpCurve, pumpCurveProgress } from "./pumpCurve.ts";

test("pump.fun curve progress from price and SOL's price", () => {
  const sol = 73;
  const start = (30 / 1_073_000_000) * sol; // the curve's opening price
  assert.equal(pumpCurveProgress(start, sol), 0);
  const left = 1_073_000_000 - 793_100_000;
  const end = ((30 * 1_073_000_000) / left / left) * sol; // the price when it graduates
  assert.ok(Math.abs(pumpCurveProgress(end, sol)! - 1) < 1e-9);
  // iBanana, live 2026-12-01: $3,115 market cap (1B coins) at SOL $73.09: about a quarter along.
  assert.ok(Math.abs(pumpCurveProgress(3115 / 1e9, 73.09)! - 0.257) < 0.005);
  assert.equal(pumpCurveProgress(undefined, sol), undefined);
  assert.equal(onPumpCurve({ launchpad: "pump.fun" }), true);
  assert.equal(onPumpCurve({ launchpad: "pump.fun", graduatedAt: "2026-12-01" }), false);
  assert.equal(onPumpCurve({ launchpad: "letsbonk.fun" }), false);
});
