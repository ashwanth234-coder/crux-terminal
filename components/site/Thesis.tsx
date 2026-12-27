import { Chapter } from "./Chapter";

/**
 * Where finance is going (2026-12-23): digital dollars, AI-managed trading, tokenized markets, and what Crux has of
 * each today. Hairline columns, no cards: the argument, said once. Anything not live is marked as next.
 */
const ROWS: { n: string; label: string; title: string; body: string; live: boolean; status: string }[] = [
  {
    n: "01",
    label: "Digital dollars",
    title: "Your balance, in dollars.",
    body: "Money you add from any supported network counts as one balance in dollars. No converting, no switching networks, no stranded funds.",
    live: true,
    status: "Live",
  },
  {
    n: "02",
    label: "AI trading",
    title: "Software that trades on your terms.",
    body: "Crux Desk turns a plain-language instruction into a checked, sized order with take profit and stop loss, and runs it only after you approve.",
    live: true,
    status: "Live",
  },
  {
    n: "03",
    label: "Tokenization",
    title: "Every onchain market, one account.",
    body: "Coins across five networks, from launch to listing, plus tokenized stocks and ETFs like NVIDIA, Apple and the S&P 500, open 24/7. More real-world assets are next.",
    live: true,
    status: "Live",
  },
];

export function Thesis() {
  return (
    <Chapter
      id="thesis"
      title={
        <>
          Built for where
          <br />
          finance is going.
        </>
      }
      intro="Money is moving onchain: dollars that settle in seconds, markets that never close, and software that trades for you. Crux puts all three in one account."
    >
      <ol className="grid border-t border-line md:grid-cols-3">
        {ROWS.map((r, i) => (
          <li key={r.n} className={`flex flex-col border-b border-line py-8 md:border-b-0 md:py-10 ${i > 0 ? "md:border-l md:pl-8" : ""} ${i < 2 ? "md:pr-8" : ""}`}>
            <span className="flex items-center justify-between gap-3 font-mono text-[10.5px] uppercase tracking-[0.18em]">
              <span className="text-muted">
                <span className="text-signal">{r.n}</span>
                <span className="mx-2 text-line-2">/</span>
                {r.label}
              </span>
              <span className={`flex shrink-0 items-center gap-1.5 ${r.live ? "text-up" : "text-dim"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${r.live ? "bg-up" : "border border-dim"}`} />
                {r.status}
              </span>
            </span>
            <h3 className="mt-6 text-[24px] font-semibold leading-tight tracking-[-0.02em] text-bright md:text-[26px]">{r.title}</h3>
            <p className="mt-3 max-w-sm text-[15px] leading-relaxed text-muted">{r.body}</p>
          </li>
        ))}
      </ol>
    </Chapter>
  );
}
