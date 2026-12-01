import assert from "node:assert/strict";
import test from "node:test";
import { saneTrades } from "./saneTrades.ts";

test("saneTrades drops a dust trade priced wildly off the coin's recent trades (live 2026-12-01)", () => {
  const recent = [0.000128, 0.000127, 0.000129, 0.000126, 0.000128, 0.00013].map((price) => ({ price }));
  const fresh = [{ price: 0.000131 }, { price: 4e26 }, { price: 0 }, { price: 1e-12 }, { price: 0.00009 }];
  assert.deepEqual(saneTrades(fresh, recent), [{ price: 0.000131 }, { price: 0.00009 }]);
  assert.deepEqual(saneTrades([{ price: 1 }, { price: 1.1 }, { price: 0.9 }, { price: 5000 }]), [{ price: 1 }, { price: 1.1 }, { price: 0.9 }], "no history: the batch's own median");
  assert.deepEqual(saneTrades([{ price: 2 }, { price: 50 }]), [{ price: 2 }, { price: 50 }], "too few to judge: kept");
});
