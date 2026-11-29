import type { Metadata } from "next";
import { V4Create } from "@/components/launch/V4Create";

// The site's launch form on Base mainnet (lib/site LAUNCH_HREF).
export const metadata: Metadata = { title: "Launch a coin · Crux", description: "Launch a coin on Base from your Crux account: free, paired with ETH or dollars, a 5afe address, an early buyers' fee you direct and liquidity locked forever." };

export default function LaunchNewPage() {
  return <V4Create />;
}
