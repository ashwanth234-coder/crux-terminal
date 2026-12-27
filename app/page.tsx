import { Header } from "@/components/site/Header";
import { HomeControl, HomeDesk, HomeHero, HomeLaunch, HomePrice, HomeProducts, HomeTerminal } from "@/components/site/Home";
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
        <HomeControl />
        <HomePrice />
        <HomeLaunch />
      </main>
      <Footer />
    </>
  );
}
