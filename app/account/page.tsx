import type { Metadata } from "next";
import { AccountPanel } from "@/components/account/AccountPanel";

export const metadata: Metadata = {
  title: "Account · Crux",
  description: `Your one Crux account: log in with email or Google, add money on Base, Solana, BNB Chain, Robinhood Chain or Elysium, trade in one click, withdraw only to the wallet you bind.`,
};

export default function AccountPage() {
  return <AccountPanel />;
}
