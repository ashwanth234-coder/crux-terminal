import { Chapter } from "./Chapter";
import { CruxMark } from "./Logo";
import { IS_TESTNET } from "@/lib/network";

// What one Crux account does, in order: launch, trade, tell Crux Desk, take the profit home. One line each.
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

/** Where each card's line drops from the rail: the centre of its column (4 columns, 16px gaps). */
const drop = (i: number) => `calc((100% - 48px) / 8 + ${i} * ((100% - 48px) / 4 + 16px))`;

/**
 * One Crux account (founder 2026-12-03): the account sits on top and feeds all four cards (launch, trade, Crux Desk,
 * withdraw to your own wallet), so the page says it's one account and one balance doing everything.
 */
export function Pillars() {
  return (
    <Chapter
      id="account"
      title="One Crux account. Everything in it."
      intro="Sign in with email or Google and you get one Crux account: one balance that launches coins, trades, runs Crux Desk and pays out to your own wallet. Add money once on Base, Solana, BNB Chain or Robinhood Chain. No wallet to set up, no gas."
    >
      {/* The account: the source everything below runs from. */}
      <div className="flex justify-center">
        <span className="inline-flex items-center gap-3 rounded-full border border-signal/50 bg-signal/[0.06] px-5 py-2.5 shadow-[0_0_28px_-6px_rgba(255,85,0,0.35)]">
          <CruxMark className="crux-hover-turn h-4 w-4 text-signal" />
          <span className="text-[14px] font-medium text-chrome">Your Crux account</span>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">One balance</span>
        </span>
      </div>
      {/* The lines from the account down to each card (wide screens; stacked cards just read top to bottom). */}
      <div aria-hidden="true" className="relative hidden h-12 xl:block">
        <span className="absolute left-1/2 top-0 h-6 w-px bg-signal/50" />
        <span className="absolute top-6 h-px bg-signal/50" style={{ left: drop(0), right: drop(0) }} />
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="absolute top-6 h-6 w-px -translate-x-1/2 bg-signal/50" style={{ left: drop(i) }} />
        ))}
      </div>
      <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:mt-0 xl:grid-cols-4">
        {PILLARS.map((p) => (
          <li key={p.n} className="flex flex-col rounded-xl border border-line bg-panel p-6 transition-colors duration-150 hover:border-signal/40">
            <span className="font-mono text-[11px] text-signal">{p.n}</span>
            <h3 className="mt-4 text-[19px] font-medium text-chrome">{p.title}</h3>
            <p className="mt-3 flex-1 text-[14.5px] leading-relaxed text-muted">{p.body}</p>
            <span className="mt-6 font-mono text-[10.5px] uppercase tracking-[0.16em] text-dim">{p.tag} · same account</span>
          </li>
        ))}
      </ul>
    </Chapter>
  );
}
