import type { Metadata } from "next";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { CruxDeskPage } from "@/components/command/CommandBar";

export const metadata: Metadata = {
  title: "Crux Desk · Crux",
  description: "Tell Crux what to trade in plain words. It finds the coin, checks it, and nothing trades until you confirm.",
};

export default function DeskPage() {
  return (
    <>
      <Header />
      <main>
        <CruxDeskPage />
      </main>
      <Footer />
    </>
  );
}
