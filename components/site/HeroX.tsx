"use client";

import { useEffect, useRef, useState } from "react";
import { APART, createMetalX, REST } from "@/lib/metalX";

const JOIN_MS = 1200;
/** Where it turns to as the page scrolls: almost flat on, the mark as the logo draws it. */
const FACING = { pitch: -0.06, yaw: 0.06 };
const ease = (t: number) => 1 - (1 - t) ** 4;

/**
 * The metal X of the hero, on its own: its arms wait apart, then join once (the same move as a confirmed order,
 * components/ui/FillMark). After that it only answers: it leans to the mouse, turns to face you as the page scrolls, and stops
 * drawing the moment it is at rest. A still stands in until it can draw, and stays for "reduce motion".
 */
export function HeroX({ className = "" }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"waiting" | "live" | "still">("waiting");

  useEffect(() => {
    const el = canvas.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const x = createMetalX(el);
    if (!x) {
      setState("still");
      return;
    }
    const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const at = { pitch: REST.pitch, yaw: REST.yaw };
    const to = { ...at };
    let frame = 0;
    let last = 0;
    let joined = false;
    let start = 0;
    let sized = 0;
    const seen = () => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight;
    };
    const step = (now: number) => {
      frame = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      start ||= now;
      const t = joined ? 1 : Math.min(1, (now - start) / JOIN_MS);
      joined = t === 1;
      const k = 1 - Math.exp(-dt * 6);
      at.pitch += (to.pitch - at.pitch) * k;
      at.yaw += (to.yaw - at.yaw) * k;
      // A small swing as the arms close, so the light runs across the metal once.
      x.draw(at.pitch, at.yaw - Math.sin(Math.PI * ease(t)) * 0.16, APART * (1 - ease(t)));
      if (!joined || Math.abs(to.pitch - at.pitch) + Math.abs(to.yaw - at.yaw) > 0.0006) wake();
      else last = 0;
    };
    const wake = () => {
      if (!frame && seen()) frame = requestAnimationFrame(step);
    };
    const fit = () => {
      const w = Math.round(Math.min(el.clientWidth * Math.min(devicePixelRatio, 2.5), 2000));
      // Ours, not the canvas's own width: a second start on the same canvas must still tell the drawing its shape.
      if (!w || sized === w) return;
      sized = w;
      x.size(w, Math.round((w * el.clientHeight) / el.clientWidth));
      x.draw(at.pitch, at.yaw, joined ? 0 : APART);
    };
    let px = 0.44;
    let py = 0;
    const aim = () => {
      const face = Math.min(1, Math.max(0, scrollY / (innerHeight * 0.6)));
      const yaw = REST.yaw - 0.08 + px * 0.18;
      const pitch = REST.pitch + py * 0.13;
      to.yaw = yaw + (FACING.yaw - yaw) * face;
      to.pitch = pitch + (FACING.pitch - pitch) * face;
      wake();
    };
    const onMove = (e: PointerEvent) => {
      px = (e.clientX / innerWidth) * 2 - 1;
      py = (e.clientY / innerHeight) * 2 - 1;
      aim();
    };
    const onLost = () => {
      cancelAnimationFrame(frame);
      setState("still");
    };
    fit();
    const resized = new ResizeObserver(fit);
    resized.observe(el);
    el.addEventListener("webglcontextlost", onLost);
    if (mouse) addEventListener("pointermove", onMove, { passive: true });
    addEventListener("scroll", aim, { passive: true });
    // Opened further down the page: nothing to watch, so it is simply whole.
    joined = !seen();
    setState("live");
    wake();
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      el.removeEventListener("webglcontextlost", onLost);
      removeEventListener("pointermove", onMove);
      removeEventListener("scroll", aim);
    };
  }, []);

  return (
    <div aria-hidden="true" className={`pointer-events-none aspect-[2200/1589] ${className}`}>
      <picture className={state === "live" ? "invisible" : undefined}>
        <source media="(prefers-reduced-motion: reduce)" srcSet="/home/x-hero-3.webp" />
        <img src={state === "still" ? "/home/x-hero-3.webp" : "/home/x-hero-apart.webp"} alt="" width={2200} height={1589} fetchPriority="high" className="absolute inset-0 h-full w-full" />
      </picture>
      <canvas ref={canvas} className={`absolute inset-0 h-full w-full ${state === "live" ? "" : "invisible"}`} />
    </div>
  );
}
