import { ConvergeRibbon } from "./ConvergeRibbon";
import { EnterCrux } from "./EnterCrux";
import { HolidayNote } from "./Holiday";

/** The close: one line, the liquid-chrome strands converging, and the one way in. */
export function FinalCta() {
  return (
    <section aria-labelledby="close-title" className="relative overflow-hidden border-t border-line">
      <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[28rem] w-[60rem] max-w-[140%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,90,10,0.14),transparent)]" />
      <div className="reveal relative mx-auto flex max-w-[1440px] flex-col gap-8 px-4 py-20 sm:px-8 lg:flex-row lg:items-center lg:gap-12 lg:px-12 lg:py-28">
        <h2 id="close-title" className="shrink-0 font-display text-[clamp(2.1rem,4vw,3.4rem)] text-bright">
          The trading account
          <br />
          <span className="text-sheen">for onchain markets.</span>
        </h2>
        <ConvergeRibbon className="h-[150px] w-full min-w-0 lg:h-[200px] lg:flex-1" />
        {/* The beam out of the ribbon's core crosses the gap and lights the button (ConvergeRibbon adds beam-hit). */}
        <div data-beam-target className="relative shrink-0">
          <span aria-hidden="true" className="beam-bridge pointer-events-none absolute right-full top-1/2 hidden h-[2px] w-12 -translate-y-1/2 lg:block" />
          <EnterCrux href="/account" label="Open an account" />
        </div>
      </div>
      <HolidayNote />
    </section>
  );
}
