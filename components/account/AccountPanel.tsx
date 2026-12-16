"use client";

import { useMemo, useState, type ReactNode } from "react";
import { erc20Abi, formatUnits, getAddress, isAddress, parseUnits, zeroAddress, type Address } from "viem";
import { useConfig, useConnection, useReadContract, useReadContracts, useSwitchChain } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { buttonClass } from "@/components/ui/Button";
import { Shell } from "@/components/launch/LaunchView";
import { CrossChainDeposit } from "@/components/account/CrossChainDeposit";
import { sweepsToTrading } from "@/lib/vaultSweep";
import { useNow } from "@/hooks/useLaunchAuction";
import { useAllLaunches } from "@/hooks/useLaunches";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import {
  WITHDRAWAL_CHANGE_DELAY,
  cancelWithdrawalChange,
  cruxAccountAbi,
  finalizeWithdrawalChange,
  setWithdrawalAddress,
  withdrawFromAccount,
  withdrawNetworkFee,
  withdrawToNetwork,
  WITHDRAW_NETWORKS,
  type WithdrawNetwork,
} from "@/lib/account";
import { ExportWallets } from "@/components/account/ExportWallets";
import { EmergencyExit } from "@/components/account/EmergencyExit";
import { WithdrawBalance } from "@/components/account/WithdrawBalance";
import { ProfilePic } from "@/components/account/Avatar";
import { ProfileDialog } from "@/components/account/ProfileDialog";
import { useProfile } from "@/hooks/useProfile";
import { TESTNET, TESTNET_EXPLORER } from "@/lib/chains";
import { FACTORY, FACTORY_V2, FACTORY_V3, FACTORY_V4, FACTORY_V5, FACTORY_V6, FACTORY_V7, FACTORY_V8, TESTNET_USDC } from "@/lib/intents";
import { fmtTokens, fmtUsdc, formatRemaining } from "@/lib/launch";
import { simulateThenWrite } from "@/lib/preflight";
import { useConnectModal } from "@/providers/Web3Provider";
import { useT } from "@/providers/I18nProvider";
import { CreatorRewards } from "@/components/launch/V9Creator";
import { V9_ON } from "@/lib/v9";
import { useV9Holdings } from "@/hooks/useV9Holdings";
import Link from "next/link";
import { NETWORK_LONG } from "@/lib/network";
import { USDC_WORD, USDC_WORD_CAP } from "@/lib/network";
import { IS_TESTNET } from "@/lib/network";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** The login email, mostly hidden (k•••@gmail.com): it shows in screen recordings of this page (founder 2026-12-08). */
const maskEmail = (e: string) => e.replace(/^([^@])[^@]*@/, "$1•••@");

function Card({ title, sub, children, aside, id }: { title: string; sub?: string; children: ReactNode; aside?: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-line bg-panel p-5 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium text-chrome">{title}</h2>
          {sub && <p className="mt-0.5 text-[12px] text-dim">{sub}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A card that opens on a click: for the things most visits never need. */
function Fold({ title, hint, open, children, danger }: { title: string; hint?: string; open?: boolean; children: ReactNode; danger?: boolean }) {
  return (
    <details open={open} className="group rounded-2xl border border-line bg-panel px-5 py-4 sm:px-6">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className={`block text-[14px] ${danger ? "text-down" : "text-chrome"}`}>{title}</span>
          {hint && <span className="mt-0.5 block text-[12px] text-dim">{hint}</span>}
        </span>
        <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 shrink-0 text-dim transition-transform group-open:rotate-180">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}

type Busy = null | "bind" | "change" | "cancel" | "finalize" | "withdraw" | "sweep" | "deposit" | "move" | "send" | "create" | "totrade";

/** The logged-in trader's Crux account: deposit address, protection, withdrawal address and withdrawals. */
export function AccountPanel() {
  const t = useT();
  const a = useCruxAccount();
  const config = useConfig();
  const { address: wallet, chainId } = useConnection();
  const { mutateAsync: switchChain } = useSwitchChain();
  const { openConnect } = useConnectModal();
  const now = useNow();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [to, setTo] = useState("");
  const [changing, setChanging] = useState(false);
  // The Manage card: withdraw, the withdrawal address, creator rewards.
  // V9 tokens in the account: the emergency sweep takes them out too.
  const v9 = useV9Holdings(a.account);
  const [amount, setAmount] = useState("");
  // The connected wallet's test USDC, for depositing straight from it (no token import in the wallet needed).
  const walletUsdc = useReadContract({
    chainId: TESTNET.id,
    address: TESTNET_USDC,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [wallet ?? zeroAddress],
    query: { enabled: Boolean(wallet), refetchInterval: 15_000 },
  });

  // Launch tokens the account holds: swept along with USDC (they're listed on the Portfolio page).
  const { launches } = useAllLaunches(FACTORY, FACTORY_V2, FACTORY_V3, FACTORY_V4, FACTORY_V5, FACTORY_V6, FACTORY_V7, FACTORY_V8);
  const tokens = useMemo(() => launches.filter((l) => l.v2 && l.v2.status === 1), [launches]);
  const balances = useReadContracts({
    contracts: tokens.map((l) => ({ chainId: TESTNET.id, address: l.v2!.token, abi: erc20Abi, functionName: "balanceOf" as const, args: [a.account ?? zeroAddress] as const })),
    query: { enabled: a.account !== null && tokens.length > 0, refetchInterval: 15_000 },
  });
  const held = tokens.flatMap((l, i) => {
    const b = balances.data?.[i]?.result;
    return typeof b === "bigint" && b > BigInt(0) ? [{ launch: l, balance: b }] : [];
  });
  // What the older accounts (V2, V1) and the connected wallet still hold of each launch token: moved over by hand.
  const elsewhere = [...a.legacy.map((l) => l.account), wallet ?? zeroAddress];
  const otherBalances = useReadContracts({
    contracts: elsewhere.flatMap((who) => tokens.map((l) => ({ chainId: TESTNET.id, address: l.v2!.token, abi: erc20Abi, functionName: "balanceOf" as const, args: [who] as const }))),
    query: { enabled: a.loggedIn && tokens.length > 0, refetchInterval: 15_000 },
  });
  const heldBy = (k: number) =>
    tokens.flatMap((l, i) => {
      const b = otherBalances.data?.[k * tokens.length + i]?.result;
      return typeof b === "bigint" && b > BigInt(0) ? [{ launch: l, balance: b }] : [];
    });
  const legacyHeld = a.legacy.map((l, k) => ({ ...l, tokens: heldBy(k) })).filter((l) => (l.usdc ?? BigInt(0)) > BigInt(0) || l.tokens.length > 0);
  const walletTokens = wallet ? heldBy(a.legacy.length) : [];
  const [withdrawTo, setWithdrawTo] = useState("");
  /** Where a withdrawal arrives: Base (null), or another network, always the same bound wallet there. */
  const [withdrawNet, setWithdrawNet] = useState<WithdrawNetwork | null>(null);

  const run = async (kind: Busy, fn: () => Promise<unknown>, done: string) => {
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(done);
      a.refresh();
      void balances.refetch();
      void otherBalances.refetch();
    } catch (e) {
      setError((e as Error).message.split("\n")[0]);
    } finally {
      setBusy(null);
    }
  };

  if (!a.ready) return <Frame><p className="text-[13px] text-dim">Loading…</p></Frame>;

  if (!a.loggedIn) {
    return (
      <Frame>
        <div className="rounded-xl border border-line px-6 py-12 text-center">
          <p className="mx-auto max-w-[520px] text-[14px] leading-relaxed text-muted">
            Log in with email or Google to get a Crux account: a deposit address for {USDC_WORD} that trades in one click, with no wallet
            pop-ups and no gas. Its funds can only trade through Crux or go back to a wallet you choose.
          </p>
          <button type="button" onClick={a.login} className={buttonClass("primary", "md", "mt-6 font-semibold")}>
            Log in with email or Google
          </button>
        </div>
      </Frame>
    );
  }

  if (a.setup.needed) {
    const typed = withdrawTo.trim() || a.setup.suggested || wallet || "";
    const choice = isAddress(typed, { strict: false }) ? getAddress(typed) : null;
    const bad = typed !== "" && (!choice || choice === a.owner);
    return (
      <Frame label={a.label} onLogout={() => void a.logout()}>
        {/* The one balance can be withdrawn without a Savings Vault. */}
        {!IS_TESTNET && (
          <div className="mx-auto mb-6 max-w-[560px]">
            <WithdrawBalance asAccount />
            <div className="mt-6">
              <EmergencyExit />
            </div>
          </div>
        )}
        {/* Mainnet: the one balance does everything (trade, launch, Desk, withdraw), so a login without a Savings Vault isn't
            offered one: "Create my account" read as if their account didn't exist yet (founder, 2026-12-08). */}
        {IS_TESTNET && (
        <section className="mx-auto max-w-[560px] rounded-xl border border-line p-6">
          <h2 className="text-[17px] font-medium text-chrome">{IS_TESTNET ? "Create your Crux account" : "Savings Vault (optional)"}</h2>
          {/* Which login key was checked for an earlier account, so "I had one" can be told apart from a different key. */}
          {a.owner && <p className="mt-1 font-mono text-[10.5px] text-dim">No earlier Crux account for login key {a.owner.slice(0, 6)}…{a.owner.slice(-4)}</p>}
          <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
            One account that trades, takes standing orders and launches tokens, with no gas and no pop-ups. Its address ends in{" "}
            <span className="font-mono text-chrome">5afe</span>, like every token you launch from it.
          </p>
          <p className="mt-3 text-[13px] leading-relaxed text-muted">
            Choose the wallet withdrawals go to. The account is created bound to it, and it is the only place funds can leave to. It is part of the
            account&rsquo;s address, so use the same wallet on every device. Changing it later takes 48 hours.
          </p>
          <label htmlFor="v3-withdrawal" className="mt-5 block text-[12px] text-dim">Withdrawal wallet</label>
          <input
            id="v3-withdrawal"
            autoComplete="off"
            spellCheck={false}
            placeholder="0x…"
            value={typed}
            onChange={(e) => setWithdrawTo(e.target.value.trim())}
            className="mt-1.5 w-full rounded-lg border border-line bg-void/60 px-3 py-2.5 font-mono text-[13px] text-chrome outline-none focus:border-line-2"
          />
          <p className="mt-1.5 text-[11.5px] text-dim">
            {bad
              ? "That can't be a withdrawal wallet."
              : a.setup.suggested && choice === a.setup.suggested
                ? "The wallet your earlier Crux account withdraws to."
                : choice && wallet && choice === getAddress(wallet)
                  ? "Your connected wallet."
                  : `Any 0x wallet you hold yourself (MetaMask, Rabby…), not an exchange address. Withdrawals arrive there on the network you pick: ${["Base", ...WITHDRAW_NETWORKS.map((n) => n.label)].join(" or ")}.`}
          </p>
          {!typed && (
            <button type="button" onClick={openConnect} className={buttonClass("outline", "sm", "mt-3")}>
              Connect a wallet to use it
            </button>
          )}
          {error && <p role="status" className="mt-3 text-[12.5px] text-down">{error}</p>}
          <button
            type="button"
            disabled={!choice || bad || busy !== null}
            onClick={() => run("create", () => a.setup.create(choice!), "Your Crux account is ready. Deposit to it below.")}
            className={buttonClass("primary", "md", "mt-5 w-full font-semibold")}
          >
            {busy === "create" ? "Finding your …5afe address…" : "Create my account"}
          </button>
        </section>
        )}
      </Frame>
    );
  }

  if (!a.owner || !a.account || !a.sign) {
    return <Frame><p className="text-[13px] text-dim">Setting up your login key…</p></Frame>;
  }

  const owner = a.owner;
  const account = a.account;
  const sign = a.sign;
  const bound = a.withdrawalAddress;
  const pending = a.pendingWithdrawalAddress;
  const eta = a.withdrawalChangeEta;
  const target = isAddress(to.trim(), { strict: false }) ? getAddress(to.trim()) : null;
  const invalidTarget = to.trim() !== "" && (!target || target === account || target === owner);
  const units = (() => {
    try {
      const v = amount ? parseUnits(amount, 6) : null;
      return v !== null && v > BigInt(0) ? v : null;
    } catch {
      return null;
    }
  })();
  const overBalance = units !== null && a.usdc !== null && units > a.usdc;
  const isBoundWallet = Boolean(wallet && bound && getAddress(wallet) === bound);
  /** Base Sepolia: one USDC transfer from the connected wallet into the account (the deposit box's Base choice). */
  /**
   * Savings Vault money into trading cash when the vault pays out to an outside wallet (founder 2026-12-02: a user's
   * $4.98 sat in the vault, bound to his MetaMask, and he couldn't trade): the vault pays that wallet (free, silent), then
   * the wallet sends it on to the login's own wallet, where the one balance trades with it (one confirm in the wallet).
   * USDC already sitting in that wallet goes along too, so a second click finishes a half-done move.
   */
  const moveToTrading = (vaultUnits: bigint) =>
    run(
      "totrade",
      async () => {
        if (!sign || !owner || !account || !bound) throw new Error("Your account isn't ready yet. Try again in a moment.");
        if (!wallet || wallet.toLowerCase() !== bound.toLowerCase()) throw new Error(`Connect your wallet ${short(bound)} first: the vault pays out only there.`);
        if (chainId !== TESTNET.id) await switchChain({ chainId: TESTNET.id });
        const before = (await walletUsdc.refetch()).data ?? BigInt(0);
        if (vaultUnits > BigInt(0)) {
          await withdrawFromAccount(sign, owner, account, TESTNET_USDC, vaultUnits);
          let have = before;
          for (let i = 0; i < 30 && have < before + vaultUnits; i++) {
            await new Promise((r) => setTimeout(r, 2_000));
            have = (await walletUsdc.refetch()).data ?? have;
          }
          if (have < before + vaultUnits) throw new Error("Your earlier account sent it to your wallet, but it hasn't shown up yet. Press the button again in a minute to finish.");
        }
        const send = (await walletUsdc.refetch()).data ?? BigInt(0);
        if (send <= BigInt(0)) throw new Error("Nothing to move yet.");
        const hash = await simulateThenWrite(config, wallet, { address: TESTNET_USDC, abi: erc20Abi, functionName: "transfer", args: [owner, send], chainId: TESTNET.id });
        await waitForTransactionReceipt(config, { hash, chainId: TESTNET.id });
      },
      "Moved into your trading cash: it shows in your balance at the top within a few seconds.",
    );

  const deposit = (units: bigint) =>
    run(
      "deposit",
      async () => {
        if (chainId !== TESTNET.id) await switchChain({ chainId: TESTNET.id });
        const hash = await simulateThenWrite(config, wallet!, {
          address: TESTNET_USDC,
          abi: erc20Abi,
          functionName: "transfer",
          args: [account, units],
          chainId: TESTNET.id,
        });
        await waitForTransactionReceipt(config, { hash, chainId: TESTNET.id });
        void walletUsdc.refetch();
      },
      `Deposited $${fmtUsdc(units)} ${USDC_WORD} from your wallet.`,
    );

  const sweep = () =>
    run(
      "sweep",
      async () => {
        // Every token the account holds, V9 included (a sweep that left them behind wouldn't rescue them).
        const list = [TESTNET_USDC, ...held.map((h) => h.launch.v2!.token), ...v9.holdings.map((h) => h.token)];
        // The wallet may still be on the chain it last deposited from.
        if (chainId !== TESTNET.id) await switchChain({ chainId: TESTNET.id });
        await simulateThenWrite(config, wallet!, { address: account, abi: cruxAccountAbi, functionName: "emergencySweep", args: [list], chainId: TESTNET.id });
      },
      "Swept: everything in the account went to your bound wallet, and any pending change is cancelled.",
    );

  // Mainnet: one Crux account (the card at the top). An earlier 5afe account shows only while it still holds something,
  // so its money can be moved; an empty one isn't a second account to think about (founder 2026-12-08).
  const oldHas = !IS_TESTNET && ((a.usdc ?? BigInt(0)) > BigInt(0) || held.length > 0 || v9.holdings.length > 0);
  const showVault = IS_TESTNET || oldHas;

  // Protection, said once at the top: green while withdrawals are locked to one wallet, red until then.
  const status = (
    <div className="flex flex-wrap items-center gap-2">
      {bound ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-up/40 bg-up/[0.06] px-3 py-1 text-[12px] text-up">
          <span className="h-1.5 w-1.5 rounded-full bg-up" aria-hidden="true" />
          {t("vault.protected", { address: short(bound) })}
        </span>
      ) : (
        <a href="#withdrawal-wallet" className="inline-flex items-center gap-1.5 rounded-full border border-down/60 bg-down/[0.06] px-3 py-1 text-[12px] text-down hover:border-down">
          <span className="h-1.5 w-1.5 rounded-full bg-down" aria-hidden="true" />
          {t("vault.notProtected")}
        </a>
      )}
      {pending && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/60 bg-gold/[0.06] px-3 py-1 text-[12px] text-gold">
          Change pending → {short(pending)}
        </span>
      )}
    </div>
  );

  return (
    <Frame label={a.label} onLogout={() => void a.logout()} status={IS_TESTNET ? status : undefined}>
      {legacyHeld.map((l) => (
        <section key={l.account} className="rounded-xl border border-signal/50 bg-signal/[0.04] p-4 text-[13px]">
          <h2 className="font-medium text-chrome">Move what&rsquo;s left in your {l.label === "previous" ? "previous" : l.label} account</h2>
          <p className="mt-1 text-muted">
            Your earlier account {short(l.account)} still holds{" "}
            {[(l.usdc ?? BigInt(0)) > BigInt(0) ? `$${fmtUsdc(l.usdc!)} ${USDC_WORD}` : null, ...l.tokens.map((h) => `${fmtTokens(h.balance)} $${h.launch.symbol ?? "token"}`)]
              .filter(Boolean)
              .join(", ")}
            . Step 1 sends it to its withdrawal wallet (no gas). Step 2 deposits it here: USDC with the deposit box, tokens with
            &ldquo;Send to your account&rdquo; below.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {l.withdrawalAddress ? (
              <button
                type="button"
                disabled={busy !== null || !a.sign || !a.owner}
                onClick={() =>
                  run(
                    "move",
                    async () => {
                      if ((l.usdc ?? BigInt(0)) > BigInt(0)) await withdrawFromAccount(a.sign!, a.owner!, l.account, TESTNET_USDC, l.usdc!);
                      for (const h of l.tokens) await withdrawFromAccount(a.sign!, a.owner!, l.account, h.launch.v2!.token, h.balance);
                    },
                    `Sent to ${short(l.withdrawalAddress!)}. Now deposit it into this account below.`,
                  )
                }
                className={buttonClass("primary", "sm")}
              >
                {busy === "move" ? "Withdrawing…" : `1. Withdraw everything to ${short(l.withdrawalAddress)}`}
              </button>
            ) : wallet ? (
              <button
                type="button"
                disabled={busy !== null || !a.sign || !a.owner}
                onClick={() => run("bind", () => setWithdrawalAddress(a.sign!, a.owner!, l.account, wallet), `The old account now withdraws only to ${short(wallet)}. Withdraw next.`)}
                className={buttonClass("primary", "sm")}
              >
                Bind the old account to {short(wallet)} first
              </button>
            ) : (
              <button type="button" onClick={openConnect} className={buttonClass("primary", "sm")}>
                Connect your wallet to move it
              </button>
            )}
          </div>
        </section>
      ))}

      {(error || notice) && (
        <p role="status" className={`rounded-lg border px-4 py-3 text-[13px] ${error ? "border-down/50 text-down" : "border-up/40 text-up"}`}>
          {error ?? notice}
        </p>
      )}

      {/* Money on the left (what most visits are for), security on the right (set once, rarely touched). */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Mainnet: withdraw from the one balance (every chain) to the bound wallet; the Vault's own withdraw is below. */}
          {!IS_TESTNET && <WithdrawBalance asAccount />}

          {showVault && (
          <Card
            title={IS_TESTNET ? "Deposit" : "Money in your earlier account"}
            sub={IS_TESTNET ? undefined : `An older Crux account (${account.slice(0, 6)}…${account.slice(-4)}) still holds this. Move it into your balance.`}
            aside={<span className="shrink-0 font-mono text-[15px] text-chrome">{a.usdc !== null ? `$${fmtUsdc(a.usdc)}` : "…"} <span className="text-[12px] text-dim">{USDC_WORD}</span></span>}
          >
            {IS_TESTNET ? (
              // One box for every chain: Base Sepolia (a transfer, or the address to send to) and the cross-chain ones.
              <CrossChainDeposit account={account} onOpened={a.refresh} base={{ balance: walletUsdc.data, busy: busy === "deposit", deposit }} />
            ) : (
              // Mainnet: cash to trade with goes in through Add money (the login's wallets on every chain). The vault keeps
              // money apart: it isn't spent on trades, and it only leaves to the bound wallet (founder 2026-12-02: a user
              // sent $4.98 to the vault's address here and saw $0 at the top).
              <>
                <p className="text-[13px] text-muted">
                  {sweepsToTrading(a.owner, a.withdrawalAddress)
                    ? "Money that lands here moves into your trading cash by itself (free), so you can trade with it. To add cash, use Add money."
                    : a.withdrawalAddress
                      ? `Money here can only go to your withdrawal wallet ${short(a.withdrawalAddress)}, so Crux can't trade with it. To trade with it, withdraw it there and send it back with Add money. To add cash, use Add money.`
                      : "To add cash you can trade with, use Add money."}
                </p>
                {!sweepsToTrading(a.owner, a.withdrawalAddress) && bound && ((a.usdc ?? BigInt(0)) > BigInt(0) || (wallet?.toLowerCase() === bound.toLowerCase() && (walletUsdc.data ?? BigInt(0)) > BigInt(0))) && (
                  <div className="mt-3">
                    {wallet?.toLowerCase() === bound.toLowerCase() ? (
                      <button type="button" disabled={busy !== null} onClick={() => moveToTrading(a.usdc ?? BigInt(0))} className={buttonClass("primary", "sm")}>
                        {busy === "totrade" ? "Moving…" : `Move $${fmtUsdc((a.usdc ?? BigInt(0)) + (walletUsdc.data ?? BigInt(0)))} to trading cash`}
                      </button>
                    ) : (
                      <button type="button" onClick={openConnect} className={buttonClass("primary", "sm")}>
                        Connect {short(bound)} to move it to trading cash
                      </button>
                    )}
                    <p className="mt-1.5 text-[11.5px] text-dim">Your earlier account pays your wallet (free), then your wallet asks you once to send it on. Sending on Base needs a little ETH there for gas.</p>
                  </div>
                )}
                {/* No other way in: money goes in only through Add money, into trading cash (founder 2026-12-02). */}
              </>
            )}
            <div>
              {wallet && (
                <>
                  {walletTokens.length > 0 && (
                    <details className="mt-4 border-t border-line pt-4">
                      <summary className="cursor-pointer text-[12px] text-muted hover:text-chrome">Move tokens from your wallet to this account ({walletTokens.length})</summary>
                      <div className="mt-3 flex flex-wrap gap-2">
                      {walletTokens.map((h) => (
                        <button
                          key={h.launch.v2!.token}
                          type="button"
                          disabled={busy !== null}
                          onClick={() =>
                            run(
                              "send",
                              async () => {
                                if (chainId !== TESTNET.id) await switchChain({ chainId: TESTNET.id });
                                const hash = await simulateThenWrite(config, wallet, { address: h.launch.v2!.token, abi: erc20Abi, functionName: "transfer", args: [account, h.balance], chainId: TESTNET.id });
                                await waitForTransactionReceipt(config, { hash, chainId: TESTNET.id });
                              },
                              `Sent ${fmtTokens(h.balance)} $${h.launch.symbol ?? "token"} to your Crux account.`,
                            )
                          }
                          className={buttonClass("outline", "sm")}
                        >
                          Send {fmtTokens(h.balance)} ${h.launch.symbol ?? "token"} to your account
                        </button>
                      ))}
                      </div>
                    </details>
                  )}
                </>
              )}
            </div>
            {!a.deployed && (
              <p className="mt-3 text-[11.5px] leading-relaxed text-dim">
                {a.v3
                  ? "The account contract is deployed for you, free, with your first trade, standing order or launch, already bound to your withdrawal wallet."
                  : "The account contract is deployed for you, free, with your first trade or when you bind a withdrawal address."}{" "}
                Deposits sent before then are already yours.
              </p>
            )}
              <details open={IS_TESTNET} className="group mt-5 border-t border-line pt-4">
              <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] text-chrome [&::-webkit-details-marker]:hidden">
                Withdraw from the vault
                <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 text-dim transition-transform group-open:rotate-180">
                  <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <div className="mt-3">
              {bound && WITHDRAW_NETWORKS.length > 0 && (
                <div className="mb-3">
                  <p className="text-[12px] text-dim">Where should it arrive?</p>
                  <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Network it arrives on">
                    {[null, ...WITHDRAW_NETWORKS].map((n) => (
                      <button
                        key={n?.chainId ?? "base"}
                        type="button"
                        role="radio"
                        aria-checked={withdrawNet?.chainId === n?.chainId}
                        onClick={() => setWithdrawNet(n)}
                        className={`rounded-lg border px-3 py-2 text-left ${withdrawNet?.chainId === n?.chainId ? "border-chrome/60 bg-tint/[0.05]" : "border-line hover:border-line-2"}`}
                      >
                        <span className="block text-[13.5px] text-chrome">{n ? n.label : "Base"}</span>
                        <span className="block text-[11px] text-dim">{n ? `As ${n.coin} · fee $0.20 + 0.1%` : `As ${USDC_WORD} · free`}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="text-[12.5px] text-muted">{bound ? (withdrawNet ? (
                <>
                  To your wallet <span className="font-mono text-chrome">{short(bound)}</span> on {withdrawNet.label}, the same address there. It arrives in seconds as {withdrawNet.coin}
                  {units ? <>: you get <span className="font-mono text-chrome">${fmtUsdc(units > withdrawNetworkFee(units) ? units - withdrawNetworkFee(units) : BigInt(0))}</span></> : null}.
                </>
              ) : <>{USDC_WORD_CAP} to <span className="font-mono text-chrome">{short(bound)}</span>, the only place it can go. Free: Crux pays the network fee.</>) : (
                <>
                  Set where withdrawals go first:{" "}
                  <a href="#withdrawal-wallet" className="text-chrome underline decoration-line-2 hover:text-signal">
                    add your withdrawal wallet
                  </a>
                  .
                </>
              )}</p>
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-void/60 px-3 py-2.5 focus-within:border-line-2">
                <span className="font-mono text-dim">$</span>
                <label htmlFor="withdraw-amount" className="sr-only">USDC to withdraw</label>
                <input
                  id="withdraw-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                  className="w-full min-w-0 bg-transparent font-mono text-[18px] text-chrome outline-none placeholder:text-dim"
                />
                <button type="button" disabled={!a.usdc} onClick={() => a.usdc && setAmount(formatUnits(a.usdc, 6))} className="shrink-0 text-[11px] uppercase tracking-[0.14em] text-muted hover:text-chrome disabled:opacity-40">
                  Max
                </button>
              </div>
              <button
                type="button"
                disabled={!bound || !units || overBalance || busy !== null}
                onClick={() => run("withdraw", async () => {
                  if (withdrawNet) await withdrawToNetwork(sign, owner, account, units!, withdrawNet);
                  else await withdrawFromAccount(sign, owner, account, TESTNET_USDC, units!);
                  setAmount("");
                }, withdrawNet ? `Sent $${fmtUsdc(units!)}. It arrives at ${short(bound!)} on ${withdrawNet.label} in a few seconds.` : `Withdrew $${fmtUsdc(units!)} to ${short(bound!)}.`)}
                className={buttonClass("primary", "md", "mt-3 w-full font-semibold")}
              >
                {busy === "withdraw" ? "Withdrawing…" : overBalance ? "More than the account holds" : "Withdraw"}
              </button>
              </div>
            </details>
            <div className="mt-5 flex flex-wrap border-t border-line pt-4 gap-x-4 gap-y-1 text-[11.5px]">
              <Link href="/portfolio" className="text-chrome underline decoration-line-2 hover:text-signal">
                Your holdings are in Portfolio →
              </Link>
              <a href={`${TESTNET_EXPLORER}/address/${account}`} target="_blank" rel="noopener noreferrer" className="text-dim underline decoration-line-2 hover:text-chrome">
                View on Basescan
              </a>
            </div>
          </Card>
          )}

          {V9_ON && (
            <Card title="Creator rewards" sub="Fees from the coins you launched.">
              <CreatorRewards bare />
            </Card>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6" aria-label="Security">
          {showVault && (
          <Card id="withdrawal-wallet" title={IS_TESTNET ? "Withdrawal wallet" : "Earlier account's withdrawal wallet"} sub="The only wallet that account can pay out to.">
              {!bound ? (
                <>
                  <p className="text-[12.5px] leading-relaxed text-muted">
                    {t("vault.bindRule")}
                  </p>
                  <AddressField value={to} onChange={setTo} invalid={invalidTarget} wallet={wallet} onConnect={openConnect} />
                  <button
                    type="button"
                    disabled={!target || invalidTarget || busy !== null}
                    onClick={() => run("bind", () => setWithdrawalAddress(sign, owner, account, target!), `Bound: withdrawals now go only to ${short(target!)}.`)}
                    className={buttonClass("primary", "md", "mt-3 w-full font-semibold")}
                  >
                    {busy === "bind" ? "Binding…" : "Bind withdrawal address"}
                  </button>
                </>
              ) : (
                <>
                  <code className="block break-all rounded-lg border border-line bg-void/60 px-3 py-2.5 font-mono text-[12.5px] text-chrome">{bound}</code>
                  {pending ? (
                    <div className="mt-4 rounded-lg border border-signal/50 px-4 py-3">
                      <p className="text-[12.5px] text-chrome">
                        Change requested to <span className="font-mono">{short(pending)}</span>
                      </p>
                      <p className="mt-1 text-[12px] text-muted">
                        {eta !== null && (now === null || eta > now) ? (now === null ? "Takes effect 48 hours after the request." : `Takes effect in ${formatRemaining(eta - now)}.`) : "The 48 hours have passed: finalize it to apply."} Didn&apos;t
                        request this? Cancel it now, or sweep everything to {short(bound)} from that wallet.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" disabled={busy !== null} onClick={() => run("cancel", () => cancelWithdrawalChange(sign, owner, account), "Change cancelled.")} className={buttonClass("outline", "sm")}>
                          {busy === "cancel" ? "Cancelling…" : "Cancel change"}
                        </button>
                        {eta !== null && now !== null && eta <= now && (
                          <button type="button" disabled={busy !== null} onClick={() => run("finalize", () => finalizeWithdrawalChange(owner, account), `Withdrawals now go only to ${short(pending)}.`)} className={buttonClass("primary", "sm")}>
                            {busy === "finalize" ? "Applying…" : "Finalize change"}
                          </button>
                        )}
                      </div>
                    </div>
                  ) : changing ? (
                    <>
                      <p className="mt-4 text-[12.5px] text-muted">The new address takes over after {WITHDRAWAL_CHANGE_DELAY / 3600} hours. Until then withdrawals still go to the current one.</p>
                      <AddressField value={to} onChange={setTo} invalid={invalidTarget || target === bound} wallet={wallet} onConnect={openConnect} />
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={!target || invalidTarget || target === bound || busy !== null}
                          onClick={() =>
                            run(
                              "change",
                              async () => {
                                await setWithdrawalAddress(sign, owner, account, target!);
                                setChanging(false);
                                setTo("");
                              },
                              `Change requested: ${short(target!)} takes over in 48 hours.`,
                            )
                          }
                          className={buttonClass("primary", "sm", "font-semibold")}
                        >
                          {busy === "change" ? "Requesting…" : "Request change"}
                        </button>
                        <button type="button" onClick={() => setChanging(false)} className={buttonClass("ghost", "sm")}>
                          Keep current
                        </button>
                      </div>
                    </>
                  ) : (
                    <button type="button" onClick={() => setChanging(true)} className={buttonClass("outline", "sm", "mt-3")}>
                      Change address (48-hour wait)
                    </button>
                  )}
                </>
              )}
            {bound && <p className="mt-3 text-[12px] text-dim">Changing it takes 48 hours, so a stolen login can&apos;t send your money away.</p>}
          </Card>
          )}

          {bound && showVault && (
            // The emergency exit, out of the way until it's needed: open on its own while an address change is pending.
            <Fold title={IS_TESTNET ? "Emergency exit" : "Earlier account: emergency exit"} hint="Pull everything out of it in one go" open={Boolean(pending)} danger>
                <p className="text-[12px] leading-relaxed text-dim">
                  Connected as {short(bound)}, you can cancel any pending change and pull everything out of the account to that
                  wallet in one transaction (you pay its gas).
                </p>
                {isBoundWallet ? (
                  <button type="button" disabled={busy !== null} onClick={sweep} className={buttonClass("outline", "sm", "mt-3 border-down/60 text-down hover:border-down")}>
                    {busy === "sweep" ? "Sweeping…" : "Sweep everything to this wallet"}
                  </button>
                ) : (
                  <button type="button" onClick={openConnect} className={buttonClass("ghost", "sm", "mt-2 px-0")}>
                    Connect {short(bound)} to use it
                  </button>
                )}
            </Fold>
          )}

          {/* Mainnet: the one account's Emergency card (stop everything, withdraw all, cancel a change; key export inside). */}
          {IS_TESTNET ? <ExportWallets /> : <EmergencyExit />}

          <Fold title="How your account works" hint="Balance, speed and safety">
            {IS_TESTNET ? (
              <p className="text-[11.5px] leading-relaxed text-dim">
                How it&apos;s protected: your login signs every trade and withdrawal, and Crux pays the network fee. Your money can only be traded on Crux, with
                every trade and refund coming back to this account, or sent to your own wallet. Someone who stole your login could trade but never take
                funds out: changing the withdrawal wallet waits 48 hours, and you can cancel it. Testnet only.
              </p>
            ) : (
              <div className="space-y-2 text-[11.5px] leading-relaxed text-dim">
                <p>
                  Your balance: cash and coins sit in your own wallets on Base, Solana, BNB Chain, Robinhood Chain and Elysium (you can export their keys). Crux&apos;s server
                  signs trades for them within fixed rules: swaps that pay your own wallet, and moves between your own wallets. Crux pays the network fee.
                </p>
                <p>
                  Speed: a buy is instant when your cash is already on that coin&apos;s chain. Otherwise your cash moves there first, a few seconds and
                  about $0.02–0.08, and opening a coin moves your first quick-buy size ahead of time.
                </p>
                <p>
                  Safety: money leaves your Crux account only to your locked withdrawal wallet, and changing that wallet waits 48 hours (you get an alert
                  and can cancel), so someone who got into your login couldn&apos;t send your money away.
                </p>
              </div>
            )}
          </Fold>
        </aside>
      </div>
    </Frame>
  );
}

function AddressField({ value, onChange, invalid, wallet, onConnect }: { value: string; onChange: (v: string) => void; invalid: boolean; wallet: Address | undefined; onConnect: () => void }) {
  return (
    <div className="mt-3">
      <label htmlFor="withdrawal-address" className="sr-only">Withdrawal address</label>
      <input
        id="withdrawal-address"
        autoComplete="off"
        spellCheck={false}
        placeholder="0x… a wallet you control"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-lg border bg-void/60 px-3 py-2.5 font-mono text-[12.5px] text-chrome outline-none placeholder:font-sans placeholder:text-dim ${invalid ? "border-down/60" : "border-line focus:border-line-2"}`}
      />
      <div className="mt-1.5 flex items-center justify-between text-[11.5px]">
        <span className="text-down">{invalid ? "Use a wallet address you control (not the account or its login key)." : ""}</span>
        {wallet ? (
          <button type="button" onClick={() => onChange(wallet)} className="text-muted hover:text-chrome">
            Use connected wallet {`${wallet.slice(0, 6)}…${wallet.slice(-4)}`}
          </button>
        ) : (
          <button type="button" onClick={onConnect} className="text-muted hover:text-chrome">
            Connect a wallet to fill it in
          </button>
        )}
      </div>
    </div>
  );
}

/** The login's public name and avatar, with Edit (the same dialog as the first login's). */
function ProfileChip() {
  const { profile, known } = useProfile();
  const [editing, setEditing] = useState(false);
  if (!known) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setEditing(true)}
        title="Change your name and avatar"
        className="inline-flex items-center gap-2 rounded-full border border-line-2 py-1 pl-1 pr-3 text-[12.5px] text-chrome hover:border-chrome/50"
      >
        <ProfilePic avatar={profile?.avatar ?? 0} photo={profile?.photo} size={26} />
        {profile?.name ? <span className="font-mono">@{profile.name}</span> : <span className="text-muted">Pick your name</span>}
        <span className="text-[11px] text-dim">Edit</span>
      </button>
      {/* The bio and handles, beside it (wrapping under on phones). */}
      {(profile?.bio || profile?.links?.x || profile?.links?.telegram) && (
        <span className="flex max-w-[360px] flex-col gap-0.5 text-[12px]">
          {profile.bio && <span className="text-muted">{profile.bio}</span>}
          <span className="flex gap-3">
            {profile.links?.x && (
              <a href={`https://x.com/${profile.links.x}`} target="_blank" rel="noopener noreferrer nofollow" className="font-mono text-dim hover:text-chrome">
                X @{profile.links.x}
                {profile.socials.twitter?.toLowerCase() === profile.links.x.toLowerCase() && <span className="text-up"> ✓</span>}
              </a>
            )}
            {profile.links?.telegram && (
              <a href={`https://t.me/${profile.links.telegram}`} target="_blank" rel="noopener noreferrer nofollow" className="font-mono text-dim hover:text-chrome">
                Telegram @{profile.links.telegram}
                {profile.socials.telegram?.toLowerCase() === profile.links.telegram.toLowerCase() && <span className="text-up"> ✓</span>}
              </a>
            )}
          </span>
        </span>
      )}
      {editing && <ProfileDialog mode="edit" onClose={() => setEditing(false)} />}
    </>
  );
}

function Frame({ children, label, onLogout, status }: { children: ReactNode; label?: string | null; onLogout?: () => void; status?: ReactNode }) {
  return (
    <Shell mode="live">
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-line pb-6">
          <div>
            <p className="text-[12px] text-dim">Crux account · {NETWORK_LONG}</p>
            <h1 className="mt-1.5 font-display-md text-[30px] text-chrome">Your Crux account</h1>
            {status && <div className="mt-3">{status}</div>}
          </div>
          {onLogout && (
            <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted">
              <ProfileChip />
              {label && <span className="font-mono text-dim" title="Your login email">{maskEmail(label)}</span>}
              <button type="button" onClick={onLogout} className={buttonClass("outline", "sm")}>
                Log out
              </button>
            </div>
          )}
        </header>
        {children}
      </div>
    </Shell>
  );
}
