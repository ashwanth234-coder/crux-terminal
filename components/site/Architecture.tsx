import { Chapter } from "./Chapter";
import { CruxMark } from "./Logo";

/**
 * How a Crux account works, as four layers a broker would recognise (2026-12-23): fund, hold, execute, withdraw. One
 * thin rail joins them; the account layer is the only one in orange. Everything here is live today.
 */
const LAYERS: { n: string; layer: string; title: string; body: string; points: string[]; core?: boolean }[] = [
  {
    n: "01",
    layer: "Fund",
    title: "Deposit",
    body: "Add money from any supported network or wallet.",
    points: ["Base, Solana, BNB Chain, Robinhood Chain, Elysium", "Lands in one balance"],
  },
  {
    n: "02",
    layer: "Hold",
    title: "Unified balance",
    body: "One balance in dollars across every network.",
    points: ["Trade, launch and run Crux Desk from it", "Topped up across networks automatically"],
    core: true,
  },
  {
    n: "03",
    layer: "Execute",
    title: "Smart routing",
    body: "Each order goes to the best venue on its network.",
    points: ["Network fees covered", "Slippage set for you"],
  },
  {
    n: "04",
    layer: "Withdraw",
    title: "Self-custody exit",
    body: "Take money out any time, to your own wallet.",
    points: ["Only to the wallet linked to your account", "Verified, public contracts"],
  },
];

export function Architecture() {
  return (
    <Chapter
      id="how"
      title="One account. Four layers."
      intro="The plumbing a modern broker runs on, rebuilt onchain and kept out of your way. You see a balance and a trade button; Crux handles the rest."
    >
      <div className="relative">
        {/* The rail joining the four layers (wide screens). */}
        <span aria-hidden="true" className="absolute left-0 right-0 top-[22px] hidden h-px bg-gradient-to-r from-line-2 via-signal/60 to-line-2 lg:block" />
        <ol className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {LAYERS.map((l) => (
            <li key={l.n} className="flex flex-col">
              <span
                className={`relative z-10 grid h-11 w-11 place-items-center rounded-full border font-mono text-[11px] ${
                  l.core ? "border-signal bg-signal text-on-signal glow-signal" : "border-line-2 bg-void text-muted"
                }`}
              >
                {l.core ? <CruxMark className="h-4 w-4" /> : l.n}
              </span>
              <div className={`mt-5 flex flex-1 flex-col rounded-lg border p-6 ${l.core ? "border-signal/50 bg-signal/[0.04]" : "border-line bg-panel"}`}>
                <span className={`font-mono text-[10.5px] uppercase tracking-[0.18em] ${l.core ? "text-signal" : "text-dim"}`}>{l.layer}</span>
                <h3 className="mt-3 text-[20px] font-semibold tracking-[-0.015em] text-bright">{l.title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{l.body}</p>
                <ul className="mt-5 space-y-2 border-t border-line pt-4">
                  {l.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-[13px] leading-snug text-chrome/90">
                      <span aria-hidden="true" className={`mt-[7px] h-1 w-1 shrink-0 rounded-full ${l.core ? "bg-signal" : "bg-muted"}`} />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Chapter>
  );
}
