"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useConnection } from "wagmi";
import { Logo } from "@/components/site/Logo";
import { SiteNav } from "@/components/site/SiteNav";
import { MobileSearch, TokenSearch } from "@/components/site/TokenSearch";
import { CommandButton } from "@/components/command/CommandBar";
import { WalletChip } from "@/components/terminal/WalletChip";
import { AccountButton } from "@/components/account/AccountButton";
import { LanguageSwitcher } from "@/components/site/LanguageSwitcher";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { SoundToggle } from "@/components/site/SoundToggle";
import { SmartAccountHint } from "@/components/ui/SmartAccountNote";
import { StatusTag } from "@/components/ui/StatusTag";

/** The ☰ menu: every page, connecting your own wallet, language, light / dark and sound. Closes on a pick, a click outside, or Escape. */
export function AppMenu({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="app-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        className="grid h-10 w-10 place-items-center rounded-full text-chrome transition-colors duration-150 hover:bg-panel-2"
      >
        <span className="relative block h-2.5 w-[18px]">
          <span className={`absolute left-0 h-[1.5px] w-full rounded-full bg-current transition-transform duration-200 ${open ? "top-1 rotate-45" : "top-0"}`} />
          <span className={`absolute left-0 h-[1.5px] w-full rounded-full bg-current transition-transform duration-200 ${open ? "top-1 -rotate-45" : "top-2"}`} />
        </span>
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" tabIndex={-1} className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div id="app-menu" className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100svh-88px)] w-72 overflow-y-auto rounded-2xl bg-panel-2 p-2 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.7)]">
            <nav aria-label="Pages">
              <SiteNav variant="rows" onNavigate={() => setOpen(false)} />
            </nav>
            <WalletChip variant="menu" />
            <div className="mt-2 flex items-center gap-2 border-t border-line-2 px-3 pb-2 pt-3">
              <LanguageSwitcher compact className="flex" />
              <ThemeToggle />
              <SoundToggle className="grid" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** The bar itself, the same on every page: logo, menu, search, your account, ☰. */
export function HeaderBar({ status = null, today = false }: { status?: "live" | "testnet" | "demo" | null; today?: boolean }) {
  const { address } = useConnection();
  return (
    <>
      <div className="flex shrink-0 items-center gap-3 lg:gap-5">
        <Link href="/" aria-label="Crux home" className="shrink-0">
          <Logo />
        </Link>
        {/* Live needs no tag (founder 2026-12-03); demo and testnet still say so. */}
        {status && status !== "live" && <StatusTag status={status} className="hidden sm:inline-flex" />}
        <nav aria-label="Primary" className="hidden lg:block">
          <SiteNav variant="inline" />
        </nav>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2.5">
        <TokenSearch className="hidden w-[300px] min-w-[120px] shrink md:block" />
        <MobileSearch className="md:hidden" />
        {/* The Desk's window and its Ctrl / ⌘ + K, opened from the menu: no button of its own. */}
        <CommandButton trigger={false} />
        <AccountButton today={today} />
        {address && (
          <span className="hidden items-center gap-1 sm:flex">
            <WalletChip variant="header" />
            <SmartAccountHint address={address} />
          </span>
        )}
        <AppMenu />
      </div>
    </>
  );
}

/** The app pages' header (terminal, coin pages, launches). `compact` is the terminal's; `today` adds the Today score pill. */
export function AppHeader({ status, today = false, compact = false }: { status: "live" | "testnet" | "demo" | null; today?: boolean; compact?: boolean }) {
  return (
    <header className={`relative z-30 flex shrink-0 items-center justify-between gap-3 bg-void px-4 sm:px-5 ${compact ? "h-14" : "h-16 lg:px-8"}`}>
      <HeaderBar status={status} today={today} />
    </header>
  );
}
