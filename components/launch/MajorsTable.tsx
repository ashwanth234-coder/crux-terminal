"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CoinIcon } from "@/components/ui/CoinIcon";
import { bnbMajors, evmMajors } from "@/lib/coinMarket";
import { byRank, isRepeatMajor, isWrappedMajor } from "@/lib/majors";
import { fmtCompact, fmtPrice, SOLANA_MAJORS_LISTED, solanaCoins } from "@/lib/solanaCoins";

type Row = { key: string; href: string; chain: string; symbol: string; name: string; icon?: string; price?: number; change24h?: number; mcap?: number; liquidity?: number };

/** Discover's Majors tab: the big Solana, Base and BNB Chain coins, each once (lib/majors), live price, 24h move, market cap and liquidity (every 30 s). */
export function MajorsTable() {
  const sol = useQuery({ queryKey: ["solana-majors"], queryFn: () => solanaCoins(SOLANA_MAJORS_LISTED), refetchInterval: 30_000, staleTime: 15_000 });
  const bnb = useQuery({ queryKey: ["bnb-majors"], queryFn: bnbMajors, refetchInterval: 30_000, staleTime: 15_000 });
  const base = useQuery({ queryKey: ["base-majors"], queryFn: () => evmMajors("base"), refetchInterval: 30_000, staleTime: 15_000 });
  const rows: Row[] = [
    ...(sol.data ?? []).map((c) => ({ ...c, key: `sol:${c.mint}`, href: `/sol/${c.mint}`, chain: "Solana" })),
    ...(bnb.data ?? []).map((c) => ({ ...c, key: `bnb:${c.address}`, href: `/bnb/${c.address}`, chain: "BNB Chain" })),
    ...(base.data ?? []).map((c) => ({ ...c, key: `base:${c.address}`, href: `/base/${c.address}`, chain: "Base" })),
  ]
    .filter((c) => !isRepeatMajor(c.key))
    .map((c) => (isWrappedMajor(c.key) ? { ...c, mcap: undefined } : c))
    .sort(byRank);
  const loading = sol.isLoading && bnb.isLoading && base.isLoading;
  return (
    <div className="mt-6 overflow-x-auto rounded-2xl bg-panel">
      <table className="w-full sm:min-w-[560px] border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-dim">
            <th className="px-4 py-3 font-normal">Coin</th>
            <th className="px-4 py-3 text-right font-normal">Price</th>
            <th className="px-4 py-3 text-right font-normal">24h</th>
            <th className="px-4 py-3 text-right font-normal max-sm:hidden">Market cap</th>
            <th className="px-4 py-3 text-right font-normal max-sm:hidden">Liquidity</th>
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={5} className="px-4 py-6 text-dim">
                Loading prices…
              </td>
            </tr>
          )}
          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-6 text-dim">
                Prices are busy. Back in a moment.
              </td>
            </tr>
          )}
          {rows.map((c) => (
            <tr key={c.key} className="border-b border-line/60 last:border-0 hover:bg-tint/[0.03]">
              <td className="px-4 py-3">
                <Link href={c.href} className="flex items-center gap-3">
                  <CoinIcon src={c.icon} symbol={c.symbol} seed={c.key} className="h-9 w-9" />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium text-chrome">{c.symbol}</span>
                    <span className="block text-[13px] text-muted">
                      {c.name !== c.chain && c.name !== c.symbol && <span className="max-sm:hidden">{c.name} · </span>}
                      {c.chain}
                    </span>
                  </span>
                </Link>
              </td>
              <td className="px-4 py-3 text-right font-mono text-chrome">{c.price !== undefined ? fmtPrice(c.price) : "…"}</td>
              <td className={`px-4 py-3 text-right font-mono ${(c.change24h ?? 0) >= 0 ? "text-up" : "text-down"}`}>
                {c.change24h !== undefined ? `${c.change24h >= 0 ? "+" : ""}${c.change24h.toFixed(2)}%` : "…"}
              </td>
              <td className="px-4 py-3 text-right font-mono text-muted max-sm:hidden">{c.mcap !== undefined ? fmtCompact(c.mcap) : isWrappedMajor(c.key) ? "–" : "…"}</td>
              <td className="px-4 py-3 text-right font-mono text-muted max-sm:hidden">{c.liquidity !== undefined ? fmtCompact(c.liquidity) : "…"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
