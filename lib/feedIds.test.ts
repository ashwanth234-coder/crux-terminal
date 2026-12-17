import { test } from "node:test";
import assert from "node:assert/strict";
import { feedIds } from "./feedIds.ts";
import { CHANGELOG } from "./changelog.ts";

test("same-day changelog entries get their own feed ids; the first keeps the date id", () => {
  const ids = feedIds([
    { date: "2026-12-15", title: "Fill guard" },
    { date: "2026-12-15", title: "Faster charts" },
    { date: "2026-12-15", title: "Faster charts" },
    { date: "2026-12-14", title: "Profiles" },
  ]);
  assert.deepEqual(ids, [
    "crux-changelog-2026-12-15",
    "crux-changelog-2026-12-15-faster-charts",
    "crux-changelog-2026-12-15-faster-charts-2",
    "crux-changelog-2026-12-14",
  ]);
});

test("every real changelog entry has a unique feed id", () => {
  const ids = feedIds(CHANGELOG);
  assert.equal(new Set(ids).size, ids.length);
});
