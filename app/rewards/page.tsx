import type { Metadata } from "next";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { Rewards } from "@/components/rewards/Rewards";

export const metadata: Metadata = {
  title: "Rewards · Crux",
  description: "What Crux coins paid you: creator payouts from the coins you launched and holder payouts from the coins you held, each a shareable receipt.",
};

export default function RewardsPage() {
  return (
    <>
      <Header />
      <Rewards />
      <Footer />
    </>
  );
}
