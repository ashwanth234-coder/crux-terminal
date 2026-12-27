/**
 * The Crux signature: the mark's four arms are apart while an order is on its way, and meet when the chain confirms it.
 * "sending" breathes, "sent" waits close together, "done" joins and lights the diamond in the side's colour. It must
 * only ever be "done" for something that really happened, so a trader can read it as fact.
 */
export type FillState = "sending" | "sent" | "done";

// One arm of CRUX_MARK_PATH (components/site/Logo), top left; the other three are quarter turns of it.
const ARM = "M2 2 H6 L12 8 V9.8 L9.8 12 H8 L2 6 Z";

export function FillMark({ state, side = "buy", className = "h-10 w-10" }: { state: FillState; side?: "buy" | "sell"; className?: string }) {
  return (
    <svg viewBox="-3 -3 30 30" className={`fill-mark shrink-0 overflow-visible ${className}`} data-state={state} aria-hidden="true">
      {[0, 90, 180, 270].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 12 12)`}>
          <path className="fill-arm" d={ARM} fill="var(--color-signal)" />
        </g>
      ))}
      <path className={`fill-core ${side === "buy" ? "text-up" : "text-down"}`} d="M12 9.8 L14.2 12 L12 14.2 L9.8 12 Z" fill="currentColor" />
    </svg>
  );
}
