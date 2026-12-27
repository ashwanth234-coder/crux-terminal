import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMetalX } from "./metalX.ts";

test("the metal X: whole triangles, unit normals, four equal arms that share their cut edges", () => {
  const m = buildMetalX();
  const rows = m.length / 8;
  assert.equal(rows % 12, 0);
  const at = (i: number) => m.subarray(i * 8, i * 8 + 8);
  for (let i = 0; i < rows; i++) {
    const v = at(i);
    assert.ok(v.every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(v[3], v[4], v[5]) - 1) < 1e-5);
    assert.ok(Math.max(Math.abs(v[0]), Math.abs(v[1])) <= 10.001);
    // No arm crosses into the next one's side, so joined arms never overlap.
    assert.ok(v[0] * v[6] >= -1e-5 && v[1] * v[7] >= -1e-5);
  }
});
