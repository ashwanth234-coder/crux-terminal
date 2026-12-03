"use client";

import type { ReactNode } from "react";
import { AppHeader } from "@/components/site/AppHeader";
import { IS_TESTNET } from "@/lib/network";

/** Full-bleed app chrome for the pro terminal: the shared app header (48px on desktop, so the chart owns the screen), then the terminal fills the viewport. */
export function TerminalShell({ children }: { children: ReactNode }) {
  return (
    // Desktop: exactly one screen tall, so the panels scroll inside themselves like a trading terminal.
    <div className="flex min-h-svh flex-col bg-void lg:h-svh lg:overflow-hidden">
      <AppHeader status={IS_TESTNET ? "testnet" : "live"} today compact />
      <main className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">{children}</main>
    </div>
  );
}
