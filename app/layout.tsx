import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Providers } from "./providers";
import { Analytics } from "@vercel/analytics/next";
import { SITE_URL, miniAppEmbed } from "@/lib/site";
import "./globals.css";
import { THEME_SCRIPT } from "@/lib/theme";
import { NETWORK_NAME } from "@/lib/network";
import { IS_TESTNET } from "@/lib/network";

// One family for words and figures, with Cyrillic for the Russian site.
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Crux — One balance. Every onchain market.",
  description:
    `Crux is the trading account for onchain markets: one balance in dollars for coins, tokenized stocks and ETFs across Base, Solana, BNB Chain, Robinhood Chain and Elysium, a trading terminal, an AI trading desk that trades only with your approval, and a launchpad. No network fees, no bridges.${IS_TESTNET ? ` Testnet on ${NETWORK_NAME}.` : ""}`,
  openGraph: {
    title: "Crux — One balance. Every onchain market.",
    description: "The trading account for onchain markets. One balance in dollars for coins, stocks and ETFs, five networks, an AI trading desk and a launchpad.",
    type: "website",
  },
  twitter: { card: "summary_large_image", site: "@crux_hq", creator: "@crux_hq" },
  alternates: { types: { "application/rss+xml": [{ url: "/changelog/rss.xml", title: "Crux changelog" }] } },
  other: {
    // Farcaster Mini App embed: renders a launch card when the URL is shared in a cast.
    "fc:miniapp": JSON.stringify(miniAppEmbed),
    "fc:frame": JSON.stringify({
      ...miniAppEmbed,
      button: { ...miniAppEmbed.button, action: { ...miniAppEmbed.button.action, type: "launch_frame" } },
    }),
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} antialiased`} suppressHydrationWarning>
      <head>
        {/* The saved light / dark theme, applied before first paint */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-svh">
        <Providers>{children}</Providers>
        {/* Visitors, pages, countries and where they came from (Vercel Web Analytics: no cookies, founder 2026-12-03). */}
        <Analytics />
      </body>
    </html>
  );
}
