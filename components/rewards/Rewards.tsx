"use client";

import { useState } from "react";
import Link from "next/link";
import { getAddress, isAddress } from "viem";
import { useQuery } from "@tanstack/react-query";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { buttonClass } from "@/components/ui/Button";
import { NETWORK } from "@/lib/network";
import { LAUNCH_HREF } from "@/lib/site";
import { shareImage } from "@/lib/shareImage";
import type { RewardRow } from "@/app/api/rewards/route";
import { InviteFriends } from "@/components/rewards/InviteFriends";

/**
 * /rewards: what Crux coins paid this account (or any wallet pasted in): creator payouts from the coins it launched
 * and holder payouts from the coins it held through day one. Each one is a receipt that can be shared as an image.
 */
export function Rewards() {
  const crux = useCruxAccount();
  const [typed, setTyped] = useState("");
  const pasted = isAddress(typed.trim(), { strict: false }) ? getAddress(typed.trim()) : null;
  const wallet = pasted ?? crux.owner;
  const rows = useQuery({
    queryKey: ["rewards", wallet],
    enabled: wallet !== null,
    staleTime: 30_000,
    queryFn: async () => {
      const r = await fetch(`/api/rewards?wallet=${wallet}`);
      const j = (await r.json()) as { rows?: RewardRow[]; error?: string };
      if (!r.ok) throw new Error(j.error ?? "Couldn't read your rewards.");
      return j.rows ?? [];
    },
  });
  const list = rows.data ?? [];
  const paid = list.filter((r) => r.paid).length;
  const launched = list.filter((r) => r.launchedOnly).length;

  return (
    <main className="mx-auto max-w-[960px] px-4 pb-20 pt-24 sm:px-8 md:pt-28">
      <h1 className="font-display text-[clamp(2rem,6vw,3rem)] text-bright">Rewards</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">What Crux pays you: a share of your friends&apos; trading fees, and payouts from the coins you launch or hold.</p>

      <InviteFriends />

      <h2 className="mt-14 font-display text-[clamp(1.5rem,4vw,2.1rem)] text-bright">Coin payouts</h2>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">
        Early buyers of a Crux coin pay a fee, and its creator chooses where it goes. This is what that paid you: as a creator, and as a holder through a coin&apos;s
        first day.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={crux.owner ? "Your account's wallet, or paste another (0x…)" : "Log in, or paste a wallet address (0x…)"}
          spellCheck={false}
          aria-label="Wallet address"
          className="h-11 min-w-0 flex-1 rounded-lg border border-line-2 bg-transparent px-3 font-mono text-[13px] text-chrome placeholder:text-dim focus:border-signal focus:outline-none"
        />
        {wallet && <span className="font-mono text-[12px] text-dim">{`${wallet.slice(0, 6)}…${wallet.slice(-4)}`}</span>}
      </div>
      {typed.trim() !== "" && !pasted && <p className="mt-2 text-[12.5px] text-dim">That doesn&apos;t look like a wallet address.</p>}

      {NETWORK.testnet ? (
        <p className="mt-10 text-muted">Rewards are on Base mainnet.</p>
      ) : !wallet ? (
        <Empty text="Log in to see your rewards, or paste any wallet above." />
      ) : rows.isPending ? (
        <p className="mt-10 animate-pulse text-muted">Reading every Crux coin for this wallet…</p>
      ) : rows.isError ? (
        <p className="mt-10 text-down">{(rows.error as Error).message}</p>
      ) : list.length === 0 ? (
        <Empty text="Nothing yet. Rewards come from coins you launch, and from coins you hold through their first day when the creator sends early buyers' fees to holders." />
      ) : (
        <>
          <dl className="mt-8 grid grid-cols-3 gap-3 sm:max-w-xl">
            <Stat label="Paid" value={String(paid)} />
            <Stat label="Coins you launched" value={String(list.filter((r) => r.kind === "creator").length)} />
            <Stat label="Waiting" value={String(list.length - paid - launched)} />
          </dl>
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {list.map((r) => (
              <RewardCard key={`${r.token}-${r.kind}`} r={r} wallet={wallet} />
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line-2 bg-panel px-4 py-3">
      <dt className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-dim">{label}</dt>
      <dd className="mt-1 font-display text-[28px] text-bright">{value}</dd>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="mt-10 rounded-2xl border border-line-2 bg-panel p-6">
      <p className="max-w-xl text-[14.5px] leading-relaxed text-muted">{text}</p>
      <Link href={LAUNCH_HREF} className={`mt-4 inline-flex ${buttonClass("primary", "sm")}`}>
        Launch a coin
      </Link>
    </div>
  );
}

function RewardCard({ r, wallet }: { r: RewardRow; wallet: string }) {
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    setSharing(true);
    try {
      await shareImage(`/api/receipt?coin=${r.token}&wallet=${wallet}`, `crux-${r.symbol}-receipt.png`, `My $${r.symbol} ${r.kind === "creator" ? "creator" : "holder"} payout on Crux`);
    } finally {
      setSharing(false);
    }
  };
  return (
    <li className="flex flex-col rounded-2xl border border-line-2 bg-panel p-5">
      <div className="flex items-center justify-between gap-3">
        <Link href={`/base/${r.token}`} className="text-[17px] font-semibold text-chrome hover:text-signal">
          {r.coin}
        </Link>
        <span className={`font-mono text-[10.5px] uppercase tracking-[0.14em] ${r.kind === "creator" ? "text-gold" : "text-up"}`}>{r.launchedOnly ? "Your launch" : r.kind === "creator" ? "Creator payout" : "Holder payout"}</span>
      </div>
      <p className="mt-1 text-[12.5px] text-dim">
        Launched {r.launchDate} · {r.quote === "USDC" ? "dollar coin" : "ETH coin"}
      </p>
      <p className="mt-4 font-display text-[30px] leading-none text-bright">{r.shareEth}</p>
      {r.shareUsd && <p className="mt-1 text-[14px] text-muted">{r.shareUsd}</p>}
      <div className="mt-4 space-y-1 text-[12.5px] text-muted">
        <p>Early buyers&apos; fees collected: {r.earlyFees}</p>
        <p>{r.choice}</p>
        {r.held && <p>{r.held}</p>}
        <p className={r.paid ? "text-up" : ""}>
          {r.paid ? "Paid" : r.launchedOnly ? "Nothing paid to you from this coin yet." : "Not paid yet. Crux sends it to the wallet on its own."}
          {r.tx && r.tx !== "0x" && (
            <>
              {" · "}
              <a href={`${NETWORK.explorer}/tx/${r.tx}`} target="_blank" rel="noopener noreferrer" className="underline">
                See the transaction
              </a>
            </>
          )}
        </p>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {!r.launchedOnly && (
          <button type="button" onClick={() => void share()} disabled={sharing} className={buttonClass("primary", "sm")}>
            {sharing ? "Making the image…" : "Share receipt"}
          </button>
        )}
        <Link href={`/base/${r.token}`} className={buttonClass("outline", "sm")}>
          Open coin
        </Link>
      </div>
    </li>
  );
}
