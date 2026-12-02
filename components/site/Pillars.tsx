import { Chapter } from "./Chapter";
import { IS_TESTNET } from "@/lib/network";

// What one account does, in order: launch, trade, tell Crux Desk, take the profit home. One line each.
const PILLARS = [
  IS_TESTNET
    ? { n: "01", title: "Launch a coin.", body: "Free, no gas. Name it and it trades from the first second.", tag: "Launchpad" }
    : { n: "01", title: "Launch a coin.", body: "Free, no gas. Pair it with ETH or dollars. Early buyers pay a fee that falls to 1%, and you choose where it goes.", tag: "Launchpad" },
  IS_TESTNET
    ? { n: "02", title: "Trade any coin.", body: "Buy any Crux coin from one balance, with take profit and stop loss.", tag: "Terminal" }
    : { n: "02", title: "Trade any coin.", body: "Base, Solana, BNB Chain and Robinhood Chain coins from one balance. Live charts, one-tap buys and sells, take profit and stop loss.", tag: "Terminal" },
  { n: "03", title: "Tell Crux what to trade.", body: "Type it in plain words. Crux Desk finds the coin, checks it, and nothing trades until you confirm.", tag: "Crux Desk" },
  { n: "04", title: "Take your profit home.", body: "Withdraw to the wallet linked to your account. For your safety, money can only ever go there.", tag: "Your wallet" },
];

/** The CRUX Account: launch, trade, Crux Desk, withdraw to your own wallet, in four cards. */
export function Pillars() {
  return (
    <Chapter id="account" title="One balance. Every coin." intro="Sign in with email or Google. Add money once on Base, Solana, BNB Chain or Robinhood Chain. No wallet to set up, no gas.">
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
