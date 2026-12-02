"use client";

import { useCallback } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { relay } from "@/hooks/useSolanaTrading";
import { PRIVY_APP_ID } from "@/providers/PrivyProvider";
import { testOverride } from "@/lib/testOverrides";

export type Socials = { twitter?: string; discord?: string; telegram?: string };
/** A login's public profile (Crux's server, crux-solver scripts/profiles.ts). `name` null: skipped for now. */
export type Profile = {
  name: string | null;
  avatar: number;
  /** The login's own picture (a link to Crux's image store), shown instead of the pixel avatar. */
  photo?: string;
  /** Linked through Privy (proven). */
  socials: Socials;
  /** A line about the trader, up to 160 characters. */
  bio?: string;
  /** Handles typed in (not proven: shown as links). */
  links?: { x?: string; telegram?: string };
  skipped: boolean;
  updatedAt: number;
};
export const BIO_MAX = 160;
export type SocialKind = "twitter" | "discord" | "telegram";

/**
 * The logged-in login's public profile: the name and avatar it shows on boards and share cards, and the socials it
 * linked. `profile` is undefined while loading or when the server can't be reached, null before the login picked a
 * name or skipped (the first-login dialog then shows).
 */
export function useProfile() {
  const { authenticated, ready, user, getAccessToken } = usePrivy();
  const qc = useQueryClient();
  const fake = testOverride("profile");
  const userId = fake ? "test-login" : (user?.id ?? null);
  const key = ["crux-profile", userId];
  const q = useQuery({
    queryKey: key,
    enabled: fake !== undefined || (ready && authenticated && userId !== null),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      // Test build: the stand-in profile, kept in this cache like a real one.
      if (fake) return (fake.profile ?? null) as Profile | null;
      const token = await getAccessToken();
      if (!token) throw new Error("Not logged in");
      return (await relay<{ profile: Profile | null }>("/v1/profile", { token })).profile;
    },
  });

  /** Saves a name and / or avatar, or `skip` (no name for now). Throws the server's reason ("That name is taken"). */
  const save = useCallback(
    async (p: { name?: string; avatar?: number; photo?: string; bio?: string; links?: { x?: string; telegram?: string } | null; skip?: boolean }): Promise<Profile> => {
      if (fake) {
        const cur = qc.getQueryData<Profile | null>(key) ?? null;
        const pick = <T,>(v: T | undefined, was: T | undefined) => (v === undefined ? was : v || undefined);
        const next: Profile = {
          name: p.skip ? null : (p.name ?? cur?.name ?? null),
          avatar: p.avatar ?? cur?.avatar ?? 0,
          photo: pick(p.photo, cur?.photo),
          socials: cur?.socials ?? {},
          bio: pick(p.bio, cur?.bio),
          links: p.links === undefined ? cur?.links : (p.links ?? undefined),
          skipped: Boolean(p.skip),
          updatedAt: Date.now(),
        };
        if (!p.skip && next.name?.toLowerCase() === "taken_name") throw new Error("That name is taken. Try another.");
        qc.setQueryData(key, next);
        return next;
      }
      const token = await getAccessToken();
      if (!token) throw new Error("Your login has expired. Log in again.");
      const { profile } = await relay<{ profile: Profile }>("/v1/profile/save", { token, ...p });
      qc.setQueryData(key, profile);
      return profile;
    },
    // key is derived from userId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fake, getAccessToken, qc, userId],
  );

  return {
    userId,
    profile: q.data,
    /** The server answered (profile is a profile or null). */
    known: q.isSuccess,
    save,
    /** Reads the profile again (after linking a social: the server reads it from Privy). */
    refetch: () => (fake ? Promise.resolve() : q.refetch()),
  };
}

/** Is a name free? The server's answer, with its reason when not. */
export async function checkName(name: string): Promise<{ available: boolean; reason?: string }> {
  if (testOverride("profile")) return name.toLowerCase() === "taken_name" ? { available: false, reason: "That name is taken. Try another." } : { available: true };
  return relay<{ available: boolean; reason?: string }>("/v1/profile/check", { name });
}

/**
 * The social logins switched on in Crux's Privy app (its public settings, the same ones Privy's own login reads), so
 * the dialog only offers what will work. Nothing switched on: the socials step is left out.
 */
export function useLinkableSocials(): SocialKind[] {
  const fake = testOverride("profile");
  const q = useQuery({
    queryKey: ["privy-socials"],
    enabled: !fake,
    staleTime: 30 * 60_000,
    retry: 1,
    queryFn: async () => {
      const res = await fetch(`https://auth.privy.io/api/v1/apps/${PRIVY_APP_ID}`, { headers: { "privy-app-id": PRIVY_APP_ID } });
      if (!res.ok) return [] as SocialKind[];
      const j = (await res.json()) as Record<string, unknown>;
      return (["twitter", "discord", "telegram"] as const).filter((k) => j[k === "telegram" ? "telegram_auth" : `${k}_oauth`] === true);
    },
  });
  return fake ? (fake.socials ?? []) : (q.data ?? []);
}
