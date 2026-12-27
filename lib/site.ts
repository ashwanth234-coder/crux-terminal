import { IS_TESTNET } from "./network.ts";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Where people reach the team. */
export const CONTACT_EMAIL = "info@cruxprotocol.xyz";
/** The official Crux account on X. */
export const X_HANDLE = "crux_hq";
export const X_URL = `https://x.com/${X_HANDLE}`;
/** The official Crux community group on Telegram (created 2026-12-27). */
export const TELEGRAM_URL = "https://t.me/cruxprotocol";

/** Public source code of every Crux contract on Base, with its tests. */
export const CONTRACTS_REPO_URL = "https://github.com/ashwanth234-coder/crux-contracts-public";

/** Payload for the `fc:miniapp` meta tag (Mini App embed spec, version 1). */
export const miniAppEmbed = {
  version: "1",
  imageUrl: `${SITE_URL}/opengraph-image`,
  button: {
    title: "Launch Crux",
    action: {
      type: "launch_miniapp",
      name: "Crux",
      url: SITE_URL,
      splashImageUrl: `${SITE_URL}/splash.png`,
      splashBackgroundColor: "#000000",
    },
  },
} as const;

/**
 * Opens the pro terminal on the newest live V3 launch (resolved on-chain by app/terminal/route.ts).
 * Link to it with a plain <a>: it is a redirect, so it must not be prefetched or routed client-side.
 */
export const TERMINAL_HREF = "/terminal";

/** The launch form: Crux V4 coins on Base mainnet (ETH or dollars, early-buyer fee, liquidity locked forever); the V9 curve on testnet. */
export const LAUNCH_HREF = IS_TESTNET ? "/launch/v9/new" : "/launch/new";

/** The menu in every header and the phone's bottom bar. Launch opens the launch form (LaunchTokenButton picks which). */
export const MAIN_NAV = [
  { label: "Markets", href: "/discover" },
  { label: "Portfolio", href: "/portfolio" },
  { label: "Desk", href: "/desk" },
  { label: "Launch", href: null },
] as const;

/** The rest, in the ☰ menu under the main four. */
export const MORE_NAV = [
  { label: "Terminal", href: TERMINAL_HREF },
  { label: "Stocks", href: "/stocks" },
  { label: "Rewards", href: "/rewards" },
  ...(IS_TESTNET ? ([{ label: "Docs", href: "/alpha-guide" }] as const) : []),
] as const;
