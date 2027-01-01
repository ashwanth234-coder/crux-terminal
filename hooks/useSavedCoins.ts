"use client";

import { useSyncExternalStore } from "react";
import { parseSaved, savedKey, toggled, type SavedCoin } from "@/lib/savedCoins";

const KEY = "crux:saved-coins:v1";
const NONE: SavedCoin[] = [];
const listeners = new Set<() => void>();
let list: SavedCoin[] | null = null;

function read(): SavedCoin[] {
  if (list) return list;
  try {
    list = parseSaved(localStorage.getItem(KEY));
  } catch {
    list = [];
  }
  return list;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    list = null;
    cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** The trader's saved coins (the star on a coin's page), shared by every part of the page. */
export function useSavedCoins() {
  const coins = useSyncExternalStore(subscribe, read, () => NONE);
  return {
    coins,
    has: (c: Pick<SavedCoin, "chain" | "address">) => coins.some((x) => savedKey(x) === savedKey(c)),
    toggle: (c: SavedCoin) => {
      list = toggled(read(), c);
      try {
        localStorage.setItem(KEY, JSON.stringify(list));
      } catch {
        // Private mode: kept for this visit.
      }
      listeners.forEach((l) => l());
    },
  };
}
