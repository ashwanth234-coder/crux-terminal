"use client";

import { useEffect, useEffectEvent } from "react";
import { isEditable } from "@/components/pro/hotkeys";

const visible = (el: HTMLElement) => el.getClientRects().length > 0;

/**
 * A coin page's keys: / searches, B and S open the ticket on Buy or Sell with the amount ready to type, J and K open the
 * next and previous coin in the list. None of them trades. Left alone while typing, with a dialog open, or with Ctrl,
 * Alt or Cmd held (the chart's and the browser's own).
 */
export function useTerminalKeys(ask: (side: "buy" | "sell") => void) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || isEditable(e.target)) return;
    if ([...document.querySelectorAll<HTMLElement>("dialog[open], [role=dialog]")].some(visible)) return;
    const key = e.key.toLowerCase();
    if (key === "/") {
      const box = [...document.querySelectorAll<HTMLInputElement>("header input[type=search]")].find(visible);
      if (!box) return;
      e.preventDefault();
      box.focus();
    } else if (key === "b" || key === "s") {
      e.preventDefault();
      ask(key === "b" ? "buy" : "sell");
    } else if (key === "j" || key === "k") {
      const rows = [...document.querySelectorAll<HTMLAnchorElement>("nav[aria-label=Coins] a")].filter(visible);
      const at = rows.findIndex((a) => a.getAttribute("aria-current") === "page");
      const next = rows[at < 0 ? 0 : at + (key === "j" ? 1 : -1)];
      if (!next) return;
      e.preventDefault();
      next.scrollIntoView({ block: "nearest" });
      next.click();
    }
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
