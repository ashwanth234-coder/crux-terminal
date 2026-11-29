import { Chapter } from "./Chapter";
import { IS_TESTNET } from "@/lib/network";

// Money in, buying, exits, and Crux Desk: one line each.
const PILLARS = [
  IS_TESTNET
    ? { n: "01", title: "Add money once.", body: "USDC from five chains, one balance. Withdrawals only to your wallet.", tag: "One balance" }
    : { n: "01", title: "Add money once.", body: "USDC on Base or Solana, or USDT on BNB Chain. It all adds up to one balance, in your own wallets.", tag: "One balance" },
  IS_TESTNET
    ? { n: "02", title: "Buy on any chain.", body: "Buy any Crux coin from Ethereum, Solana, BNB Chain or Arbitrum.", tag: "No bridges" }
    : { n: "02", title: "Buy on any chain.", body: "Base, Solana and BNB Chain coins from that one balance. Cash on another chain? Crux moves it first, in seconds.", tag: "No bridges" },
  { n: "03", title: "Set your exits.", body: "Take profit and stop loss on any coin you hold. They keep working with the page closed.", tag: "Always on" },
  { n: "04", title: "Let Crux look.", body: "Tell Crux Desk what you want. A scan checks new coins for you and buys only one that passes.", tag: "Crux Desk" },
];

/** The CRUX Account: add money, buy, exits, Crux Desk, in four cards. */
export function Pillars() {
  return (
    <Chapter id="account" title="One balance. Every coin." intro="Sign in with email or Google. No wallet to set up, no gas. Withdrawals only go to your own wallet.">
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PILLARS.map((p) => (
          <li key={p.n} className="flex flex-col rounded-xl border border-line bg-panel p-6">
            <span className="font-mono text-[11px] text-signal">{p.n}</span>
            <h3 className="mt-4 text-[19px] font-medium text-chrome">{p.title}</h3>
            <p className="mt-3 flex-1 text-[14.5px] leading-relaxed text-muted">{p.body}</p>
            <span className="mt-6 font-mono text-[10.5px] uppercase tracking-[0.16em] text-dim">{p.tag}</span>
          </li>
        ))}
      </ul>
    </Chapter>
  );
}
