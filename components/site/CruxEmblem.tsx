"use client";

import { useEffect, useRef } from "react";
import { CRUX_MARK_PATH } from "./Logo";
import { play } from "@/lib/sound";

/**
 * The hero's CRUX emblem: the bare mark (no lens; founder 2026-12-03), lit Electric Orange, floating in its own glow.
 * It's a fidget spinner: drag or flick it and it spins with momentum, slows like a real one, and always comes to rest
 * upright. The faster it spins, the brighter its glow and core, with a motion blur behind it. A tap gives it a spin and
 * sends a pulse from the core. It also tilts towards the pointer anywhere on the page, and drifts when left alone.
 * Animates only while on screen; prefers-reduced-motion keeps it still.
 */

const MAX_TILT = 14; // degrees
const IDLE_AFTER = 3000; // ms without pointer movement before the slow drift takes over
const FRICTION = 1.1; // per second: a 1,500°/s flick takes about 3 s to slow
const MAX_SPIN = 3200; // degrees per second
const TAP_SPIN = 1100; // degrees per second for a tap

export function CruxEmblem({ className = "" }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const shine = useRef<SVGRadialGradientElement>(null);
  const kick = useRef(0);
  // The spin, shared by the pointer handlers and the frame loop.
  const spin = useRef({ angle: 0, vel: 0, dragging: false, last: 0, lastT: 0, moved: 0, peak: 0 });

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let target = { x: 0, y: 0, near: 0 };
    let now = { x: 0, y: 0, near: 0 };
    let lastMove = -Infinity;
    let raf = 0;
    let prevT = 0;
    let visible = true;

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const clamp = (v: number) => Math.max(-1.4, Math.min(1.4, v));
      target = { x: clamp(dx), y: clamp(dy), near: Math.max(0, 1 - Math.hypot(dx, dy) / 1.1) };
      lastMove = performance.now();
    };

    const tick = (t: number) => {
      const dt = prevT ? Math.min(0.05, (t - prevT) / 1000) : 0.016;
      prevT = t;
      const s = spin.current;
      if (!s.dragging) {
        if (Math.abs(s.vel) > 60) {
          s.vel *= Math.exp(-FRICTION * dt);
        } else {
          // Slow enough: a spring brings it to rest upright (the mark looks the same every 90°).
          const rest = Math.round(s.angle / 90) * 90;
          s.vel += ((rest - s.angle) * 38 - s.vel * 9) * dt;
          if (Math.abs(rest - s.angle) < 0.05 && Math.abs(s.vel) < 0.5) {
            if (s.peak > 600) play("tick");
            s.angle = rest % 360;
            s.vel = 0;
            s.peak = 0;
          }
        }
        s.angle += s.vel * dt;
      }
      const speed = Math.min(1, Math.abs(s.vel) / 1600);

      if (t - lastMove > IDLE_AFTER) target = { x: Math.sin(t / 2600) * 0.4, y: Math.cos(t / 3400) * 0.3, near: 0.15 + Math.sin(t / 1800) * 0.1 };
      now = { x: now.x + (target.x - now.x) * 0.07, y: now.y + (target.y - now.y) * 0.07, near: now.near + (target.near - now.near) * 0.08 };
      kick.current *= 0.94;
      el.style.setProperty("--rx", `${(-now.y * MAX_TILT).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(now.x * MAX_TILT).toFixed(2)}deg`);
      el.style.setProperty("--spin", `${s.angle.toFixed(2)}deg`);
      el.style.setProperty("--trail", `${(s.angle - s.vel * 0.035).toFixed(2)}deg`);
      el.style.setProperty("--speed", speed.toFixed(3));
      el.style.setProperty("--glow", Math.min(1, now.near * 0.7 + speed + kick.current).toFixed(3));
      // The shine stays put in the world while the mark turns under it.
      const a = (-s.angle * Math.PI) / 180;
      const px = now.x * 0.38;
      const py = now.y * 0.38;
      shine.current?.setAttribute("cx", (0.5 + px * Math.cos(a) - py * Math.sin(a)).toFixed(3));
      shine.current?.setAttribute("cy", (0.5 + px * Math.sin(a) + py * Math.cos(a)).toFixed(3));
      raf = visible ? requestAnimationFrame(tick) : 0;
    };

    // Only animate while the emblem is on screen.
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf) {
        prevT = 0;
        raf = requestAnimationFrame(tick);
      }
    });
    io.observe(el);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const angleAt = (e: React.PointerEvent) => {
    const r = root.current!.getBoundingClientRect();
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
  };

  const pulse = () => {
    kick.current = 1;
    const ring = document.createElement("span");
    ring.className = "crux-pulse";
    ring.style.top = "50%";
    ring.addEventListener("animationend", () => ring.remove());
    root.current?.querySelector("[data-stage]")?.appendChild(ring);
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (still()) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // No capture (an unusual pointer): the drag still works while it stays on the emblem.
    }
    const s = spin.current;
    s.dragging = true;
    s.last = angleAt(e);
    s.lastT = performance.now();
    s.moved = 0;
    s.vel *= 0.3; // grabbing it slows it, like a hand on a spinner
  };
  const onDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = spin.current;
    if (!s.dragging) return;
    const a = angleAt(e);
    let d = a - s.last;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    const t = performance.now();
    const dt = Math.max(8, t - s.lastT) / 1000;
    s.angle += d;
    s.vel = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, s.vel * 0.5 + (d / dt) * 0.5));
    s.peak = Math.max(s.peak, Math.abs(s.vel));
    s.moved += Math.abs(d);
    s.last = a;
    s.lastT = t;
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = spin.current;
    if (!s.dragging) return;
    s.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    // Held still for a moment before letting go: no throw.
    if (performance.now() - s.lastT > 120) s.vel = 0;
    if (s.moved < 4) {
      // A tap: a spin (the way it was last going) and a pulse from the core.
      s.vel = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, (s.vel < 0 ? -1 : 1) * TAP_SPIN + s.vel));
      s.peak = Math.max(s.peak, Math.abs(s.vel));
      pulse();
    }
  };

  return (
    <div
      ref={root}
      aria-hidden="true"
      // The grab is on the whole emblem: the 3D stage would otherwise take the pointer before the mark does.
      onPointerDown={onDown}
      onPointerMove={onDrag}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className={`relative cursor-grab touch-none select-none active:cursor-grabbing [perspective:1100px] [--glow:0.2] [--speed:0] [--rx:0deg] [--ry:0deg] [--spin:0deg] [--trail:0deg] ${className}`}
    >
      {/* The bloom behind the mark: wider and brighter as it spins. */}
      <div
        className="pointer-events-none absolute inset-[-12%] rounded-full"
        style={{
          background: "radial-gradient(closest-side, rgb(255 85 0 / 0.38), rgb(255 85 0 / 0.12) 45%, transparent 72%)",
          opacity: "calc(0.55 + var(--glow) * 0.45)",
          transform: "scale(calc(0.85 + var(--speed) * 0.3))",
        }}
      />
      <div data-stage className="absolute inset-0 [transform-style:preserve-3d] [transform:rotateX(var(--rx))_rotateY(var(--ry))] will-change-transform">
        <svg width="0" height="0" className="absolute">
          <defs>
            <linearGradient id="crux-emblem-fill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff9a5c" />
              <stop offset="0.55" stopColor="#ff5500" />
              <stop offset="1" stopColor="#c23d00" />
            </linearGradient>
            <radialGradient ref={shine} id="crux-emblem-shine" cx="0.5" cy="0.5" r="0.45">
              <stop offset="0" stopColor="#fff" stopOpacity="0.7" />
              <stop offset="0.4" stopColor="#ffd0b0" stopOpacity="0.18" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <filter id="crux-emblem-bloom" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="1.2" />
            </filter>
            <filter id="crux-emblem-trail" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="0.9" />
            </filter>
          </defs>
        </svg>
        {/* Motion blur: a soft copy a little behind the spin, seen only while it's moving. */}
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute inset-[16%] h-[68%] w-[68%]"
          style={{ transform: "rotate(var(--trail))", opacity: "calc(var(--speed) * 0.55)" }}
        >
          <path d={CRUX_MARK_PATH} fillRule="evenodd" fill="#ff6a1a" filter="url(#crux-emblem-trail)" />
        </svg>
        {/* The spinner itself. */}
        <div
          className="pointer-events-none absolute inset-[16%]"
          style={{ transform: "rotate(var(--spin))" }}
        >
          <svg viewBox="0 0 24 24" className="h-full w-full overflow-visible drop-shadow-[0_0_18px_rgba(255,85,0,0.45)]">
            <path d={CRUX_MARK_PATH} fillRule="evenodd" fill="#ff5500" opacity="0.5" filter="url(#crux-emblem-bloom)" />
            <path d={CRUX_MARK_PATH} fillRule="evenodd" fill="url(#crux-emblem-fill)" />
            <path d={CRUX_MARK_PATH} fillRule="evenodd" fill="url(#crux-emblem-shine)" style={{ mixBlendMode: "screen" }} />
          </svg>
        </div>
        {/* The core flare in the diamond, floating in front: brighter as the pointer nears it or the mark spins. */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[20%] rounded-full mix-blend-screen"
          style={{
            background: "radial-gradient(circle, rgb(255 226 204 / 0.95), rgb(255 85 0 / 0.55) 28%, rgb(255 85 0 / 0.12) 55%, transparent 70%)",
            opacity: "calc(0.2 + var(--glow) * 0.8)",
            transform: "translate(-50%, -50%) translateZ(50px) scale(calc(0.7 + var(--glow) * 0.6))",
          }}
        />
      </div>
    </div>
  );
}
