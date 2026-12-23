import { useSyncExternalStore } from "react";

/**
 * The holiday season (founder 2026-12-23): a few quiet touches on the home page, top bar and Crux Desk greeting,
 * from 20 December to 2 January in the visitor's own time. Never on the trading screens, no red/green, no motion
 * beyond one soft twinkle. Switches itself off: nothing to remove by hand.
 */
export function isHolidaySeason(d: Date = new Date()): boolean {
  const m = d.getMonth();
  const day = d.getDate();
  return (m === 11 && day >= 20) || (m === 0 && day <= 2);
}

const noop = () => () => {};
/** Client only (false on the server and in the first paint), so a page cached before or after the season never sticks. */
export function useHolidaySeason(): boolean {
  return useSyncExternalStore(noop, () => isHolidaySeason(), () => false);
}
