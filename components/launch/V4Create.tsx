"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { usePrivy, useSigners } from "@privy-io/react-auth";
import { useQuery } from "@tanstack/react-query";
import { createPublicClient, fallback, http, type Address } from "viem";
import { base } from "viem/chains";
import { Header } from "@/components/site/Header";
import { RESERVED_TEXT, checkCopycat, metadataOf, squareImage } from "@/components/launch/V9Create";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { relay } from "@/hooks/useSolanaTrading";
import { useWalletTrading } from "@/hooks/useBnbTrading";
import { useCashMove } from "@/hooks/useCashMove";
import { isReservedName } from "@/lib/antiVamp";
import { BASE_RPCS, NETWORK } from "@/lib/network";
import { RELAY_URL, postRelay } from "@/lib/session";
import { BASE_USDC, dollarCoins } from "@/lib/dollarCoins";
import { rulesText } from "@/lib/v4launch";
import { LaunchRules } from "@/components/launch/LaunchRules";
import { CoinPreview } from "@/components/launch/CoinPreview";
import { DEFAULT_MIX, DEFAULT_WINDOW, DESCRIPTION_MAX_CHARS, ETH_USD_FEED, ethUsdFeedAbi, firstBuyFunds, MAX_FIRST_BUY_USD, NAME_MAX_BYTES, TICKER_MAX_BYTES, V4_FACTORY, V4_WINDOWS, fitBytes, makeSaltKeeper, mixBps, mixProblem, previewLaunch, v4FactoryAbi, type Mix } from "@/lib/v4create";

const client = createPublicClient({ chain: base, transport: fallback(BASE_RPCS.map((u) => http(u, { timeout: 8_000 }))) });
const WINDOW_LABEL: Record<number, string> = { 0: "Off", 60: "1 min", 180: "3 min", 300: "5 min" };
type Pair = "eth" | "usdc";
const MIX_ROWS: { key: keyof Mix; label: string }[] = [
  { key: "you", label: "To you" },
  { key: "floor", label: "This coin's locked floor" },
  { key: "holders", label: "Holders" },
];

/**
 * /launch/new: a Crux coin launched from the login's own Base wallet (crux-solver /v1/v4/launch). Not linked from the
 * nav until the demo is recorded. The coin's 5afe address is mined here for that wallet, again after every edit.
 */
export function V4Create() {
  const router = useRouter();
  const crux = useCruxAccount();
  const wallet = useWalletTrading("base", null);
  const cashMove = useCashMove();
  const { getAccessToken } = usePrivy();
  const { addSigners } = useSigners();
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [x, setX] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [windowSec, setWindowSec] = useState<number>(DEFAULT_WINDOW);
  const [mix, setMix] = useState<Mix>(DEFAULT_MIX);
  const [firstBuy, setFirstBuy] = useState("0");
  // Vesting (30 days, up to 10%) is left out while a first buy is capped at $50: at the opening value $50 can't reach
  // the 2% a creator may hold unlocked, so vesting would do nothing. It comes back if the first-buy cap rises.
  const vest = false;
  /** A launch sent but not seen landing yet: where to look. */
  const [pending, setPending] = useState<{ coin: string; link: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Dollar coins (paired with USDC): a choice only once the server says they're on (their own factory).
  const dollar = useQuery({ queryKey: ["dollar-coins"], enabled: !NETWORK.testnet, staleTime: 60_000, queryFn: dollarCoins });
  const [pairPick, setPair] = useState<Pair>("eth");
  const pair: Pair = pairPick === "usdc" && dollar.data ? "usdc" : "eth";
  const factory = pair === "usdc" && dollar.data ? dollar.data.factory : V4_FACTORY;
  const keepers = useRef(new Map<string, ReturnType<typeof makeSaltKeeper>>()).current;
  /** The salt keeper for a factory (each set mines its own addresses; dollar coins also sort after USDC). */
  const saltKeeper = (f: Address, dollarPair: boolean) => {
    let k = keepers.get(f);
    if (!k) {
      k = makeSaltKeeper((i) => client.readContract({ address: f, abi: v4FactoryAbi, functionName: "coinInitCodeHash", args: [i.name, i.symbol, i.metadataURI, i.creator] }), undefined, f, dollarPair ? BASE_USDC : undefined);
      keepers.set(f, k);
    }
    return k;
  };

  // ETH's price, to count ETH already in the wallet (a first buy left from a launch that didn't go through).
  const ethUsd = useQuery({
    queryKey: ["eth-usd-feed"],
    enabled: !NETWORK.testnet,
    staleTime: 60_000,
    queryFn: async () => {
      const [, answer] = await client.readContract({ address: ETH_USD_FEED, abi: ethUsdFeedAbi, functionName: "latestRoundData" });
      return Number(answer) / 1e8;
    },
  });
  const fees = useQuery({
    queryKey: ["v4-factory-fees", factory],
    enabled: !NETWORK.testnet,
    staleTime: 60_000,
    queryFn: async () => {
      const [startBps, cruxEarlyBps] = await Promise.all([
        client.readContract({ address: factory, abi: v4FactoryAbi, functionName: "earlyStartBps" }),
        client.readContract({ address: factory, abi: v4FactoryAbi, functionName: "cruxEarlyBps" }),
      ]);
      return { startBps: Number(startBps), cruxEarlyBps: Number(cruxEarlyBps) };
    },
  });
  const rules = useMemo(() => (fees.data ? rulesText(previewLaunch({ windowSec, mix, ...fees.data })) : []), [fees.data, windowSec, mix]);
  const yourShare = fees.data ? 100 - fees.data.cruxEarlyBps / 100 : 90;

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return setUploadError("Use a PNG, JPEG, WebP or GIF image.");
    if (file.size > 15 * 1024 * 1024) return setUploadError("That file is over 15 MB. Pick a smaller one.");
    setUploading(true);
    try {
      const res = await postRelay("/v1/images", { data: await squareImage(file) });
      setImage(String(res.url));
    } catch (e) {
      setUploadError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  if (NETWORK.testnet) {
    return (
      <>
        <Header />
        <main className="mx-auto max-w-xl px-4 pt-24 text-muted">These launches are on Base only, not on this test site.</main>
      </>
    );
  }

  const buyUsd = Number(firstBuy || "0");
  const buyOk = Number.isFinite(buyUsd) && buyUsd >= 0 && buyUsd <= MAX_FIRST_BUY_USD && (buyUsd === 0 || buyUsd >= 1);
  // One balance: cash on Base, Solana and BNB Chain all counts (useCashMove tops Base up from the others before the
  // launch, as a coin-page buy does). An ETH coin's first buy also uses ETH above the gas floor; a dollar coin's is
  // cash only.
  const baseCash = wallet.holdings ? Number(wallet.holdings.cash) / 10 ** wallet.holdings.cashDecimals : null;
  const cash = cashMove.total !== null ? Number(cashMove.total) / 1e6 : baseCash;
  const ethFunds = wallet.holdings ? firstBuyFunds({ cash: 0, ethWei: wallet.holdings.bnb, ethUsd: ethUsd.data ?? null }) : 0;
  const funds = wallet.holdings && cash !== null ? (pair === "usdc" ? cash : cash + ethFunds) : null;
  const enoughCash = buyUsd === 0 || funds === null || funds >= buyUsd;
  const mixWhy = mixProblem(mix);
  const reserved = isReservedName(name) || isReservedName(symbol);
  const ready = name.trim() !== "" && symbol.trim() !== "" && !reserved && mixWhy === null && buyOk && enoughCash && fees.data !== undefined;
  const step = (key: keyof Mix, by: number) => setMix((m) => ({ ...m, [key]: Math.min(100, Math.max(0, m[key] + by)) }));

  const launch = async () => {
    setError(null);
    setPending(null);
    try {
      if (!crux.loggedIn) return crux.login();
      const creator: Address | null = crux.owner;
      if (!creator) throw new Error("Your account is still loading. Try again in a moment.");
      const sym = symbol.trim().toUpperCase();
      const copycat = await checkCopycat(sym, name.trim(), image.trim(), x.trim());
      if (copycat) throw new Error(copycat);
      const metadataURI = metadataOf({ name: name.trim(), description: description.trim(), image: image.trim(), x: x.trim() });
      setBusy("Finding your coin's 5afe address…");
      const { salt } = await saltKeeper(factory, pair === "usdc")({ name: name.trim(), symbol: sym, metadataURI, creator });
      // The cash this launch needs on Base: a dollar coin's first buy (or the $1 a launch without one holds); an ETH
      // coin's first buy less the ETH already in the wallet. Any shortfall moves over from Solana or BNB Chain first.
      const needOnBase = pair === "usdc" ? Math.max(buyUsd, 1) : Math.max(0, buyUsd - ethFunds);
      if (needOnBase > 0 && (baseCash ?? 0) < needOnBase) {
        setBusy("Moving your cash to Base…");
        await cashMove.ensure("base", BigInt(Math.ceil(needOnBase * 1e6)));
      }
      setBusy(buyUsd > 0 ? (pair === "usdc" ? `Launching with your $${buyUsd} first buy…` : "Buying ETH with your cash, then launching…") : "Launching…");
      const body = async () => {
        const token = await getAccessToken();
        if (!token) throw new Error("Log in first.");
        return { token, ...(pair === "usdc" ? { pair } : {}), name: name.trim(), symbol: sym, metadataURI, salt, vest, window: windowSec, ...mixBps(mix), firstBuy: String(Math.round(buyUsd * 1e6)) };
      };
      type Launched = { coin: string; pending?: boolean; link?: string };
      let r: Launched;
      try {
        r = await relay<Launched>("/v1/v4/launch", await body());
      } catch (e) {
        // The wallet hasn't let Crux sign for it on Base yet: one silent approval, then the launch again.
        if (!/Turn on .* trading/i.test((e as Error).message)) throw e;
        setBusy("Turning on Base for your wallet (once)…");
        const health = (await (await fetch(`${RELAY_URL}/v1/health`)).json()) as { baseTrading?: { signerId: string; policyId: string } };
        if (!health.baseTrading) throw new Error("Launching from Crux isn't switched on yet.");
        await addSigners({ address: creator, signers: [{ signerId: health.baseTrading.signerId, policyIds: [health.baseTrading.policyId] }] });
        for (let attempt = 1; ; attempt++) {
          await new Promise((ok) => setTimeout(ok, attempt === 1 ? 1_500 : 2_500));
          try {
            r = await relay<Launched>("/v1/v4/launch", await body());
            break;
          } catch (err) {
            if (!/Turn on .* trading/i.test((err as Error).message)) throw err;
            if (attempt >= 8) throw new Error("Base is still turning on for your wallet. Wait a few seconds and press Launch again.");
          }
        }
      }
      // Sent but not seen landing in time: it may still land. Say where to look instead of calling it a failure.
      if (r.pending) return setPending({ coin: r.coin, link: r.link ?? "" });
      router.push(`/base/${r.coin}`);
    } catch (e) {
      setError(((e as Error).message ?? String(e)).split("\n")[0]);
    } finally {
      setBusy(null);
    }
  };

  const field = "launch-field mt-1 w-full rounded-xl border border-transparent bg-panel-2 px-3 py-2 text-[14px] text-chrome outline-none focus:border-chrome/50";
  // A picked option glows gold, like a chip placed on the table.
  const chip = (on: boolean) => `h-10 rounded-full border px-4 text-[14px] transition-colors ${on ? "border-transparent bg-chrome text-void" : "border-transparent bg-panel-2 text-muted hover:border-gold/40"}`;
  // The form's three parts, each a panel with a numbered heading.
  const panel = "launch-panel relative space-y-4 overflow-hidden rounded-2xl p-4 md:p-5";
  const part = (n: string, title: string) => (
    <p className="relative flex items-center gap-2.5 text-[17px] font-medium text-chrome">
      <span className="grid h-6 w-6 place-items-center rounded-full bg-raise text-[13px] text-muted">{n}</span>
      {title}
    </p>
  );
  return (
    <>
      <Header />
      {/* Title and how a launch works across the top; the form on the left; the coin, its rules and Launch on the
          right, staying in view while the form scrolls (founder 2026-12-16: "make it better"). */}
      <main className="mx-auto max-w-[1200px] px-4 pb-20 pt-24 sm:px-8 md:pt-28">
        <div className="max-w-2xl">
          <h1 className="page-title">Launch a coin</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            It&apos;s free: Crux pays the network fee. Your coin opens for trading on Base the moment it launches, and its address ends in 5afe, so fakes are easy to spot.
          </p>
        </div>

        <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="space-y-4 text-[13px]">
            <section className={panel}>
            {part("1", "Your coin")}
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <label className="block text-muted">
              Name
              <input value={name} onChange={(e) => setName(fitBytes(e.target.value, NAME_MAX_BYTES))} className={field} />
            </label>
            <label className="block text-muted">
              Ticker
              <input value={symbol} onChange={(e) => setSymbol(fitBytes(e.target.value.replace(/[^A-Za-z0-9]/g, ""), TICKER_MAX_BYTES))} className={`${field} font-mono`} />
            </label>
            </div>
            {reserved && (
              <p role="alert" className="text-[13px] text-down">
                {RESERVED_TEXT}
              </p>
            )}
            <label className="block text-muted">
              Description <span className="text-dim">(optional)</span>
              <textarea value={description} maxLength={DESCRIPTION_MAX_CHARS} onChange={(e) => setDescription([...e.target.value].slice(0, DESCRIPTION_MAX_CHARS).join(""))} rows={2} className={field} />
            </label>
            <div className="text-muted">
              Image <span className="text-dim">(optional)</span>
              <div className="mt-1 flex items-center gap-3">
                <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line-2 text-[12px] text-dim">
                  {/^https:\/\//.test(image) ? (
                    // eslint-disable-next-line @next/next/no-img-element -- the creator's own picture, any host
                    <img src={image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    "None"
                  )}
                </span>
                <label className="inline-flex h-9 cursor-pointer items-center rounded-full bg-panel-2 px-4 text-[13px] text-chrome transition-colors hover:bg-raise has-[:disabled]:opacity-50">
                  {uploading ? "Uploading…" : image ? "Change picture" : "Upload picture"}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={uploading} onChange={(e) => (void upload(e.target.files?.[0]), (e.target.value = ""))} className="sr-only" />
                </label>
                {image && !uploading && (
                  <button type="button" onClick={() => setImage("")} className="text-[12px] underline decoration-line-2 hover:text-chrome">
                    Remove
                  </button>
                )}
              </div>
              {uploadError && <p className="mt-1 text-[12px] text-down">{uploadError}</p>}
              <label className="mt-2 block text-[12px] text-dim">
                or paste an image link (https)
                <input value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://…" className={field} />
              </label>
            </div>
            <label className="block text-muted">
              X link <span className="text-dim">(optional)</span>
              <input value={x} onChange={(e) => setX(e.target.value)} placeholder="https://x.com/…" className={field} />
            </label>
            </section>

            <section className={panel}>
            {part("2", "How it trades")}

            {dollar.data && (
              <div className="text-muted">
                Pair with
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => setPair("eth")} className={chip(pair === "eth")} aria-pressed={pair === "eth"}>
                    ETH
                  </button>
                  <button type="button" onClick={() => setPair("usdc")} className={chip(pair === "usdc")} aria-pressed={pair === "usdc"}>
                    Dollars
                  </button>
                </div>
                <p className="mt-1 text-[12px] text-dim">
                  {pair === "usdc"
                    ? "A dollar coin: its price, locked floor, fees and rewards are all in dollars (USDC). USDC's issuer, Circle, can freeze funds in rare cases such as court orders."
                    : "Paired with ETH, like most coins on Base."}
                </p>
              </div>
            )}

            <div className="text-muted">
              Early buyers&apos; fee
              <p className="text-[12px] text-dim">Buyers in the first minutes pay an extra fee that falls to zero. It makes sniping your launch costly.</p>
              <div className="mt-2 flex gap-2">
                {V4_WINDOWS.map((w) => (
                  <button key={w} type="button" onClick={() => setWindowSec(w)} className={chip(windowSec === w)} aria-pressed={windowSec === w}>
                    {WINDOW_LABEL[w]}
                  </button>
                ))}
              </div>
            </div>

            {windowSec > 0 && (
              <div className="text-muted">
                Where your {yourShare}% of it goes
                <div className="mt-2 space-y-2">
                  {MIX_ROWS.map((row) => (
                    <div key={row.key} className="flex items-center justify-between gap-3">
                      <span className="text-chrome">{row.label}</span>
                      <span className="flex items-center gap-2">
                        <button type="button" onClick={() => step(row.key, -10)} disabled={mix[row.key] <= 0} className={chip(false)} aria-label={`Less ${row.label}`}>
                          −
                        </button>
                        <span className="w-12 text-center font-mono text-chrome">{mix[row.key]}%</span>
                        <button type="button" onClick={() => step(row.key, 10)} disabled={mix[row.key] >= 100} className={chip(false)} aria-label={`More ${row.label}`}>
                          +
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
                {mixWhy && <p className="mt-1 text-[12px] text-down">{mixWhy}</p>}
              </div>
            )}

            </section>

            <section className={panel}>
            {part("3", "Your first buy")}
            <div className="text-muted">
              <label className="block">
                Your first buy <span className="text-dim">($0 to ${MAX_FIRST_BUY_USD}, from your cash{pair === "usdc" ? "" : " or ETH already in your wallet"})</span>
                <input value={firstBuy} inputMode="decimal" onChange={(e) => setFirstBuy(e.target.value.replace(/[^0-9.]/g, ""))} className={`${field} font-mono`} />
              </label>
              <p className="mt-1 text-[12px] text-dim">
                Bought before anyone else, with no early fee.{funds !== null ? ` You have $${funds.toFixed(2)}${cash !== null && funds - cash >= 0.01 ? ` (including $${(funds - cash).toFixed(2)} as ETH)` : ""}.` : ""}
              </p>
              {!buyOk && <p className="mt-1 text-[12px] text-down">A first buy is $1 to ${MAX_FIRST_BUY_USD}, or $0 for none.</p>}
              {buyOk && !enoughCash && <p className="mt-1 text-[12px] text-down">{pair === "usdc" ? "You don't have that much cash." : "You don't have that much in cash or ETH."}</p>}
            </div>
            </section>

          </div>

          <aside aria-label="Your coin and launch" className="mt-6 lg:sticky lg:top-24 lg:mt-0">
            <div className="launch-panel relative space-y-4 overflow-hidden rounded-2xl p-5 text-[13px]">
              <div className="flex justify-center pt-2">
                <CoinPreview name={name} symbol={symbol} image={image} />
              </div>
              <div className="rounded-2xl bg-panel-2 p-4 text-muted">
                <p className="text-chrome">Your coin&apos;s rules</p>
                {rules.length === 0 ? <p className="mt-1">Loading…</p> : rules.map((line) => <p key={line} className="mt-1">{line}</p>)}
                <p className="mt-1">No creator holds more than 2% unlocked at launch.</p>
                <p className="mt-1 text-[12px] text-dim">These are set at launch and can never change. <a href="#how-it-works" className="text-muted underline underline-offset-2 hover:text-chrome">See everything that locks</a></p>
              </div>

              <button type="button" disabled={!ready || busy !== null} onClick={() => void launch()} className="launch-go relative h-12 w-full overflow-hidden rounded-xl text-[15px] font-semibold text-[#160b00] transition disabled:cursor-not-allowed disabled:opacity-50">
                {busy ?? (crux.loggedIn ? "Launch" : "Log in to launch")}
              </button>
              {error && <p className="text-[13px] text-down">{error}</p>}
              {pending && (
                <p role="status" className="text-[13px] text-muted">
                  Your launch was sent and is still landing on Base.{" "}
                  {pending.link && (
                    <a href={pending.link} target="_blank" rel="noreferrer" className="underline decoration-line-2 hover:text-chrome">
                      See it on Basescan
                    </a>
                  )}
                  {pending.link ? " or " : " "}
                  <a href={`/base/${pending.coin}`} className="underline decoration-line-2 hover:text-chrome">
                    open your coin
                  </a>{" "}
                  in a moment. Don&apos;t launch it again.
                </p>
              )}
            </div>
          </aside>
        </div>
        <section id="how-it-works" aria-labelledby="rules-h" className="mt-20 scroll-mt-24">
          <h2 id="rules-h" className="mb-6 text-[28px] font-medium tracking-[-0.03em] text-chrome md:text-[36px]">
            You set the rules. <span className="text-dim">Then they lock.</span>
          </h2>
          <LaunchRules />
        </section>
      </main>
    </>
  );
}
