import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getAddress } from "viem";
import { Shell } from "@/components/launch/LaunchView";
import { BUILDER_CODE } from "@/lib/attribution";
import { CONTACT_EMAIL, CONTRACTS_REPO_URL, TELEGRAM_URL, X_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contracts & safety · Crux",
  description:
    "Every Crux contract on Base with its published source code, who controls it, how your money is kept and what Crux charges.",
};

// Crux's contracts on Base mainnet (chain 8453). Every one is source-verified on Sourcify; Basescan shows the same code.
const SAFE = "0x1178bc4C62ec781f51b1dcCa840A084Ea1923A30";

type Contract = { name: string; what: string; address: string };
const GROUPS: { title: string; note: string; contracts: Contract[] }[] = [
  {
    title: "Launchpad",
    note: "Coins launch straight into an open market with their liquidity locked. Controlled by Crux's multi-signature wallet.",
    contracts: [
      { name: "Launch factory (ETH coins)", what: "Creates each coin and its market", address: "0xeacB98371D5597c20A9ECDf6f09726817489722e" },
      { name: "Launch rules", what: "The early-trading fee and its split", address: "0x515608Ef81de5b1E868c81CdC47fB2984c10e0CC" },
      { name: "Liquidity locker", what: "Holds each coin's liquidity for good", address: "0x45bb8DE9b2D57f4979E9C0188A157a9b5B2c0D66" },
      { name: "Holder rewards", what: "Pays holders their share of fees", address: "0x11BF81a76aeB5295eb7b47956F699B159087C2b9" },
      { name: "Vesting vault", what: "Holds a creator's coins until they unlock", address: "0x5632BEa54cdb762857fB4FA12089f74A220cEEA1" },
      { name: "Launch factory (dollar coins)", what: "Creates coins priced in USDC", address: "0xc21C85C28f4Eb71f7604d9dff2DC238cc9C4a5e1" },
      { name: "Launch rules (dollar coins)", what: "The early-trading fee and its split", address: "0x0d72f8ac71579242401303ed805f4BbB2e93a0cc" },
      { name: "Liquidity locker (dollar coins)", what: "Holds each coin's liquidity for good", address: "0xeFaEcCc69C3EBcAb1Ae458eD1Dd4238632f91b62" },
      { name: "Holder rewards (dollar coins)", what: "Pays holders their share of fees", address: "0x19296525e2634E71A0409A095AF2edaB05392fA3" },
      { name: "Vesting vault (dollar coins)", what: "Holds a creator's coins until they unlock", address: "0xC0fa08aD616d2cfc96292aa863a7Dd43b3ffdB70" },
    ],
  },
  {
    title: "Bonding-curve launches",
    note: "Coins that start on a price curve and move to an open market at graduation.",
    contracts: [
      { name: "Coin factory", what: "Creates each coin and its curve", address: "0x84f918e07fed33027f27808bbf894c39f1180fb7" },
      { name: "Router", what: "Buys and sells on the curve", address: "0x7b3f9f373c9c273014a42765fe62c80f8586dd8d" },
      { name: "Listing", what: "Moves a graduated coin to its open market", address: "0xc574872f9ebf49d506b3415f008aa0d2dbb2f586" },
    ],
  },
  {
    title: "Trading and accounts",
    note: "Fills your orders and creates your Crux account wallet.",
    contracts: [
      { name: "Order settler", what: "Fills signed orders at the price you agreed", address: "0x6d9c7de77272e97f709c915ede5e0990168255e7" },
      { name: "Account factory", what: "Creates each login's account wallet", address: "0x2c84a075c95b1ea276c134b1b724aa72a23e7071" },
      { name: "Lister", what: "Lists coins for trading", address: "0x492971c2421b92a1bea2c400dff7aab8b2534d1c" },
    ],
  },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 border-t border-line py-10 sm:py-12">
      <h2 id={`${id}-title`} className="font-display text-[clamp(1.6rem,2.6vw,2.2rem)] leading-[1] text-bright [font-stretch:108%]">
        {title}
      </h2>
      <div className="mt-6 max-w-[52rem] space-y-5 text-[15px] leading-relaxed text-chrome/75">{children}</div>
    </section>
  );
}

const link = "text-chrome underline decoration-line-2 underline-offset-4 transition-colors hover:text-signal hover:decoration-signal";
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={link}>
      {children}
    </a>
  );
}

export default function SecurityPage() {
  return (
    <Shell mode="live">
      <header className="pb-10">
        <h1 className="page-title">
          <span className="block text-bright">Contracts & safety.</span>
          <span className="block text-steel">Check everything yourself.</span>
        </h1>
        <p className="mt-6 max-w-[44rem] text-[16px] leading-relaxed text-chrome/70">
          Every Crux contract is public, with its source code published and matched to what runs on Base. Here is what each one does,
          who controls it, how your money is kept and what Crux charges.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {["Source code published", "Launch contracts on a multi-signature wallet", "Withdrawals only to your own wallet", "No Crux token"].map((t) => (
            <span key={t} className="rounded-[4px] border border-line-2 px-3 py-1 text-[11.5px] text-muted">
              {t}
            </span>
          ))}
        </div>
      </header>

      <Section id="money" title="Your money">
        <ul className="list-disc space-y-3 pl-5">
          <li>Each login has its own account wallet. Other people&apos;s trades never touch your balance.</li>
          <li>
            Withdrawals go only to the wallet you saved. Changing that wallet takes 48 hours, so someone who gets into your login
            can&apos;t send your money elsewhere straight away.
          </li>
          <li>The account page has an Emergency card: stop all automatic trading and withdraw everything in one place.</li>
          <li>AI agents you connect can buy and sell within the limits you set. They can never withdraw.</li>
        </ul>
      </Section>

      <Section id="no-token" title="There is no Crux token">
        <p>
          Crux has not launched a coin. Any coin called Crux, CRUX or Crux Protocol is made by someone else, even if it shows our
          logo, website or X account. If we ever launch one, it will be announced here and on{" "}
          <a href={X_URL} target="_blank" rel="noopener noreferrer" className={link}>@crux_hq</a> first.
        </p>
      </Section>

      <Section id="contracts" title="Contracts on Base">
        <p>
          Launch contracts are controlled by Crux&apos;s multi-signature wallet (<Ext href={`https://basescan.org/address/${SAFE}`}>{short(SAFE)}</Ext>), so no single key can change them. Each
          contract&apos;s source code is published on Sourcify and Basescan, and all of it, with its tests, is on{" "}
          <Ext href={CONTRACTS_REPO_URL}>GitHub</Ext>.
        </p>
        <p className="text-[13.5px] text-chrome/60">
          Verified Builder on Base:{" "}
          <Ext href="https://heyresearch.xyz/project/crux-contracts-public">HEY Research Lab</Ext>, independent research that tracks what Crux ships from its own sources.
        </p>
        {GROUPS.map((g) => (
          <div key={g.title} className="pt-4">
            <h3 className="text-[15px] font-medium text-bright">{g.title}</h3>
            <p className="mt-1 text-[13.5px] text-chrome/60">{g.note}</p>
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-panel text-[13.5px]">
              {g.contracts.map((c) => {
                const a = getAddress(c.address);
                return (
                  <li key={a} className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                    <div className="min-w-0">
                      <p className="text-chrome">{c.name}</p>
                      <p className="text-[12.5px] text-chrome/55">{c.what}</p>
                    </div>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12px]">
                      <span className="text-chrome/70">{short(a)}</span>
                      <Ext href={`https://basescan.org/address/${a}#code`}>Basescan</Ext>
                      <Ext href={`https://repo.sourcify.dev/8453/${a}`}>Sourcify</Ext>
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </Section>

      <Section id="fees" title="What Crux charges">
        <ul className="list-disc space-y-3 pl-5">
          <li>0.5% of each buy or sell, at least $0.05 and never more than 5%. Large, established coins pay 0.15% on Solana.</li>
          <li>Crux pays the network fee for you.</li>
          <li>
            Every Base transaction carries Crux&apos;s Base builder code ({BUILDER_CODE}), so Crux&apos;s activity on Base can be counted
            publicly.
          </li>
        </ul>
      </Section>

      <Section id="report" title="Found a problem?">
        <p>
          Email <a href={`mailto:${CONTACT_EMAIL}`} className={link}>{CONTACT_EMAIL}</a> with what you found. Please don&apos;t post a
          security problem publicly before we&apos;ve had a chance to fix it. What shipped and when is in the <a href="/changelog" className={link}>changelog</a>. Our only official X account is{" "}
          <a href={X_URL} target="_blank" rel="noopener noreferrer" className={link}>@crux_hq</a>, and our only official Telegram group is{" "}
          <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={link}>t.me/cruxprotocol</a>. Admins never message you first.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>We reply within 3 days, and every report we confirm and fix is credited publicly, by the name you choose.</li>
          <li>We don&apos;t pay, or promise payment, to see a finding: send the full report first.</li>
          <li>Crux isn&apos;t commissioning paid reviews before funding. When it does, we&apos;ll invite proposals.</li>
          <li>We never send attachments to open or links to &ldquo;verify&rdquo; a wallet.</li>
        </ul>
        <p className="text-[13.5px] text-chrome/55">
          Full policy: <Ext href={`${CONTRACTS_REPO_URL}/blob/main/SECURITY.md`}>SECURITY.md</Ext>. Crux is in beta and its contracts have not had a paid outside audit yet. Coins can lose all their value: only use money you can
          afford to lose.
        </p>
      </Section>
    </Shell>
  );
}
