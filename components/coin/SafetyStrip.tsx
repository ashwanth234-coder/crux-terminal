"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { isCruxV4Coin, useHolders, type CheckChain } from "@/hooks/useBuyCheck";
import { useCoinCreator } from "@/hooks/useCoinCreator";
import { relay } from "@/hooks/useSolanaTrading";
import { solanaFacts } from "@/lib/coinScan";
import { evmSafety } from "@/lib/tokenSafety";
import { insiderWarning, RISKY, stripOf, type Liquidity } from "@/lib/safetyStrip";
import { creatorSoldOut, rugSigns, type RugFacts } from "@/lib/rugSigns";
import { evmRugFacts } from "@/lib/evmRug";
import type { CoinTrade } from "@/lib/coinMarket";
import type { LaunchHistory } from "@/lib/launchHistory";
import type { ChartNetwork } from "@/lib/solanaCoins";

const CHECK: Record<ChartNetwork, CheckChain> = { solana: "solana", bsc: "bnb", base: "base", robinhood: "robinhood", elysium: "elysium" };

/** The dev's share and whether the pool's money is locked, from the free sources the buy check already reads. */
function useOwnership(network: ChartNetwork, token: string) {
  return useQuery({
    queryKey: ["coin-ownership", network, token],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<{ devPct?: number; liquidity?: Liquidity; rug?: RugFacts }> => {
      if (network === "solana") {
        const f = await solanaFacts(token);
        // pump.fun coins: the launch curve holds the money until graduation, then the new pool's shares are burned.
        const liquidity: Liquidity | undefined = token.endsWith("pump") ? { kind: "locked", why: "pump.fun coin: its pool money can't be pulled by anyone" } : undefined;
        return { devPct: f?.creatorPct, liquidity, rug: f ? { organicPct: f.organicPct, volume1h: f.volume1h, createdAt: f.createdAt, graduatedAt: f.graduatedAt } : undefined };
      }
      if (network === "base" && (await isCruxV4Coin(token))) return { liquidity: { kind: "locked", why: "Crux launch: its pool money is locked forever" } };
      if (network === "elysium") return {}; // no scanner covers Elysium yet
      const s = (await evmSafety(network, [token]))[token.toLowerCase()];
      // Before anyone has bought, the creator "holds 100%": not a sign of anything.
      return { devPct: s && (s.holders ?? 0) >= 2 ? s.creatorPct : undefined, liquidity: s?.lpLockedPct !== undefined ? { kind: "pct", pct: s.lpLockedPct } : undefined };
    },
  });
}

/**
 * Five numbers a trader checks before buying, under the coin's name: how much the 10 biggest wallets and the dev hold,
 * how much snipers grabbed in the first seconds, whether wallets look bundled, and whether the pool money is locked.
 * Amber when it's worth a second look. A check that couldn't be made takes no room of its own: one quiet line says how
 * many are missing and names them (never guessed, never silently dropped).
 */
export function SafetyStrip({ network, token, trades, startedAt, supply, card = false }: { network: ChartNetwork; token: string; trades: readonly CoinTrade[]; startedAt?: number; supply: number; /** Phones: one check per line on a card. */ card?: boolean }) {
  const holders = useHolders(CHECK[network], token);
  const own = useOwnership(network, token);
  const creator = useCoinCreator(network, token);
  // The launch phase's trades (shared with the chart's read): the only ones that reach a Solana coin's first seconds.
  const launch = useQuery({
    queryKey: ["launch-history", network, token],
    enabled: network === "solana",
    staleTime: 10_000,
    queryFn: () => relay<LaunchHistory>("/v1/launch-history", { chain: network, coin: token }),
  });
  const all = useMemo(() => {
    const l = launch.data && !launch.data.loading && !launch.data.none ? launch.data.trades : [];
    return l.length ? [...trades, ...l] : trades;
  }, [trades, launch.data]);
  // A coin that launched on pump.fun (its launch history says so) and left the curve: its pool shares are burned, so
  // its money can't be pulled. (Only coins whose address ends in "pump" were known before: $PQC showed "—", 2026-12-03.)
  const pumpLaunched = launch.data?.source === "pump.fun";
  const ownLiquidity = own.data?.liquidity;
  const liquidity = useMemo<Liquidity | undefined>(
    () => ownLiquidity ?? (pumpLaunched ? { kind: "locked", why: "pump.fun coin: its pool money can't be pulled by anyone" } : undefined),
    [ownLiquidity, pumpLaunched],
  );
  const s = useMemo(
    () => stripOf({ holders: holders.data, devPct: own.data?.devPct, trades: all, startedAt, supply, creator, liquidity }),
    [holders.data, own.data, all, startedAt, supply, creator, liquidity],
  );
  // Rug signs (lib/rugSigns): one red line under the numbers, only when there are any. BNB Chain, Base and Robinhood
  // Chain coins: read from their markets (lib/evmRug), every 2 minutes.
  const evm = useQuery({
    queryKey: ["evm-rug", network, token],
    enabled: network !== "solana",
    staleTime: 120_000,
    refetchInterval: 120_000,
    queryFn: () => evmRugFacts(network as "bsc" | "base" | "robinhood", token),
  });
  const solSold = useMemo(() => (network === "solana" && launch.data && !launch.data.loading && !launch.data.none ? creatorSoldOut(all, creator) : null), [network, launch.data, all, creator]);
  const sold = network === "solana" ? solSold : (evm.data?.creatorSold ?? null);
  const rug = useMemo(() => (network === "solana" ? rugSigns({ ...own.data?.rug, creatorSold: solSold }) : evm.data ? rugSigns(evm.data) : []), [network, own.data?.rug, solSold, evm.data]);
  const sn = s.snipers;
  const insider = insiderWarning(s);
  const p = (v: number) => `${v >= 10 ? v.toFixed(0) : v.toFixed(1)}%`;
  const liq = s.liquidity;
  const reading = holders.isPending || own.isPending;
  const unknown = [s.top10 === undefined && "Top 10 hold", !sold && s.dev === undefined && "Creator holds", !sn && "Early bots", !s.bundle && "Bought together", !liq && "Pool lock"].filter((x) => x !== false);
  const none = unknown.length === 5;
  return (
    <div className={card ? "overflow-hidden rounded-2xl bg-panel" : ""}>
    {card && <h2 className="px-4 pt-4 text-[17px] font-medium text-chrome">Before you buy</h2>}
    <dl aria-label="Who holds this coin" className={card ? "px-4 py-2 [&>div]:justify-between [&>div]:py-2 [&_dd]:text-[15px] [&_dd]:font-medium [&_dt]:text-[15px]" : "flex flex-wrap gap-x-5 gap-y-1 px-4 pb-3 text-[13px] sm:px-5"}>
      {s.top10 !== undefined && <Item label="Top 10 hold" title="How much the 10 biggest wallets hold (pools left out)" value={p(s.top10)} risky={s.top10 >= RISKY.top10} />}
      {sold ? (
        <Item label="Creator holds" title="The creator bought at launch and has sold it all" value="sold out" risky danger />
      ) : (
        s.dev !== undefined && <Item label="Creator holds" title="How much the coin's creator still holds" value={p(s.dev)} risky={s.dev >= RISKY.dev} />
      )}
      {sn && <Item
        label="Early bots"
        title={
          !sn.wallets
              ? "No wallet bought in the first 15 seconds of trading"
              : sn.among !== undefined
                ? `${sn.wallets} wallets bought in the first 15 seconds of trading. Among the ${sn.among} biggest holders now, they hold ${p(sn.pct)} of the coin (smaller holdings aren't counted).`
                : `${sn.wallets} wallets bought in the first 15 seconds of trading, and still hold about ${p(sn.pct)} of the coin (what they bought less what they sold).`
        }
        value={!sn.wallets ? "none" : sn.among !== undefined && sn.pct < 0.05 ? `${sn.wallets} · none in top ${sn.among}` : `${sn.wallets} · hold ${p(sn.pct)}`}
        risky={sn.pct >= RISKY.snipers}
      />}
      {s.bundle && <Item
        label="Bought together"
        title="Many wallets holding almost the same amount: likely one buyer split across wallets"
        value={s.bundle.wallets ? `${p(s.bundle.pct)} · ${s.bundle.wallets}` : "none"}
        risky={!!s.bundle.wallets}
      />}
      {liq && <Item
        label="Pool lock"
        title={liq.kind === "locked" ? liq.why : "Share of the pool's money that can't be pulled out"}
        value={liq.kind === "locked" ? "Locked" : liq.pct >= 99.5 ? "Locked" : liq.pct < 0.5 ? "Not locked" : `${p(liq.pct)} locked`}
        risky={liq.kind === "pct" && liq.pct < RISKY.liquidityPct}
      />}
      {!none && !reading && unknown.length > 0 && (
        <div title={`Couldn't be checked for this coin: ${unknown.join(", ")}`} className="text-[12px] text-dim">
          <dt className="inline !text-[12px]">Not known: </dt>
          <dd className="inline !text-[12px] !font-normal">{unknown.map((u) => u.toLowerCase()).join(", ")}</dd>
        </div>
      )}
      {none && (
        <div className="text-[12px] text-dim">
          <dt className="sr-only">Holder checks</dt>
          <dd className="!text-[13px] !font-normal">{reading ? "Checking who holds this coin…" : network === "elysium" ? "Holder checks aren't available on Elysium yet. Buy only what you can lose." : "Nobody could check who holds this coin yet. Buy only what you can lose."}</dd>
        </div>
      )}
    </dl>
    {insider && (
      <p role="alert" className={`flex items-baseline gap-2 border-t px-4 py-1.5 text-[13px] sm:px-5 ${insider.danger ? "border-down/20 bg-down/[0.06] text-down" : "border-gold/20 bg-gold/[0.06] text-gold"}`}>
        <span className="shrink-0 text-[12px] font-semibold">Insider buying</span>
        <span className="opacity-90">{insider.text}</span>
      </p>
    )}
    {rug.length > 0 && (
      <p role="alert" className="flex items-baseline gap-2 border-t border-down/20 bg-down/[0.06] px-4 py-1.5 text-[13px] text-down sm:px-5">
        <span className="shrink-0 font-semibold text-[12px]">Rug signs</span>
        <span className="text-down/90">{rug.join(" · ")}</span>
      </p>
    )}
    </div>
  );
}

function Item({ label, value, title, risky, danger }: { label: string; value: string; title: string; risky: boolean; danger?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5" title={title}>
      <dt className="font-sans text-[12px] text-muted">{label}</dt>
      <dd className={`font-semibold ${danger ? "text-down" : risky ? "text-gold" : "text-chrome"}`}>{value}</dd>
    </div>
  );
}
