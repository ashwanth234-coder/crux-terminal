/**
 * Coinbase Tokenized Stocks on Base: the real ones only. Every row was read from Coinbase's own record
 * (api.coinbase.com/v1/tokenized-stocks/metadata/<SYMBOL>, whose contract_address is the token below, and whose token
 * points its contractURI back at that record) on 2026-12-27. Anyone can deploy a token called "NVIDIA Corporation"
 * (two fakes trade on Base, one with $2M+ in its pool), so a stock is a stock only when its address is on this list.
 *
 * A token's balance never changes: splits and reinvested dividends move its multiplier() instead (NVDAc: 1.00125 shares
 * a token on 2026-12-27), and its market price already carries that, so balance × price is its value.
 */
export type CoinbaseStock = { symbol: string; address: `0x${string}`; name: string; etf: boolean };

const ROWS: [string, string, string, true?][] = [
  ["AAPLc", "0xb200000000000000000000C2e324d24d7eEcd1fb", "Apple Inc."],
  ["ABNBc", "0xb200000000000000000000045beafafBE0Dc7664", "Airbnb, Inc."],
  ["ABTc", "0xb200000000000000000000D6351D2Eb7ED29bf0b", "Abbott Laboratories"],
  ["ACHRc", "0xb2000000000000000000008a494D531D88cF55d6", "Archer Aviation Inc."],
  ["ADBEc", "0xB20000000000000000000034533Ed3961f222Cd4", "Adobe Inc."],
  ["AFRMc", "0xb200000000000000000000896d4cF2f1866d9bCe", "Affirm Holdings, Inc."],
  ["AMATc", "0xb2000000000000000000009C1A6794874DdAb197", "Applied Materials, Inc."],
  ["AMCc", "0xB200000000000000000000CD7e6b8042cb7c2BB5", "AMC Entertainment Holdings, Inc."],
  ["AMDc", "0xB2000000000000000000000d8Ce462E99ee7A47B", "Advanced Micro Devices, Inc."],
  ["AMZNc", "0xb200000000000000000000d9192b6B456483C2E8", "Amazon.com Inc."],
  ["ANETc", "0xB200000000000000000000E71D4E45D1421251cb", "Arista Networks, Inc."],
  ["APPc", "0xb20000000000000000000006f910a0e7BBD3c168", "AppLovin Corporation"],
  ["ARMc", "0xB20000000000000000000026215D755356E5043f", "Arm Holdings plc"],
  ["ASTSc", "0xB200000000000000000000B1a29cF17A1819288a", "AST SpaceMobile, Inc."],
  ["AVGOc", "0xB200000000000000000000Fc737aeA6196aB5a4c", "Broadcom Inc."],
  ["AXPc", "0xb2000000000000000000009CFe164A21cB5a11C5", "American Express Company"],
  ["BAc", "0xB200000000000000000000Fd10D35a781efB5C2F", "The Boeing Company"],
  ["BACc", "0xB200000000000000000000E3e784CDF88Df2959d", "Bank of America Corporation"],
  ["BMNRc", "0xB200000000000000000000eA2df44A307CaB279C", "BitMine Immersion Technologies, Inc."],
  ["CEGc", "0xb200000000000000000000Da9874B62B55e791b5", "Constellation Energy Corporation"],
  ["CLSKc", "0xB200000000000000000000fa63cFFF5c794dbB95", "CleanSpark, Inc."],
  ["CMGc", "0xB200000000000000000000E4A60215E10D6D8c2b", "Chipotle Mexican Grill, Inc."],
  ["CORZc", "0xB2000000000000000000001aaa9010Cd65f82c5E", "Core Scientific, Inc."],
  ["CRCLc", "0xB20000000000000000000019f6E7C675b73C2e4D", "Circle Internet Group Inc."],
  ["CRMc", "0xB2000000000000000000006432a3a7991e718DBB", "Salesforce, Inc."],
  ["CRWDc", "0xb200000000000000000000A0dE75786C9f8fC58c", "CrowdStrike Holdings, Inc."],
  ["CSCOc", "0xb20000000000000000000015776Ea82655C4F034", "Cisco Systems, Inc."],
  ["CVNAc", "0xb200000000000000000000Ffb10718f880A48274", "Carvana Co."],
  ["CVXc", "0xB2000000000000000000003bf350E420c13e431a", "Chevron Corporation"],
  ["DDOGc", "0xb2000000000000000000002C99976e240eD773E6", "Datadog, Inc."],
  ["DELLc", "0xb20000000000000000000050fE6d1Ef35B02E8fD", "Dell Technologies Inc."],
  ["DISc", "0xb2000000000000000000000bD75bF439A38bF7DF", "The Walt Disney Company"],
  ["DOCUc", "0xB200000000000000000000989DBf0bc78D437a39", "Docusign, Inc."],
  ["EBAYc", "0xB2000000000000000000007578836b0Ff7780EB4", "eBay Inc."],
  ["ETSYc", "0xB200000000000000000000Ba75b2046AAD1C0a13", "Etsy, Inc."],
  ["Fc", "0xB200000000000000000000CE4f8fC7ba5cA0359b", "Ford Motor Company"],
  ["GLXYc", "0xB2000000000000000000006de7888c3FffD803ac", "Galaxy Digital Inc."],
  ["GMEc", "0xb2000000000000000000007790ed6E48e06eD935", "GameStop Corp."],
  ["GOOGLc", "0xb2000000000000000000002D0BA3164cc74f58B7", "Alphabet Inc."],
  ["GSc", "0xB200000000000000000000a82a0C88DD258eD141", "The Goldman Sachs Group, Inc."],
  ["HIMSc", "0xB20000000000000000000043a599976181Bcf336", "Hims & Hers Health, Inc."],
  ["HOODc", "0xb2000000000000000000006F944897540579D3f2", "Robinhood Markets, Inc."],
  ["HPEc", "0xB200000000000000000000d8aEccF70906AB125d", "Hewlett Packard Enterprise Company"],
  ["HUTc", "0xb2000000000000000000006Ee1C139a723872e09", "Hut 8 Corp."],
  ["IAUc", "0xb200000000000000000000363B5EC76C4EdDD308", "iShares Gold Trust", true],
  ["IBITc", "0xb20000000000000000000048BE148e888f416CB7", "iShares Bitcoin Trust ETF", true],
  ["IBMc", "0xb2000000000000000000009DB9ea88c3583B1EC8", "International Business Machines Corporation"],
  ["IEFAc", "0xB2000000000000000000001462E04dD600c172fE", "iShares Core MSCI EAFE ETF", true],
  ["IEMGc", "0xB200000000000000000000E8b282538c6CdEBdD7", "iShares Core MSCI Emerging Markets ETF", true],
  ["INTCc", "0xB2000000000000000000004AFF16039bA04bdFBc", "Intel Corporation"],
  ["INTUc", "0xb200000000000000000000989432cD85947EE845", "Intuit Inc."],
  ["IONQc", "0xb20000000000000000000058F143099d5F79b0ec", "IonQ, Inc."],
  ["ISRGc", "0xB2000000000000000000002F7Bd112b645574214", "Intuitive Surgical, Inc."],
  ["IVVc", "0xb200000000000000000000EdD89A22DAA6Fc7810", "iShares Core S&P 500 ETF", true],
  ["JNJc", "0xb20000000000000000000090658e3f9b29E2f5C2", "Johnson & Johnson"],
  ["JPMc", "0xB200000000000000000000FDe956536A25725156", "JPMorgan Chase & Co."],
  ["KLACc", "0xB200000000000000000000DBa9e310296C1066C0", "KLA Corporation"],
  ["KOc", "0xb200000000000000000000ffef181DB6dC5ed6A3", "The Coca-Cola Company"],
  ["LCIDc", "0xB20000000000000000000081050Ac3d4395Df527", "Lucid Group, Inc."],
  ["LLYc", "0xB200000000000000000000f1a0F91e34892E4718", "Eli Lilly & Co"],
  ["LRCXc", "0xB20000000000000000000034975347FF1848AAb9", "Lam Research Corporation"],
  ["LULUc", "0xB200000000000000000000989dc22D3656717734", "lululemon athletica inc."],
  ["MARAc", "0xB200000000000000000000a310e034E09186Fb2d", "MARA Holdings, Inc."],
  ["MCDc", "0xb200000000000000000000d2f4cf2f7DEBB244BB", "McDonald's Corporation"],
  ["METAc", "0xb2000000000000000000008bC8786B856E61707C", "Meta Platforms Inc."],
  ["MRKc", "0xb200000000000000000000241fe94fe97FcBf034", "Merck & Co., Inc."],
  ["MRVLc", "0xB200000000000000000000eC3c4c7395Cc609813", "Marvell Technology, Inc."],
  ["MSFTc", "0xB200000000000000000000Ab99cFa739E253872B", "Microsoft Corporation"],
  ["MSTRc", "0xb2000000000000000000004884b426556b92883d", "Strategy Inc."],
  ["MUc", "0xb200000000000000000000Fd2f87532B90095211", "Micron Technology Inc."],
  ["NETc", "0xb200000000000000000000310c4cE428aF371286", "Cloudflare, Inc."],
  ["NFLXc", "0xb20000000000000000000058B8c947e44011dFE6", "Netflix Inc"],
  ["NIOc", "0xb2000000000000000000002D2B5dc53c61f1bA06", "NIO Inc."],
  ["NKEc", "0xB20000000000000000000071F6c75C5892b09Beb", "NIKE, Inc."],
  ["NOWc", "0xB20000000000000000000082Cd2C7801305808Df", "ServiceNow, Inc."],
  ["NVDAc", "0xb20000000000000000000078ee7ce2fE4908108C", "NVIDIA Corporation"],
  ["NVOc", "0xb2000000000000000000008D5328e9208773dC58", "Novo Nordisk A/S"],
  ["OKLOc", "0xB2000000000000000000009188EDFd2FCc8cc81e", "Oklo Inc."],
  ["ONc", "0xB20000000000000000000085367ee92c15B5F613", "ON Semiconductor Corporation"],
  ["OPENc", "0xb200000000000000000000259694B27Bf052E7d7", "Opendoor Technologies Inc."],
  ["ORCLc", "0xb200000000000000000000347AFbA223D7B6b63C", "Oracle Corporation"],
  ["PANWc", "0xb2000000000000000000008b934a18e189efe90f", "Palo Alto Networks, Inc."],
  ["PDDc", "0xB200000000000000000000c8A7223510467D8563", "PDD Holdings Inc."],
  ["PEPc", "0xB2000000000000000000006d1bC7Faa266Eb099D", "PepsiCo, Inc."],
  ["PFEc", "0xB20000000000000000000018FE7eC7d6DfeeB528", "Pfizer Inc"],
  ["PINSc", "0xB2000000000000000000001dFD8c413Ecd6EC630", "Pinterest, Inc."],
  ["PLTRc", "0xb2000000000000000000007d16372840dF4dAbbe", "Palantir Technologies Inc."],
  ["PYPLc", "0xb200000000000000000000450ad3abE5d4846c6E", "PayPal Holdings, Inc."],
  ["QBTSc", "0xb2000000000000000000000d46361d597f543d06", "D-Wave Quantum Inc."],
  ["QCOMc", "0xB2000000000000000000005672D78eFF30D24665", "Qualcomm Incorporated"],
  ["RBLXc", "0xB2000000000000000000005bd7AE89b9E6189Bb5", "Roblox Corporation"],
  ["RDDTc", "0xb20000000000000000000066242d4067724cB7A1", "Reddit, Inc."],
  ["RGTIc", "0xb200000000000000000000C22fFF2785Bb27b39A", "Rigetti Computing, Inc."],
  ["RIOTc", "0xb200000000000000000000bd0C7627b663c581A6", "Riot Platforms, Inc."],
  ["RIVNc", "0xB2000000000000000000003e4249C65bd6c037d9", "Rivian Automotive, Inc."],
  ["RKLBc", "0xb200000000000000000000e8E50CBbb9a3861a3C", "Rocket Lab Corporation"],
  ["SAPc", "0xb200000000000000000000da6F64c306234127E0", "SAP SE"],
  ["SBETc", "0xb200000000000000000000559eC0BEdaacf436eA", "Sharplink, Inc."],
  ["SBUXc", "0xb200000000000000000000C3dE197eAC6faA1e64", "Starbucks Corporation"],
  ["SEc", "0xB2000000000000000000003088798F6d0722AaAC", "Sea Limited"],
  ["SGOVc", "0xb2000000000000000000007f82332A8339284597", "iShares 0-3 Month Treasury Bond ETF", true],
  ["SLVc", "0xb2000000000000000000007A1715f7C6CBa6A3d9", "iShares Silver Trust", true],
  ["SMCIc", "0xB20000000000000000000065F11d53A1e442bB84", "Super Micro Computer, Inc."],
  ["SMRc", "0xb200000000000000000000978546Fe604b8dcbC6", "NuScale Power Corporation"],
  ["SNAPc", "0xb2000000000000000000003F265aB1f74Dd89AC0", "Snap Inc."],
  ["SNOWc", "0xB2000000000000000000004AcDC9A922FCfBCc7f", "Snowflake Inc."],
  ["SOFIc", "0xB2000000000000000000003eF37a7c863DC1482A", "SoFi Technologies, Inc."],
  ["SONYc", "0xb200000000000000000000a26326a922FFA87f6C", "Sony Group Corporation"],
  ["SOXXc", "0xb200000000000000000000eFd976D1442314Ec82", "iShares Semiconductor ETF", true],
  ["Tc", "0xb20000000000000000000022F2F814Fd22ad3051", "AT&T Inc."],
  ["TLTc", "0xB20000000000000000000062f9450166B8366F3c", "iShares 20+ Year Treasury Bond ETF", true],
  ["TSLAc", "0xb2000000000000000000001e800a7f5189430cD0", "Tesla Inc."],
  ["TTDc", "0xB2000000000000000000008baF7bb82e4C37743f", "The Trade Desk, Inc."],
  ["TWLOc", "0xB2000000000000000000001Efb895a436EF861c6", "Twilio Inc."],
  ["UBERc", "0xb200000000000000000000cAE20cb1446462e24c", "Uber Technologies, Inc."],
  ["Uc", "0xB200000000000000000000902F48CBa1f39149F7", "Unity Software Inc."],
  ["UNHc", "0xb200000000000000000000c367d37d07150182A2", "UnitedHealth Group Incorporated"],
  ["UPSTc", "0xB2000000000000000000007A8a3Ab2d3b319036D", "Upstart Holdings, Inc."],
  ["Vc", "0xB20000000000000000000054b11Fd279a4f7D4EF", "Visa Inc."],
  ["VSTc", "0xB20000000000000000000079DC24fe2FBD09110f", "Vistra Corp."],
  ["VZc", "0xb200000000000000000000895a7E5D1aCb8D29E3", "Verizon Communications Inc."],
  ["WMTc", "0xb2000000000000000000008a7508619c717A7106", "Walmart Inc."],
  ["XOMc", "0xb20000000000000000000065F7d0D6aac5fD4Bfd", "ExxonMobil Holdings Corporation"],
  ["XYZc", "0xB20000000000000000000067C8C151f24E1c9924", "Block, Inc."],
  ["ZMc", "0xB2000000000000000000000E63b7B0b6BC5B9213", "Zoom Communications, Inc."],
  ["ZSc", "0xB20000000000000000000076A288B15B61Ec78F6", "Zscaler, Inc."],
];

export const COINBASE_STOCKS: CoinbaseStock[] = ROWS.map(([symbol, address, name, etf]) => ({ symbol, address: address as `0x${string}`, name, etf: !!etf }));

const BY_ADDRESS = new Map(COINBASE_STOCKS.map((s) => [s.address.toLowerCase(), s]));
const BY_SYMBOL = new Map(COINBASE_STOCKS.map((s) => [s.symbol.toLowerCase(), s]));
/** "NVDAc" → "nvda": the ticker people actually type. */
const bare = (symbol: string) => symbol.replace(/c$/, "").toLowerCase();
const BY_TICKER = new Map(COINBASE_STOCKS.map((s) => [bare(s.symbol), s]));

/**
 * Tickers that are also crypto words or memecoins ("OPEN", "NET", "GME", one letter): typing them alone never means
 * the stock. Their full token symbol ("OPENc") still does.
 */
const NOT_ALONE = new Set(["open", "net", "now", "app", "arm", "snap", "hut", "gme", "amc", "riot", "se", "zm", "mu", "on", "ba", "ko", "gs", "t", "u", "f", "v"]);

/** The real Coinbase stock token at this Base address, or undefined. */
export function coinbaseStock(address: string | undefined): CoinbaseStock | undefined {
  return address ? BY_ADDRESS.get(address.toLowerCase()) : undefined;
}

/**
 * The stock a word in a command means: its token symbol ("NVDAc", "$nvdac") or its plain ticker ("NVDA", "ivv"), the
 * second only where it can't be a coin's name (NOT_ALONE). Undefined: not a stock.
 */
export function stockForWord(word: string): CoinbaseStock | undefined {
  const w = word.trim().replace(/^\$/, "").toLowerCase();
  if (!w) return undefined;
  const exact = BY_SYMBOL.get(w);
  if (exact) return exact;
  return NOT_ALONE.has(w) ? undefined : BY_TICKER.get(w);
}

/** The real Coinbase stock whose token symbol this is ("NVDAC" → NVDAc), or undefined. */
export function coinbaseStockBySymbol(symbol: string | undefined): CoinbaseStock | undefined {
  return symbol ? BY_SYMBOL.get(symbol.trim().replace(/^\$/, "").toLowerCase()) : undefined;
}

/**
 * A Base token that wears a Coinbase stock's ticker ("NVDAC", "NVDAc") from any other address: a copy, never listed
 * or bought as the stock.
 */
export function isFakeStock(symbol: string | undefined, address: string): boolean {
  if (!symbol) return false;
  const real = BY_SYMBOL.get(symbol.trim().replace(/^\$/, "").toLowerCase());
  return !!real && real.address.toLowerCase() !== address.toLowerCase();
}

/** Coinbase's page for the token (what it is, who issues it, the prospectus). */
export const stockInfoUrl = (s: CoinbaseStock) => `https://api.coinbase.com/v1/tokenized-stocks/prospectus/${s.symbol}.pdf`;

/** A stock's market is listed only this deep: thinner Base pools are often mispriced (one DDOGc pool: $13k a token). */
export const STOCK_MIN_LIQUIDITY = 25_000;

/**
 * When a ticker is a real Coinbase stock, only tokens priced like it can be that stock: the others are copies or junk
 * pools (live 2026-12-27: a Robinhood Chain "NVDA" claiming $4.1B in its pool at $103, zero trades, outranked the real
 * $142 ones). Within 15% stays (other issuers' NVDA tokens trade within 1%). Pure, for tests.
 */
export function samePriceAsStock<T extends { price?: number; verified?: boolean; crux?: boolean }>(list: T[]): T[] {
  const ref = list.find((c) => c.verified)?.price;
  if (!ref) return list;
  return list.filter((c) => c.verified || c.crux || (c.price !== undefined && Math.abs(c.price / ref - 1) <= 0.15));
}

/**
 * The stocks a search box's words could mean, best first: the ticker or token symbol exactly ("nvda", "NVDAc"), then
 * those starting with it ("goo" → GOOGLc), then a word of the company's name ("apple", "s&p", "gold"). 2+ letters.
 */
export function searchStocks(query: string, limit = 6): CoinbaseStock[] {
  const q = query.trim().replace(/^\$/, "").toLowerCase();
  if (q.length < 2) return [];
  const score = (s: CoinbaseStock): number => {
    const t = bare(s.symbol);
    if (t === q || s.symbol.toLowerCase() === q) return 0;
    if (t.startsWith(q)) return 1;
    if (s.name.toLowerCase().split(/[\s,.()]+/).some((w) => w.startsWith(q))) return 2;
    if (s.name.toLowerCase().includes(q) && q.length >= 3) return 3;
    return 9;
  };
  return COINBASE_STOCKS.map((s) => ({ s, n: score(s) }))
    .filter((x) => x.n < 9)
    .sort((a, b) => a.n - b.n || a.s.symbol.length - b.s.symbol.length)
    .slice(0, limit)
    .map((x) => x.s);
}

/**
 * A search row from another chain wearing a real stock's ticker ("NVDA" on Robinhood Chain at $103 when NVDAc trades
 * at $142): junk unless priced within 15% of the real one. `ref`: the real stock's price.
 */
export function isMispricedLookalike(symbol: string, price: number | undefined, query: string, ref: number | undefined): boolean {
  const stock = stockForWord(query);
  if (!stock || !ref) return false;
  const s = symbol.trim().replace(/^\$/, "").toLowerCase();
  if (s !== bare(stock.symbol) && s !== stock.symbol.toLowerCase()) return false;
  return price === undefined || Math.abs(price / ref - 1) > 0.15;
}
