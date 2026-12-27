"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CruxMark } from "@/components/site/Logo";
import { isLaunchForm } from "@/components/site/SiteNav";
import { LAUNCH_HREF } from "@/lib/site";
import { DESK_PATH } from "@/lib/cruxDesk";
import { useT } from "@/providers/I18nProvider";

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** Coin pages have their own Buy and Sell bar at the bottom (components/coin/CoinTerminal), so the tabs step aside there. */
const COIN_PAGE = /^\/(sol|solana|bnb|base|rh|ely)\/.+/;

/** Phones: the five places a trader goes, always one thumb away. */
export function BottomTabs() {
  const pathname = usePathname();
  const t = useT();
  if (COIN_PAGE.test(pathname) || pathname.startsWith("/dev")) return null;
  const tabs = [
    { key: "Home", href: "/", on: pathname === "/", icon: icon("M4 11l8-7 8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5z") },
    { key: "Markets", href: "/discover", on: /^\/(discover|stocks|markets)/.test(pathname), icon: icon("M4 18l5-6 4 3 7-9M15 6h5v5") },
    { key: "Desk", href: DESK_PATH, on: pathname === DESK_PATH, icon: <CruxMark className="h-6 w-6" /> },
    { key: "Launch", href: LAUNCH_HREF, on: isLaunchForm(pathname), icon: icon("M12 20V5M6 11l6-6 6 6") },
    { key: "Portfolio", href: "/portfolio", on: /^\/(portfolio|account)/.test(pathname), icon: icon("M4 8.5A2.5 2.5 0 0 1 6.5 6H18v3M4 8.5V17a2 2 0 0 0 2 2h14V9H6M16 14h.01") },
  ] as const;
  return (
    <>
      {/* Room for the bar, so it never covers the end of a page. */}
      <div aria-hidden="true" className="h-[calc(72px+env(safe-area-inset-bottom))] md:hidden" />
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 bg-void/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <ul className="flex h-[72px] items-center px-1">
          {tabs.map((tab) => (
            <li key={tab.key} className="flex-1">
              <Link href={tab.href} aria-current={tab.on ? "page" : undefined} className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-[12px] font-medium text-dim aria-[current=page]:text-chrome">
                {tab.icon}
                {t(`nav.${tab.key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
