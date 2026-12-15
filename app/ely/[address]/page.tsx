import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAddress } from "viem";
import { ElysiumCoinPage } from "@/components/elysium/ElysiumCoinPage";

export const metadata: Metadata = {
  title: "Elysium coin · Crux",
  description: "Buy and sell this Elysium coin from your one Crux account. No HYPE needed, no bridging.",
};

/** /ely/<address>: an Elysium coin's page (chart and Buy/Sell from the one Crux account). */
export default function ElysiumCoin({ params }: { params: Promise<{ address: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <Resolve params={params} />
    </Suspense>
  );
}

async function Resolve({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isAddress(address, { strict: false })) notFound();
  return <ElysiumCoinPage address={address} />;
}
