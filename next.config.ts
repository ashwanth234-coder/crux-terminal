import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Pages that repeated another one were folded into it (2026-12-27); their old links keep working.
  async redirects() {
    const to = (source: string, destination: string) => ({ source, destination, permanent: false });
    return [
      to("/launches", "/discover"),
      to("/launch/v9", "/discover"),
      to("/markets", "/discover"),
      to("/solana", "/sol/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"),
      // The test site keeps its own launch form and testers' guide.
      ...(process.env.NEXT_PUBLIC_NETWORK === "base-mainnet" ? [to("/launch/v9/new", "/launch/new"), to("/alpha-guide", "/")] : []),
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Always defined, so the build inlines it: off ("0") outside the test build, which drops the test pages and the
  // test-only overrides (lib/testOverrides) from the live site's code instead of checking them at runtime.
  env: { NEXT_PUBLIC_CHART_HARNESS: process.env.NEXT_PUBLIC_CHART_HARNESS ?? "0" },
  turbopack: {
    // Pin the workspace root; a stray lockfile in the home directory confuses inference.
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
