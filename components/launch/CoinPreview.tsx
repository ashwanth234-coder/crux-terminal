/**
 * The coin being launched, as it fills in (founder 2026-12-11: the launch page "attractive, aesthetic yet casino
 * vibe"): a gold-rimmed chip with the picture or the ticker, then its ticker and name. Only what the creator typed.
 */
export function CoinPreview({ name, symbol, image }: { name: string; symbol: string; image: string }) {
  const pic = /^https:\/\//.test(image) ? image : "";
  const tick = symbol.trim().toUpperCase();
  return (
    <div className="flex flex-col items-center gap-2" aria-label="Your coin, as it will look">
      <div className="coin-stage relative">
      <div className="coin-chip coin-3d relative grid h-24 w-24 shrink-0 place-items-center rounded-full p-[3px] md:h-28 md:w-28">
        <div className="coin-chip-face relative grid h-full w-full place-items-center overflow-hidden rounded-full">
          {pic ? (
            // eslint-disable-next-line @next/next/no-img-element -- the creator's own picture, any host
            <img src={pic} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className={`font-display font-semibold text-gold ${tick.length > 4 ? "text-[15px]" : "text-[22px]"}`}>{tick ? tick.slice(0, 6) : "?"}</span>
          )}
          <span aria-hidden="true" className="coin-chip-shine pointer-events-none absolute inset-0 rounded-full" />
        </div>
      </div>
      <span aria-hidden="true" className="coin-floor" />
      </div>
      <div className="max-w-[9rem] text-center leading-tight">
        <p className="truncate font-mono text-[13px] text-bright">{tick ? `$${tick}` : "$TICKER"}</p>
        <p className="truncate text-[12px] text-muted">{name.trim() || "Your coin"}</p>
      </div>
    </div>
  );
}
