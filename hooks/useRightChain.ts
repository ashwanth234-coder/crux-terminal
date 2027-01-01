"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { chainOfCoin, type CoinChain } from "@/lib/bnbCoins";
import { coinHref } from "@/lib/coinHref";

/**
 * A coin page opened on the wrong chain (an old link, or an address pasted into the page's own) moves to the chain the
 * coin is on. `missing`: this chain has no market for it. True while it's looking or moving.
 */
export function useRightChain(here: CoinChain, address: string, missing: boolean): boolean {
  const router = useRouter();
  const found = useQuery({ queryKey: ["coin-chain", here, address.toLowerCase()], queryFn: () => chainOfCoin(address, here), enabled: missing, staleTime: 60_000, retry: 1 });
  const to = missing && found.data && found.data !== here ? coinHref({ chain: found.data, address }) : null;
  useEffect(() => {
    if (to) router.replace(to);
  }, [to, router]);
  return missing && (found.isPending || to !== null);
}
