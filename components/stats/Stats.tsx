"use client";

import { useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery } from "@tanstack/react-query";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { relay } from "@/hooks/useSolanaTrading";
import { buttonClass } from "@/components/ui/Button";

type Stats = {
  since: number;
  users: { total: number; new: number; today: number; week: number; month: number };
  daily: { day: string; active: number; new: number; used: Record<string, number> }[];
  features: { feature: string; count: number; users: number }[];
  people: { name: string; first: number; last: number; activeDays: number; used: Record<string, number> }[];
};

const RANGES = [7, 30, 90] as const;

function ago(t: number) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 90) return "just now";
  if (s < 5_400) return `${Math.round(s / 60)} min ago`;
  if (s < 129_600) return `${Math.round(s / 3_600)} h ago`;
  return `${Math.round(s / 86_400)} days ago`;
}

/**
 * The founder's numbers (founder 2026-12-03: "who visits my website, who accesses which features"): people who logged
 * in and what they did, counted by Crux's server (crux-solver usage.ts). Only the founder's login can read them; the
 * page isn't linked anywhere. Visitors who never log in are in Vercel Web Analytics.
 */
export function Stats() {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const q = useQuery({
    queryKey: ["crux-usage-stats", days],
    enabled: crux.loggedIn,
    refetchInterval: 60_000,
    retry: false,
    queryFn: async () => {
      const token = await getAccessToken();
      if (!token) throw new Error("Log in first.");
      return relay<Stats>("/v1/admin/stats", { token, days });
    },
  });
  const s = q.data;
  const peak = s ? Math.max(1, ...s.daily.map((d) => d.active)) : 1;

  return (
    <main className="mx-auto max-w-[1100px] px-4 pb-20 pt-24 sm:px-8 md:pt-28">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(2rem,6vw,3rem)] text-bright">Usage</h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">
            Who logs in to Crux and what they use. Counted from today on; visitors who don&apos;t log in are on{" "}
            <a className="text-signal underline-offset-2 hover:underline" href="https://vercel.com/dashboard" target="_blank" rel="noreferrer">
              Vercel&apos;s Analytics tab
            </a>
            .
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-line-2 p-1" role="group" aria-label="Period">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setDays(r)}
              className={`rounded-md px-3 py-1.5 font-mono text-[12px] ${days === r ? "bg-panel text-bright" : "text-muted hover:text-chrome"}`}
              aria-pressed={days === r}
            >
              {r} days
            </button>
          ))}
        </div>
      </div>

      {!crux.loggedIn ? (
        <div className="mt-10">
          <p className="text-muted">Log in with Crux&apos;s team account to see the numbers.</p>
          <button type="button" className={`${buttonClass("primary")} mt-4`} onClick={() => crux.login()}>
            Log in
          </button>
        </div>
      ) : q.isPending ? (
        <p className="mt-10 animate-pulse text-muted">Reading the numbers…</p>
      ) : q.isError ? (
        <p className="mt-10 text-down">{(q.error as Error).message}</p>
      ) : s ? (
        <>
          <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Accounts seen", s.users.total],
              [`New in ${days} days`, s.users.new],
              ["Active today", s.users.today],
              ["Active this week", s.users.week],
              ["Active this month", s.users.month],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-line bg-panel p-4">
                <dt className="text-[12.5px] text-muted">{k}</dt>
                <dd className="mt-1 font-display text-[28px] text-bright">{v}</dd>
              </div>
            ))}
          </dl>

          <section className="mt-8 rounded-2xl border border-line bg-panel p-5">
            <h2 className="text-[15px] text-bright">People active each day</h2>
            <div className="mt-4 flex h-36 items-end gap-[3px]" aria-label="People active each day">
              {s.daily.map((d) => (
                <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.day}: ${d.active} active, ${d.new} new`}>
                  <div className="w-full rounded-t-sm bg-signal/80" style={{ height: `${(d.active / peak) * 100}%`, minHeight: d.active ? 3 : 1 }} />
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between font-mono text-[11px] text-dim">
              <span>{s.daily[0]?.day}</span>
              <span>{s.daily[s.daily.length - 1]?.day}</span>
            </div>
          </section>

          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <section className="rounded-2xl border border-line bg-panel p-5">
              <h2 className="text-[15px] text-bright">What people used</h2>
              {s.features.length === 0 ? (
                <p className="mt-3 text-[13.5px] text-muted">Nothing used yet in this period.</p>
              ) : (
                <table className="mt-3 w-full text-[13.5px]">
                  <thead>
                    <tr className="text-left text-[12px] text-dim">
                      <th className="py-1.5 font-normal">Feature</th>
                      <th className="py-1.5 text-right font-normal">Times</th>
                      <th className="py-1.5 text-right font-normal">People</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.features.map((f) => (
                      <tr key={f.feature} className="border-t border-line">
                        <td className="py-2 text-chrome">{f.feature}</td>
                        <td className="py-2 text-right font-mono text-bright">{f.count}</td>
                        <td className="py-2 text-right font-mono text-muted">{f.users}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="rounded-2xl border border-line bg-panel p-5">
              <h2 className="text-[15px] text-bright">Who</h2>
              {s.people.length === 0 ? (
                <p className="mt-3 text-[13.5px] text-muted">No one logged in during this period yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {s.people.map((p) => (
                    <li key={p.name + p.first} className="py-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[14px] text-bright">{p.name}</span>
                        <span className="font-mono text-[12px] text-dim">
                          last seen {ago(p.last)} · joined {new Date(p.first).toLocaleDateString()} · {p.activeDays} active day{p.activeDays === 1 ? "" : "s"}
                        </span>
                      </div>
                      {Object.keys(p.used).length > 0 && (
                        <p className="mt-1 text-[12.5px] text-muted">
                          {Object.entries(p.used)
                            .sort((a, b) => b[1] - a[1])
                            .map(([f, n]) => `${f} ×${n}`)
                            .join(" · ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : null}
      {crux.loggedIn && q.data && <ReferralPayouts />}
    </main>
  );
}

type Owed = { userId: string; name: string | null; owed6: string; wallet: string | null };

/**
 * Who the invite program owes (crux-solver referrals.ts), each Monday: pay each one in USDC on Base to the wallet shown
 * (it is their Crux balance), then record the payment's transaction here so it isn't paid twice.
 */
function ReferralPayouts() {
  const { getAccessToken } = usePrivy();
  const [busy, setBusy] = useState<string | null>(null);
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["crux-referral-payouts"],
    retry: false,
    queryFn: async () => {
      const token = await getAccessToken();
      if (!token) throw new Error("Log in first.");
      return relay<{ owed: Owed[]; nextPayoutAt: number }>("/v1/admin/referral-payouts", { token });
    },
  });
  const markPaid = async (o: Owed) => {
    const ref = (refs[o.userId] ?? "").trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(ref)) return setMsg("Paste the payment's Base transaction hash first.");
    setBusy(o.userId);
    setMsg(null);
    try {
      const token = await getAccessToken();
      await relay("/v1/admin/referral-paid", { token, userId: o.userId, usd6: o.owed6, ref });
      await q.refetch();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="mt-12 rounded-2xl border border-line-2 bg-panel p-5">
      <h2 className="text-[17px] font-semibold text-chrome">Invite payouts owed</h2>
      <p className="mt-1 text-[13px] text-muted">
        Every Monday: send each person their amount in USDC on Base to the wallet shown (their Crux balance), then paste the transaction and mark it paid.
        {q.data && ` Next payout day: ${new Date(q.data.nextPayoutAt).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}.`}
      </p>
      {q.isPending ? (
        <p className="mt-4 animate-pulse text-muted">Reading…</p>
      ) : q.isError ? (
        <p className="mt-4 text-down">{(q.error as Error).message}</p>
      ) : q.data.owed.length === 0 ? (
        <p className="mt-4 text-muted">No one is owed $1 or more yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line-2">
          {q.data.owed.map((o) => (
            <li key={o.userId} className="flex flex-wrap items-center gap-3 py-3">
              <span className="min-w-[8rem] font-semibold text-chrome">{o.name ?? `${o.userId.slice(10, 14)}…${o.userId.slice(-4)}`}</span>
              <span className="font-mono text-[14px] text-bright">${(Number(o.owed6) / 1e6).toFixed(2)}</span>
              <span className="break-all font-mono text-[12px] text-dim">{o.wallet ?? "wallet unknown"}</span>
              <input
                value={refs[o.userId] ?? ""}
                onChange={(e) => setRefs((r) => ({ ...r, [o.userId]: e.target.value }))}
                placeholder="Payment transaction (0x…)"
                aria-label="Payment transaction"
                spellCheck={false}
                className="h-9 min-w-0 flex-1 rounded-md border border-line-2 bg-transparent px-2 font-mono text-[12px] text-chrome placeholder:text-dim focus:border-signal focus:outline-none"
              />
              <button type="button" disabled={busy !== null} onClick={() => void markPaid(o)} className={buttonClass("outline", "sm")}>
                {busy === o.userId ? "Saving…" : "Mark paid"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="mt-3 text-[13px] text-down">{msg}</p>}
    </section>
  );
}
