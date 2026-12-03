import type { Metadata } from "next";
import { Header } from "@/components/site/Header";
import { Stats } from "@/components/stats/Stats";

export const metadata: Metadata = {
  title: "Usage · Crux",
  // The founder's own page: never in search results.
  robots: { index: false, follow: false },
};

export default function StatsPage() {
  return (
    <>
      <Header />
      <Stats />
    </>
  );
}
