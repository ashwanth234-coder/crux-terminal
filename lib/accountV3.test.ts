import assert from "node:assert/strict";
import test from "node:test";
import { predictAccountV3 } from "./accountV3Address.ts";

const OWNER = "0x734A82bf51eA3EA09C265736535a932bEA8De829";
const WALLET = "0xdaF0FcB7C7e30C8058E0dd799aA692877725ca27";

test("a saved Savings Vault is checked against this network's factory, not another's", () => {
  // The same login, wallet and nonce: the test network's factory gives one account, the real network's another
  // (founder 2026-12-03: a browser kept the test network's and showed it as the real vault).
  assert.equal(predictAccountV3("0x510F86D29D166242b59D2c2C2afd40759a7CBd26", OWNER, WALLET, BigInt(34696)), "0x8A84cFc425eB1cA028D8e6e7CE4032A539e35AFE");
  assert.equal(predictAccountV3("0x94B774625bE883F8d6Cf0097cc664155da303Dc1", OWNER, WALLET, BigInt(34696)), "0x535aF15bD0982E60Ac1D63735a0d4a13CA7e12D1");
});
