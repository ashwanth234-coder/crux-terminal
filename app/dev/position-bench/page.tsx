import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PositionBench } from "./PositionBench";

export const metadata: Metadata = { title: "Position bench · Crux", robots: { index: false, follow: false } };

/** A test-only page for the terminal's position card and coin list. Test build only: the live site answers 404. */
export default function PositionBenchPage() {
  if (process.env.NEXT_PUBLIC_CHART_HARNESS !== "1") notFound();
  return <PositionBench />;
}
