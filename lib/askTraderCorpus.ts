import { readMessage, type Reply } from "./commandChat.ts";

/**
 * How a max-effort trader types to Ask Crux (founder 2026-11-29: "a trader might ask 20 things with different
 * permutations and combinations"): buys, sells, take profits, stop losses, trailing stops, dip buys, chained exits,
 * time-based sells, slippage, chains, "it", scans. Each case says what the reader must make of it, as one line:
 *   plan: buy BONK $10 | tp BONK 2x 100% | sl BONK 30% 100% | trail BONK 20% 100% | dip BONK $10 -50% | sell BONK 50%
 *         | wait 60s | slip 5%   (a step's chain as @solana)
 *   scan: <chains> age<=0.25h vol>=50000 usd=5 tp=2 sl=30 [show] [watch]
 *   ask / error / lookup BONK / no-trade   (no-trade: anything that isn't a plan or scan)
 * lib/askTraderCorpus.test.ts runs them all.
 */
export type TraderCase = { say: string; want: string; last?: string; note?: string };

/** A reply in the corpus's one-line form. */
export function describeReply(r: Reply): string {
  switch (r.kind) {
    case "plan":
      return (
        "plan: " +
        r.steps
          .map((s) => {
            const at = "chain" in s && s.chain ? `@${s.chain}` : "";
            switch (s.kind) {
              case "buy":
                return `buy ${s.coin}${at} $${s.usd}`;
              case "sell":
                return `sell ${s.coin}${at} ${s.pct}%`;
              case "takeProfit":
                return `tp ${s.coin}${at} ${+s.multiple.toFixed(4)}x ${s.pct}%`;
              case "stopLoss":
                return `sl ${s.coin}${at} ${s.dropPct}% ${s.pct}%`;
              case "trailing":
                return `trail ${s.coin}${at} ${s.trailPct}% ${s.pct}%`;
              case "dip":
                return `dip ${s.coin}${at} $${s.usd} -${s.dropPct}%`;
              case "timedSell":
                return `timed ${s.coin}${at} ${s.afterSeconds}s ${s.pct}%`;
              case "wait":
                return `wait ${s.seconds}s`;
            }
          })
          .join(" | ") +
        (r.slippagePct !== undefined ? ` | slip ${r.slippagePct}%` : "")
      );
    case "scan": {
      const x = r.rule;
      return `scan: ${x.chains.join(",")} age<=${+x.maxAgeHours.toFixed(4)}h${x.minAgeHours ? ` age>=${x.minAgeHours}h` : ""} vol>=${x.minVolume} usd=${x.usd}${x.takeProfit ? ` tp=${+x.takeProfit.toFixed(4)}` : ""}${x.stopLossPct ? ` sl=${x.stopLossPct}` : ""}${x.showOnly ? " show" : ""}${x.watch ? " watch" : ""}`;
    }
    case "lookup":
      return `lookup ${r.coin.toUpperCase()}`;
    default:
      return r.kind;
  }
}

/** What the reader makes of a case (the corpus's one-line form). */
export const readCase = (c: TraderCase) => describeReply(readMessage(c.say, undefined, c.last));

const B = "BONK";
const ADDR = "0x678030f7cDaD53a2283ef5CB66D7d9847B2E7777";

export const TRADER_CORPUS: TraderCase[] = [
  // ── Buys: amounts said every way ──
  { say: "buy $10 of bonk", want: `plan: buy ${B} $10` },
  { say: "buy 10$ bonk", want: `plan: buy ${B} $10` },
  { say: "buy $2.5 of bonk", want: `plan: buy ${B} $2.5` },
  { say: "buy $1k of bonk", want: `plan: buy ${B} $1000` },
  { say: "buy 0.5 dollars of bonk", want: `plan: buy ${B} $0.5` },
  { say: "buy $10 of bonk on solana", want: `plan: buy ${B}@solana $10` },
  { say: "buy $10 of pepe on bsc", want: "plan: buy PEPE@bnb $10" },
  { say: "buy $10 of $TRUMP", want: "plan: buy TRUMP $10" },
  { say: `buy $10 of ${ADDR}`, want: `plan: buy ${ADDR} $10` },
  { say: "ape 50 into bonk", want: `plan: buy ${B} $50` },

  // ── Sells: shares ──
  { say: "sell all bonk", want: `plan: sell ${B} 100%` },
  { say: "sell half my bonk", want: `plan: sell ${B} 50%` },
  { say: "sell 30% of bonk", want: `plan: sell ${B} 30%` },
  { say: "sell 75% bonk", want: `plan: sell ${B} 75%` },
  { say: "sell a quarter of my bonk", want: `plan: sell ${B} 25%` },
  { say: "sell three quarters of my bonk", want: `plan: sell ${B} 75%` },
  { say: "sell a third of my bonk", want: `plan: sell ${B} 33%` },

  // ── Take profit: multiples and percents ──
  { say: "tp bonk at 2x", want: `plan: tp ${B} 2x 100%` },
  { say: "take profit on bonk at 50%", want: `plan: tp ${B} 1.5x 100%` },
  { say: "sell bonk at +50%", want: `plan: tp ${B} 1.5x 100%` },
  { say: "sell bonk when it goes up 50%", want: `plan: tp ${B} 1.5x 100%` },
  { say: "sell bonk when it rises 50%", want: `plan: tp ${B} 1.5x 100%` },
  { say: "sell bonk when it pumps 50%", want: `plan: tp ${B} 1.5x 100%` },
  { say: "sell bonk when it gains 50%", want: `plan: tp ${B} 1.5x 100%` },
  { say: "sell bonk when it raises to 50%", want: `plan: tp ${B} 1.5x 100%`, note: "founder's wording" },
  { say: "sell bonk at 1.5x", want: `plan: tp ${B} 1.5x 100%` },
  { say: "sell bonk at 10x", want: `plan: tp ${B} 10x 100%` },
  { say: "sell half of bonk at 2x", want: `plan: tp ${B} 2x 50%` },
  { say: "sell bonk when it 3x", want: `plan: tp ${B} 3x 100%` },
  { say: "sell bonk when it triples", want: `plan: tp ${B} 3x 100%` },
  { say: "sell half bonk at 2x and the rest at 5x", want: `plan: tp ${B} 2x 50% | tp ${B} 5x 100%` },
  { say: "sell 25% of bonk at 2x, 25% at 3x and the rest at 5x", want: `plan: tp ${B} 2x 25% | tp ${B} 3x 25% | tp ${B} 5x 100%` },
  { say: "take 50% profit on bonk", want: `plan: tp ${B} 1.5x 100%` },

  // ── Stop loss ──
  { say: "stop loss bonk 30%", want: `plan: sl ${B} 30% 100%` },
  { say: "sl 30 on bonk", want: `plan: sl ${B} 30% 100%` },
  { say: "sl -30% bonk", want: `plan: sl ${B} 30% 100%` },
  { say: "set stop loss at -30% on bonk", want: `plan: sl ${B} 30% 100%` },
  { say: "sell bonk if it goes down 30%", want: `plan: sl ${B} 30% 100%` },
  { say: "sell bonk if it falls by 30%", want: `plan: sl ${B} 30% 100%` },
  { say: "sell bonk if it loses 30%", want: `plan: sl ${B} 30% 100%` },
  { say: "sell bonk when it's down 30%", want: `plan: sl ${B} 30% 100%` },
  { say: "cut my losses on bonk at 30%", want: `plan: sl ${B} 30% 100%` },
  { say: "if bonk drops 30% sell it", want: `plan: sl ${B} 30% 100%` },
  { say: "sell half bonk if it drops 30%", want: `plan: sl ${B} 30% 50%` },

  // ── Trailing stop ──
  { say: "trailing stop 20% on bonk", want: `plan: trail ${B} 20% 100%` },
  { say: "trail bonk by 20%", want: `plan: trail ${B} 20% 100%` },
  { say: "trailing sl 20% bonk", want: `plan: trail ${B} 20% 100%` },
  { say: "sell bonk if it falls 20% from the top", want: `plan: trail ${B} 20% 100%` },
  { say: "sell bonk if it drops 20% from its high", want: `plan: trail ${B} 20% 100%` },

  // ── Dip buys ──
  { say: "buy $10 of bonk if it dips 50%", want: `plan: dip ${B} $10 -50%` },
  { say: "buy $10 bonk when it drops 50%", want: `plan: dip ${B} $10 -50%` },
  { say: "buy $10 of bonk when it dips to 50%", want: `plan: dip ${B} $10 -50%`, note: "founder's wording" },
  { say: "buy the dip on bonk at -50% with $10", want: `plan: dip ${B} $10 -50%` },
  { say: "when bonk dips 50% buy $10", want: `plan: dip ${B} $10 -50%` },
  { say: "if bonk falls 50% buy 10$", want: `plan: dip ${B} $10 -50%` },
  { say: "buy $10 of bonk at a 50% dip", want: `plan: dip ${B} $10 -50%` },

  // ── Buy, then exits ──
  { say: "buy $10 of bonk and tp at 2x", want: `plan: buy ${B} $10 | tp ${B} 2x 100%` },
  { say: "buy $10 of bonk, tp 2x, sl 30%", want: `plan: buy ${B} $10 | tp ${B} 2x 100% | sl ${B} 30% 100%` },
  { say: "buy $10 bonk with tp 50% and sl 20%", want: `plan: buy ${B} $10 | tp ${B} 1.5x 100% | sl ${B} 20% 100%` },
  { say: "buy $10 of bonk sell at 2x stop loss 25%", want: `plan: buy ${B} $10 | tp ${B} 2x 100% | sl ${B} 25% 100%` },
  { say: "buy $10 of bonk and sell when it's up 50% or down 20%", want: `plan: buy ${B} $10 | tp ${B} 1.5x 100% | sl ${B} 20% 100%` },
  { say: "buy $10 of bonk, sell half at 2x, rest at 4x, stop loss 30%", want: `plan: buy ${B} $10 | tp ${B} 2x 50% | tp ${B} 4x 100% | sl ${B} 30% 100%` },
  { say: "buy $10 of bonk with a 20% trailing stop", want: `plan: buy ${B} $10 | trail ${B} 20% 100%` },

  // ── Dip, then exits from the dip price (the founder's example) ──
  { say: "buy $10 of bonk when it dips 50% and sell when it rises 50%", want: `plan: dip ${B} $10 -50% | tp ${B} 1.5x 100%` },
  { say: "buy bonk with $10 if it drops 30%, then sell at 2x", want: `plan: dip ${B} $10 -30% | tp ${B} 2x 100%` },
  { say: "buy $10 of bonk if it dips 40%, tp 2x and sl 20%", want: `plan: dip ${B} $10 -40% | tp ${B} 2x 100% | sl ${B} 20% 100%` },

  // ── Time: sell after minutes, hours, days ──
  { say: "buy $10 of bonk and sell it in 1 min", want: `plan: buy ${B} $10 | wait 60s | sell ${B} 100%` },
  { say: "buy $10 of bonk and sell after 30 seconds", want: `plan: buy ${B} $10 | wait 30s | sell ${B} 100%` },
  { say: "buy $10 of bonk and sell it after 30 mins", want: `plan: buy ${B} $10 | timed ${B} 1800s 100%` },
  { say: "buy $10 of bonk and sell after 2 hours", want: `plan: buy ${B} $10 | timed ${B} 7200s 100%` },
  { say: "buy $10 of bonk and sell in 1 day", want: `plan: buy ${B} $10 | timed ${B} 86400s 100%` },
  { say: "buy $10 of bonk, hold for 3 days then sell", want: `plan: buy ${B} $10 | timed ${B} 259200s 100%` },
  { say: "sell my bonk in 2 hours", want: `plan: timed ${B} 7200s 100%` },
  { say: "sell half my bonk after 45 minutes", want: `plan: timed ${B} 2700s 50%` },
  { say: "buy $10 of bonk, sell at 2x or after 1 day", want: `plan: buy ${B} $10 | tp ${B} 2x 100% | timed ${B} 86400s 100%` },

  // ── Slippage ──
  { say: "buy $10 of bonk with 5% slippage", want: `plan: buy ${B} $10 | slip 5%` },
  { say: "buy $10 bonk slippage 3%", want: `plan: buy ${B} $10 | slip 3%` },
  { say: "sell all bonk with 10% slip", want: `plan: sell ${B} 100% | slip 10%` },
  { say: "buy $10 of bonk, tp 2x, max slippage 15%", want: `plan: buy ${B} $10 | tp ${B} 2x 100% | slip 15%` },

  // ── "it": the coin on screen / just talked about ──
  { say: "buy 10 more", last: B, want: `plan: buy ${B} $10` },
  { say: "buy $10 more of it", last: B, want: `plan: buy ${B} $10` },
  { say: "sell half of it", last: B, want: `plan: sell ${B} 50%` },
  { say: "set tp 2x on it", last: B, want: `plan: tp ${B} 2x 100%` },
  { say: "sl 20 on this", last: B, want: `plan: sl ${B} 20% 100%` },
  { say: "sell it all at 3x", last: B, want: `plan: tp ${B} 3x 100%` },
  { say: "if it drops 30% buy 10 more", last: B, want: `plan: dip ${B} $10 -30%` },
  { say: "when it reaches 2x sell it", last: B, want: `plan: tp ${B} 2x 100%` },
  { say: "sell it in 2 hours", last: B, want: `plan: timed ${B} 7200s 100%` },

  // ── Scans: describe the coin, then exits ──
  { say: "buy $5 of a coin launched in the last 15 mins with 50k volume, sell at 2x, stop loss 30%", want: "scan: solana,base,bnb,robinhood,elysium age<=0.25h vol>=50000 usd=5 tp=2 sl=30" },
  { say: "find a solana coin under 1 hour old with 100k volume and buy $10, tp 50%", want: "scan: solana age<=1h vol>=100000 usd=10 tp=1.5 sl=30" },
  { say: "scan base for 30 minutes and buy $5 of a coin with 200k volume, sell at 3x", want: "scan: base age<=24h vol>=200000 usd=5 tp=3 sl=30 watch" },
  { say: "just show me coins launched in the last 30 min with 1m volume", want: "scan: solana,base,bnb,robinhood,elysium age<=0.5h vol>=1000000 usd=0 show" },
  { say: "buy $5 of a new coin with 1m volume and sell when it doubles, no stop loss", want: "scan: solana,base,bnb,robinhood,elysium age<=24h vol>=1000000 usd=5 tp=2" },

  // ── Not trades: never a plan ──
  { say: "what's the price of bonk", want: "lookup BONK" },
  { say: "is bonk safe", want: "lookup BONK" },
  { say: "don't sell my bonk", want: "no-trade" },
  { say: "should I buy bonk?", want: "no-trade" },
];
