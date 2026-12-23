"use client";

import { useEffect } from "react";
import { focusManager } from "@tanstack/react-query";

/** After this long with no mouse, touch, key or scroll, timed refreshes stop until the person is back. */
export const IDLE_MS = 5 * 60_000;

/**
 * Pauses every timed data refresh while nobody is using the page (an open tab left on a screen kept
 * polling all day and used up the hosting plan's monthly requests). Any activity resumes it at once.
 */
export function useIdlePause(idleMs = IDLE_MS) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let idle = false;
    const goIdle = () => {
      idle = true;
      focusManager.setFocused(false);
    };
    const active = () => {
      if (idle) {
        idle = false;
        focusManager.setFocused(undefined); // back to the normal "is the tab visible" rule
      }
      clearTimeout(timer);
      timer = setTimeout(goIdle, idleMs);
    };
    const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const e of events) window.addEventListener(e, active, { passive: true });
    document.addEventListener("visibilitychange", active);
    active();
    return () => {
      clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, active);
      document.removeEventListener("visibilitychange", active);
      focusManager.setFocused(undefined);
    };
  }, [idleMs]);
}
