import { Header } from "@/components/site/Header";
import { Hero } from "@/components/site/Hero";
import { Thesis } from "@/components/site/Thesis";
import { Architecture } from "@/components/site/Architecture";
import { OnBase } from "@/components/site/OnBase";
import { FinalCta } from "@/components/site/FinalCta";
import { Footer } from "@/components/site/Footer";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <Thesis />
        <Architecture />
        <OnBase />
        {/* Live launches and "How a launch works" left the landing page (founder 2026-12-03): the launch list is on
            Discover, the steps sit beside the launch form. */}
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}
