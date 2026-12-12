import type { Metadata } from "next";
import { AgentsView } from "@/components/agents/AgentsView";

export const metadata: Metadata = {
  title: "AI agents · Crux",
  description: "Let your AI agent trade on Crux: one line for Claude Code, Codex or OpenClaw, and a Crux key with your own per-buy and per-day limits. It can never withdraw.",
};

export default function AgentsPage() {
  return <AgentsView />;
}
