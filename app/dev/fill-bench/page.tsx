import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FillBench } from "./FillBench";

export const metadata: Metadata = { title: "Fill bench · Crux", robots: { index: false, follow: false } };

/** A test-only page for the order-filled moment and the icon family. Test build only: the live site answers 404. */
export default function FillBenchPage() {
  if (process.env.NEXT_PUBLIC_CHART_HARNESS !== "1") notFound();
  return <FillBench />;
}
