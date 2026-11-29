import { Chapter } from "./Chapter";
import { IS_TESTNET } from "@/lib/network";

// What keeps a first-timer safe, in four short claims (each one is in the product today).
const PARTS = [
  { n: "01", title: "Checked before you buy.", body: "Every coin page and every Crux Desk scan checks the coin first: can it be sold, is there a tax, can more be printed.", tag: "Coin checks" },
  { n: "02", title: "Nothing trades without you.", body: "Crux Desk shows you the plan, then waits. A trade only happens when you confirm it.", tag: "Confirm first" },
  { n: "03", title: "Told when the creator sells.", body: "Hold a coin and Crux tells you the moment its creator sells. You decide what to do.", tag: "Creator alerts" },
  { n: "04", title: "Your money, your wallet.", body: "Sign in with email or Google. Money only ever leaves to the wallet you choose.", tag: "Your own wallets" },
];

const FACTS = [
  { value: IS_TESTNET ? "5" : "3", label: "chains live" },
  { value: "$0", label: "gas to pay" },
  { value: "0.5 s", label: "Base trades to your chart" },
  { value: "24/7", label: "exits, page closed or not" },
];

/** Built for first-timers: four safety claims and the numbers. */
export function OnBase() {
  return (
    <Chapter id="base" title="Built for your first trade." intro="Crux checks the coin, shows you the plan and waits for you. Built on Base.">
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PARTS.map((p) => (
          <li key={p.n} className="flex flex-col rounded-xl border border-line bg-panel p-6">
            <span className="font-mono text-[11px] text-signal">{p.n}</span>
            <h3 className="mt-4 text-[19px] font-medium text-chrome">{p.title}</h3>
            <p className="mt-3 flex-1 text-[14.5px] leading-relaxed text-muted">{p.body}</p>
            <span className="mt-6 font-mono text-[10.5px] uppercase tracking-[0.16em] text-dim">{p.tag}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-10 grid grid-cols-2 border-t border-line md:grid-cols-4">
        {FACTS.map((f) => (
          <div key={f.label} className="border-b border-line py-6 pr-4 md:border-b-0">
            <dt className="sr-only">{f.label}</dt>
            <dd className="font-display text-[clamp(2rem,3.4vw,2.8rem)] text-bright">{f.value}</dd>
            <dd className="mt-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-dim">{f.label}</dd>
          </div>
        ))}
      </dl>
    </Chapter>
  );
}
