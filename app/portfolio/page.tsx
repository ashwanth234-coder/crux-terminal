import type { Metadata } from "next";
import { Portfolio } from "@/components/portfolio/Portfolio";

export const metadata: Metadata = {
  title: "Portfolio · Crux",
  description: "Every coin you hold on Base, Solana, BNB Chain, Robinhood Chain and Elysium: what it is worth, your average entry, profit or loss, and one-tap sells.",
};

export default function PortfolioPage() {
  return <Portfolio />;
}
