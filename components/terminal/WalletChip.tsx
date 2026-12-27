"use client";

import { useSyncExternalStore } from "react";
import { useConnection, useDisconnect } from "wagmi";
import { ArrowUpRight } from "@/components/ui/Button";
import { useConnectModal } from "@/providers/Web3Provider";
import { useCruxAccount } from "@/hooks/useCruxAccount";

const noopSubscribe = () => () => {};

function short(addr: string) {
  return `${addr.slice(0, 4)}…${addr.slice(-3)}`;
}

/**
 * Wallet control: opens the shared picker, or disconnects when connected.
 * "header" is the outlined Signal Orange CONNECT WALLET ↗ in the site and terminal bars;
 * "compact" is the small chip inside a panel.
 */
export function WalletChip({ variant = "compact" }: { variant?: "header" | "compact" | "menu" }) {
  const { address, isConnected, isConnecting, isReconnecting } = useConnection();
  const { mutate: disconnect } = useDisconnect();
  const { openConnect } = useConnectModal();
  // Wallet state only exists client-side; render the neutral label until hydrated.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const onClick = () => (isConnected ? disconnect() : openConnect());
  const isPending = isConnecting || isReconnecting;
  const connected = hydrated && isConnected && Boolean(address);
  const title = isConnected ? "Disconnect wallet" : "Connect wallet";
  // One account: once logged in to a Crux account, the bars show Add money and the balance, not a second "Connect
  // wallet" beside them (it also pushed Add money off the edge). A wallet already connected still shows, to disconnect.
  const crux = useCruxAccount();
  if (variant === "header" && hydrated && crux.loggedIn && !connected) return null;

  // The ☰ menu's row: trading from your own wallet instead of a Crux account.
  if (variant === "menu") {
    return (
      <button type="button" onClick={onClick} className="flex h-12 w-full items-center justify-between rounded-xl px-3 text-[16px] font-medium text-chrome transition-colors hover:bg-tint/[0.06]">
        {connected && address ? "Disconnect wallet" : hydrated && isPending ? "Connecting" : "Connect a wallet"}
        {connected && address && <span className="text-[13px] text-dim">{short(address)}</span>}
      </button>
    );
  }

  if (variant === "header") {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={`group inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-[12px] font-medium transition-colors duration-200 sm:px-4 ${
          connected
            ? "border-line-2 font-mono text-chrome hover:border-chrome/50"
            : "border-line-2 text-muted hover:border-chrome/50 hover:text-chrome"
        }`}
      >
        {connected && address ? (
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-up" aria-hidden="true" />
            {short(address)}
          </>
        ) : (
          <>
            {hydrated && isPending ? (
              "Connecting"
            ) : (
              <>
                Connect<span className="hidden sm:inline">&nbsp;wallet</span>
              </>
            )}
            <ArrowUpRight className="h-3 w-3" />
          </>
        )}
      </button>
    );
  }

  const label = connected && address ? short(address) : hydrated && isPending ? "Connecting" : "Connect";
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-8 items-center gap-2 rounded-lg border border-line-2 bg-void/60 pl-2.5 pr-3 font-mono text-[12px] text-chrome transition-colors hover:border-chrome/40"
      title={title}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-signal" : "bg-dim"}`} aria-hidden="true" />
      {label}
      <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-muted" aria-hidden="true">
        <path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      </svg>
    </button>
  );
}
