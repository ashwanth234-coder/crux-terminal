"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

/**
 * False until the coin page's chart has its candles (or `maxWaitMs` has passed), then true for good: side lists
 * (the coin rail's trending lists) wait for it, so the chart's own requests go first (2026-12-03 speed check).
 */
export function useAfterChart(maxWaitMs = 1_500): boolean {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => setOpen(true), maxWaitMs);
    const unsub = qc.getQueryCache().subscribe((e) => {
      if (e.type === "updated" && e.query.queryKey[0] === "coin-ohlcv" && e.query.state.status !== "pending") setOpen(true);
    });
    return () => {
      clearTimeout(t);
      unsub();
    };
  }, [qc, maxWaitMs, open]);
  return open;
}
