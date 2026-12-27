"use client";

import { useHolidaySeason } from "@/lib/holiday";

/** The hero pill's words: a holiday greeting in the season (lib/holiday), the usual line otherwise. */
export function HeroPillText({ testnet }: { testnet: boolean }) {
  const holiday = useHolidaySeason();
  if (testnet) return <>Testnet</>;
  // On a phone the greeting alone, so the pill stays on one line.
  return holiday ? (
    <>
      Happy holidays from Crux<span className="hidden sm:inline"> · New: stocks and ETFs</span>
    </>
  ) : (
    <>New: stocks and ETFs, 24/7</>
  );
}

/** A small gold star beside the logo's X in the season; nothing otherwise. */
export function HolidaySparkle() {
  const holiday = useHolidaySeason();
  if (!holiday) return null;
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className="holiday-sparkle pointer-events-none absolute -right-[7px] -top-[6px] h-[7px] w-[7px] text-gold">
      <path d="M6 0 L7.1 4.9 L12 6 L7.1 7.1 L6 12 L4.9 7.1 L0 6 L4.9 4.9 Z" fill="currentColor" />
    </svg>
  );
}

/** One warm line under the home page's close, in the season only. */
export function HolidayNote() {
  const holiday = useHolidaySeason();
  if (!holiday) return null;
  return (
    <p className="relative mx-auto max-w-[1440px] px-4 pb-10 text-center text-[13px] text-muted sm:px-8 lg:px-12">
      Trade safe over the holidays. Crux runs 24/7, so you don&apos;t have to.
    </p>
  );
}
