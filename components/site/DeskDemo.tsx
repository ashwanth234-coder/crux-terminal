"use client";

import { useEffect, useRef, useState } from "react";
import { FillMark } from "@/components/ui/FillMark";

const STEPS = [
  { name: "You ask", line: "Type it the way you'd say it." },
  { name: "Crux reads it", line: "It finds the market and writes the plan." },
  { name: "Crux checks it", line: "Can it be sold again? Can someone print more? Is the buying rigged? You see what it finds." },
  { name: "You approve", line: "Nothing is bought until you press Confirm." },
  { name: "It's done", line: "You get a receipt, and Crux watches the price for you." },
] as const;

/** Where the example waits for the visitor, as the real Desk does. */
const APPROVE = 3;

/**
 * Crux Desk, step by step, on the real Desk's own words (the plan lines come from its parser). It plays by itself up to
 * the approval and waits there: only a press on Confirm finishes it. Marked as an example; it never trades.
 */
export function DeskDemo({ ask, plan, warning }: { ask: string; plan: string[]; warning: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        seen.disconnect();
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) setStep(APPROVE);
        else setPlaying(true);
      },
      { threshold: 0.45 },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || step >= APPROVE) return;
    const t = setTimeout(() => setStep(step + 1), 1_600);
    return () => clearTimeout(t);
  }, [playing, step]);

  const go = (i: number) => {
    setPlaying(false);
    setStep(i);
  };
  // Every part keeps its place from the start, so nothing jumps as the next one appears.
  const from = (i: number) => `transition-opacity duration-500 ${step >= i ? "opacity-100" : "invisible opacity-0"}`;
  const done = step > APPROVE;

  return (
    <div ref={box} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <ol className="flex flex-col rounded-[28px] bg-panel p-3 md:p-5">
        {STEPS.map((s, i) => (
          <li key={s.name} className="md:flex-1">
            <button type="button" onClick={() => go(i)} aria-current={step === i ? "step" : undefined} className={`flex h-full w-full items-center gap-4 rounded-[20px] px-4 py-3 text-left transition-colors ${step === i ? "bg-panel-2" : "hover:bg-panel-2/60"}`}>
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[14px] ${step >= i ? "bg-chrome text-void" : "bg-raise text-muted"}`}>{i + 1}</span>
              <span>
                <span className={`block text-[17px] font-medium md:text-[20px] ${step === i ? "text-chrome" : "text-muted"}`}>{s.name}</span>
                <span className={`mt-0.5 text-[14px] leading-snug text-muted md:block md:text-[15px] ${step === i ? "block" : "hidden"}`}>{s.line}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="rounded-[28px] bg-panel p-4 md:p-8">
        <p className="ml-auto w-fit max-w-[90%] rounded-[20px] rounded-br-md bg-raise px-4 py-3 text-[15px] text-chrome">{ask}</p>
        <div className="mt-3 rounded-[20px] bg-panel-2 p-4 text-[14px] md:p-5 md:text-[15px]">
          <div className={from(1)}>
            <p className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2.5 font-medium text-chrome">
                {/* The real order's own mark: apart until it is done. */}
                <FillMark state={done ? "done" : "sent"} className="h-8 w-8" />
                NVDA
              </span>
              <span className="text-[13px] text-muted">NVIDIA stock token on Base</span>
            </p>
            <ol className="mt-3 space-y-2">
              {plan.map((line, i) => (
                <li key={line} className="text-chrome">
                  {i + 1}. {line}
                  <span className={`block text-[13px] text-up transition-opacity duration-500 ${done ? "opacity-100" : "invisible opacity-0"}`}>{i === 0 ? "Bought, with a receipt" : "Crux is watching, even with this page closed"}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className={`mt-4 rounded-2xl bg-raise p-4 ${from(2)}`}>
            <p className="text-[13px] font-medium text-gold">Safety check: 1 thing to know</p>
            <p className="mt-1 text-[14px] leading-snug text-chrome">{warning}</p>
          </div>
          <div className={`mt-4 ${from(APPROVE)}`}>
            <button type="button" onClick={() => go(done ? 0 : APPROVE + 1)} className={`h-12 w-full rounded-full text-[16px] font-medium transition-opacity hover:opacity-90 ${done ? "bg-raise text-chrome" : "bg-chrome text-void"}`}>
              {done ? "Start again" : "Confirm"}
            </button>
          </div>
        </div>
        <p className="mt-3 text-[13px] text-dim">Example. Nothing is bought here, and it isn&apos;t a suggestion to trade.</p>
      </div>
    </div>
  );
}
