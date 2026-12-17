import { test } from "node:test";
import assert from "node:assert/strict";
import { feedIds } from "./feedIds.ts";
import { CHANGELOG } from "./changelog.ts";

test("same-day changelog entries get their own feed ids; the day's oldest keeps the date id", () => {
  const ids = feedIds([
    { date: "2026-12-15", title: "Faster charts" },
    { date: "2026-12-15", title: "Faster charts" },
    { date: "2026-12-15", title: "Fill guard" },
    { date: "2026-12-14", title: "Profiles" },
  ]);
  assert.deepEqual(ids, [
    "crux-changelog-2026-12-15-faster-charts-2",
    "crux-changelog-2026-12-15-faster-charts",
    "crux-changelog-2026-12-15",
    "crux-changelog-2026-12-14",
  ]);
});

test("adding a new entry on top never changes the ids already published", () => {
  const before = [{ date: "2026-12-17", title: "Invite friends" }, { date: "2026-12-16", title: "Elysium" }];
  const after = [{ date: "2026-12-17", title: "Coin pictures" }, ...before];
  assert.deepEqual(feedIds(after).slice(1), feedIds(before));
});

test("every real changelog entry has a unique feed id", () => {
  const ids = feedIds(CHANGELOG);
  assert.equal(new Set(ids).size, ids.length);
});
