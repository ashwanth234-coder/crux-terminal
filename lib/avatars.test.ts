import assert from "node:assert/strict";
import test from "node:test";
import { AVATAR_COUNT, GRID, avatarChoices, avatarPixels, clampAvatar, nameHint, NAME_RULE } from "./avatars.ts";

test("an avatar number is always the same face, inside the grid", () => {
  assert.deepEqual(avatarPixels(42), avatarPixels(42));
  assert.notDeepEqual(avatarPixels(42), avatarPixels(43));
  for (const n of [0, 1, 999, AVATAR_COUNT - 1]) {
    for (const p of avatarPixels(n)) {
      assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= GRID && p.y + p.h <= GRID, `${n}: ${JSON.stringify(p)}`);
      assert.match(p.c, /^#[0-9a-f]{6}$/);
    }
  }
});

test("bad avatar numbers fall back to 0", () => {
  for (const n of [-1, 1.5, AVATAR_COUNT, "7", null]) assert.equal(clampAvatar(n), 0);
  assert.equal(clampAvatar(77), 77);
});

test("six different choices per page, and the next page differs", () => {
  const a = avatarChoices(0);
  assert.equal(new Set(a).size, 6);
  assert.deepEqual(avatarChoices(0), a);
  assert.notDeepEqual(avatarChoices(1), a);
  for (const n of a) assert.ok(n >= 0 && n < AVATAR_COUNT);
});

test("faces vary: across 60 avatars there are many distinct looks", () => {
  const looks = new Set(Array.from({ length: 60 }, (_, i) => JSON.stringify(avatarPixels(i))));
  assert.equal(looks.size, 60);
});

test("name hints match the server's rule: 3-20 letters, numbers or _, with a letter", () => {
  assert.equal(nameHint(""), null);
  assert.equal(nameHint("ana_42"), null);
  assert.match(nameHint("ab") ?? "", /At least 3/);
  assert.match(nameHint("a".repeat(21)) ?? "", /At most 20/);
  assert.match(nameHint("ana b") ?? "", /Only letters/);
  assert.match(nameHint("123") ?? "", /one letter/);
  assert.ok(NAME_RULE.test("Degen_Trader_42"));
});
