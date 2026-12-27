import { test } from "node:test";
import assert from "node:assert/strict";
import { getAddress } from "viem";
import { COINBASE_STOCKS, coinbaseStock, coinbaseStockBySymbol, isFakeStock, samePriceAsStock, stockForWord } from "./coinbaseStocks.ts";
import { parseCommand } from "./commandIntent.ts";
import * as mod from "./coinbaseStocks.ts";

const steps = (t: string) => {
  const r = parseCommand(t);
  if (!r.ok) throw new Error(`not understood: ${t}: ${r.error}`);
  return r.steps;
};

const NVDAC = "0xb20000000000000000000078ee7ce2fE4908108C";

test("every listed stock has a real, unique checksummed address and a c-suffixed symbol", () => {
  const seen = new Set<string>();
  for (const s of COINBASE_STOCKS) {
    assert.equal(getAddress(s.address).toLowerCase(), s.address.toLowerCase());
    assert.match(s.symbol, /^[A-Z]+c$/);
    assert.ok(!seen.has(s.address.toLowerCase()), s.symbol);
    seen.add(s.address.toLowerCase());
  }
  assert.ok(COINBASE_STOCKS.length >= 100);
  assert.ok(COINBASE_STOCKS.filter((s) => s.etf).length >= 9);
});

test("a stock is found by address in any letter case", () => {
  assert.equal(coinbaseStock(NVDAC.toLowerCase())?.symbol, "NVDAc");
  assert.equal(coinbaseStock("0xA7299A00c4C963716F04Cd6F433d8284A93AEc8B"), undefined);
  assert.equal(coinbaseStock(undefined), undefined);
});

test("words in a command: token symbols and plain tickers, never crypto-word tickers alone", () => {
  assert.equal(stockForWord("NVDA")?.address, NVDAC);
  assert.equal(stockForWord("$nvdac")?.address, NVDAC);
  assert.equal(stockForWord("ivv")?.symbol, "IVVc");
  assert.equal(stockForWord("OPEN"), undefined);
  assert.equal(stockForWord("GME"), undefined);
  assert.equal(stockForWord("GMEc")?.symbol, "GMEc");
  assert.equal(stockForWord("U"), undefined);
  assert.equal(stockForWord("BONK"), undefined);
  assert.equal(stockForWord(""), undefined);
});

test("copies of a stock's ticker at other addresses are fakes; the real one isn't", () => {
  assert.equal(isFakeStock("NVDAC", "0xA7299A00c4C963716F04Cd6F433d8284A93AEc8B"), true);
  assert.equal(isFakeStock("NVDAc", "0x57D0e0a355bF0f818a45e3E604b9018b53639215"), true);
  assert.equal(isFakeStock("NVDAc", NVDAC.toLowerCase()), false);
  assert.equal(isFakeStock("BONK", "0x57D0e0a355bF0f818a45e3E604b9018b53639215"), false);
  assert.equal(isFakeStock(undefined, NVDAC), false);
  assert.equal(coinbaseStockBySymbol("nvdac")?.address, NVDAC);
});

test("the Desk's stock starters parse", () => {
  const buy = steps("buy $10 of NVDA");
  assert.equal(buy.length, 1);
  assert.equal((buy[0] as { coin?: string }).coin, "NVDA");
  const dip = steps("buy $20 of NVDA if it drops 5%");
  assert.equal(dip.length, 1);
  assert.equal((dip[0] as { coin?: string }).coin, "NVDA");
});

test("a ticker that is a real stock: junk priced unlike the verified token is dropped", () => {
  type Found = { chain: string; address: string; symbol: string; name: string; price?: number; liquidity?: number; verified?: boolean };
  const found: Found[] = [
    { chain: "robinhood", address: "0xA0f54F4DE786c0210F08478fc6c15aB57Da0d9A7", symbol: "NVDA", name: "NVIDIA", price: 102.97, liquidity: 4_106_426_550 },
    { chain: "robinhood", address: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC", symbol: "NVDA", name: "NVIDIA Tokenized Stock (Robinhood)", price: 142.3, liquidity: 1_544_598 },
    { chain: "solana", address: "4WgxC56hGyNXLd14mCgxBuR2DUyDReF8koFDynhepump", symbol: "NVDA", name: "meme", price: 0.00009602, liquidity: 13_920 },
    { chain: "base", address: NVDAC, symbol: "NVDAc", name: "NVIDIA Corporation", price: 141.88, liquidity: 4_481_632, verified: true },
  ];
  const out = samePriceAsStock(found);
  assert.deepEqual(out.map((c) => c.address).sort(), [NVDAC, "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC"].sort());
  // No stock in the list: nothing is dropped.
  assert.equal(samePriceAsStock(found.slice(0, 3)).length, 3);
});

test("search: exact ticker first, then prefixes, then company-name words", () => {
  const { searchStocks, isMispricedLookalike } = mod;
  assert.equal(searchStocks("nvda")[0].symbol, "NVDAc");
  assert.equal(searchStocks("goo")[0].symbol, "GOOGLc");
  assert.ok(searchStocks("apple").some((s) => s.symbol === "AAPLc"));
  assert.ok(searchStocks("s&p").some((s) => s.symbol === "IVVc"));
  assert.ok(searchStocks("gold").some((s) => s.symbol === "IAUc"));
  assert.deepEqual(searchStocks("n"), []);
  assert.deepEqual(searchStocks("bonk"), []);
  // Junk wearing the ticker is dropped; the real other-chain tokens and other tickers stay.
  assert.equal(isMispricedLookalike("NVDA", 102.97, "NVDA", 141.88), true);
  assert.equal(isMispricedLookalike("NVDA", 0.00005, "nvda", 141.88), true);
  assert.equal(isMispricedLookalike("NVDA", 142.17, "NVDA", 141.88), false);
  assert.equal(isMispricedLookalike("NVDAon", 143.14, "NVDA", 141.88), false);
  assert.equal(isMispricedLookalike("BONK", 0.00001, "BONK", 1), false);
  assert.equal(isMispricedLookalike("NVDA", 102.97, "NVDA", undefined), false);
});
