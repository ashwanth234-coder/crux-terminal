"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CruxMark } from "@/components/site/Logo";
import { Glyph } from "@/components/ui/Glyph";
import { isLaunchForm } from "@/components/site/SiteNav";
import { LAUNCH_HREF } from "@/lib/site";
import { DESK_PATH } from "@/lib/cruxDesk";
import { useT } from "@/providers/I18nProvider";

/** Coin pages have their own Buy and Sell bar at the bottom (components/coin/CoinTerminal), so the tabs step aside there. */
const COIN_PAGE = /^\/(sol|solana|bnb|base|rh|ely)\/.+/;

/** Phones: the five places a trader goes, always one thumb away. */
export function BottomTabs() {
  const pathname = usePathname();
  const t = useT();
  if (COIN_PAGE.test(pathname) || pathname.startsWith("/dev")) return null;
  const tabs = [
    { key: "Home", href: "/", on: pathname === "/", icon: <Glyph name="home" className="h-6 w-6" /> },
    { key: "Markets", href: "/discover", on: /^\/(discover|stocks|markets)/.test(pathname), icon: <Glyph name="markets" className="h-6 w-6" /> },
    { key: "Desk", href: DESK_PATH, on: pathname === DESK_PATH, icon: <CruxMark className="h-6 w-6" /> },
    { key: "Launch", href: LAUNCH_HREF, on: isLaunchForm(pathname), icon: <Glyph name="launch" className="h-6 w-6" /> },
    { key: "Portfolio", href: "/portfolio", on: /^\/(portfolio|account)/.test(pathname), icon: <Glyph name="wallet" className="h-6 w-6" /> },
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
