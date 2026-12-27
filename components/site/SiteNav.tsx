"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LaunchTokenButton } from "@/components/launch/LaunchTokenButton";
import { MAIN_NAV, MORE_NAV, TERMINAL_HREF } from "@/lib/site";
import { DESK_PATH, openCruxDesk } from "@/lib/cruxDesk";
import { useT } from "@/providers/I18nProvider";

const INLINE = "inline-flex h-10 items-center rounded-full px-3.5 text-[15px] font-medium text-muted transition-colors duration-150 hover:text-chrome aria-[current=page]:text-chrome";
const ROW = "flex h-12 w-full items-center rounded-xl px-3 text-[16px] font-medium text-chrome transition-colors hover:bg-tint/[0.06] aria-[current=page]:bg-tint/[0.06]";

/** The launch form (/launch/new, or /launch/v9/new on testnet): Launch is the current page there. */
export const isLaunchForm = (pathname: string) => /^\/launch(\/v9)?\/new\/?$/.test(pathname);

/**
 * The site's menu, one source for every header: Markets, Portfolio, Desk and Launch in the bar ("inline"), and those
 * plus Terminal and Rewards (Stocks is a tab in Markets) in the ☰ menu ("rows"). The page you are on is marked current.
 */
export function SiteNav({ variant, onNavigate }: { variant: "inline" | "rows"; onNavigate?: () => void }) {
  const pathname = usePathname();
  const t = useT();
  const items = variant === "inline" ? MAIN_NAV : [...MAIN_NAV, ...MORE_NAV];
  const cls = variant === "inline" ? INLINE : ROW;
  return (
    <ul className={variant === "inline" ? "flex items-center" : "flex flex-col"}>
      {items.map((link) => (
        <li key={link.label}>
          {link.href === null ? (
            <LaunchTokenButton onOpen={onNavigate} label={t(`nav.${link.label}`)} icon={false} current={isLaunchForm(pathname)} className={cls} />
          ) : link.href === TERMINAL_HREF ? (
            // A redirect to the last coin you had open: a plain anchor, never prefetched.
            <a href={link.href} onClick={onNavigate} className={cls}>
              {t(`nav.${link.label}`)}
            </a>
          ) : (
            <Link
              href={link.href}
              onClick={(e) => {
                // The Desk opens over the page you're on, so a trader keeps their chart (Ctrl / ⌘ + click opens its page).
                if (link.href === DESK_PATH && pathname !== DESK_PATH && !e.metaKey && !e.ctrlKey) {
                  e.preventDefault();
                  openCruxDesk();
                }
                onNavigate?.();
              }}
              aria-current={link.href === pathname ? "page" : undefined}
              className={cls}
            >
              {t(`nav.${link.label}`)}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
