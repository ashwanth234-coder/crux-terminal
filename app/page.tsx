import { Header } from "@/components/site/Header";
import { HomeDesk, HomeHero, HomeLaunch, HomePrice, HomeProducts, HomeTerminal, HomeWhy } from "@/components/site/Home";
import { Footer } from "@/components/site/Footer";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <HomeHero />
        <HomeProducts />
        <HomeDesk />
        <HomeTerminal />
        <HomeWhy />
        <HomePrice />
        <HomeLaunch />
      </main>
      <Footer />
    </>
  );
}
