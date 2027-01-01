"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { buttonClass } from "@/components/ui/Button";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { LAUNCH_HREF } from "@/lib/site";

const noopSubscribe = () => () => {};

/** Logged in, once the page knows it: until then the page speaks to a newcomer, as its server-made HTML does. */
function useLoggedIn() {
  const a = useCruxAccount();
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return hydrated && a.ready && a.loggedIn;
}

/**
 * The hero's buttons: trade, launch, and the third product. Someone with an account isn't asked to open one. Phones show
 * the first two: Markets and Desk are in the tab bar under them.
 */
export function HeroCta() {
  const inside = useLoggedIn();
  return (
    <div className="relative z-10 mt-7 flex flex-wrap justify-center gap-2">
      <Link href={inside ? "/discover" : "/account"} className={buttonClass("primary", "md", "!text-[16px] max-sm:!px-4")}>
        {inside ? "Start trading" : "Open an account"}
      </Link>
      <Link href={LAUNCH_HREF} className={buttonClass("outline", "md", "!text-[16px] max-sm:!px-4")}>
        Launch a coin
      </Link>
      <Link href={inside ? "/desk" : "/discover"} className={buttonClass("outline", "md", "!text-[16px] max-sm:hidden")}>
        {inside ? "Talk to the Desk" : "Explore markets"}
      </Link>
    </div>
  );
}

/** The fee section's button, by the same rule. */
export function PriceCta({ className }: { className: string }) {
  const inside = useLoggedIn();
  return (
    <Link href={inside ? "/discover" : "/account"} className={className}>
      {inside ? "Start trading" : "Open an account"}
    </Link>
  );
}
