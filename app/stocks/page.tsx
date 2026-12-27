import type { Metadata } from "next";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { StocksPage } from "@/components/stocks/StocksPage";

export const metadata: Metadata = {
  title: "Stocks and ETFs · Crux",
  description: "Trade tokenized NVIDIA, Apple, Tesla, the S&P 500 and more, open 24/7, from the same Crux balance as your coins. Only Coinbase's real tokens are listed.",
};

export default function Stocks() {
  return (
    <>
      <Header />
      <StocksPage />
      <Footer />
    </>
  );
}
