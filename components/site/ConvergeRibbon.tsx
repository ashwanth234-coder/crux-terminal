"use client";

import { useEffect, useRef } from "react";
import { ACCOUNT_NETWORKS } from "@/lib/networks";
import { useChainLive } from "@/hooks/useBnbTrading";
import { chainGlyph, type ChainKey } from "./ChainMarks";
import { CRUX_MARK_PATH } from "./Logo";

/**
 * The close's centrepiece, in a black glass capsule beside Create your account: the product as it is. One strand per
 * chain Crux trades today (Solana, BNB Chain, Base, Robinhood Chain), each leaving its chain's mark in that chain's colour, braiding
 * gently and warming to orange as they meet in one core: the CRUX mark, your one account and balance (each chain still
 * trades on its own chain; what's one is the account). Robinhood Chain is dimmed ("coming") until Crux's server says
 * its trading is on (robinhoodTrading in /v1/health), then it lights like the rest. Small lights run along the
 * strands. The braid leans towards the pointer; entering or tapping the capsule sends a pulse down every strand and the
 * core flares. prefers-reduced-motion draws it once, still. Paths are rebuilt per frame, only on screen.
 *
 * (Redrawn 2026-12-01, founder: "it looks ugly", then "implement it to our current product": before, nine tangled
 * strands from chains Crux doesn't trade (Ethereum, Arbitrum) converging into "Base", as if every trade ran there.)
 */

const ROUTES: ChainKey[] = ["solana", "bnb", "base", "robinhood", "elysium"];
const NAMES: Partial<Record<ChainKey, string>> = { solana: "Solana", bnb: "BNB Chain", base: "Base", robinhood: "Robinhood Chain", elysium: "Elysium" };
const N = ROUTES.length;
const POINTS = 72;
const PULSE_MS = 1000;
const PULSE = 0.18; // the pulse's length, in path lengths
/** The beam out of the core to Create your account: its length, travel time, and how often the whole story replays. */
const BEAM = 0.3;
const BEAM_MS = 420;
const AUTO_MS = 5200;
/** Lights flowing along each strand: their length and speed (path lengths per ms). */
const DOT = 0.05;
const SPEEDS = [0.00021, 0.00017, 0.00024, 0.00013, 0.00019];

const ease = (u: number) => u * u * (3 - 2 * u);

export function ConvergeRibbon({ className = "" }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const pulseAt = useRef(-Infinity);
  const robinhoodLive = useChainLive("robinhoodTrading") === true;

  useEffect(() => {
    const el = box.current;
    const s = svg.current;
    if (!el || !s) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const q = (sel: string) => [...s.querySelectorAll<SVGElement>(sel)];
    const glows = q("[data-glow]");
    const lines = q("[data-line]");
    const flows = q("[data-flow]");
    const pulses = q("[data-pulse]");
    const grads = q("[data-grad]");
    const marks = q("[data-mark]");
    const halo = s.querySelector<SVGCircleElement>("[data-halo]")!;
    const ring = s.querySelector<SVGCircleElement>("[data-ring]")!;
    const core = s.querySelector<SVGGElement>("[data-core]")!;
    const tail = s.querySelector<SVGLineElement>("[data-tail]")!;
    const beam = s.querySelector<SVGLineElement>("[data-beam]")!;
    // The button the beam lands on (FinalCta marks it): it lights up as the beam arrives.
    const hitTarget = () => {
      const target = el.closest("section")?.querySelector<HTMLElement>("[data-beam-target]");
      if (!target) return;
      target.classList.remove("beam-hit");
      void target.offsetWidth; // restart the CSS animation
      target.classList.add("beam-hit");
    };
    const tailGrad = s.querySelector<SVGLinearGradientElement>("#cr-tail")!;
    const label = s.querySelector<SVGTextElement>("[data-label]")!;

    let w = 0;
    let h = 0;
    const ptr = { y: 0, near: false };
    let pull = 0;
    let py = 0;
    let kick = 0;
    let beamAt = -Infinity;
    let beamFor = -Infinity;
    let hit = true;
    let raf = 0;
    let visible = true;
    // Lanes fill 60% of the height so the outer marks sit clear of the pill's rounded ends, whatever the chain count.
    const lane = (i: number) => h / 2 + (N > 1 ? (i - (N - 1) / 2) * ((h * 0.6) / (N - 1)) : 0);
    const markSize = () => Math.min(18, (h * 0.6) / Math.max(1, N - 1) * 0.6);
    const markX = () => h * 0.34;
    const startX = () => markX() + markSize() / 2 + 10;
    const coreX = () => w - h / 2;

    const strand = (i: number, t: number) => {
      const x0 = startX();
      const x1 = coreX();
      const mid = h / 2;
      let d = "";
      for (let k = 0; k <= POINTS; k++) {
        const u = k / POINTS;
        const x = x0 + (x1 - x0) * u;
        const merge = ease(Math.min(1, u * 1.12)); // 0 at its mark, 1 at the core
        const free = 1 - merge;
        // One shared, slow swell with small per-strand offsets: a braid that breathes, not a tangle.
        const wave = Math.sin(u * 5.2 - t * 0.0008 + i * 0.55) * h * 0.07 + Math.sin(u * 11 - t * 0.0013 + i * 1.3) * h * 0.012;
        const lean = (py - mid) * 0.35 * pull;
        const grow = Math.min(1, u / 0.12); // leaves its mark cleanly, then moves
        const y = lane(i) * free + mid * merge + (wave + lean) * free * grow;
        d += `${k ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      return d;
    };

    const draw = (t: number) => {
      if (!w || !h) return;
      const p = (t - pulseAt.current) / PULSE_MS;
      const live = p >= 0 && p <= 1;
      const pulseOffset = (PULSE - Math.min(1, Math.max(0, p)) * (1 + PULSE)).toFixed(4);
      for (let i = 0; i < N; i++) {
        const d = strand(i, t);
        for (const e of [glows[i], lines[i], flows[i], pulses[i]]) e.setAttribute("d", d);
        // Flowing lights: always running towards the core.
        const f = ((t * SPEEDS[i] + i * 0.21) % (1 + DOT)) - DOT;
        flows[i].setAttribute("stroke-dashoffset", (still ? -0.5 : -f).toFixed(4));
        pulses[i].setAttribute("stroke-dashoffset", pulseOffset);
        pulses[i].style.opacity = live ? "1" : "0";
      }
      if (p > 0.9 && p < 1.05) kick = 1;
      // The pulse lands, the core flares, and one beam leaves it for the button.
      if (p >= 0.92 && beamFor !== pulseAt.current) {
        beamFor = pulseAt.current;
        beamAt = t;
        hit = false;
      }
      const b = (t - beamAt) / BEAM_MS;
      beam.setAttribute("stroke-dashoffset", (BEAM - Math.min(1, Math.max(0, b)) * (1 + BEAM)).toFixed(4));
      beam.style.opacity = b >= 0 && b <= 1 ? "1" : "0";
      if (!hit && b >= 0.85) {
        hit = true;
        hitTarget();
      }
      kick *= 0.92;
      halo.setAttribute("r", (h * (0.36 + kick * 0.16)).toFixed(1));
      halo.style.opacity = (0.75 + kick * 0.25).toFixed(3);
      ring.setAttribute("r", (h * (0.13 + kick * 0.05)).toFixed(1));
      ring.style.opacity = (0.35 + kick * 0.5).toFixed(3);
      // The CRUX mark at the core, a touch larger as it flares.
      const size = h * (0.15 + kick * 0.04);
      core.setAttribute("transform", `translate(${(coreX() - size / 2).toFixed(1)} ${(h / 2 - size / 2).toFixed(1)}) scale(${(size / 24).toFixed(4)})`);
    };

    const resize = () => {
      const r = el.getBoundingClientRect();
      w = r.width;
      h = r.height;
      s.setAttribute("viewBox", `0 0 ${w} ${h}`);
      const x0 = startX();
      const x1 = coreX();
      for (const g of grads) {
        g.setAttribute("x1", String(x0));
        g.setAttribute("x2", String(x1));
      }
      for (const c of [halo, ring]) {
        c.setAttribute("cx", String(x1));
        c.setAttribute("cy", String(h / 2));
      }
      tail.setAttribute("x1", String(x1));
      tail.setAttribute("x2", String(w));
      tail.setAttribute("y1", String(h / 2));
      tail.setAttribute("y2", String(h / 2));
      beam.setAttribute("x1", String(x1));
      beam.setAttribute("x2", String(w));
      beam.setAttribute("y1", String(h / 2));
      beam.setAttribute("y2", String(h / 2));
      tailGrad.setAttribute("x1", String(x1));
      tailGrad.setAttribute("x2", String(w));
      const size = markSize();
      marks.forEach((g, i) => g.setAttribute("transform", `translate(${(markX() - size / 2).toFixed(1)} ${(lane(i) - size / 2).toFixed(1)}) scale(${size / 24})`));
      label.setAttribute("x", String(x1));
      label.setAttribute("y", (h / 2 + h * 0.27).toFixed(1));
      if (!py) py = h / 2;
      draw(still ? 0 : performance.now());
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    if (still) return () => ro.disconnect();

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
      ptr.near = x > -60 && x < r.width + 60 && ptr.y > -100 && ptr.y < r.height + 100;
    };
    const tick = (t: number) => {
      // The story plays on its own too (on screen only), not just on hover.
      if (t - pulseAt.current > AUTO_MS) pulseAt.current = t;
      pull += ((ptr.near ? 1 : 0) - pull) * 0.05;
      if (ptr.near) py += (Math.min(h, Math.max(0, ptr.y)) - py) * 0.08;
      draw(t);
      raf = visible ? requestAnimationFrame(tick) : 0;
    };
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  const pulse = () => {
    const now = performance.now();
    if (now - pulseAt.current > PULSE_MS * 0.6) pulseAt.current = now;
  };

  // Black glass in both themes, so the strands read the same on a white page.
  const tint = (pct: number) => `rgb(255 255 255 / ${pct / 100})`;
  // The chains the one account trades (BNB Chain included: NETWORKS' `live` is about paying for Crux launches).
  const chains = ROUTES.flatMap((key) => ACCOUNT_NETWORKS.filter((x) => x.key === key).slice(0, 1)).map((n) => (n.key === "robinhood" ? { ...n, live: robinhoodLive } : n));

  return (
    <div
      ref={box}
      aria-hidden="true"
      onPointerEnter={pulse}
      onPointerDown={pulse}
      className={`relative cursor-crosshair select-none overflow-hidden rounded-full ${className}`}
      style={{
        background: `radial-gradient(34% 110% at 100% 50%, rgb(255 90 10 / 0.12), transparent 72%), linear-gradient(180deg, ${tint(5)}, ${tint(1)} 55%, ${tint(3)}), #060607`,
        boxShadow: `inset 0 0 0 1px ${tint(11)}, inset 0 1px 0 ${tint(18)}, inset 0 -18px 36px -18px rgb(0 0 0 / 0.55)`,
      }}
    >
      <div className="pointer-events-none absolute inset-x-[10%] top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${tint(40)}, transparent)` }} />

      <svg ref={svg} className="absolute inset-0 h-full w-full">
        <defs>
          {/* Each strand: its chain's colour at the mark, cool silver in the middle, orange heat into the core */}
          {chains.map((c) => (
            <linearGradient key={c.key} id={`cr-g-${c.key}`} data-grad gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">
              <stop offset="0" stopColor={c.color} stopOpacity="0.95" />
              <stop offset="0.22" stopColor={c.color} stopOpacity="0.7" />
              <stop offset="0.5" stopColor="#e6e9ee" stopOpacity="0.75" />
              <stop offset="0.8" stopColor="#ffb089" stopOpacity="0.9" />
              <stop offset="1" stopColor="#ff6a1a" />
            </linearGradient>
          ))}
          <linearGradient id="cr-tail" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">
            <stop offset="0" stopColor="#ff6a1a" stopOpacity="0.9" />
            <stop offset="1" stopColor="#ff6a1a" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="cr-core">
            <stop offset="0" stopColor="#1a0a02" stopOpacity="0.9" />
            <stop offset="0.2" stopColor="#ff5a0a" stopOpacity="0.55" />
            <stop offset="0.36" stopColor="#ff5a0a" stopOpacity="0.38" />
            <stop offset="0.7" stopColor="#ff5a0a" stopOpacity="0.08" />
            <stop offset="1" stopColor="#ff5a0a" stopOpacity="0" />
          </radialGradient>
          <filter id="cr-dot" x="-20%" y="-200%" width="140%" height="500%">
            <feGaussianBlur stdDeviation="1.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {/* The CRUX mark in its own Electric Orange, lit: a bright glow of the same orange around it */}
          <filter id="cr-mark" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="b" />
            <feComponentTransfer in="b" result="g">
              <feFuncA type="linear" slope="1.6" />
            </feComponentTransfer>
            <feMerge>
              <feMergeNode in="g" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="cr-soft" x="-10%" y="-50%" width="120%" height="200%">
            <feGaussianBlur stdDeviation="2.2" />
          </filter>
        </defs>

        {/* What comes out: one clean execution, fading away */}
        <line data-tail stroke="url(#cr-tail)" strokeWidth="1.2" />
        {/* ...and the beam that runs it out to Create your account */}
        <line data-beam pathLength={1} stroke="#ffb089" strokeWidth="2.4" strokeLinecap="round" strokeDasharray={`${BEAM} 2`} filter="url(#cr-dot)" opacity="0" />

        {chains.map((c, i) => (
          <g key={c.key} opacity={c.live ? 1 : 0.38}>
            {/* soft glow under the strand, then the strand itself */}
            <path data-glow fill="none" stroke={`url(#cr-g-${c.key})`} strokeWidth="4" strokeOpacity="0.35" filter="url(#cr-soft)" strokeLinecap="round" />
            <path data-line fill="none" stroke={`url(#cr-g-${c.key})`} strokeWidth={i === 3 ? 1.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
            {/* a light running along it into the core */}
            <path data-flow pathLength={1} fill="none" stroke="#fff4ec" strokeWidth="2.4" strokeLinecap="round" strokeDasharray={`${DOT} 2`} filter="url(#cr-dot)" />
            {/* the pulse sent by entering or tapping the capsule */}
            <path data-pulse pathLength={1} fill="none" stroke="#ff7a3d" strokeWidth="2.6" strokeLinecap="round" strokeDasharray={`${PULSE} 2`} opacity="0" />
          </g>
        ))}

        {/* The chains Crux trades today; Robinhood Chain is dimmed until it is live */}
        {chains.map((c) => (
          <g key={c.key} data-mark opacity={c.live ? 0.95 : 0.35} style={{ color: c.color, ["--notch" as string]: "#060607" }}>
            <title>{`${NAMES[c.key as ChainKey]}${c.live ? "" : ": coming"}`}</title>
            {chainGlyph(c.key as ChainKey)}
          </g>
        ))}

        <circle data-halo fill="url(#cr-core)" />
        <circle data-ring fill="none" stroke="#ffb089" strokeWidth="0.8" />
        {/* Where it all meets: the CRUX mark, your Crux account */}
        <g data-core>
          <path d={CRUX_MARK_PATH} fill="#ff6a1a" fillRule="evenodd" filter="url(#cr-mark)" />
        </g>
        <text data-label textAnchor="middle" fill="#ffffff" fillOpacity="0.75" fontSize="11" fontWeight="500">
          Crux account
        </text>
      </svg>
    </div>
  );
}
