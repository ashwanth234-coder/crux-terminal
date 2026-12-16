/**
 * How a launch works, where it matters: beside the launch form (founder 2026-12-03: moved off the landing page). Three
 * steps, then the promises every launch keeps, shown again as badges right above the Launch button.
 */
const STEPS = [
  { name: "Launch", body: "Name it and pair it with ETH or dollars. Free: Crux pays the network fee. Its address ends in 5afe, so fakes are easy to spot.", fact: "Free" },
  {
    name: "Early fee",
    body: "Buyers in the first minutes pay an extra fee that falls to the normal 1%. You choose where it goes: to you, to its locked money for trading, or to your holders.",
    fact: "Bots that rush in pay more",
  },
  { name: "Trade everywhere", body: "Its market on Base opens the moment it launches, and the money behind it is locked forever. Anyone can buy it on Crux from the first second.", fact: "Locked forever" },
] as const;

export const LAUNCH_PROMISES = ["Liquidity locked forever", "A 5afe address", "Early-buyer fee", "ETH or dollars", "Rules can never change"] as const;

function Steps() {
  return (
    <ol className="space-y-4">
      {STEPS.map((s, i) => (
        <li key={s.name} className="flex gap-3">
          <span className="mt-0.5 font-mono text-[11px] text-signal">{String(i + 1).padStart(2, "0")}</span>
          <span>
            <span className="block text-[14px] font-medium text-chrome">{s.name}</span>
            <span className="mt-1 block text-[13px] leading-relaxed text-muted">{s.body}</span>
            <span className="mt-1.5 block font-mono text-[10.5px] uppercase tracking-[0.14em] text-dim">{s.fact}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The steps: a column beside the form on wide screens, a fold-out above it on phones. */
export function LaunchGuide({ variant }: { variant: "aside" | "fold" | "strip" }) {
  if (variant === "strip") {
    // Wide screens: the three steps side by side under the title.
    return (
      <ol id="how-it-works" aria-label="How a launch works" className="mt-8 hidden gap-4 lg:grid lg:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.name} className="rounded-xl border border-line bg-panel/60 p-4">
            <span className="flex items-center justify-between">
              <span className="text-[14px] font-medium text-chrome">{s.name}</span>
              <span className="font-mono text-[11px] text-signal">{String(i + 1).padStart(2, "0")}</span>
            </span>
            <span className="mt-1.5 block text-[13px] leading-relaxed text-muted">{s.body}</span>
            <span className="mt-2 block font-mono text-[10.5px] uppercase tracking-[0.14em] text-dim">{s.fact}</span>
          </li>
        ))}
      </ol>
    );
  }
  if (variant === "fold") {
    return (
      <details id="how-it-works" className="group mt-5 rounded-lg border border-line px-4 py-3 lg:hidden">
        <summary className="cursor-pointer list-none text-[13px] text-chrome marker:hidden">
          How a launch works <span className="text-dim group-open:hidden">· 3 steps</span>
        </summary>
        <div className="mt-4">
          <Steps />
        </div>
      </details>
    );
  }
  return (
    <aside id="how-it-works" aria-label="How a launch works" className="hidden scroll-mt-24 lg:block">
      <div className="sticky top-24 rounded-xl border border-line bg-panel p-5">
        <p className="mb-4 text-[11px] uppercase tracking-[0.16em] text-dim">How a launch works</p>
        <Steps />
      </div>
    </aside>
  );
}

/** What every launch guarantees, as badges just above the Launch button (where a creator hesitates). */
export function LaunchPromises() {
  return (
    <ul aria-label="What every launch guarantees" className="flex flex-wrap gap-1.5">
      {LAUNCH_PROMISES.map((t) => (
        <li key={t} className="inline-flex items-center gap-1.5 rounded-[4px] border border-line-2 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-chrome/80">
          <span className="h-1.5 w-1.5 rounded-full bg-up" aria-hidden="true" />
          {t}
        </li>
      ))}
    </ul>
  );
}
