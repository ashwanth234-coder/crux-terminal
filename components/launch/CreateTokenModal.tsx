"use client";

import { useEffect, useId, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { formatUnits, getAddress, keccak256, parseAbi, parseEventLogs, parseUnits, toHex, type Address, type Hex } from "viem";
import { useConfig, useConnection, useReadContract, useSwitchChain } from "wagmi";
import { readContract, waitForTransactionReceipt } from "wagmi/actions";
import { Modal, KineticLoader } from "@/components/ui/Modal";
import { ArrowUpRight, buttonClass } from "@/components/ui/Button";
import { cruxBatchFactoryAbi, cruxFactoryAbi, factoryV4Abi, factoryV6Abi, factoryV8Abi } from "@/contracts/abis/batchAuction";
import { TESTNET, TESTNET_EXPLORER } from "@/lib/chains";
import { BATCH_WINDOW_SECONDS, FACTORY, FACTORY_V7, LAUNCH_FACTORY, TESTNET_USDC } from "@/lib/intents";
import { PRICE_DECIMALS, PRICE_DENOMINATOR, V2_FEE, V2_MIN_LEAD_SECONDS, V2_SPLIT, V2_WINDOWS, buyersNeeded, goesLiveForSure, graduationNeeds, maxDepositV3, windowLabel } from "@/lib/launchV2";
import { fmtUsdc, launchError, previewHref } from "@/lib/launch";
import { launchCaip19 } from "@/lib/launchTrade";
import { placeStanding, standingFloor } from "@/lib/standing";
import { slippageFor, useTradeSettings } from "@/hooks/useTradeSettings";
import { LaunchSteps } from "./LaunchSteps";
import { markFirstBuyFailed, markLaunchChecked } from "@/lib/firstBuy";
import { simulateThenWrite } from "@/lib/preflight";
import { VestingBadge } from "@/components/ui/VestingBadge";
import { AntiSniperBadge } from "@/components/ui/AntiSniperBadge";

/** With the batch auction off, CruxFactory runs one pro-rata sale over OPEN_SALE_WINDOW (1 day). */
const OPEN_SALE_HOURS = 24;

/** CruxFactory only needs a target above zero; testnet faucets hand out ~10 USDC, so the floor drops there. */
const MIN_TARGET = FACTORY || LAUNCH_FACTORY ? 1 : 1_000;
import { useConnectModal } from "@/providers/Web3Provider";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { checkLaunchNow, useLaunchGuard } from "@/hooks/useLaunchGuard";
import type { Conflict } from "@/lib/antiVamp";
import { launchFromAccount, launchFromAccountV8 } from "@/lib/account";
import { imageDataUri } from "@/lib/tokenMeta";
import { DisplayImageField } from "./DisplayImageField";
import { endsIn5afe, mineTokenSalt } from "@/lib/tokenSalt";
import { NETWORK_NAME } from "@/lib/network";
import { USDC_WORD_CAP } from "@/lib/network";
import { IS_TESTNET } from "@/lib/network";

type Form = {
  name: string;
  symbol: string;
  description: string;
  /** Optional display image, stored with the metadata: an uploaded image (a small WebP data: URI) or an https URL. */
  logo: string;
  x: string;
  website: string;
  telegram: string;
  github: string;
  supply: string;
  target: string;
  batchAuction: boolean;
  /** V4: release the creator's share at graduation instead of vesting it over 30 days. */
  instantUnlock: boolean;
  /** The creator confirmed what an instant unlock shows buyers (required before it can launch). */
  instantAck: boolean;
  /** V6: the first minute of trading after graduation in one uniform-price batch (else straight to Uniswap). */
  antiSniper: boolean;
  /** V2: minutes from now until deposits open. */
  startsIn: string;
  /** Open as soon as the launch lands (about a minute from an account), instead of at `startsIn`. */
  startNow: boolean;
  /** USDC of the creator's own buy at open, from the CRUX Account ("" = the launch's per-buyer limit, or the balance). */
  firstBuy: string;
  /** V2: most of the sale one wallet can receive, as a percentage. */
  walletCap: string;
  /** V2: batch window in seconds. */
  window: string;
};

/** The fair-launch choice on the form: how long the opening stays open (the first trading minutes are protected too). */
const FAIR_LAUNCH_CHOICES = [
  { seconds: 60, title: "60s Fair Launch", note: "Recommended. One minute, one price for everyone, then trading opens. Long enough for buys from every chain to land." },
  { seconds: 300, title: "5m Fair Launch", note: "Five minutes for buyers to find it, for a launch you'll announce as it opens. Everyone still pays one price." },
] as const;

/**
 * What a creator picks instead of numbers: how many people they expect in the opening. Each sets the graduation target,
 * the per-wallet cap (so the sale needs about that many buyers to fill) and how long the opening runs (more buyers need
 * more time, cross-chain ones about a minute to land); Custom shows the fields. The targets are multiples of $3, which
 * the sale of a 1B supply (600M tokens) divides evenly: no rounding is added on top.
 *
 * Alpha: Small is the default with a 100% cap, so a solo tester's one wallet can graduate it (a CRUX Account's buy at
 * open doesn't count toward the target). Before mainnet: Small back to about 50%, and Community the default, so a real
 * launch never defaults to one wallet buying the whole sale.
 */
const LAUNCH_SIZES = [
  { key: "small", title: "Small", who: "Just you or a few friends", target: "1", walletCap: "100", window: "30" },
  { key: "community", title: "Community", who: "Your group chat or followers", target: "30", walletCap: "10", window: "300" },
  { key: "wide", title: "Wide", who: "A big audience, each buying a little", target: "90", walletCap: "2", window: "600" },
] as const;
const DEFAULT_SIZE = LAUNCH_SIZES[0];

/** "60s open", "5m open", "10m open". */
const openFor = (seconds: number) => (seconds < 120 ? `${seconds}s open` : seconds < 3_600 ? `${seconds / 60}m open` : `${seconds / 3_600}h open`);
type LaunchSize = (typeof LAUNCH_SIZES)[number]["key"] | "custom";
const DEFAULT_SUPPLY = "1,000,000,000";

/** USDC to the cent for creators ($10.00, not $10.000001: the extra unit only matters to the opening's last buyer). */
const cents = (units: bigint) => `$${(Number(units) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const INITIAL: Form = {
  name: "",
  symbol: "",
  description: "",
  logo: "",
  x: "",
  website: "",
  telegram: "",
  github: "",
  supply: DEFAULT_SUPPLY,
  target: LAUNCH_FACTORY ? DEFAULT_SIZE.target : FACTORY ? "10" : "50,000",
  batchAuction: true,
  instantUnlock: false,
  instantAck: false,
  // Off by default: open trading straight after the opening. The fair first minute stays one switch away.
  antiSniper: false,
  startsIn: "10",
  startNow: true,
  firstBuy: "",
  walletCap: LAUNCH_FACTORY ? DEFAULT_SIZE.walletCap : "5",
  window: LAUNCH_FACTORY ? DEFAULT_SIZE.window : "60",
};

const SIM_STEPS = [
  "Compiling token bytecode…",
  "Configuring batch auction parameters…",
  "Staging the canonical liquidity pool…",
];

type Phase =
  | { kind: "form" }
  | { kind: "simulating"; step: number }
  | { kind: "deploying"; label: string; hash?: Hex }
  | { kind: "done"; token: Address; simulated: boolean; hash?: Hex; auctionId?: bigint; start: number };

const digits = (v: string) => v.replace(/[^0-9]/g, "");
const withCommas = (v: string) => (digits(v) ? Number(digits(v)).toLocaleString("en-US") : "");

function validate(f: Form) {
  const errors: Partial<Record<keyof Form, string>> = {};
  if (f.name.trim().length < 2) errors.name = "Give the token a name (2–32 characters).";
  if (!/^[A-Z0-9]{2,10}$/.test(f.symbol)) errors.symbol = "2–10 letters or numbers, e.g. CRUX.";
  if (f.website && !/^https?:\/\/\S+\.\S+/.test(f.website)) errors.website = "Use a full URL starting with https://";
  if (f.logo.trim() && !imageDataUri(f.logo) && !/^https:\/\/\S+\.\S+/.test(f.logo.trim())) errors.logo = "Upload an image or use an https:// image URL.";
  const supply = Number(digits(f.supply));
  if (!supply || supply < 1_000) errors.supply = "Supply must be at least 1,000.";
  const target = Number(digits(f.target));
  if (!target || target < MIN_TARGET) errors.target = `Set a graduation target of at least $${MIN_TARGET.toLocaleString("en-US")}.`;
  if (LAUNCH_FACTORY) {
    const minutes = Number(f.startsIn);
    if (!f.startNow && (!Number.isFinite(minutes) || minutes * 60 < V2_MIN_LEAD_SECONDS || minutes > 30 * 24 * 60)) {
      errors.startsIn = `Schedule the start ${V2_MIN_LEAD_SECONDS / 60} minutes to 30 days ahead.`;
    }
    const cap = Number(f.walletCap);
    if (!Number.isFinite(cap) || cap < 0.1 || cap > 100) errors.walletCap = "Between 0.1% and 100% of the sale.";
    if (f.instantUnlock && !f.instantAck) errors.instantAck = "Confirm you understand what buyers will see, or keep the 30-day vesting.";
  }
  return errors;
}

/**
 * What the launch really takes, from the form as the factory will compute it: it rounds the floor price up (never
 * selling under the target), so deposits must total a little more than the target unless it divides evenly by the
 * sale ($2 over 600M tokens needs $2.000001), and a wallet's deposit cap rounds up the same way.
 */
function exactRaise(supply: string, target: string, walletCap: string) {
  const tokens = BigInt(digits(supply) || "0");
  const graduationTarget = BigInt(digits(target) || "0") * BigInt(1_000_000);
  if (tokens === BigInt(0) || graduationTarget === BigInt(0)) return null;
  const saleSupply = (tokens * BigInt(10) ** BigInt(18) * BigInt(V2_SPLIT.saleBps)) / BigInt(10_000);
  const floorPrice = (graduationTarget * PRICE_DENOMINATOR + saleSupply - BigInt(1)) / saleSupply;
  const needs = graduationNeeds({ saleSupply, floorPrice, graduationTarget });
  const cap = Number(walletCap);
  const capBps = Number.isFinite(cap) ? BigInt(Math.round(cap * 100)) : BigInt(0);
  const perWallet = capBps > BigInt(0) ? maxDepositV3({ maxAllocationPerWallet: (saleSupply * capBps) / BigInt(10_000), floorPrice }) : BigInt(0);
  const buyers = perWallet > BigInt(0) ? Number((needs + perWallet - BigInt(1)) / perWallet) : null;
  return { graduationTarget, needs, perWallet, buyers };
}


/** Under the first buy: whether it covers the launch's goal by itself, or what others still need to add. */
function firstBuyHint(firstBuy: bigint | null, needs: bigint | null, forSure: boolean) {
  if (firstBuy === null || firstBuy === BigInt(0) || needs === null)
    return forSure
      ? "Optional. Your launch goes live even if nobody buys: Crux tops up the opening. You can buy some yourself at the opening price, the same as everyone."
      : "Optional. Your launch needs no money from you: anyone's buys in the opening take it live. You can buy some yourself at the opening price, the same as everyone.";
  if (firstBuy >= needs || forSure) return "Bought at the opening price, the same as everyone. Your launch goes live when the opening ends.";
  return `Bought at the opening price, the same as everyone. Others need to add ${cents(needs - firstBuy)} more during the opening, or everyone is refunded.`;
}

/** How many wallets a cap needs before the sale can fill (and so graduate). */
function capHint(walletCap: string, target: string, supply: string) {
  const cap = Number(walletCap);
  if (!Number.isFinite(cap) || cap < 0.1 || cap > 100) return "Share of the sale one wallet can receive; the excess is refunded";
  const n = buyersNeeded(cap);
  if (LAUNCH_FACTORY && LAUNCH_FACTORY.version >= 3) {
    // V3 enforces the cap as a deposit limit: the cap's worth of tokens at the floor price, rounded up. The sale needs
    // the exact total (graduationNeeds), so the count of buyers is worked out in base units, not percent.
    const r = exactRaise(supply, target, walletCap);
    if (!r || r.buyers === null) return "Share of the sale one wallet can receive; the excess is refunded";
    const each = `Each wallet can deposit up to ${cents(r.perWallet)}`;
    return r.buyers === 1 ? `${each}; one wallet can fill the whole sale` : `${each}; needs at least ${r.buyers} buyers to fill the sale and graduate`;
  }
  return n === 1
    ? "One wallet can fill the whole sale; anything over the cap is refunded"
    : `Needs at least ${n} buyers to fill the sale and graduate; each wallet's excess is refunded`;
}

/** Off-chain metadata carried as a data URI so launch needs no IPFS pinning service. */
function metadataURI(f: Form) {
  const json = JSON.stringify({
    name: f.name.trim(),
    symbol: f.symbol,
    description: f.description.trim(),
    ...(f.logo.trim() ? { image: f.logo.trim() } : {}),
    links: { x: f.x.trim(), website: f.website.trim(), telegram: f.telegram.trim(), github: f.github.trim() },
  });
  return `data:application/json;base64,${btoa(unescape(encodeURIComponent(json)))}`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The wall clock (ms). Only ever read inside event handlers (launch, simulate), never while rendering. */
const wallClockMs = () => Date.now();

/**
 * "Start now": how far ahead the opening is set so the launch transaction lands before it (the contract needs 60 s).
 * A launch from the account is submitted by the relay in seconds, but 5 s over the minimum wasn't enough: a laptop clock a
 * few seconds behind the chain, or a first launch that deploys the account, got "The factory rejects these launch
 * settings". 20 s over covers both. A wallet's waits on its confirmation.
 */
const START_NOW_LEAD = { account: 80, wallet: V2_MIN_LEAD_SECONDS } as const;
/** The creator's first buy pays at most this many times the floor (the same automatic ceiling as any buy at open). */
const FIRST_BUY_CAP_MULTIPLE = BigInt(10);
/** A buy at open waits this long past the opening for the launch to trade, then expires unspent. */
const FIRST_BUY_GRACE_SECONDS = 2 * 3_600;
/** The relay may not know a launch seconds old yet (it rereads launches every 15 s): retry the first buy until it does. */
const FIRST_BUY_TRIES = 6;
const FIRST_BUY_RETRY_MS = 4_000;

function Field({
  label,
  hint,
  error,
  children,
  id,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  id: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[12px] text-chrome/85">
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p id={`${id}-msg`} className="mt-1.5 text-[11.5px] text-down">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-msg`} className="mt-1.5 text-[11.5px] text-dim">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border border-line bg-void/60 px-3 py-2.5 text-[14px] text-chrome outline-none transition-colors placeholder:text-dim focus:border-signal/60 aria-[invalid=true]:border-down/60";

export function CreateTokenModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const uid = useId();
  const router = useRouter();
  const config = useConfig();
  const { address, chainId, isConnected } = useConnection();
  const { mutateAsync: switchChain } = useSwitchChain();
  const { openConnect } = useConnectModal();

  const [form, setForm] = useState<Form>(INITIAL);
  const [protectionAdvanced, setProtectionAdvanced] = useState(false);
  const [detailsShown, setDetailsOpen] = useState(false);
  // Everything past name, ticker and the first buy is optional and folds away under "More options".
  const [moreShown, setMoreOpen] = useState(false);
  const trade = useTradeSettings();
  // One choice instead of numbers (target and cap); Custom shows the fields.
  const [size, setSize] = useState<LaunchSize>(LAUNCH_FACTORY ? DEFAULT_SIZE.key : "custom");
  const custom = !LAUNCH_FACTORY || size === "custom";
  // Logged in with a Crux account and launching on V7: the launch is signed by the login key and submitted by the relay,
  // with the account as creator (no gas, nothing needed on Base). The wallet stays one tap away.
  const crux = useCruxAccount();
  const [launchAs, setLaunchAs] = useState<"account" | "wallet">("account");
  // Gasless launches from a 5afe Crux account go through V8 (5afe token too); from an older account, through V7.
  const accountOnV8 = crux.v3 !== null && LAUNCH_FACTORY?.version === 8;
  const canLaunchFromAccount = (accountOnV8 || FACTORY_V7 !== null) && crux.loggedIn && crux.launchAccount !== null;
  const accountLaunch = canLaunchFromAccount && launchAs === "account";
  // V6 launches take the factory's batch-only window when created (owner-tunable); V5's is always 24 hours.
  const protectionWindow = useReadContract({
    chainId: TESTNET.id,
    address: LAUNCH_FACTORY?.address,
    abi: parseAbi(["function protectionWindow() view returns (uint256)"]),
    functionName: "protectionWindow",
    query: { enabled: (LAUNCH_FACTORY?.version ?? 0) >= 6 },
  });
  const factoryWindow =
    LAUNCH_FACTORY?.version === 5 ? 86_400 : (LAUNCH_FACTORY?.version ?? 0) >= 6 && protectionWindow.data !== undefined ? Number(protectionWindow.data) : null;
  // What this launch gets: V6 lets the creator turn it off.
  const batchOnlySeconds = (LAUNCH_FACTORY?.version ?? 0) >= 6 && !form.antiSniper ? 0 : factoryWindow;
  const [touched, setTouched] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "form" });
  const [error, setError] = useState<string | null>(null);

  // The creator's first buy (an account launch on V8): bought at the opening price like everyone's, so a launch whose
  // goal it covers goes live for sure. Capped by what one buyer may put in and by the account's USDC.
  const firstBuyOn = accountLaunch && accountOnV8 && LAUNCH_FACTORY !== null;
  const raise = exactRaise(form.supply, form.target, form.walletCap);
  const perBuyer = raise && raise.perWallet > BigInt(0) ? raise.perWallet : null;
  // Optional and empty by default: a creator's stake is the token and its locks, not money.
  const firstBuy = !firstBuyOn ? null : form.firstBuy === "" ? null : (() => {
    try {
      return parseUnits(form.firstBuy, 6);
    } catch {
      return null;
    }
  })();
  // The per-buyer cap rounds up with the floor price ($1.000001 on a $1 goal): a first buy typed within a cent under it
  // is the cap, so "$1" on a $1 launch takes it live instead of cancelling a millionth short.
  const firstBuyToSend =
    firstBuy !== null && perBuyer !== null && firstBuy > BigInt(0) && firstBuy < perBuyer && perBuyer - firstBuy < BigInt(10_000) && (crux.usdc === null || perBuyer <= crux.usdc)
      ? perBuyer
      : firstBuy;
  const errors = validate(form);
  if (firstBuyOn && form.firstBuy !== "" && firstBuy === null) errors.firstBuy = "Enter an amount in USDC, or 0 to skip.";
  else if (firstBuyOn && firstBuy !== null && firstBuy > BigInt(0)) {
    if (crux.usdc !== null && firstBuy > crux.usdc) errors.firstBuy = `Your account has $${fmtUsdc(crux.usdc)}. Deposit more on the Account page, or lower this.`;
    else if (perBuyer !== null && firstBuy > perBuyer) errors.firstBuy = `One buyer can put in at most ${cents(perBuyer)} in this launch.`;
  }
  const showErr = (k: keyof Form) => (touched ? errors[k] : undefined);
  const detailsOpen = detailsShown || Boolean(showErr("website") || showErr("logo"));
  const moreOpen = moreShown || detailsOpen || Boolean(showErr("startsIn") || showErr("walletCap") || showErr("target") || showErr("supply") || showErr("instantAck"));
  // Anti-vamp: the ticker, artwork and X link may not copy an existing Crux token (checked as the creator types).
  const guard = useLaunchGuard(form.symbol, form.logo.trim(), form.x.trim(), form.name.trim());
  // A block found at submit holds only for the inputs it was found for.
  const guardKey = `${form.symbol}|${form.name.trim()}|${form.logo.trim()}|${form.x.trim()}`;
  const [blocked, setBlocked] = useState<{ key: string; line: string; conflicts: Conflict[] } | null>(null);
  const vamp =
    (blocked?.key === guardKey ? blocked : null) ?? (guard.result && !guard.result.ok ? { line: guard.result.line, conflicts: guard.result.conflicts } : null);
  const busy = phase.kind === "simulating" || phase.kind === "deploying";
  const live = FACTORY !== null || LAUNCH_FACTORY !== null;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const reset = () => {
    setForm(INITIAL);
    setTouched(false);
    setPhase({ kind: "form" });
    setError(null);
  };

  // After a launch: straight to its page, the modal staying up ("Opening your token…") until that page is showing, so
  // the page underneath never flashes in between.
  // The navigation runs as a transition: `arrived` turns true in the same commit that shows the new page.
  const [navigating, startNavigation] = useTransition();
  const [arrived, setArrived] = useState(false);
  const go = (href: string) => {
    setPhase({ kind: "deploying", label: "Opening your token…" });
    startNavigation(() => {
      setArrived(true);
      router.push(href);
    });
  };
  useEffect(() => {
    if (!arrived || navigating) return;
    // Closed now; the form clears just after, out of this render.
    onClose();
    const t = setTimeout(() => {
      setArrived(false);
      setForm(INITIAL);
      setTouched(false);
      setPhase({ kind: "form" });
      setError(null);
    }, 0);
    return () => clearTimeout(t);
  }, [arrived, navigating, onClose]);

  // Closing (or a failed attempt) keeps every value the creator typed; only a successful launch clears the form.
  const close = () => {
    if (busy) return;
    setTouched(false);
    setPhase({ kind: "form" });
    setError(null);
    onClose();
  };

  const simulate = async () => {
    for (let i = 0; i < SIM_STEPS.length; i++) {
      setPhase({ kind: "simulating", step: i });
      await sleep(1400);
    }
    // A deterministic preview address; clearly labelled as not on-chain.
    const preview = getAddress(`0x${keccak256(toHex(`crux:${form.name}:${form.symbol}:${wallClockMs()}`)).slice(-40)}`);
    setPhase({ kind: "done", token: preview, simulated: true, start: Math.floor(wallClockMs() / 1000) });
  };

  /** The launch parameters from the form (V2 and later). */
  const launchParams = () => {
    const totalSupply = parseUnits(digits(form.supply), 18);
    const sale = (totalSupply * BigInt(V2_SPLIT.saleBps)) / BigInt(10_000);
    const capBps = BigInt(Math.round(Number(form.walletCap) * 100));
    return {
      name: form.name.trim(),
      symbol: form.symbol,
      metadataURI: metadataURI(form),
      totalSupply,
      graduationTarget: parseUnits(digits(form.target), 6),
      startTime: BigInt(Math.floor(wallClockMs() / 1000) + (form.startNow ? START_NOW_LEAD[accountLaunch ? "account" : "wallet"] : Math.round(Number(form.startsIn) * 60))),
      batchWindow: Number(form.window),
      maxAllocationPerWallet: (sale * capBps) / BigInt(10_000),
    };
  };

  /** CruxFactoryV7, from the Crux account: signed silently by the login key, submitted (and paid for) by the relay. */
  const deployFromAccount = async (factory: Address) => {
    if (!crux.sign || !crux.launchAccount) throw new Error("Your login key is still being set up. Try again in a moment.");
    setPhase({ kind: "deploying", label: "Signing the launch with your login…" });
    const params = launchParams();
    setPhase({ kind: "deploying", label: "Launching on Base: no gas needed…" });
    const auctionId = await launchFromAccount(crux.sign, crux.launchAccount, factory, params, { instantUnlock: form.instantUnlock, antiSniper: form.antiSniper });
    go(`/launch/v7/${auctionId.toString()}`);
  };

  /** The 5afe token salt for `creator` on CruxFactoryV8 (the wallet, or the Crux account of a gasless launch), checked. */
  const mineFor = async (factory: Address, params: ReturnType<typeof launchParams>, creator: Address) => {
    setPhase({ kind: "deploying", label: "Preparing your …5afe token address…" });
    const unsalted = { ...params, salt: `0x${"0".repeat(64)}` as Hex };
    const [deployer, initHash] = await Promise.all([
      readContract(config, { address: factory, abi: factoryV8Abi, functionName: "tokenDeployer", chainId: TESTNET.id }),
      readContract(config, { address: factory, abi: factoryV8Abi, functionName: "tokenInitCodeHash", args: [unsalted, creator], chainId: TESTNET.id }),
    ]);
    // Let the label paint before the (about a second of) hashing.
    await sleep(30);
    const { salt, token } = mineTokenSalt(deployer, initHash);
    const salted = { ...params, salt };
    const predicted = await readContract(config, { address: factory, abi: factoryV8Abi, functionName: "predictToken", args: [salted, creator], chainId: TESTNET.id });
    if (getAddress(predicted) !== getAddress(token) || !endsIn5afe(predicted)) throw new Error("The token address didn't check out. Try again.");
    return { salted, token: getAddress(predicted), short5afe: `${predicted.slice(0, 6)}…${predicted.slice(-4)}` };
  };

  /** CruxFactoryV8, from the 5afe Crux account: a 5afe token, signed silently, submitted (and paid for) by the relay. */
  const deployFromAccountV8 = async (factory: Address) => {
    if (!crux.sign || !crux.launchAccount) throw new Error("Your login key is still being set up. Try again in a moment.");
    const { salted, token } = await mineFor(factory, launchParams(), crux.launchAccount);
    setPhase({ kind: "deploying", label: `Launching $${form.symbol} on Base: no gas needed…` });
    const auctionId = await launchFromAccountV8(crux.sign, crux.launchAccount, factory, salted, { instantUnlock: form.instantUnlock, antiSniper: form.antiSniper });
    // The relay ran the copycat check before submitting it (it refuses a copy): the countdown can say it passed.
    markLaunchChecked(token);
    if (firstBuy !== null && firstBuy > BigInt(0)) {
      setPhase({ kind: "deploying", label: `$${form.symbol} is launched. Placing your first buy…` });
      if (!(await placeFirstBuy(token, salted, firstBuyToSend ?? firstBuy))) markFirstBuyFailed(token, firstBuyToSend ?? firstBuy);
    }
    go(`/launch/v8/${auctionId.toString()}`);
  };

  /**
   * The creator's buy at open, from the account: the same order as any buy at open (the Crux solver bids it in the
   * opening and fills it at the opening price), placed right after the launch lands. False if it couldn't be placed.
   */
  const placeFirstBuy = async (token: Address, params: ReturnType<typeof launchParams>, quote: bigint) => {
    if (!crux.sign || !crux.owner || !crux.account) return false;
    const sale = (params.totalSupply * BigInt(V2_SPLIT.saleBps)) / BigInt(10_000);
    const floor = (params.graduationTarget * PRICE_DENOMINATOR + sale - BigInt(1)) / sale;
    const capUsd = Number(formatUnits(floor * FIRST_BUY_CAP_MULTIPLE, PRICE_DECIMALS));
    const opensAt = Number(params.startTime) + params.batchWindow;
    for (let i = 0; i < FIRST_BUY_TRIES; i++) {
      try {
        await placeStanding(crux.sign, crux.owner, crux.account, {
          kind: "dip",
          tokenIn: TESTNET_USDC,
          amountIn: quote,
          tokenOut: launchCaip19(token),
          minAmountOut: standingFloor("buy", quote, capUsd, 18, slippageFor(trade, "buy")),
          triggerUsd: capUsd,
          lifetime: Math.max(0, opensAt - Math.floor(wallClockMs() / 1000)) + FIRST_BUY_GRACE_SECONDS,
        });
        return true;
      } catch {
        if (i < FIRST_BUY_TRIES - 1) await sleep(FIRST_BUY_RETRY_MS);
      }
    }
    return false;
  };

  /** CruxFactoryV2 and later: scheduled start, per-wallet cap, locked liquidity. */
  const deployV2 = async (factory: Address, version: 2 | 3 | 4 | 5 | 6 | 7 | 8) => {
    if (accountLaunch && accountOnV8 && version >= 8) return deployFromAccountV8(factory);
    if (accountLaunch && FACTORY_V7) return deployFromAccount(FACTORY_V7);
    if (!isConnected || !address) {
      openConnect();
      return;
    }
    if (chainId !== TESTNET.id) {
      setPhase({ kind: "deploying", label: `Switching to ${NETWORK_NAME}…` });
      await switchChain({ chainId: TESTNET.id });
    }
    setPhase({ kind: "deploying", label: "Checking the launch settings…" });
    const params = launchParams();
    const onPrompt = () => setPhase({ kind: "deploying", label: "Confirm the launch in your wallet…" });
    // V8 deploys the token at a 5afe address: mine the salt for this wallet against the factory's init-code hash.
    if (version >= 8) {
      const { salted, short5afe } = await mineFor(factory, params, address);
      const v8hash = await simulateThenWrite(
        config,
        address,
        { address: factory, abi: factoryV8Abi, functionName: "createAuctionWithOptions", chainId: TESTNET.id, args: [salted, form.instantUnlock, form.antiSniper] },
        () => setPhase({ kind: "deploying", label: `Confirm the launch in your wallet · token ${short5afe}` }),
      );
      setPhase({ kind: "deploying", label: `Deploying $${form.symbol} at ${short5afe}…`, hash: v8hash });
      const receipt = await waitForTransactionReceipt(config, { hash: v8hash, chainId: TESTNET.id });
      const [created] = parseEventLogs({ abi: cruxBatchFactoryAbi, eventName: "AuctionCreated", logs: receipt.logs });
      if (!created) throw new Error("Deployed, but no AuctionCreated event was found in the receipt.");
      go(`/launch/v8/${created.args.auctionId.toString()}`);
      return;
    }
    // V6/V7 record both creator choices; V4/V5 the vesting choice; V2/V3 always vest over 30 days.
    const hash =
      version >= 6
        ? await simulateThenWrite(
            config,
            address,
            { address: factory, abi: factoryV6Abi, functionName: "createAuctionWithOptions", chainId: TESTNET.id, args: [params, form.instantUnlock, form.antiSniper] },
            onPrompt,
          )
        : version >= 4
        ? await simulateThenWrite(
            config,
            address,
            { address: factory, abi: factoryV4Abi, functionName: "createAuctionWithVesting", chainId: TESTNET.id, args: [params, form.instantUnlock] },
            onPrompt,
          )
        : await simulateThenWrite(
            config,
            address,
            { address: factory, abi: cruxBatchFactoryAbi, functionName: "createAuction", chainId: TESTNET.id, args: [params] },
            onPrompt,
          );
    setPhase({ kind: "deploying", label: "Deploying token and auction…", hash });
    const receipt = await waitForTransactionReceipt(config, { hash, chainId: TESTNET.id });
    const [created] = parseEventLogs({ abi: cruxBatchFactoryAbi, eventName: "AuctionCreated", logs: receipt.logs });
    if (!created) throw new Error("Deployed, but no AuctionCreated event was found in the receipt.");
    go(`/launch/v${version}/${created.args.auctionId.toString()}`);
  };

  const deploy = async () => {
    if (LAUNCH_FACTORY) return deployV2(LAUNCH_FACTORY.address, LAUNCH_FACTORY.version);
    if (!FACTORY) return;
    if (!isConnected || !address) {
      openConnect();
      return;
    }
    if (chainId !== TESTNET.id) {
      setPhase({ kind: "deploying", label: `Switching to ${NETWORK_NAME}…` });
      await switchChain({ chainId: TESTNET.id });
    }
    setPhase({ kind: "deploying", label: "Checking the launch settings…" });
    const hash = await simulateThenWrite(config, address, {
      address: FACTORY,
      abi: cruxFactoryAbi,
      functionName: "createAuction",
      chainId: TESTNET.id,
      args: [
        {
          name: form.name.trim(),
          symbol: form.symbol,
          metadataURI: metadataURI(form),
          totalSupply: parseUnits(digits(form.supply), 18),
          graduationTarget: parseUnits(digits(form.target), 6),
          batchAuction: form.batchAuction,
          batchWindow: form.batchAuction ? BATCH_WINDOW_SECONDS : 0,
        },
      ],
    }, () => setPhase({ kind: "deploying", label: "Confirm the launch in your wallet…" }));
    setPhase({ kind: "deploying", label: "Deploying token and auction…", hash });
    const receipt = await waitForTransactionReceipt(config, { hash, chainId: TESTNET.id });
    const [created] = parseEventLogs({ abi: cruxFactoryAbi, eventName: "AuctionCreated", logs: receipt.logs });
    if (!created) throw new Error("Deployed, but no AuctionCreated event was found in the receipt.");
    // The batch window started with this block, so go straight to the auction:
    // the creator keeps as much of it as possible to deposit.
    go(`/launch/${created.args.auctionId.toString()}`);
  };

  const submit = async () => {
    setTouched(true);
    setError(null);
    if (Object.keys(errors).length) return;
    // A fresh check right before launching: the debounced one may be a moment old.
    const check = await checkLaunchNow({ symbol: form.symbol, name: form.name.trim(), image: form.logo.trim(), x: form.x.trim() });
    if (check && !check.ok) {
      setBlocked({ key: guardKey, line: check.line, conflicts: check.conflicts });
      return;
    }
    setBlocked(null);
    try {
      await (live ? deploy() : simulate());
    } catch (err) {
      // Readable reasons for the factory's reverts (caught by the pre-flight check) and wallet rejections.
      setError(launchError(err));
      setPhase({ kind: "form" });
    }
  };

  /** Opens the launch view: the on-chain auction, or the simulated preview of this form. */
  const viewInTerminal = () => {
    if (phase.kind !== "done") return;
    const href =
      phase.auctionId !== undefined
        ? `/launch/${phase.auctionId.toString()}`
        : previewHref({
            name: form.name.trim(),
            symbol: form.symbol,
            supply: digits(form.supply),
            target: digits(form.target),
            window: form.batchAuction ? BATCH_WINDOW_SECONDS : OPEN_SALE_HOURS * 3600,
            start: phase.start,
          });
    close();
    router.push(href);
  };

  const id = (k: string) => `${uid}-${k}`;

  return (
    <Modal
      open={open}
      onClose={close}
      locked={busy}
      size="lg"
      title={phase.kind === "done" ? `$${form.symbol} is ${phase.simulated ? "staged" : "live"}` : "Launch a token"}
      subtitle={
        phase.kind === "done"
          ? phase.simulated
            ? "Simulated preview: the launch contracts are awaiting deployment."
            : `Deployed on ${NETWORK_NAME} with its batch auction initialised.`
          : live
            ? accountLaunch
              ? `On ${IS_TESTNET ? `${NETWORK_NAME} (testnet)` : NETWORK_NAME}. Free to launch: no gas, no wallet pop-ups.`
              : `Home chain: ${IS_TESTNET ? `${NETWORK_NAME} (testnet)` : NETWORK_NAME}. The token, its auction and its pool all live there.`
            : "Preview mode: the launch contracts are awaiting deployment."
      }
    >
      {phase.kind === "done" ? (
        <div className="space-y-4">
          <div className={`rounded-xl border p-4 ${phase.simulated ? "border-line-2 bg-void/60" : "border-signal/40 bg-signal/[0.06]"}`}>
            <p className="text-[11px] text-muted">{phase.simulated ? "Preview token address (simulated, not on-chain)" : "Token address"}</p>
            <p className="mt-1.5 break-all font-mono text-[13px] text-chrome">{phase.token}</p>
            {!phase.simulated && phase.hash && (
              <a
                href={`${TESTNET_EXPLORER}/tx/${phase.hash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-[12px] text-chrome/80 underline decoration-line-2 hover:text-chrome"
              >
                View deployment on {NETWORK_NAME} ↗
              </a>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-3 text-[12px]">
            <div className="rounded-lg border border-line p-3">
              <dt className="text-muted">Supply</dt>
              <dd className="mt-1 font-mono text-chrome">{withCommas(form.supply)}</dd>
            </div>
            <div className="rounded-lg border border-line p-3">
              <dt className="text-muted">Graduates at</dt>
              <dd className="mt-1 font-mono text-chrome">${withCommas(form.target)} USDC</dd>
            </div>
            <div className="col-span-2 rounded-lg border border-line p-3">
              <dt className="text-muted">Launch mechanism</dt>
              <dd className="mt-1 text-chrome">
                {LAUNCH_FACTORY
                  ? `${windowLabel(Number(form.window))} uniform-price batch auction`
                  : form.batchAuction
                    ? `${BATCH_WINDOW_SECONDS}s uniform-price batch auction`
                    : `${OPEN_SALE_HOURS}-hour pro-rata sale`}
              </dd>
            </div>
          </dl>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={viewInTerminal} className={buttonClass("primary", "md", "flex-1 rounded-xl font-semibold")}>
              View in Crux Terminal <ArrowUpRight />
            </button>
            <button type="button" onClick={reset} className={buttonClass("outline", "md", "rounded-xl")}>
              Launch another
            </button>
          </div>
        </div>
      ) : busy ? (
        <div className="py-2">
          {phase.kind === "simulating" ? (
            <ol className="space-y-3">
              {SIM_STEPS.map((s, i) => {
                const state = i < phase.step ? "done" : i === phase.step ? "active" : "todo";
                return (
                  <li key={s} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center">
                      {state === "done" ? (
                        <svg viewBox="0 0 16 16" className="h-4 w-4 text-signal" aria-hidden="true">
                          <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : state === "active" ? (
                        <KineticLoader className="text-signal" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-line-2" />
                      )}
                    </span>
                    <span className={`text-[13px] ${state === "todo" ? "text-dim" : "text-chrome"}`}>{s}</span>
                  </li>
                );
              })}
              <li className="pt-1 text-center text-[11.5px] text-dim">Simulated: nothing is deployed until the factory is live.</li>
            </ol>
          ) : (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <KineticLoader className="h-5 text-signal" />
              <p className="text-[14px] text-chrome">{phase.label}</p>
              {phase.hash && (
                <a
                  href={`${TESTNET_EXPLORER}/tx/${phase.hash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all font-mono text-[11px] text-muted underline decoration-line-2"
                >
                  {phase.hash} ↗
                </a>
              )}
            </div>
          )}
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Field id={id("name")} label="Token name" error={showErr("name")}>
              <input
                id={id("name")}
                className={inputCls}
                placeholder="Crux Genesis"
                maxLength={32}
                value={form.name}
                aria-invalid={Boolean(showErr("name"))}
                aria-describedby={`${id("name")}-msg`}
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>
            <Field id={id("symbol")} label="Ticker" error={showErr("symbol")}>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[14px] text-dim">$</span>
                <input
                  id={id("symbol")}
                  className={`${inputCls} pl-6 font-mono uppercase`}
                  placeholder="CRUX"
                  maxLength={10}
                  value={form.symbol}
                  aria-invalid={Boolean(showErr("symbol"))}
                  aria-describedby={`${id("symbol")}-msg`}
                  onChange={(e) => set("symbol", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                />
              </div>
            </Field>
          </div>

          {firstBuyOn && (
            <Field
              id={id("firstBuy")}
              label="Your first buy (optional)"
              error={showErr("firstBuy")}
              hint={firstBuyHint(firstBuyToSend, raise?.needs ?? null, raise !== null && goesLiveForSure(raise.needs, raise.perWallet))}
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[14px] text-dim">$</span>
                <input
                  id={id("firstBuy")}
                  className={`${inputCls} pl-6 pr-28 font-mono`}
                  inputMode="decimal"
                  placeholder="0"
                  value={form.firstBuy}
                  aria-invalid={Boolean(showErr("firstBuy"))}
                  aria-describedby={`${id("firstBuy")}-msg`}
                  onChange={(e) => set("firstBuy", e.target.value.replace(/[^0-9.]/g, ""))}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-dim">
                  {crux.usdc !== null ? `you have $${fmtUsdc(crux.usdc)}` : "USDC"}
                </span>
              </div>
            </Field>
          )}

          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
            className="-mt-1 self-start text-left text-[12px] text-muted transition-colors hover:text-chrome"
          >
            {moreOpen ? "− Fewer options" : "+ More options: description, image, size, start time"}
          </button>
          {moreOpen && (
          <div className="space-y-4">
          {/* What a launch needs is a name, a ticker and a size; the rest is optional and folds away. */}
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((v) => !v)}
            className="-mt-1 self-start text-left text-[12px] text-muted transition-colors hover:text-chrome"
          >
            {detailsOpen ? "− Hide details" : "+ Add description, image and links (optional)"}
          </button>
          {detailsOpen && (
            <>
            <Field id={id("desc")} label="Description" hint={`${form.description.length}/280`}>
              <textarea
                id={id("desc")}
                rows={3}
                maxLength={280}
                className={`${inputCls} resize-none`}
                placeholder="What is this token for?"
                value={form.description}
                aria-describedby={`${id("desc")}-msg`}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>

            <Field id={id("logo")} label="Display image" error={showErr("logo")}>
              <DisplayImageField id={id("logo")} value={form.logo} onChange={(v) => set("logo", v)} invalid={Boolean(showErr("logo"))} inputCls={inputCls} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={id("x")} label="X">
                <input id={id("x")} className={inputCls} placeholder="@handle" value={form.x} onChange={(e) => set("x", e.target.value)} />
              </Field>
              <Field id={id("web")} label="Website" error={showErr("website")}>
                <input
                  id={id("web")}
                  className={inputCls}
                  placeholder="https://"
                  inputMode="url"
                  value={form.website}
                  aria-invalid={Boolean(showErr("website"))}
                  aria-describedby={`${id("web")}-msg`}
                  onChange={(e) => set("website", e.target.value)}
                />
              </Field>
              <Field id={id("tg")} label="Telegram">
                <input id={id("tg")} className={inputCls} placeholder="@group or https://t.me/…" value={form.telegram} onChange={(e) => set("telegram", e.target.value)} />
              </Field>
              <Field id={id("gh")} label="GitHub">
                <input id={id("gh")} className={inputCls} placeholder="org or https://github.com/…" value={form.github} onChange={(e) => set("github", e.target.value)} />
              </Field>
            </div>
            </>
          )}

          {LAUNCH_FACTORY && (
            <fieldset className="rounded-xl border border-line p-4">
              <legend className="px-1 text-[13px] text-chrome">Who&apos;s buying?</legend>
              <p className="text-[11.5px] leading-snug text-dim">
                {IS_TESTNET ? "On testnet every launch is Small" : "Every launch here is Small"}: a 30-second opening, and it always goes live (Crux tops up the opening). Bigger
                launches arrive with V9, where no launch needs a goal at all.
              </p>
              <div role="radiogroup" aria-label="Launch size" className="mt-3 grid gap-2 sm:grid-cols-4">
                {[...LAUNCH_SIZES, { key: "custom" as const, title: "Custom", who: "Set the numbers yourself", target: "", walletCap: "", window: "" }].map((s) => {
                  const active = size === s.key;
                  const r = s.key === "custom" ? null : exactRaise(DEFAULT_SUPPLY, s.target, s.walletCap);
                  return (
                    <button
                      key={s.key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      // Testnet: only Small, the size Crux's backstop always takes live; the rest arrive with V9's
                      // curve, where no launch needs a goal at all.
                      disabled={s.key !== "small"}
                      title={s.key !== "small" ? "Coming with V9: launches with no goal, that always go live" : undefined}
                      onClick={() => {
                        if (s.key !== "small") return;
                        setSize(s.key);
                        {
                          set("supply", DEFAULT_SUPPLY);
                          set("target", s.target);
                          set("walletCap", s.walletCap);
                          set("window", s.window);
                          // The fair first minute stays off (the default); it's a Custom choice.
                          set("antiSniper", false);
                          set("firstBuy", "");
                          // The launch sizes always vest; an instant unlock is a Custom choice.
                          set("instantUnlock", false);
                          set("instantAck", false);
                        }
                      }}
                      className={`rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${active ? "border-signal/70 bg-panel-2" : "border-line hover:border-line-2"}`}
                    >
                      <span className={`flex items-center justify-between gap-1 text-[13px] ${active ? "text-chrome" : "text-muted"}`}>
                        {s.title}
                        {s.key !== "small" && (
                          <span className="rounded-[3px] border border-line-2 px-1 py-px font-mono text-[9px] uppercase tracking-[0.1em] text-dim">V9</span>
                        )}
                      </span>
                      <span className="mt-1 block text-[11.5px] leading-snug text-dim">{s.who}</span>
                      {r && (
                        <span className="mt-2 block font-mono text-[11px] leading-snug text-chrome/80">
                          <span className="block">goal {cents(r.graduationTarget)}</span>
                          <span className="block">
                            {r.buyers}+ buyer{r.buyers === 1 ? "" : "s"}
                          </span>
                          <span className="block text-dim">up to {cents(r.perWallet)} each</span>
                        </span>
                      )}
                      {s.window && <span className="mt-1.5 block text-[11px] text-dim">{openFor(Number(s.window))}</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {custom && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={id("supply")} label="Initial supply" error={showErr("supply")} hint="Tokens, 18 decimals">
              <input
                id={id("supply")}
                className={`${inputCls} font-mono`}
                inputMode="numeric"
                value={form.supply}
                aria-invalid={Boolean(showErr("supply"))}
                aria-describedby={`${id("supply")}-msg`}
                onChange={(e) => set("supply", withCommas(e.target.value))}
              />
            </Field>
            <Field
              id={id("target")}
              label="Graduation target"
              error={showErr("target")}
              hint={FACTORY ? `${USDC_WORD_CAP} the opening must raise for the token to launch; under it, everyone is refunded` : "USDC the opening must raise for the token to launch; under it, everyone is refunded"}
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[14px] text-dim">$</span>
                <input
                  id={id("target")}
                  className={`${inputCls} pl-6 pr-14 font-mono`}
                  inputMode="numeric"
                  value={form.target}
                  aria-invalid={Boolean(showErr("target"))}
                  aria-describedby={`${id("target")}-msg`}
                  onChange={(e) => set("target", withCommas(e.target.value))}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-dim">USDC</span>
              </div>
            </Field>
          </div>
          )}

          {LAUNCH_FACTORY && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id={id("startsIn")}
                label="Start"
                error={showErr("startsIn")}
                hint={form.startNow ? "Opens about a minute after you launch" : "Minutes from now until it opens, so buyers can gather"}
              >
                <div role="radiogroup" aria-label="Start" className="mb-2 flex gap-1.5 text-[11.5px]">
                  {[
                    { now: true, label: "Right away" },
                    { now: false, label: "Later" },
                  ].map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      role="radio"
                      aria-checked={form.startNow === o.now}
                      onClick={() => set("startNow", o.now)}
                      className={`h-7 flex-1 rounded-[4px] border transition-colors ${form.startNow === o.now ? "border-signal text-signal" : "border-line-2 text-muted hover:text-chrome"}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                {!form.startNow && (
                <div className="relative">
                  <input
                    id={id("startsIn")}
                    className={`${inputCls} pr-20 font-mono`}
                    inputMode="numeric"
                    value={form.startsIn}
                    aria-invalid={Boolean(showErr("startsIn"))}
                    aria-describedby={`${id("startsIn")}-msg`}
                    onChange={(e) => set("startsIn", e.target.value.replace(/[^0-9]/g, ""))}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-dim">minutes</span>
                </div>
                )}
              </Field>
              {custom && (
              <Field
                id={id("walletCap")}
                label="Max allocation per wallet"
                error={showErr("walletCap")}
                hint={capHint(form.walletCap, form.target, form.supply)}
              >
                <div className="relative">
                  <input
                    id={id("walletCap")}
                    className={`${inputCls} pr-10 font-mono`}
                    inputMode="decimal"
                    value={form.walletCap}
                    aria-invalid={Boolean(showErr("walletCap"))}
                    aria-describedby={`${id("walletCap")}-msg`}
                    onChange={(e) => set("walletCap", e.target.value.replace(/[^0-9.]/g, ""))}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-dim">%</span>
                </div>
              </Field>
              )}
            </div>
          )}

          {/* Custom only: how long the opening stays open (the launch sizes set it otherwise). */}
          {LAUNCH_FACTORY && custom && (
            <fieldset className="rounded-xl border border-line p-4">
              <legend className="px-1 text-[13px] text-chrome">Fair-launch protection</legend>
              <div role="radiogroup" aria-label="Fair-launch protection" className="mt-1 grid gap-2 sm:grid-cols-2">
                {FAIR_LAUNCH_CHOICES.map((c) => {
                  const active = form.window === String(c.seconds) && (LAUNCH_FACTORY!.version < 6 || form.antiSniper);
                  return (
                    <button
                      key={c.seconds}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        set("window", String(c.seconds));
                        set("antiSniper", true);
                      }}
                      className={`rounded-lg border p-3 text-left transition-colors ${active ? "border-signal/70 bg-panel-2" : "border-line hover:border-line-2"}`}
                    >
                      <span className={`block text-[13px] ${active ? "text-chrome" : "text-muted"}`}>{c.title}</span>
                      <span className="mt-1.5 block text-[11.5px] leading-snug text-dim">{c.note}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-[11.5px] leading-snug text-dim">
                Everyone who buys before the countdown ends pays the same opening price, and the first trading minutes clear the same
                way, so bots get no first-block edge. Enforced by the contract.
              </p>
              <button
                type="button"
                aria-expanded={protectionAdvanced}
                onClick={() => setProtectionAdvanced((v) => !v)}
                className="mt-2 text-[11.5px] text-dim transition-colors hover:text-chrome"
              >
                <span aria-hidden="true">⚙️</span> Advanced {protectionAdvanced ? "▴" : "▾"}
              </button>
            </fieldset>
          )}

          {LAUNCH_FACTORY && custom && protectionAdvanced && (
            <fieldset className="rounded-xl border border-line p-4">
              <legend className="px-1 text-[13px] text-chrome">Opening length</legend>
              <div role="radiogroup" aria-label="Opening length" className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {V2_WINDOWS.map((w) => {
                  const active = form.window === String(w.seconds);
                  return (
                    <button
                      key={w.seconds}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => set("window", String(w.seconds))}
                      className={`h-10 rounded-lg border text-[13px] transition-colors ${
                        active ? "border-signal/70 bg-panel-2 text-chrome" : "border-line text-muted hover:text-chrome"
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-[11.5px] leading-snug text-dim">
                Every buy in the opening clears at one price, whatever its length. Longer openings give buyers time to find the launch.
              </p>
            </fieldset>
          )}

          {/* Creator vesting: the creator's choice, vested by default. An instant unlock releases 49% of the raise and the
              creator's 10% at graduation, the easiest exit there is, so it sits under Custom, says what buyers will see, and
              needs a confirmation; buyers get a red badge and a warning in the buy box. */}
          {LAUNCH_FACTORY && LAUNCH_FACTORY.version >= 4 && (
            <div className={`rounded-xl border p-4 ${form.instantUnlock ? "border-down/40 bg-down/[0.04]" : "border-up/30 bg-up/[0.04]"}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] text-chrome">{form.instantUnlock ? "⚠️ Creator allocation unlocked at graduation" : "🛡️ Creator allocation vested 30 days"}</p>
                  <p className="mt-1.5 text-[11.5px] leading-snug text-dim">
                    {form.instantUnlock
                      ? "Your 10% of the supply and your share of the raise (49%) are released to you at graduation, and you can sell at once. Buyers see a red Instant unlock badge on the launch and a warning in the buy box. Fixed on-chain at launch."
                      : "Your 10% of the supply and your share of the raise unlock linearly over 30 days from graduation. Buyers see it as a trust badge. Fixed on-chain at launch."}
                  </p>
                </div>
                <VestingBadge days={form.instantUnlock ? 0 : 30} />
              </div>
              {custom && (
                <div role="radiogroup" aria-label="Creator vesting" className="mt-3 flex flex-wrap gap-1.5 text-[11.5px]">
                  {[
                    { instant: false, label: "30-day vesting (recommended)" },
                    { instant: true, label: "Instant unlock" },
                  ].map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      role="radio"
                      aria-checked={form.instantUnlock === o.instant}
                      onClick={() => {
                        set("instantUnlock", o.instant);
                        set("instantAck", false);
                      }}
                      className={`h-7 rounded-[4px] border px-2.5 transition-colors ${
                        form.instantUnlock === o.instant ? (o.instant ? "border-down/60 text-down" : "border-up/60 text-up") : "border-line-2 text-muted hover:text-chrome"
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
              {form.instantUnlock && (
                <label className="mt-3 flex items-start gap-2 text-[11.5px] leading-snug text-chrome">
                  <input type="checkbox" checked={form.instantAck} onChange={(e) => set("instantAck", e.target.checked)} className="mt-0.5 accent-[var(--color-down)]" />
                  I understand buyers will see that I can take my share of the raise and sell my tokens at graduation.
                </label>
              )}
              {showErr("instantAck") && <p className="mt-1.5 text-[11.5px] text-down">{showErr("instantAck")}</p>}
            </div>
          )}

          {LAUNCH_FACTORY && LAUNCH_FACTORY.version >= 6 && protectionAdvanced && (
            <fieldset className="rounded-xl border border-line p-4">
              <legend className="px-1 text-[13px] text-chrome">Protected first trading minutes</legend>
              <div role="radiogroup" aria-label="Protected first trading minutes" className="mt-1 grid gap-2 sm:grid-cols-2">
                {[
                  {
                    on: true,
                    title: "On",
                    note: `Recommended. Every trade in the first ${factoryWindow !== null ? `${windowLabel(factoryWindow).replace("-", " ")}s` : "minute"} after graduation clears at one price, so bots can't buy ahead of anyone. Earns a trust badge.`,
                  },
                  { on: false, title: "Off", note: "Trading opens on Uniswap the moment the auction graduates, so bots can buy first. Shown to buyers with a warning badge." },
                ].map((o) => {
                  const active = form.antiSniper === o.on;
                  return (
                    <button
                      key={o.title}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => set("antiSniper", o.on)}
                      className={`rounded-lg border p-3 text-left transition-colors ${active ? "border-signal/70 bg-panel-2" : "border-line hover:border-line-2"}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className={`text-[13px] ${active ? "text-chrome" : "text-muted"}`}>{o.title}</span>
                        <AntiSniperBadge seconds={o.on ? (factoryWindow ?? 60) : 0} />
                      </span>
                      <span className="mt-1.5 block text-[11.5px] leading-snug text-dim">{o.note}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-[11.5px] leading-snug text-dim">Fixed on-chain at launch: it can&apos;t be changed later, and buyers see it before they buy.</p>
            </fieldset>
          )}

          {/* Batch auction toggle with an explanatory tooltip (also exposed as its description) */}
          {!LAUNCH_FACTORY && (
          <div className="flex items-start justify-between gap-4 rounded-xl border border-line p-4">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[13px] text-chrome">
                <span id={id("ba-label")}>{BATCH_WINDOW_SECONDS}-second uniform batch auction</span>
                <span className="group relative">
                  <button
                    type="button"
                    aria-describedby={id("ba-tip")}
                    className="grid h-4 w-4 place-items-center rounded-full border border-line-2 text-[10px] text-muted hover:text-chrome focus-visible:text-chrome"
                  >
                    i
                  </button>
                  <span
                    id={id("ba-tip")}
                    role="tooltip"
                    className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-10 w-60 -translate-x-1/2 rounded-lg border border-line-2 bg-panel-2 px-3 py-2 text-[11.5px] leading-snug text-chrome/85 opacity-0 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.9)] transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                  >
                    Mathematically neutralizes block-0 MEV snipers by clearing all orders at one uniform price.
                  </span>
                </span>
              </p>
              <p className="mt-1 text-[11.5px] text-dim">
                {form.batchAuction
                  ? "Every opening order clears at the same price. Recommended."
                  : `Off: a ${OPEN_SALE_HOURS}-hour pro-rata sale. Everyone still pays one price, but buyers wait a full day to claim.`}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.batchAuction}
              aria-labelledby={id("ba-label")}
              onClick={() => set("batchAuction", !form.batchAuction)}
              className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
                form.batchAuction ? "border-signal/60 bg-signal" : "border-line-2 bg-line"
              }`}
            >
              <span
                className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-[left,background-color] ${
                  form.batchAuction ? "left-[22px] bg-void" : "left-[3px] bg-chrome/70"
                }`}
              />
            </button>
          </div>
          )}

          {LAUNCH_FACTORY && (
            <ul className="space-y-2 rounded-xl border border-line p-4 text-[12.5px] leading-snug text-muted">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-signal" aria-hidden="true" />
                <span>
                  <span className="text-chrome">{V2_FEE.creatorShareBps / 100}% of protocol fees are automatically routed to your wallet upon graduation.</span>{" "}
                  The fee is {V2_FEE.feeBps / 100}% of the raise.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-chrome/40" aria-hidden="true" />
                <span>
                  Liquidity is locked forever: {V2_SPLIT.lpBps / 100}% of supply and half the raise seed a Uniswap pool whose LP is burned
                  {LAUNCH_FACTORY.version >= 5 && batchOnlySeconds !== 0 ? " (after the batch-only window below)" : ""}. Your{" "}
                  {V2_SPLIT.creatorBps / 100}% and your share of the raise{" "}
                  {LAUNCH_FACTORY && LAUNCH_FACTORY.version >= 4 && form.instantUnlock ? "unlock at graduation (instant unlock)." : "vest over 30 days."}
                </span>
              </li>
              {LAUNCH_FACTORY.version >= 5 && batchOnlySeconds !== 0 && (
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-chrome/40" aria-hidden="true" />
                  <span>
                    <span className="text-chrome">
                      Anti-sniper window{batchOnlySeconds !== null ? `: ${windowLabel(batchOnlySeconds).replace("-", " ")}s` : ""}.
                    </span>{" "}
                    After graduation the token trades only in 60-second batches, each cleared on-chain at one price, so nobody can
                    buy ahead of anyone. Then the liquidity moves to Uniswap, where every trading terminal can see it.
                  </span>
                </li>
              )}
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-chrome/40" aria-hidden="true" />
                <span>
                  <span className="text-chrome">One canonical pool.</span> All launch liquidity sits in a single Uniswap V2 pool on the home
                  chain, so the market is never split across chains and trades against one price.
                </span>
              </li>
            </ul>
          )}

          {canLaunchFromAccount ? (
            <div className="flex flex-col gap-1.5">
              {accountLaunch ? (
                <p className="rounded-lg border border-signal/40 bg-signal/5 px-3 py-2 text-[11.5px] leading-relaxed text-muted">
                  <span className="text-chrome">Launching from your Crux account · no gas.</span> Signed with your login and launched on Base by
                  Crux, whatever chain your coins are on. Your Crux account is the creator, so the creator fee and your share land there,
                  withdrawable only to your bound address.
                  {accountOnV8 ? " The token gets a …5afe address, like your account." : LAUNCH_FACTORY?.version === 8 && " Account launches get an ordinary token address; a wallet launch gets a …5afe one."}
                </p>
              ) : (
                <p className="text-[11.5px] leading-relaxed text-dim">
                  Launching from your wallet: you pay a little {NETWORK_NAME} gas{LAUNCH_FACTORY?.version === 8 ? " and the token gets a …5afe address" : ""}.
                </p>
              )}
              <button
                type="button"
                onClick={() => setLaunchAs(accountLaunch ? "wallet" : "account")}
                className="self-start text-[11.5px] text-dim underline decoration-line-2 underline-offset-2 transition-colors hover:text-chrome"
              >
                {accountLaunch ? "Launch from a wallet instead" : "← Launch from my Crux account"}
              </button>
            </div>
          ) : null}
          </div>
          )}

          {!canLaunchFromAccount && FACTORY_V7 !== null && !crux.loggedIn && (
            <p className="rounded-lg border border-line px-3 py-2 text-[11.5px] leading-snug text-muted">
              <span className="text-chrome">Launch from a Crux account:</span> no gas, nothing needed on Base, and your creator earnings land in
              the account.{" "}
              <button type="button" onClick={crux.login} className="text-signal hover:underline">
                Log in
              </button>
            </p>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-down/30 bg-down/10 px-3 py-2 text-[12px] text-down">
              {error}
            </p>
          )}

          {vamp && <VampBanner line={vamp.line} conflicts={vamp.conflicts} onLink={onClose} />}
          <button type="submit" disabled={vamp !== null} className={buttonClass("primary", "md", "w-full rounded-xl font-semibold")}>
            {accountLaunch ? `Launch ${form.symbol ? `$${form.symbol}` : "my token"}` : "Launch from my wallet"} <ArrowUpRight />
          </button>
          {LAUNCH_FACTORY && (
            <>
              <p className="text-center text-[11.5px] leading-snug text-dim">
                {accountLaunch ? "No gas · " : ""}liquidity locked forever · you earn {V2_FEE.feeBps * V2_FEE.creatorShareBps / 1_000_000}% of the raise in fees
                {form.instantUnlock ? "" : ", plus your share, unlocked over 30 days"}
              </p>
              <div>
                <p className="mb-1.5 text-[11.5px] text-muted">What happens next</p>
                <LaunchSteps current={null} />
              </div>
            </>
          )}
          {guard.checking && !vamp && <p className="text-center text-[11.5px] text-dim">Checking the ticker, artwork and X link against existing Crux tokens…</p>}
          {live && !isConnected && !accountLaunch && <p className="text-center text-[11.5px] text-dim">You&apos;ll be asked to connect a wallet first.</p>}
        </form>
      )}
    </Modal>
  );
}

/** The anti-vamp block: what this launch would copy, with a link to each original. */
function VampBanner({ line, conflicts, onLink }: { line: string; conflicts: Conflict[]; onLink: () => void }) {
  const originals = [...new Map(conflicts.map((c) => [c.token, c])).values()];
  return (
    <div role="alert" className="rounded-xl border border-down bg-down/15 px-4 py-3">
      <p className="text-[13px] font-semibold text-chrome">{line}</p>
      <p className="mt-1.5 text-[12px] leading-relaxed text-chrome/85">
        Crux blocks launches that copy an existing token. Already on Crux:{" "}
        {originals.map((c, i) => (
          <span key={c.token}>
            {i > 0 && ", "}
            <a href={c.href} onClick={onLink} className="font-medium text-chrome underline decoration-chrome/50 underline-offset-2 hover:decoration-chrome">
              ${c.symbol}
            </a>
          </span>
        ))}
        . Change the ticker, artwork or X link to continue.
      </p>
    </div>
  );
}
