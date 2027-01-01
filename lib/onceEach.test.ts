import { test } from "node:test";
import assert from "node:assert/strict";
import { onceEach } from "./onceEach.ts";

test("a slow search runs once for everyone asking, and again only after a failed one", async () => {
  const once = onceEach<string | null>();
  let searches = 0;
  let down = true;
  const search = async () => {
    searches += 1;
    if (down) throw new Error("no answer");
    return null;
  };
  await assert.rejects(once("a", search));
  down = false;
  assert.deepEqual(await Promise.all([once("a", search), once("a", search), once("a", search)]), [null, null, null]);
  assert.equal(searches, 2);
  await once("b", search);
  assert.equal(searches, 3);
});
