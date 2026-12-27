"use client";

import { useEffect, useState } from "react";
import { HeaderBar } from "@/components/site/AppHeader";
import { IS_TESTNET } from "@/lib/network";

/** The site pages' header: the shared bar, fixed at the top and frosted once the page scrolls under it. */
export function Header() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${scrolled ? "bg-void/85 backdrop-blur-xl" : "bg-void"}`}>
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        <HeaderBar status={IS_TESTNET ? "testnet" : null} />
      </div>
    </header>
  );
}
