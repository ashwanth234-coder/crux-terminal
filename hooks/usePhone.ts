"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(max-width: 1023px)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** Below the desktop layout (phones and small tablets). null on the server and the page's first draw: not known yet. */
export function usePhone(): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribe, () => window.matchMedia(QUERY).matches, () => null);
}
