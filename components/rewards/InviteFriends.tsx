"use client";

import { useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { buttonClass } from "@/components/ui/Button";
import { inviteLink, useReferral } from "@/hooks/useReferral";
import { testOverride } from "@/lib/testOverrides";

const dollars = (micro: string | undefined) => {
  const n = Number(micro ?? "0") / 1e6;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const payoutDay = (t: number) => new Date(t).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

/** /rewards, top: the login's invite link and what its invites have earned. */
export function InviteFriends() {
  const { ready, authenticated, login } = usePrivy();
  const q = useReferral();
  const [copied, setCopied] = useState(false);
  const loggedIn = testOverride("referral") !== undefined || (ready && authenticated);
  const r = q.data;
  const link = r ? inviteLink(r.code) : null;
  const trader = r?.rates.trader ?? 30;
  const creator = r?.rates.creator ?? 20;

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // the link is on screen to copy by hand
    }
  };
  const tweet = link
    ? `https://x.com/intent/post?text=${encodeURIComponent(`I trade and launch coins on Crux: one account, five chains, one balance. Join with my link:`)}&url=${encodeURIComponent(link)}`
    : null;

  return (
    <section id="invite" className="mt-8 scroll-mt-28 rounded-2xl border border-signal/30 bg-panel p-5 sm:p-7">
      <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-signal">Invite friends</p>
      <h2 className="mt-2 font-display text-[clamp(1.5rem,4vw,2.1rem)] leading-tight text-bright">Earn {trader}% of your friends&apos; trading fees, for life</h2>

      <ul className="mt-4 grid gap-2 text-[14px] leading-relaxed text-muted sm:grid-cols-3 sm:gap-4">
        <li className="rounded-xl border border-line-2 bg-void/40 p-3">
          <span className="block font-semibold text-chrome">{trader}% of every trade</span>
          Each friend who signs up with your link earns you {trader}% of the Crux fee on every trade they make, as long as they trade.
        </li>
        <li className="rounded-xl border border-line-2 bg-void/40 p-3">
          <span className="block font-semibold text-chrome">{creator}% from their coins</span>
          If a friend launches coins on Crux, you also earn {creator}% of the Crux fee on every trade of those coins, whoever trades them.
        </li>
        <li className="rounded-xl border border-line-2 bg-void/40 p-3">
          <span className="block font-semibold text-chrome">Paid every Monday</span>
          Your earnings go into your Crux balance each week once they reach $1. Trade with them or withdraw them.
        </li>
      </ul>

      {!loggedIn ? (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => login()} className={buttonClass("primary", "md")}>
            Log in to get your link
          </button>
          <span className="text-[13px] text-dim">Your link is ready the moment you log in.</span>
        </div>
      ) : q.isPending ? (
        <p className="mt-6 animate-pulse text-muted">Getting your invite link…</p>
      ) : q.isError || !r || !link ? (
        <p className="mt-6 text-down">Couldn&apos;t load your invite link. Refresh the page to try again.</p>
      ) : (
        <>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex h-11 min-w-0 flex-1 items-center rounded-lg border border-line-2 bg-void/40 px-3">
              <span className="truncate font-mono text-[13px] text-chrome" aria-label="Your invite link">
                {link}
              </span>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => void copy()} className={buttonClass("primary", "md")}>
                {copied ? "Copied" : "Copy link"}
              </button>
              {tweet && (
                <a href={tweet} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "md")}>
                  Share on X
                </a>
              )}
            </div>
          </div>
          <p className="mt-2 text-[12.5px] text-dim">
            Your code: <span className="font-mono text-chrome">{r.code}</span>. A friend&apos;s account is linked to you when they first log in through your link.
          </p>

          <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Earned so far" value={dollars(r.earned6)} />
            <Tile label="Next payout" value={dollars(r.owed6)} hint={BigInt(r.owed6) >= BigInt(r.minPayout6) ? payoutDay(r.nextPayoutAt) : "Paid from $1"} />
            <Tile label="Friends invited" value={String(r.invited)} hint={r.creators === 1 ? "1 of them launches coins" : r.creators > 1 ? `${r.creators} of them launch coins` : undefined} />
            <Tile label="Paid to you" value={dollars(r.paid6)} />
          </dl>
          {r.invited === 0 && <p className="mt-4 text-[13.5px] text-muted">No friends yet. Share your link on X, Telegram or in your group chats: every trade they make pays you.</p>}
        </>
      )}
    </section>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line-2 bg-void/40 px-4 py-3">
      <dt className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-dim">{label}</dt>
      <dd className="mt-1 font-display text-[24px] leading-tight text-bright sm:text-[26px]">{value}</dd>
      {hint && <dd className="mt-0.5 text-[12px] text-dim">{hint}</dd>}
    </div>
  );
}
