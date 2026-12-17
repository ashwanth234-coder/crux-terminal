"use client";

import { useEffect } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQueryClient } from "@tanstack/react-query";
import { relay } from "@/hooks/useSolanaTrading";
import { REF_KEY, REF_TTL_MS } from "@/hooks/useReferral";

type Pending = { code: string; at: number };

function readPending(): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(REF_KEY) ?? "null") as Pending | null;
    if (!p || typeof p.code !== "string" || Date.now() - p.at > REF_TTL_MS) return null;
    return p;
  } catch {
    return null;
  }
}

/**
 * Invite links (cruxprotocol.xyz/?ref=CODE, on any page): the code is remembered in this browser, and once the
 * visitor is logged in their account is linked to the inviter (the server only links accounts in their first week).
 * Renders nothing.
 */
export function ReferralCapture() {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const qc = useQueryClient();

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("ref")?.trim().toUpperCase();
    if (!code || !/^[A-Z2-9]{6}$/.test(code)) return;
    // The first link a visitor opened counts: a later one doesn't replace it.
    if (!readPending()) localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() } satisfies Pending));
  }, []);

  useEffect(() => {
    if (!ready || !authenticated) return;
    const p = readPending();
    if (!p) return;
    let stop = false;
    void (async () => {
      const token = await getAccessToken().catch(() => null);
      if (!token || stop) return;
      try {
        await relay("/v1/referral/claim", { token, code: p.code });
        void qc.invalidateQueries({ queryKey: ["crux-referral"] });
      } catch {
        // Own code, already linked, an older account, a code no one has: nothing to retry.
      }
      localStorage.removeItem(REF_KEY);
    })();
    return () => {
      stop = true;
    };
  }, [ready, authenticated, getAccessToken, qc]);

  return null;
}
