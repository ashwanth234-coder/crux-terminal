"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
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
import { IS_TESTNET } from "@/lib/network";

/**
 * The terminal's menu (2026-12-03): the pages, language, light/dark and sound, out of the bar so it never crowds or
 * overlaps (REWARDS ran under the search box at 1920px, logged in). Closes on a pick, a click outside, or Escape.
 */
function TerminalMenu() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="terminal-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        className={`grid h-9 w-9 place-items-center rounded-[4px] border text-chrome transition-colors duration-150 ${open ? "border-chrome/50" : "border-line-2 hover:border-chrome/50"}`}
      >
        <span className="relative block h-2.5 w-4">
          <span className={`absolute left-0 h-px w-4 bg-current transition-transform duration-200 ${open ? "top-[5px] rotate-45" : "top-0"}`} />
          <span className={`absolute left-0 h-px w-4 bg-current transition-transform duration-200 ${open ? "top-[5px] -rotate-45" : "top-2.5"}`} />
        </span>
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" tabIndex={-1} className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div id="terminal-menu" className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-line-2 bg-panel p-3 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.7)]">
            <nav aria-label="Primary">
              <SiteNav variant="rows" hide={["Docs"]} onNavigate={() => setOpen(false)} />
            </nav>
            <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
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

/** Full-bleed app chrome for the pro terminal: a compact bar (48px on desktop, so the chart owns the screen), then the terminal fills the viewport. */
export function TerminalShell({ children }: { children: ReactNode }) {
  const { address } = useConnection();
  return (
    // Desktop: exactly one screen tall, so the panels scroll inside themselves like a trading terminal.
    <div className="flex min-h-svh flex-col bg-void lg:h-svh lg:overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-void-2 px-4 sm:px-5 lg:h-12">
        {/* The logo and menu never shrink (the menu slid under the search box when logged in, 2026-12-03): the
            search box on the right gives way instead. */}
        <div className="flex shrink-0 items-center gap-6">
          <span className="flex shrink-0 items-center gap-3">
            <Link href="/" aria-label="Crux home" className="shrink-0">
              <Logo />
            </Link>
            <StatusTag status={IS_TESTNET ? "testnet" : "live"} className="hidden sm:inline-flex" />
          </span>
          <nav aria-label="Primary" className="hidden min-[2000px]:block">
            <SiteNav variant="inline" hide={["Docs"]} />
          </nav>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
          <TokenSearch className="hidden w-[220px] min-w-[120px] shrink md:block" />
          <MobileSearch className="md:hidden" />
          <CommandButton className="hidden sm:inline-flex" />
          <AccountButton today />
          <span className="flex items-center gap-1">
            <WalletChip variant="header" />
            <SmartAccountHint address={address} />
          </span>
          <TerminalMenu />
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">{children}</main>
    </div>
  );
}
