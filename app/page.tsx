import { Header } from "@/components/site/Header";
import { HomeHero, HomeLaunch, HomePrice, HomeTerminal, HomeWhy } from "@/components/site/Home";
import { Footer } from "@/components/site/Footer";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <HomeHero />
        <HomeTerminal />
        <HomeWhy />
        <HomePrice />
        <HomeLaunch />
      </main>
      <Footer />
    </>
  );
}
