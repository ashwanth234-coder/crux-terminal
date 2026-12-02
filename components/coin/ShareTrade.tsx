"use client";

import { useState } from "react";
import { drawTradeCard, tradeCardText, type TradeCard } from "@/lib/tradeCard";
import { shareImage } from "@/lib/shareImage";
import { useProfile } from "@/hooks/useProfile";

/** "Share": the trade as a picture (lib/tradeCard), to the phone's share sheet or as a download. */
export function ShareTrade({ card, className = "" }: { card: TradeCard; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The login's public name and avatar go on the picture, once it picked them.
  const { profile } = useProfile();
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await shareImage(await drawTradeCard(profile?.name ? { ...card, trader: { name: profile.name, avatar: profile.avatar, photo: profile.photo } } : card), `crux-${card.symbol}.png`, tradeCardText(card));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={() => void go()}
      disabled={busy}
      title={error ?? "Share this trade as a picture"}
      className={`rounded-md border border-line-2 px-2 py-0.5 text-[11.5px] text-muted transition-colors hover:border-gold/60 hover:text-gold disabled:opacity-50 ${className}`}
    >
      {busy ? "…" : error ? "Try again" : "Share"}
    </button>
  );
}
