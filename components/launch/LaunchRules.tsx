/**
 * What a creator chooses, and what locks the moment the coin launches. Every line is what the live contracts do
 * (crux-contracts src/launch/v4: CruxV4Locker never removes liquidity, CruxLaunchToken mints once, CruxV4Hook and the
 * locker keep each coin's fees as they were at launch; checked 2026-12-27). Change a line only with the contracts.
 */
const CHOOSE = ["Its name, ticker and picture", "ETH or dollars as its pair", "An extra fee for early buyers, or none", "Where that early fee goes", "Your own first buy, or none"];
const LOCKED = [
  ["The liquidity", "It can be added to, never taken out"],
  ["The number of coins", "All made at launch, and no one can print more"],
  ["The fees", "The 1% trading fee, the early fee and who gets what share"],
] as const;

const Lock = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="9" rx="2.5" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

export function LaunchRules() {
  return (
    <div>
      <div className="relative grid gap-2 md:grid-cols-2">
        <div className="rounded-[28px] bg-panel p-6 pb-12 md:p-9 md:pr-16">
          <h3 className="text-[24px] font-medium tracking-[-0.03em] text-chrome md:text-[28px]">You choose</h3>
          <p className="mt-1 text-[15px] text-muted">Before you launch</p>
          <ul className="mt-6 space-y-3 text-[16px] text-chrome">
            {CHOOSE.map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="h-2 w-2 shrink-0 rounded-full bg-chrome/40" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-[28px] bg-panel-2 p-6 pt-12 md:p-9 md:pl-16">
          <h3 className="text-[24px] font-medium tracking-[-0.03em] text-chrome md:text-[28px]">Then it locks</h3>
          <p className="mt-1 text-[15px] text-muted">From the moment it launches, for good</p>
          <ul className="mt-6 space-y-4">
            {LOCKED.map(([k, v]) => (
              <li key={k}>
                <span className="block text-[16px] font-medium text-chrome">{k}</span>
                <span className="block text-[15px] leading-snug text-muted">{v}</span>
              </li>
            ))}
          </ul>
        </div>
        <span className="absolute left-1/2 top-1/2 hidden h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-chrome text-void ring-8 ring-void md:grid">
          <Lock />
        </span>
      </div>
      <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-muted">
        What can still change: the price, which can fall to nothing like any coin&apos;s. The creator can pass their share of the fees to another wallet. Crux can change the settings for future coins, never for one that has launched.
      </p>
    </div>
  );
}
