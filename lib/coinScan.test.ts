import assert from "node:assert/strict";
import test from "node:test";
import { evmAskedRefusal, evmSafetyRefusal } from "./coinScan.ts";

// The same cases as crux-solver scripts/scanfilters.test.ts: the page's quick search and the server's scans agree.

test("Elysium (no pool-lock check anywhere): the lock rule is skipped, every other check still runs", () => {
  const ely = { warnings: [], holders: 1_000, creatorPct: 2, topHoldersPct: 25, lockUnchecked: true };
  assert.equal(evmSafetyRefusal(ely), null);
  assert.equal(evmSafetyRefusal({ ...ely, lockUnchecked: undefined }), "can't confirm the money in its pool is locked");
  assert.equal(evmSafetyRefusal({ ...ely, warnings: ["Can't be sold (honeypot)"] }), "warning signs in its code");
  assert.equal(evmSafetyRefusal({ ...ely, creatorPct: 25 }), "the creator holds too much");
  assert.equal(evmSafetyRefusal({ ...ely, topHoldersPct: 83 }), "a few wallets hold too much");
});

test("holders and dev asks work off Solana too; unknown is a no", () => {
  const s = { warnings: [], holders: 800, creatorPct: 3 };
  assert.equal(evmAskedRefusal(s, { minHolders: 500, maxDevPct: 5 }), null);
  assert.equal(evmAskedRefusal(s, { minHolders: 1_000 }), "fewer holders than you asked for");
  assert.equal(evmAskedRefusal(s, { maxDevPct: 2 }), "its creator holds more than you asked for");
  assert.equal(evmAskedRefusal({ warnings: [] }, { minHolders: 10 }), "too new to count its holders");
  assert.equal(evmAskedRefusal({ warnings: [], holders: 1_000, lockUnchecked: true }, { minHolders: 2_000 }), "can't count that many holders on Elysium");
});
