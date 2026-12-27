/** The phone chart's time ranges, in seconds (0: everything). */
export const SIMPLE_RANGES = [
  { label: "1H", seconds: 3_600 },
  { label: "1D", seconds: 86_400 },
  { label: "1W", seconds: 7 * 86_400 },
  { label: "1M", seconds: 30 * 86_400 },
  { label: "All", seconds: 0 },
] as const;

const STEPS = [60, 300, 900, 3_600, 14_400, 86_400];

/** The candle size that draws `range` (or the coin's whole life, when shorter) as a smooth line: at most 300 points. */
export function simpleInterval(range: number, ageSeconds: number | null): number {
  const span = Math.min(range || Infinity, ageSeconds ?? Infinity);
  return STEPS.find((s) => span / s <= 300) ?? 86_400;
}
