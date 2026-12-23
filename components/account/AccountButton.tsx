"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { useSolanaAutoDeposit } from "@/hooks/useSolanaAutoDeposit";
import { useVaultSweep } from "@/hooks/useVaultSweep";
import { useOneBalance } from "@/hooks/useSolanaTrading";
import { AddMoneyButton } from "@/components/account/AddMoney";
import { OrderActivity } from "@/components/account/OrderActivity";
import { fmtUsdc } from "@/lib/launch";
import { describeOther } from "@/lib/otherMoney";
import { ProfilePic } from "@/components/account/Avatar";
import { FirstLoginProfile } from "@/components/account/ProfileDialog";
import { useProfile } from "@/hooks/useProfile";
import { usePositions } from "@/hooks/usePositions";
import { closedTrades, todayResult } from "@/lib/pnl";

const noopSubscribe = () => () => {};

/**
 * Today's score beside the balance: what the trades closed since midnight made or lost together. Green up, red down,
 * neutral at $0; a loss reads as plainly as a win. Hidden until a trade closes today.
 */
function TodayPill() {
  const { positions, closed } = usePositions();
  const t = todayResult(closedTrades(positions, closed));
  if (!t) return null;
  const cents = Math.round(t.usd * 100);
  const tone = cents > 0 ? "border-up/40 bg-up/[0.07] text-up" : cents < 0 ? "border-down/40 bg-down/[0.07] text-down" : "border-line-2 text-muted";
  const money = `${cents > 0 ? "+" : cents < 0 ? "−" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
  return (
    <Link
      href="/portfolio"
      className={`hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2.5 text-[11px] transition-colors duration-150 hover:border-chrome/40 lg:inline-flex ${tone}`}
      title={`Today: ${t.count} trade${t.count === 1 ? "" : "s"} closed, ${money} in all. Open your portfolio for each one.`}
    >
      <span className="font-sans text-[10px] uppercase tracking-[0.14em] opacity-80">Today</span>
      <span className="font-mono font-medium">{money}</span>
    </Link>
  );
}

/**
 * The header's Crux account control: "Log in" (email or Google, through Privy) when logged out; once in, the account's
 * test USDC, linking to /account, with a red dot until a withdrawal address protects it.
 */
export function AccountButton({ today = false }: { /** The "Today" score pill: on the trading pages only (TerminalShell), not the landing or portfolio. */ today?: boolean } = {}) {
  const a = useCruxAccount();
  // USDC landing on the login's Solana address moves into the account by itself (mounted here: the header is on every page).
  const moving = useSolanaAutoDeposit();
  // Savings Vault money becomes trading cash by itself when the vault pays out to the login's own wallet.
  const sweep = useVaultSweep();
  // One balance: Base, Solana and BNB Chain cash plus the Protected Savings Vault (useOneBalance). On Base Sepolia the
  // vault's is test money and the rest real, so they're shown apart (never added).
  const one = useOneBalance();
  // The public name and avatar the login picked (the first-login dialog asks once).
  const { profile } = useProfile();
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const base = "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-[4px] border px-3 text-[11px] font-medium transition-colors duration-200";

  if (!hydrated || !a.ready) return <span className={`${base} border-line text-dim`}>Account</span>;
  if (!a.loggedIn) {
    return (
      <button type="button" onClick={a.login} className={`${base} border-signal bg-signal font-semibold uppercase tracking-[0.16em] text-on-signal hover:border-signal-lift hover:bg-signal-lift`} title="Log in with email or Google">
        Log in
      </button>
    );
  }
  const protectedNow = a.withdrawalAddress !== null;
  const otherUsd = one.other.reduce((t, c) => t + c.usd, 0);
  return (
    <span className="inline-flex items-center gap-2">
      <FirstLoginProfile />
      {/* Every trade Crux made for this login while it wasn't looking (the header is on every page). */}
      <OrderActivity />
      {/* Add money sits beside the balance, wherever the balance is shown. */}
      <AddMoneyButton />
      {today && <TodayPill />}
      <Link
        href="/account"
        className={`${base} border-line-2 font-mono text-chrome hover:border-chrome/50`}
        title={
          moving.kind === "moving"
            ? `Moving $${fmtUsdc(moving.usdc)} from Solana into your account…`
            : `${protectedNow ? "Your cash, ready to trade on every chain" : "Your cash, ready to trade on every chain. Not protected yet: bind a withdrawal address."}${
                !one.testnet && a.usdc !== null && a.usdc > BigInt(0) ? ` An earlier Crux account holds $${fmtUsdc(a.usdc)} more (open your account to move it).` : ""
              }${
                otherUsd > 0 ? ` You also sent ${describeOther(one.other)}. Crux trades with cash (USDC), so it isn't in this balance yet: open your account to see it.` : ""
              }`
        }
      >
        {profile && (
          // Off on phone widths, where the header is already full.
          <span className="hidden items-center gap-1.5 font-sans sm:inline-flex" title={profile.name ? `@${profile.name}` : undefined}>
            <ProfilePic avatar={profile.avatar} photo={profile.photo} size={20} />
            {profile.name && <span className="hidden max-w-[120px] truncate text-[11.5px] normal-case tracking-normal text-chrome min-[1800px]:inline">@{profile.name}</span>}
          </span>
        )}
        <span className={`h-1.5 w-1.5 rounded-full ${moving.kind === "moving" ? "animate-pulse bg-signal" : protectedNow ? "bg-up" : "bg-down"}`} aria-hidden="true" />
        {/* Says what it opens: the CRUX Account page (balance, deposit, withdraw, holdings, creator rewards). */}
        <span className="hidden font-sans uppercase tracking-[0.14em] text-dim min-[1800px]:inline">Account</span>
        {/* The balance shows whether or not the Savings Vault's read came back (founder 2026-12-05: it read "Account"). */}
        {one.testnet && a.usdc === null ? (
          "Account"
        ) : one.testnet && a.usdc !== null ? (
          <>
            ${fmtUsdc(a.usdc)}
            <span className="font-sans text-[10px] uppercase tracking-[0.12em] text-dim">test</span>
            {one.solana !== null && one.solana > BigInt(0) && (
              <>
                <span className="text-dim">·</span>${fmtUsdc(one.solana)}
                <span className="font-sans text-[10px] uppercase tracking-[0.12em] text-up">real</span>
              </>
            )}
          </>
        ) : (
          // Spendable cash on every chain; the Savings Vault is apart (said in the hover note and on the account page).
          <>
            {one.total !== null ? `$${fmtUsdc(one.total)}` : "…"}
            {/* Coins sent that aren't cash (SOL, ETH, BNB): said, never a silent $0. */}
            {otherUsd > 0 && <span className="text-[10.5px] text-signal">+${otherUsd.toFixed(2)} {one.other.length === 1 ? one.other[0].symbol : "coins"}</span>}
            {/* Money in the Savings Vault: shown beside the cash, never a bare $0 (a user's $4.98 sat there, 2026-12-02). */}
            {sweep.kind === "moving" ? (
              <span className="animate-pulse text-[10.5px] text-signal">+${fmtUsdc(sweep.usdc)} moving in</span>
            ) : (
              a.usdc !== null && a.usdc > BigInt(0) && <span className="text-[10.5px] text-dim">+${fmtUsdc(a.usdc)} vault</span>
            )}
          </>
        )}
      </Link>
    </span>
  );
}
