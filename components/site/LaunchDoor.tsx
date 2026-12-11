"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { LAUNCH_HREF } from "@/lib/site";

/** Whether the visitor asked for less motion (then the scene is drawn once, still). */
const REDUCE = "(prefers-reduced-motion: reduce)";
function useStill(): boolean {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(REDUCE);
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => window.matchMedia(REDUCE).matches,
    () => false,
  );
}

/** The launch curve: slow at first, steep near the top, where the coin graduates. */
const CURVE = "M6 58 C 92 57, 156 44, 232 10";
/** One ride up the curve, then a pause at graduation, over and over. */
const RIDE = "5.2s";

/** "Free, no gas" and the rest, as chips on a table. */
const CHIPS = ["Free, no gas", "ETH or dollars", "Fee falls to 1%"];

/**
 * The landing page's Launchpad door, with a casino-table feel (founder 2026-12-11: "attractive, aesthetic yet casino
 * vibe"): a gold edge that turns, a felt-like surface, chips for the facts, and a coin riding its launch curve up to
 * graduation. The scene shows how a launch works, never made-up numbers. The whole card is the button.
 */
export function LaunchDoor() {
  const still = useStill();
  return (
    <Link
      href={LAUNCH_HREF}
      className="launch-door group relative flex w-full overflow-clip rounded-2xl bg-line-2 p-px transition duration-300 hover:-translate-y-1 hover:shadow-[0_0_48px_-10px_var(--gold)] focus-visible:-translate-y-1"
    >
      <span aria-hidden="true" className="launch-door-edge" />
      <span className="relative flex min-h-[190px] w-full flex-col overflow-hidden rounded-[15px] bg-panel p-5 text-left md:min-h-[200px] md:p-6">
        <span aria-hidden="true" className="launch-door-felt pointer-events-none absolute inset-0" />

        <span className="relative flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-gold/40 bg-panel-2 shadow-[inset_0_0_12px_-4px_var(--gold)]">
            <svg viewBox="0 0 24 24" className="door-glow-signal h-6 w-6 overflow-visible text-signal" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path className="door-launch" d="M12 15V3M7 8l5-5 5 5" />
              <path d="M4 21h16" />
              <circle cx="12" cy="18" r="0.5" fill="currentColor" />
            </svg>
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-gold">Launchpad</span>
        </span>

        <span className="relative mt-4 block text-[22px] font-semibold leading-tight text-bright md:text-[25px]">Launch a coin</span>

        {/* How a launch goes: up its curve to graduation. */}
        <span aria-hidden="true" className="relative mt-3 block pb-4">
          <span className="absolute right-0 top-0 font-mono text-[10px] uppercase tracking-[0.16em] text-gold">Graduates</span>
          <span className="absolute bottom-0 left-0 font-mono text-[10px] uppercase tracking-[0.16em] text-dim">Launch</span>
          <svg viewBox="0 0 240 64" className="block h-auto max-h-20 w-full overflow-visible" fill="none">
            <defs>
              <linearGradient id="launch-door-line" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0" stopColor="var(--signal)" />
                <stop offset="1" stopColor="var(--gold)" />
              </linearGradient>
              <radialGradient id="launch-door-coin">
                <stop offset="0" stopColor="#fff6d6" />
                <stop offset="0.55" stopColor="var(--gold)" />
                <stop offset="1" stopColor="var(--signal)" />
              </radialGradient>
            </defs>
            <line x1="120" y1="10" x2="236" y2="10" stroke="var(--gold)" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
            <path d={CURVE} stroke="var(--line-2)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <path d={CURVE} stroke="url(#launch-door-line)" strokeWidth="2.5" strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={still ? 0 : 1} vectorEffect="non-scaling-stroke" className="launch-door-trail">
              {!still && <animate attributeName="stroke-dashoffset" values="1;0;0" keyTimes="0;0.7;1" dur={RIDE} repeatCount="indefinite" />}
            </path>
            {still ? (
              <circle cx="232" cy="10" r="4.5" fill="url(#launch-door-coin)" className="launch-door-coin" />
            ) : (
              <>
                <circle r="0" fill="none" stroke="var(--gold)" strokeWidth="1.5" cx="232" cy="10">
                  <animate attributeName="r" values="0;0;4;20;20" keyTimes="0;0.69;0.7;0.92;1" dur={RIDE} repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0;0;0.9;0;0" keyTimes="0;0.69;0.7;0.92;1" dur={RIDE} repeatCount="indefinite" />
                </circle>
                <circle r="4.5" fill="url(#launch-door-coin)" className="launch-door-coin">
                  <animateMotion path={CURVE} keyPoints="0;1;1" keyTimes="0;0.7;1" calcMode="linear" dur={RIDE} repeatCount="indefinite" />
                </circle>
              </>
            )}
          </svg>
        </span>

        <span className="relative mt-4 flex flex-wrap gap-2">
          {CHIPS.map((c) => (
            <span key={c} className="launch-door-chip rounded-full px-3 py-1 text-[12.5px] font-medium text-bright">
              {c}
            </span>
          ))}
        </span>
        <span className="relative mt-3 block flex-1 text-[14px] leading-relaxed text-muted">Early buyers pay the fee, and you choose where it goes.</span>

        <span className="launch-door-cta relative mt-4 inline-flex w-fit items-center gap-2 overflow-hidden rounded-xl px-4 py-2.5 text-[15px] font-semibold text-[#160b00]">
          Launch a coin
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 17 17 7M8 7h9v9" />
          </svg>
        </span>
      </span>
    </Link>
  );
}
