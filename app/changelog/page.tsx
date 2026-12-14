import type { Metadata } from "next";
import { Shell } from "@/components/launch/LaunchView";
import { CHANGELOG } from "@/lib/changelog";

export const metadata: Metadata = {
  title: "Changelog · Crux",
  description: "What shipped on Crux and when: every release, newest first.",
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export default function ChangelogPage() {
  return (
    <Shell mode="live">
      <header className="pb-10">
        <h1 className="font-display text-[clamp(2.2rem,4.8vw,3.8rem)] leading-[0.95]">
          <span className="block text-bright">Changelog.</span>
          <span className="block text-steel">What shipped, and when.</span>
        </h1>
        <p className="mt-6 max-w-[42rem] text-[16px] leading-relaxed text-chrome/70">
          Every release users can notice, newest first. Contracts and how your money is kept are on{" "}
          <a href="/security" className="text-chrome underline decoration-line-2 underline-offset-4 transition-colors hover:text-signal hover:decoration-signal">
            Contracts & safety
          </a>
          .
        </p>
      </header>

      <ol className="border-t border-line">
        {CHANGELOG.map((e) => (
          <li key={e.date + e.title} id={e.date} className="grid gap-3 border-b border-line py-8 sm:grid-cols-[12rem_1fr] sm:gap-8">
            <time dateTime={e.date} className="font-mono text-[12.5px] text-dim sm:pt-1">
              {day(e.date)}
            </time>
            <article>
              <h2 className="text-[18px] font-medium text-bright">{e.title}</h2>
              <ul className="mt-3 max-w-[46rem] list-disc space-y-2 pl-5 text-[14.5px] leading-relaxed text-chrome/75">
                {e.items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </article>
          </li>
        ))}
      </ol>
    </Shell>
  );
}
