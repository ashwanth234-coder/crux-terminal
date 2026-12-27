"use client";

import { Glyph } from "@/components/ui/Glyph";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { usePrivy } from "@privy-io/react-auth";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { useSolanaTrading } from "@/hooks/useSolanaTrading";
import { IS_TESTNET } from "@/lib/network";
import { useChainLive } from "@/hooks/useBnbTrading";

type Net = "base" | "solana" | "bnb" | "robinhood" | "elysium";

/**
 * Add money (plan phase E): one question, "which network are you sending on?", then the one address for it, with
 * Copy and a QR code. Both land in the one Crux balance: the account address takes Base USDC (and, later, every 0x
 * network); the Solana address takes Solana USDC. Nothing else about chains is said.
 */
export function AddMoneyButton({ className = "", compact = false }: { className?: string; /** In the header: quiet, so the page keeps its one orange button; on phones a round + alone. */ compact?: boolean }) {
  const crux = useCruxAccount();
  const [open, setOpen] = useState(false);
  // Mainnet cash goes to the login's own wallets, so the Savings Vault isn't needed (founder 2026-12-07: a login with no
  // vault saw no way to add money anywhere). Base Sepolia still deposits into the account.
  if (!crux.loggedIn || !(IS_TESTNET ? crux.account : crux.owner)) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full ${compact ? "bg-panel-2 px-3.5 text-chrome hover:bg-raise max-sm:w-9 max-sm:justify-center max-sm:px-0" : "bg-signal px-4 text-on-signal hover:bg-signal-lift"} text-[13px] font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] ${className}`}
        title="Add money to your Crux account"
      >
        <Glyph name="plus" className="h-3.5 w-3.5" />
        <span className={compact ? "max-sm:sr-only" : undefined}>Add money</span>
      </button>
      {open && <AddMoneySheet onClose={() => setOpen(false)} />}
    </>
  );
}

function AddMoneySheet({ onClose }: { onClose: () => void }) {
  const crux = useCruxAccount();
  const { holdings } = useSolanaTrading(null);
  // The login's Solana wallet is on its Privy login already: shown at once, not after the server's balance read (which
  // took a while, and refuses a brand-new login until its wallet exists). The server uses this same wallet.
  const { user } = usePrivy();
  // With more than one (none known, but early logins got two 0x keys) the server's pick is waited for.
  const solanaKeys = (user?.linkedAccounts ?? []).filter((x) => x.type === "wallet" && "chainType" in x && x.chainType === "solana" && "walletClientType" in x && x.walletClientType === "privy");
  const onlyKey = solanaKeys.length === 1 && "address" in solanaKeys[0] ? solanaKeys[0].address : null;
  const solanaAddress = holdings?.wallet ?? onlyKey;
  const [net, setNet] = useState<Net>("base");
  const rhLive = useChainLive("robinhoodTrading") === true;
  // Elysium (2026-12-16): offered once its trading is on; its USDC joins the one balance like every other chain's.
  const elyLive = useChainLive("elysiumTrading") === true;
  // BNB Chain: the login's own wallet (Crux's account contract can't trade there); its USDT is the BNB-side cash.
  // Base mainnet (Option A): the same login wallet, so Base cash trades at Base speed; the Crux account is the optional
  // Protected Savings Vault, funded from the account page. Base Sepolia keeps the account (test USDC).
  // Robinhood Chain: the same login wallet as BNB Chain and Base mainnet (one 0x address); its USDG is the cash there.
  const address = net === "base" ? (IS_TESTNET ? crux.account : crux.owner) : net === "bnb" || net === "robinhood" || net === "elysium" ? crux.owner : solanaAddress;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const nets: { key: Net; label: string; note: string }[] = [
    { key: "base", label: "Base", note: IS_TESTNET ? "Test USDC on Base Sepolia for now" : "USDC on Base" },
    { key: "solana", label: "Solana", note: "USDC on Solana" },
    { key: "bnb", label: "BNB Chain", note: "USDT on BNB Chain" },
    ...(IS_TESTNET ? [] : [{ key: "robinhood" as const, label: "Robinhood", note: "USDG on Robinhood Chain" }]),
    ...(IS_TESTNET || !elyLive ? [] : [{ key: "elysium" as const, label: "Elysium", note: "USDC on Elysium" }]),
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-money-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] rounded-t-2xl bg-panel p-5 sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="add-money-title" className="text-[17px] text-chrome">
            Add money
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="h-8 w-8 rounded text-dim hover:text-chrome">
            ✕
          </button>
        </div>

        <p className="mt-3 text-[13px] text-muted">Which network are you sending from?</p>
        <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Network">
          {nets.map((n) => (
            <button
              key={n.key}
              type="button"
              role="radio"
              aria-checked={net === n.key}
              onClick={() => setNet(n.key)}
              className={`rounded-lg border px-3 py-2.5 text-left ${net === n.key ? "border-chrome/60 bg-tint/[0.05]" : "border-line hover:border-line-2"}`}
            >
              <span className="block text-[14px] text-chrome">{n.label}</span>
              <span className="block text-[12px] text-dim">{n.note}</span>
            </button>
          ))}
        </div>

        {address ? <SendTo address={address} /> : <p className="mt-5 text-[13px] text-dim">Getting your address…</p>}

        <p className="mt-4 text-[12px] leading-relaxed text-dim">
          Send <span className="text-chrome">{net === "bnb" ? "USDT only" : net === "robinhood" ? "USDG only" : "USDC only"}</span>, on the network you picked.
          {net === "robinhood" && !rhLive ? " It goes to your own Crux wallet and joins your balance when Robinhood Chain trading opens on Crux (soon). Until then it stays there, safe." : " It lands in your Crux balance by itself"}
          {net === "robinhood"
            ? rhLive
              ? " and is ready for Robinhood Chain coins straight away. No ETH needed."
              : ""
            : net === "elysium"
            ? " and is ready for Elysium coins straight away. No HYPE needed."
            : net === "solana"
            ? " and is ready for Solana coins straight away. No SOL needed."
            : net === "bnb"
              ? " and is ready for BNB Chain coins straight away. No BNB needed."
              : IS_TESTNET
                ? "."
                : " and is ready for Base coins and launches straight away. No ETH needed."}
        </p>
      </div>
    </div>
  );
}

/** The address with a QR code and a Copy button. */
function SendTo({ address }: { address: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    void QRCode.toDataURL(address, { margin: 1, width: 360, color: { dark: "#000000", light: "#ffffff" } }).then((u) => live && setQr(u));
    return () => {
      live = false;
    };
  }, [address]);
  return (
    <div className="mt-5 flex flex-col items-center gap-3">
      {qr ? (
        // eslint-disable-next-line @next/next/no-img-element -- a generated data URL
        <img src={qr} alt="QR code of your deposit address" className="h-44 w-44 rounded-lg" />
      ) : (
        <div className="h-44 w-44 rounded-lg bg-line" />
      )}
      <code className="w-full break-all rounded-lg border border-line bg-void/60 px-3 py-2 text-center font-mono text-[13px] text-chrome">{address}</code>
      <button
        type="button"
        onClick={() =>
          void navigator.clipboard?.writeText(address).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
        }
        className="h-10 w-full rounded-lg bg-signal text-[13px] font-semibold text-black hover:opacity-90"
      >
        {copied ? "Copied" : "Copy address"}
      </button>
    </div>
  );
}
