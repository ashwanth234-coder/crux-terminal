import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAddress } from "viem";
import { RobinhoodCoinPage } from "@/components/robinhood/RobinhoodCoinPage";

export const metadata: Metadata = {
  title: "Robinhood Chain coin · Crux",
  description: "Buy and sell this Robinhood Chain coin from your one Crux account. No ETH needed, no bridging.",
};

/** /rh/<address>: a Robinhood Chain coin's page (chart and Buy/Sell from the one Crux account). */
export default function RobinhoodCoin({ params }: { params: Promise<{ address: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <Resolve params={params} />
    </Suspense>
  );
}

async function Resolve({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isAddress(address, { strict: false })) notFound();
  return <RobinhoodCoinPage address={address} />;
}
