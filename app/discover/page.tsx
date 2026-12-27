import type { Metadata } from "next";
import { LaunchesFeed } from "@/components/launch/LaunchesFeed";
import { TokenList } from "@/components/launch/TokenList";
import { V9_ON } from "@/lib/v9";

export const metadata: Metadata = {
  title: "Markets · Crux",
  description: "Live prices for big coins on Solana, Base and BNB Chain, brand-new coins, coins launched on Crux, and stock tokens.",
};

export default function DiscoverPage() {
  return V9_ON ? <TokenList /> : <LaunchesFeed />;
}
