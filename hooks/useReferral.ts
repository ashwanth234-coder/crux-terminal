"use client";

import { usePrivy } from "@privy-io/react-auth";
import { useQuery } from "@tanstack/react-query";
import { relay } from "@/hooks/useSolanaTrading";
import { testOverride } from "@/lib/testOverrides";

/** The login's invite code and what it has earned (Crux's server, crux-solver scripts/referrals.ts). Money in micro-dollars. */
export type Referral = {
  code: string;
  invited: number;
  creators: number;
  trader6: string;
  creator6: string;
  earned6: string;
  paid6: string;
  owed6: string;
  nextPayoutAt: number;
  minPayout6: string;
  rates: { trader: number; creator: number };
  invitedBy: boolean;
};

/** Where a pending invite code waits from the moment a link is opened until the login is linked. */
export const REF_KEY = "crux.ref";
/** An invite link is remembered this long before sign-up. */
export const REF_TTL_MS = 30 * 86_400_000;

/** The link a login shares (always the live site, so a link copied from a preview still works). */
export const inviteLink = (code: string) => `https://cruxprotocol.xyz/?ref=${code}`;

export function useReferral() {
  const { authenticated, ready, user, getAccessToken } = usePrivy();
  const fake = testOverride("referral");
  const userId = fake ? "test-login" : (user?.id ?? null);
  return useQuery({
    queryKey: ["crux-referral", userId],
    enabled: fake !== undefined || (ready && authenticated && userId !== null),
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<Referral> => {
      if (fake) return fake;
      const token = await getAccessToken();
      if (!token) throw new Error("Log in first.");
      return relay<Referral & { ok: true }>("/v1/referral", { token });
    },
  });
}
