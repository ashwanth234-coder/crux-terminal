"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { usePrivy } from "@privy-io/react-auth";
import { relay } from "@/hooks/useSolanaTrading";
import { coinbaseStock } from "@/lib/coinbaseStocks";
import { serverHealth } from "@/lib/serverHealth";
import { AI_HISTORY, assistantTurn, cardsToReplies, goesToAi, pageCoin, type AiAnswer, type AiTurn } from "@/lib/askAi";
import { Modal } from "@/components/ui/Modal";
import { buttonClass } from "@/components/ui/Button";
import { CruxMark } from "@/components/site/Logo";
import { FillMark } from "@/components/ui/FillMark";
import { Glyph } from "@/components/ui/Glyph";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { useServerScans, useServerScansOn, type ServerScan } from "@/hooks/useServerScans";
import { useServerCopies, useServerCopiesOn, type ServerCopy } from "@/hooks/useServerCopies";
import { useSavedWallets } from "@/hooks/useSavedWallets";
import { walletLabel } from "@/lib/savedWallets";
import { readTranscript, replyLine, writeTranscript, type TranscriptLine } from "@/lib/askTranscript";
import { useCreatorAlert } from "@/hooks/useCreatorAlert";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { useCashMove } from "@/hooks/useCashMove";
import { useCoinOrders, type PlaceCoinOrder } from "@/hooks/useCoinOrders";
import { useSolanaTrading } from "@/hooks/useSolanaTrading";
import { useWalletTrading, walletChainInfo } from "@/hooks/useBnbTrading";
import { describeStep, waitText, type CommandChain, type CommandStep, type TradeStep } from "@/lib/commandIntent";
import { coinAth } from "@/lib/coinAth";
import { askForCoin, BUY_SIZES, COPY_LIMITS, copyRuleProblem, describeCopy, describeScan, fillTemplate, moneyShort, readMessage, RELAXED_SLIPPAGE_PCT, scanRuleFor, type ChatOption, type CopyRule, type Reply, type ScanRule } from "@/lib/commandChat";
import { bnbCoin } from "@/lib/bnbCoins";
import { TELEGRAM_URL } from "@/lib/site";
import { CASH_SYMBOL, COPY_EVERY_MS, copySlotEnd, evmWalletRead, hasSold, holdingsOf, shortWallet, walletChanges, type CopySlot, type EvmCopyChain, type Holdings } from "@/lib/walletCopy";
import { CHAIN_NAME, findCoins, type FoundCoin, type LaunchLite } from "@/lib/commandCoins";
import { coinHref } from "@/lib/coinHref";
import { ELYSIUM_LOCK_NOTE, evmAskedRefusal, evmCandidates, evmSafetyRefusal, pickScanCoin, type ScanSafety, RELAXED_WARNING, scanSolana, SCAN_RELAXED_TEXT, SCAN_SAFETY_TEXT, solanaFacts, solanaWarnings } from "@/lib/coinScan";
import { poolStats, scanEvmCoins } from "@/lib/coinMarket";
import { evmSafety } from "@/lib/tokenSafety";
import { fmtCompact, fmtPrice, solanaCoin } from "@/lib/solanaCoins";
import { IS_TESTNET } from "@/lib/network";
import { YourCoins } from "@/components/portfolio/YourCoins";
import { buyCheckOf, isCruxV4Coin } from "@/hooks/useBuyCheck";
import { trendingSolanaCoins } from "@/lib/solanaCoins";
import { trendingEvmCoins } from "@/lib/coinMarket";
import { useAskCruxCoach, useAskCruxPlans, useDeskCheck, usePlacePlan } from "@/hooks/useTradePlans";
import { DESK_PATH, CLOSE_DESK_EVENT, OPEN_DESK_EVENT } from "@/lib/cruxDesk";
import { presetPlan, PRESET_NAMES, TEST_FLOOR_NAME, testFloorPlan, watchPlan } from "@/lib/tradePlan";
import { DeskBanner, TradePlanSection, type PlanChoice } from "@/components/command/TradePlanSection";
import { CoachCards, InitialsCard } from "@/components/command/CoachCards";
import { CreatorCard, CreatorCoinsCard } from "@/components/command/CreatorCards";
import { AlertCard, AlertsCard } from "@/components/command/AlertCards";
import { lossLimitBlock, usePositions } from "@/hooks/usePositions";
import { SPEND_LIMIT_RANGE } from "@/lib/lossLimit";
import { entryPrice } from "@/lib/pnl";
import { noteBuy, noteSell } from "@/lib/coachSession";
import { momentOf, voice } from "@/lib/coachVoice";
import { play } from "@/lib/sound";
import { planSummary } from "@/lib/planSummary";
import { useHolidaySeason } from "@/lib/holiday";

/** During the beta one buy is capped by the server (BETA_MAX_BUY_USDC); cards say so before anything is sent. */
const BETA_MAX_BUY = 25;
const SLIPPAGE_BPS = 300;
/** How often a scan re-reads the coin lists. */
const SCAN_EVERY_MS = 20_000;

/** `entryTx`: a buy's confirmed transaction, for an Ask Crux plan (the server reads the fill from it). */
/** `orderId`: an order the step placed (a dip buy's, for the exits that wait on it). */
type Outcome = { ok: boolean; text: string; link?: string; entryTx?: string; orderId?: string };

const STARTERS: ChatOption[] = [
  { label: "buy $5 of BONK", command: "buy $5 of BONK" },
  { label: "scan Solana for 1 hour, buy $5, sell at 2x", command: "scan solana for 1 hour, buy $5 of a coin with 50k volume, sell at 2x" },
  { label: "buy $10 of NVDA (stock)", command: "buy $10 of NVDA" },
  { label: "buy $20 of NVDA if it dips 5%", command: "buy $20 of NVDA if it drops 5%" },
];
/** The first screen's orders (the same commands as the menu's), written out as a trader would say them. */
const OPENERS = [
  { name: "Buy now", say: "Buy $5 of BONK", command: STARTERS[0].command },
  { name: "Find a coin for me", say: "Scan Solana for 1 hour, buy $5, sell at 2x", command: STARTERS[1].command },
  { name: "Buy a stock token", say: "Buy $10 of NVDA", command: STARTERS[2].command },
  { name: "Wait for a better price", say: "Buy $20 of NVDA if it dips 5%", command: STARTERS[3].command },
];
const QUICK: ChatOption[] = [
  { label: "What do I hold?", command: "what do I hold?" },
  { label: "What's trending?", command: "what's trending?" },
  { label: "Copy a wallet", command: "copy a wallet" },
  { label: "Everything it can do", command: "help" },
];
/** The rest of what it can do, in the menu ("help"). */
const MORE_STARTERS: ChatOption[] = [
  { label: "tell me if BONK drops 20%", command: "tell me if BONK drops 20%" },
  { label: "stop loss 20% on BONK", command: "stop loss 20% on BONK" },
  { label: "copy a wallet's trades", command: "copy a wallet" },
  { label: "questions? join our Telegram", command: "telegram", href: TELEGRAM_URL },
];

/** The menu: what Crux can do, as buttons (the questions about the account first). */
const MENU: ChatOption[] = [
  { label: "What do I hold?", command: "what do I hold?" },
  { label: "What's trending?", command: "what's trending?" },
  { label: "Show my orders", command: "show my orders" },
  ...STARTERS,
  ...MORE_STARTERS,
];

/** Crux's own launches (the header search's cached list): matched first when a command names a coin. */
function useLaunches() {
  return useQuery({
    queryKey: ["launch-feed"],
    queryFn: async () => {
      const r = await fetch("/api/launches");
      if (!r.ok) throw new Error(`launches ${r.status}`);
      return ((await r.json()) as { launches: LaunchLite[] }).launches;
    },
    staleTime: 60_000,
  });
}

/**
 * "Ask Crux": a conversation about trades. The trader types or pastes; Crux replies with something to act on (a coin's
 * facts, a question with answer buttons, a card to confirm, a scan to start). Fixed rules (lib/commandChat), no AI.
 * Nothing trades until a card is confirmed, and every trade goes through the same paths and server checks as a click
 * on a coin page. Opens from the header button or Ctrl/⌘+K; closing it only hides it, so a scan or a wait keeps going
 * while this page stays open.
 */
export function CommandButton({ className = "", trigger = true }: { className?: string; /** Off: only the window and its shortcut (the header's menu opens it). */ trigger?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [working, setWorking] = useState(false);
  // On the Crux Desk page the desk is the page: no header button, and Ctrl/⌘+K leaves the page's box to it.
  const onDeskPage = usePathname() === DESK_PATH;
  useEffect(() => {
    if (onDeskPage) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMounted(true);
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    // The landing page's Crux Desk door (lib/cruxDesk), and links with ?desk.
    const show = () => {
      setMounted(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_DESK_EVENT, show);
    const hide = () => setOpen(false);
    window.addEventListener(CLOSE_DESK_EVENT, hide);
    const fromLink = new URLSearchParams(window.location.search).has("desk") ? window.setTimeout(show, 0) : undefined;
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_DESK_EVENT, show);
      window.removeEventListener(CLOSE_DESK_EVENT, hide);
      window.clearTimeout(fromLink);
    };
  }, [onDeskPage]);
  if (onDeskPage) return null;
  return (
    <>
      {trigger && (
      <button
        type="button"
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
        className={`group desk-trigger ${buttonClass("outline", "sm", "gap-2 px-3")} ${className}`}
        aria-label="Open Crux Desk: tell Crux what to trade"
      >
        {/* The Crux X: turns and glows on hover, and keeps turning while Crux works. */}
        <CruxMark className={`h-3.5 w-3.5 text-signal ${working ? "crux-thinking" : "crux-hover-turn"}`} />
        {/* Phones: just the X, so the header keeps room for the CRUX logo. */}
        <span className="hidden sm:inline">Crux Desk</span>
        {/* Live: Crux is listening (it pulses; still with "reduce motion"). */}
        <span className="relative hidden h-1.5 w-1.5 sm:flex" aria-hidden="true">
          <span className="absolute inset-0 animate-ping rounded-full bg-up opacity-60" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-up" />
        </span>
        <kbd className="hidden rounded-md border border-line-2 bg-void px-1.5 py-px font-mono text-[12px] text-muted lg:inline">Ctrl K</kbd>
      </button>
      )}
      {mounted && <CommandPanel open={open} onClose={() => setOpen(false)} onWorking={setWorking} />}
    </>
  );
}

/** Whether Ask Crux's AI is on (the server says so on /v1/health). */
function useAskCruxAi(): boolean {
  const q = useQuery({
    queryKey: ["ask-crux-ai"],
    staleTime: 60_000,
    queryFn: async () => ((await serverHealth()) as { askCruxAi?: boolean }).askCruxAi === true,
  });
  return q.data === true;
}

/** `command`: what a reply was read from (the trader's words, with any question's answer filled in). */
/** `at`: when it was said (for the chat's memory). */
type Msg = { id: number; from: "you" | "crux"; text?: string; options?: ChatOption[]; reply?: Reply; command?: string; at?: number };

/** Crux Desk as its own page (/desk): the same desk as the header's, laid out full width. */
export function CruxDeskPage() {
  const noop = useCallback(() => {}, []);
  const router = useRouter();
  // Closing the desk page goes back to where the trader came from on Crux, else home (founder 2026-12-02: the
  // popup has an X and closes on a click outside; the page had neither).
  const leave = useCallback(() => {
    let fromCrux = false;
    try {
      fromCrux = !!document.referrer && new URL(document.referrer).origin === window.location.origin && window.history.length > 1;
    } catch {
      // No usable referrer: home.
    }
    if (fromCrux) router.back();
    else router.push("/");
  }, [router]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // (Not while a popup on the page is open: Esc closes that first.)
      if (e.key === "Escape" && !document.querySelector("[role=dialog], dialog[open]")) leave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave]);
  return <CommandPanel page open onClose={leave} onWorking={noop} />;
}

/** Whether the Desk is its own page: its panels sit on the black page there, and on the popup's panel elsewhere. */
const OnPage = createContext(false);
/** One step lighter than what it sits on. */
const useTile = () => (useContext(OnPage) ? "bg-panel" : "bg-panel-2");

type FrameProps = { page: boolean; open: boolean; onClose: () => void; /** Nothing said yet: the page opens on its question. */ fresh: boolean; mark: ReactNode; onRestart?: () => void; children: ReactNode };

/** The desk in a popup (header button, Ctrl/⌘+K) or as the page itself (/desk). */
function DeskFrame({ page, open, onClose, fresh, mark, onRestart, children }: FrameProps) {
  const holiday = useHolidaySeason();
  const line = `${holiday ? "Season's greetings. " : ""}Say it in plain words. Crux writes the plan and checks the coin. Nothing trades until you confirm.`;
  if (!page)
    return (
      <Modal open={open} onClose={onClose} title="Crux Desk" subtitle={fresh ? line : undefined} size="lg" titleIcon={mark}>
        {children}
      </Modal>
    );
  // Before a conversation, a click on the empty page closes it, as a click outside the popup does. Not once there is one
  // to lose.
  const away = (e: MouseEvent) => fresh && e.target === e.currentTarget && onClose();
  return (
    <div onClick={away} className="min-h-[calc(100svh-72px)] md:min-h-svh">
      <section aria-label="Crux Desk" onClick={away} className="mx-auto flex min-h-[calc(100svh-72px)] w-full max-w-3xl flex-col px-4 pt-20 sm:px-8 md:min-h-svh md:pt-24">
        <div className="flex h-10 items-center justify-between gap-3">
          <p className="flex items-center gap-2.5 text-[15px] font-medium text-chrome">
            {mark}
            Crux Desk
          </p>
          <span className="flex items-center gap-2">
            {onRestart && (
              <button type="button" onClick={onRestart} className="h-10 rounded-full bg-panel px-4 text-[14px] text-muted transition-colors hover:bg-panel-2 hover:text-chrome">
                Start over
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Close Crux Desk" className="grid h-10 w-10 place-items-center rounded-full bg-panel text-muted transition-colors hover:bg-panel-2 hover:text-chrome">
              <Glyph name="close" className="h-4 w-4" />
            </button>
          </span>
        </div>
        {fresh && (
          <div className="pb-8 pt-[7svh] md:pb-10 md:pt-[11svh]">
            <h1 className="text-balance text-[44px] font-medium leading-[1.02] tracking-[-0.045em] text-bright md:text-[68px]">What do you want to trade?</h1>
            <p className="mt-4 max-w-[34em] text-pretty text-[16px] leading-relaxed text-muted md:text-[18px]">{line}</p>
          </div>
        )}
        {children}
      </section>
    </div>
  );
}

/** The first screen: whole orders to start from, each named for what it does, then the quick questions. */
function Openers({ onCommand }: { onCommand: OnCommand }) {
  const tile = useTile();
  return (
    <div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {OPENERS.map((o) => (
          <li key={o.command}>
            <button type="button" onClick={() => onCommand(o.command, o.say)} className={`group flex h-full w-full items-start justify-between gap-4 rounded-2xl px-5 py-4 text-left transition-[background-color,scale] duration-150 hover:bg-raise active:scale-[0.99] ${tile}`}>
              <span>
                <span className="block text-[13px] text-muted">{o.name}</span>
                <span className="mt-1 block text-balance text-[16px] leading-snug text-chrome">{o.say}</span>
              </span>
              <Glyph name="arrow" className="mt-1 h-4 w-4 text-dim transition-[translate,color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 group-hover:text-chrome" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap gap-x-6 text-[15px]">
        {QUICK.map((o) => (
          <button key={o.command} type="button" onClick={() => onCommand(o.command, o.label)} className="min-h-11 text-muted transition-colors hover:text-chrome">
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** What was said before (this browser keeps it): text only, so nothing from before can run again. */
function Earlier({ lines, onClear }: { lines: TranscriptLine[]; onClear: () => void }) {
  if (lines.length === 0) return null;
  const n = lines.filter((l) => l.from === "you").length;
  return (
    <details className="text-[13px] text-muted">
      <summary className="flex min-h-11 cursor-pointer select-none items-center text-dim hover:text-chrome">{`Earlier: ${n} message${n === 1 ? "" : "s"}`}</summary>
      <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
        {lines.map((l, i) => (
          <li key={i} className={l.from === "you" ? "text-chrome" : ""}>
            <span className="text-dim">{new Date(l.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} · {l.from === "you" ? "You" : "Crux"}:</span> {l.text}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onClear} className="min-h-11 text-dim underline hover:text-chrome">
        Clear these
      </button>
    </details>
  );
}

function CommandPanel({ open, onClose, onWorking, page = false }: { open: boolean; onClose: () => void; onWorking: (w: boolean) => void; page?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ id: 0, from: "crux", text: "" }]);
  // The first message is only the opening screen's place: a conversation starts with the second.
  const fresh = msgs.length === 1;
  const [input, setInput] = useState("");
  const [template, setTemplate] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState<Set<number>>(new Set());
  const box = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  // Ask Crux's AI: what the patterns can't read goes to it; once a conversation with it starts, typed follow-ups do too.
  const aiOn = useAskCruxAi();
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const pathname = usePathname();
  const aiTurns = useRef<AiTurn[]>([]);
  // The coin the conversation is about ("buy 20 of it", "who made it"): the last one talked about, else the page's.
  const lastCoin = useRef<string | undefined>(undefined);
  // The chat's memory: what was said before (other visits, other pages), as text; this visit's messages join it.
  const [earlier, setEarlier] = useState<TranscriptLine[]>(readTranscript);
  useEffect(() => {
    const now = msgs.flatMap((m): TranscriptLine[] => {
      if (!m.at) return [];
      const text = m.from === "you" ? (m.text ?? "") : m.reply ? replyLine(m.reply) : (m.text ?? null);
      return text ? [{ from: m.from, text, at: m.at }] : [];
    });
    writeTranscript([...earlier, ...now]);
  }, [msgs, earlier]);

  useEffect(() => {
    onWorking(busy.size > 0);
  }, [busy, onWorking]);
  // The newest message stays in view, also while its card fills in (a plan grows as the coin is found and checked, and its
  // Confirm must not end up under the message box). Only just after it was sent: never pulling back someone who reads up.
  const talk = useRef<HTMLDivElement>(null);
  const sentAt = useRef(0);
  useEffect(() => {
    if (fresh || !talk.current) return;
    sentAt.current = Date.now();
    const toEnd = () => end.current?.scrollIntoView({ block: "end" });
    toEnd();
    const grown = new ResizeObserver(() => Date.now() - sentAt.current < 8_000 && toEnd());
    grown.observe(talk.current);
    const stop = () => (sentAt.current = 0);
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    return () => {
      grown.disconnect();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
    };
  }, [msgs.length, fresh]);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);

  const send = useCallback(
    (text: string, say?: string) => {
      const t = text.trim();
      if (!t) return;
      const reply = readMessage(t, template, lastCoin.current ?? pageCoin(pathname)?.coin);
      const talked = coinOfReply(reply);
      if (talked) lastCoin.current = talked;
      const at = Date.now();
      const you: Msg = { id: nextId.current++, from: "you", text: say ?? t, at };
      // Typed (a button passes its label as `say` and sends an exact command, which the patterns read).
      const typed = say === undefined;
      if (typed && aiOn && crux.loggedIn && goesToAi(reply, aiTurns.current.length > 0, template !== undefined, t)) {
        const id = nextId.current++;
        setMsgs((m) => [...m, you, { id, from: "crux", reply: { kind: "thinking" }, at }]);
        setBusy((b) => new Set(b).add(id));
        setTemplate(undefined);
        setInput("");
        const turns = [...aiTurns.current, { role: "user" as const, text: t }].slice(-AI_HISTORY);
        void (async () => {
          let shown: Reply;
          try {
            const token = await getAccessToken();
            const a = await relay<AiAnswer>("/v1/ask", { token, messages: turns, context: pageCoin(pathname) ?? undefined });
            aiTurns.current = [...turns, { role: "assistant" as const, text: assistantTurn(a) }].slice(-AI_HISTORY);
            // The day's AI messages are used up: what the patterns read still answers (a command still runs).
            shown = a.limited && reply.kind !== "error" && reply.kind !== "ask" ? reply : { kind: "ai", text: a.text, cards: cardsToReplies(a.cards) };
          } catch (e) {
            // The AI is unreachable: the patterns' own reply (a question or a hint), with what went wrong.
            shown = reply.kind === "ask" ? reply : { kind: "error", text: (e as Error).message || "Crux Desk couldn't answer just now. Try again in a moment." };
          }
          setMsgs((m) => m.map((x) => (x.id === id ? { ...x, reply: shown, command: t } : x)));
          setBusy((b) => {
            const next = new Set(b);
            next.delete(id);
            return next;
          });
        })();
        return;
      }
      const cruxMsg: Msg = { id: nextId.current++, from: "crux", reply, command: fillTemplate(t, template), at };
      setMsgs((m) => [...m, you, cruxMsg]);
      // An instant answer still gets a beat of the turning X, so the trader sees Crux react.
      const beat = -cruxMsg.id;
      setBusy((b) => new Set(b).add(beat));
      setTimeout(
        () =>
          setBusy((b) => {
            const next = new Set(b);
            next.delete(beat);
            return next;
          }),
        1_300,
      );
      setTemplate(reply.kind === "ask" ? reply.template : undefined);
      setInput("");
    },
    [template, aiOn, crux.loggedIn, getAccessToken, pathname],
  );

  const voice = useVoiceInput({ onText: setInput, onDone: (said) => send(said) });

  const markBusy = useCallback((id: number, on: boolean) => {
    setBusy((b) => {
      if (on === b.has(id)) return b;
      const next = new Set(b);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const forget = useCallback(() => setEarlier([]), []);
  /** Back to the opening screen. What was said joins the memory; nothing running is ever cut off (hidden while Crux works). */
  const restart = () => {
    setEarlier(readTranscript());
    setMsgs((m) => m.slice(0, 1));
    setTemplate(undefined);
    aiTurns.current = [];
    lastCoin.current = undefined;
    window.scrollTo({ top: 0 });
    box.current?.focus();
  };

  // The conversation, kept as is while the trader types: a keystroke redraws the box, not every card above it
  // (Vercel flagged ~220 ms per key with 40 messages, 2026-12-02).
  const chat = useMemo(
    () => (
      <>
            {/* The coach: what it would look at in your coins (on for allowlisted logins with ASK_CRUX_COACH=on). */}
            <CoachCards onCommand={send} />
            {!fresh && <Earlier lines={earlier} onClear={forget} />}
            {msgs.slice(1).map((m) =>
              m.from === "you" ? (
                <p key={m.id} className={`ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md px-4 py-2.5 text-[15px] text-chrome ${page ? "bg-panel-2" : "bg-raise"}`}>
                  {m.text}
                </p>
              ) : (
                <div key={m.id} className="text-[15px] leading-relaxed text-chrome">
                  {m.reply ? (
                    <CruxReply
                      reply={m.reply}
                      onCommand={send}
                      onBusy={(on) => markBusy(m.id, on)}
                      // A coin it can't find: the next message (its address) takes the coin word's place in this command.
                      onMissingCoin={(word) => m.command && setTemplate(askForCoin(m.command, word))}
                      // A scan's coin becomes "it" for the next message ("when it hits 2x sell it").
                      onCoin={(coin) => (lastCoin.current = coin)}
                    />
                  ) : (
                    <Said text={m.text ?? ""} options={m.options} onCommand={send} />
                  )}
                </div>
              ),
            )}
      </>
    ),
    [msgs, earlier, send, markBusy, fresh, page, forget],
  );

  const empty = input.trim() === "";
  return (
    <OnPage.Provider value={page}>
    <DeskFrame
      page={page}
      open={open}
      onClose={onClose}
      fresh={fresh}
      onRestart={!fresh && busy.size === 0 ? restart : undefined}
      // The Crux X: turns while Crux works (thinking, scanning, buying); a turn on hover otherwise.
      mark={
        <span className="group inline-grid place-items-center" aria-hidden="true">
          <CruxMark className={`h-5 w-5 text-signal ${busy.size > 0 ? "crux-thinking" : "crux-hover-turn"}`} />
        </span>
      }
    >
      <div className={page ? (fresh ? "" : "flex-1 pt-6") : fresh ? "" : "max-h-[min(62svh,600px)] overflow-y-auto pr-1 [scrollbar-color:var(--color-line-2)_transparent]"}>
        <div ref={talk} className="flex flex-col gap-5 empty:hidden [&:not(:empty)]:pb-5">
          {chat}
        </div>
        <div ref={end} className={page ? "scroll-mb-[176px] md:scroll-mb-28" : ""} />
      </div>
      <div className={page && !fresh ? "sticky bottom-0 z-20 bg-void pb-4 pt-2 max-md:bottom-[calc(72px+env(safe-area-inset-bottom))] md:pb-6" : ""}>
        <form
          className={`flex items-center gap-2 rounded-full border border-transparent p-2 transition-colors focus-within:border-chrome/30 ${page ? "bg-panel-2" : "bg-raise"}`}
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            ref={box}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={voice.listening ? "Listening… say your trade" : template ? "Type your answer" : "Type a trade or address"}
            aria-label="Message to Crux"
            className={`min-w-0 flex-1 bg-transparent pl-4 text-chrome outline-none placeholder:text-dim ${page && fresh ? "h-12 text-[17px]" : "h-11 text-[16px]"}`}
          />
          {voice.supported && (
            <button
              type="button"
              onClick={voice.listening ? voice.stop : voice.start}
              aria-label={voice.listening ? "Stop listening" : "Talk to Crux"}
              title={voice.listening ? "Stop listening" : "Talk to Crux"}
              aria-pressed={voice.listening}
              className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors ${voice.listening ? "text-signal" : "text-muted hover:text-chrome"}`}
            >
              {voice.listening && <span className="absolute inset-0 animate-ping rounded-full border border-signal/60" aria-hidden="true" />}
              <Glyph name="mic" className="h-5 w-5" />
            </button>
          )}
          <button
            type="submit"
            disabled={empty}
            aria-label="Send"
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-[background-color,color,scale] duration-150 enabled:active:scale-95 ${empty ? "text-dim" : "bg-signal text-on-signal hover:bg-signal-lift"}`}
          >
            <Glyph name="launch" className="h-5 w-5" />
          </button>
        </form>
        {voice.error && <p className="mt-2 px-4 text-[13px] text-down">{voice.error}</p>}
      </div>
      {fresh && (
        <div className="pb-10 pt-4">
          <Openers onCommand={send} />
          <Earlier lines={earlier} onClear={forget} />
        </div>
      )}
    </DeskFrame>
    </OnPage.Provider>
  );
}

/** The coin a reply is about (for "it" in the next message), when it names one. */
function coinOfReply(r: Reply): string | undefined {
  if (r.kind === "lookup" || r.kind === "alert" || r.kind === "creator" || r.kind === "creatorCoins" || r.kind === "initials") return r.coin;
  if (r.kind === "plan") return r.steps.find((s) => s.kind !== "wait")?.coin as string | undefined;
  return undefined;
}

const THINKING_LINES = ["Thinking…", "Looking at live coins…", "Checking the numbers…", "Checking for warning signs…", "Putting your plan together…"];

/** Ask Crux at work: the Crux X turns and glows, with a line on what it's doing. */
function Thinking() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => Math.min(n + 1, THINKING_LINES.length - 1)), 2_500);
    return () => clearInterval(t);
  }, []);
  return (
    <p className="flex items-center gap-2.5 text-muted" role="status">
      <CruxMark className="crux-thinking h-4 w-4 shrink-0 text-signal" />
      <span>{THINKING_LINES[i]}</span>
    </p>
  );
}

/** A plain reply: text, then buttons that send a command. */
type OnCommand = (command: string, say?: string) => void;

function Said({ text, options, onCommand, tone }: { text: string; options?: ChatOption[]; onCommand: OnCommand; tone?: "error" }) {
  return (
    <>
      <p className={tone === "error" ? "text-down" : undefined}>{text}</p>
      {options && options.length > 0 && <Choices options={options} onCommand={onCommand} />}
    </>
  );
}

function Choices({ options, onCommand }: { options: ChatOption[]; onCommand: OnCommand }) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {options.map((o) =>
        o.href ? (
          <a key={o.href} href={o.href} {...(o.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="inline-flex min-h-10 items-center rounded-full bg-tint/[0.08] px-4 text-left text-[14px] text-chrome transition-colors hover:bg-tint/[0.14]">
            {o.label}
          </a>
        ) : (
        <button key={o.command} type="button" onClick={() => onCommand(o.command, o.say ?? o.label)} className="inline-flex min-h-10 items-center rounded-full bg-tint/[0.08] px-4 text-left text-[14px] text-chrome transition-colors hover:bg-tint/[0.14]">
          {o.label}
        </button>
        ),
      )}
    </div>
  );
}

/** Replies that are only words: said on the page itself. Everything else is something to act on, and gets a panel. */
const WORDS = new Set<Reply["kind"]>(["ask", "error", "help", "thinking", "ai"]);

function CruxReply(p: Parameters<typeof ReplyBody>[0]) {
  const tile = useTile();
  if (WORDS.has(p.reply.kind)) return <ReplyBody {...p} />;
  return (
    <div className={`rounded-3xl p-4 md:p-5 ${tile}`}>
      <ReplyBody {...p} />
    </div>
  );
}

function ReplyBody({ reply, onCommand, onBusy, onMissingCoin, onCoin }: { reply: Reply; onCommand: OnCommand; onBusy: (on: boolean) => void; onMissingCoin: (word: string) => void; onCoin?: (coin: string) => void }) {
  switch (reply.kind) {
    case "ask":
      return <Said text={reply.text} options={reply.options} onCommand={onCommand} />;
    case "error":
      return <Said text={reply.text} tone="error" options={reply.options ?? [{ label: "What can you do?", command: "help" }, ...STARTERS.slice(0, 2)]} onCommand={onCommand} />;
    case "alert":
      return <AlertCard ask={reply} onCommand={onCommand} />;
    case "alerts":
      return <AlertsCard onCommand={onCommand} />;
    case "creator":
      return <CreatorCard coin={reply.coin} chain={reply.chain} onCommand={onCommand} />;
    case "creatorAlert":
      return <CreatorAlertCard query={reply.coin} chain={reply.chain} onCommand={onCommand} onMissingCoin={onMissingCoin} />;
    case "lossLimit":
      return <LossLimitCard usd={reply.usd} spendUsd={reply.spendUsd} />;
    case "creatorCoins":
      return <CreatorCoinsCard coin={reply.coin} chain={reply.chain} minPeakUsd={reply.minPeakUsd} onCommand={onCommand} />;
    case "lookup":
      return <CoinCard query={reply.coin} chain={reply.chain} onCommand={onCommand} onMissingCoin={onMissingCoin} />;
    case "plan":
      return <PlanCard steps={reply.steps} slippagePct={reply.slippagePct} onBusy={onBusy} onMissingCoin={onMissingCoin} onCommand={onCommand} />;
    case "scan":
      return <ScanCard rule={reply.rule} onBusy={onBusy} onCommand={onCommand} onMissingCoin={onMissingCoin} onCoin={onCoin} />;
    case "copy":
      return <CopyCard rule={reply.rule} onBusy={onBusy} />;
    case "copyForm":
      return <CopyFormCard onBusy={onBusy} />;
    case "help":
      return (
        <Said
          text={
            reply.greeting
              ? "Hey! I'm Crux, your trading desk for Solana, Base, BNB Chain, Robinhood Chain and Elysium, all from one balance. I can check a coin, buy or sell it, set take profits and stop losses, find new coins for you or copy a wallet. What shall we do?"
              : "Here's what I can do. Type it your own way, or tap one. I'll always show you the plan before anything trades."
          }
          options={MENU}
          onCommand={onCommand}
        />
      );
    case "portfolio":
      return <YourCoins compact onCommand={onCommand} offer={reply.sell} />;
    case "trending":
      return <TrendingCard chain={reply.chain} onCommand={onCommand} />;
    case "orders":
      return <OrdersCard cancelAll={reply.cancel} />;
    case "initials":
      return <InitialsCard coin={reply.coin} chain={reply.chain} onCommand={onCommand} />;
    case "thinking":
      return <Thinking />;
    case "coins":
      return <CoinsCard title={reply.title} chain={reply.chain} coins={reply.coins} onCommand={onCommand} />;
    case "ai":
      return (
        <>
          {reply.text && <p className="whitespace-pre-wrap">{reply.text}</p>}
          {reply.cards.map((c, i) => (
            <div key={i} className="mt-2">
              <CruxReply reply={c} onCommand={onCommand} onBusy={onBusy} onMissingCoin={onMissingCoin} />
            </div>
          ))}
        </>
      );
  }
}

/** A list of coins from Ask Crux's AI (e.g. a creator's coins that reached a value): tap one to check it. */
function CoinsCard({ title, chain, coins, onCommand }: { title: string; chain: FoundCoin["chain"]; coins: { address: string; symbol?: string; note?: string }[]; onCommand: OnCommand }) {
  return (
    <div>
      <p className="text-[12px] text-dim">
        {title} · {CHAIN_NAME[chain]}
      </p>
      <ul className="mt-1.5 overflow-hidden rounded-2xl bg-tint/[0.05]">
        {coins.map((c) => (
          <li key={c.address} className="flex items-center">
            <button type="button" onClick={() => onCommand(`check ${c.address} on ${chain}`, c.symbol ? `$${c.symbol}` : "Check this coin")} className="flex min-w-0 flex-1 items-center justify-between gap-3 px-3 py-2 text-left hover:bg-tint/[0.04]">
              <span className="min-w-0">
                <span className="font-medium text-chrome">{c.symbol ? `$${c.symbol}` : `${c.address.slice(0, 4)}…${c.address.slice(-4)}`}</span>
                {c.note && <span className="ml-2 text-[13px] text-muted">{c.note}</span>}
              </span>
              <span className="shrink-0 text-[12px] text-dim">Check ›</span>
            </button>
            <a href={coinHref({ chain, address: c.address })} target="_blank" rel="noreferrer" title="Open this coin's page in a new tab" className="shrink-0 px-3 py-2 text-[12px] text-dim underline hover:text-chrome">
              Page ↗
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The hottest coins right now (the hour's trending lists), each with Check and Buy $5. */
function TrendingCard({ chain, onCommand }: { chain?: FoundCoin["chain"]; onCommand: OnCommand }) {
  const want = (c: FoundCoin["chain"]) => !chain || chain === c;
  const per = chain ? 6 : 3;
  const sol = useQuery({ queryKey: ["cmd-trending-sol"], enabled: want("solana"), staleTime: 60_000, queryFn: () => trendingSolanaCoins() });
  const base = useQuery({ queryKey: ["base-trending"], enabled: want("base"), staleTime: 30_000, queryFn: () => trendingEvmCoins("base") });
  const bnb = useQuery({ queryKey: ["bnb-trending-cmd"], enabled: want("bnb"), staleTime: 30_000, queryFn: () => trendingEvmCoins("bsc") });
  // Robinhood Chain: listed with the rest (last), or alone when asked for by name ("trending on robinhood").
  const rhOn = want("robinhood");
  const rh = useQuery({ queryKey: ["robinhood-trending-cmd"], enabled: rhOn, staleTime: 30_000, queryFn: () => trendingEvmCoins("robinhood") });
  const rows = [
    ...(want("solana") ? (sol.data ?? []).slice(0, per).map((c) => ({ chain: "solana" as const, address: c.mint, symbol: c.symbol, change: c.change1h, mcap: c.mcap })) : []),
    ...(want("base") ? (base.data ?? []).slice(0, per).map((c) => ({ chain: "base" as const, address: c.address, symbol: c.symbol, change: c.change1h, mcap: c.mcap })) : []),
    ...(want("bnb") ? (bnb.data ?? []).slice(0, per).map((c) => ({ chain: "bnb" as const, address: c.address, symbol: c.symbol, change: c.change1h, mcap: c.mcap })) : []),
    ...(rhOn ? (rh.data ?? []).slice(0, per).map((c) => ({ chain: "robinhood" as const, address: c.address, symbol: c.symbol, change: c.change1h, mcap: c.mcap })) : []),
  ];
  const loading = (want("solana") && sol.isLoading) || (want("base") && base.isLoading) || (want("bnb") && bnb.isLoading) || (rhOn && rh.isLoading);
  if (rows.length === 0) return <p className="text-muted">{loading ? "Looking at what's moving…" : "I couldn't read the trending lists just now. Try again in a moment."}</p>;
  return (
    <div>
      <p>{chain ? `Hottest on ${CHAIN_NAME[chain]} in the last hour:` : "Hottest coins in the last hour, across every chain:"}</p>
      <ul className="mt-2 space-y-2">
        {rows.map((r) => (
          <li key={`${r.chain}:${r.address}`} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-tint/[0.05] px-3 py-2 text-[13px]">
            <span>
              <span className="font-medium">${r.symbol}</span> <span className="text-[12px] text-dim">{CHAIN_NAME[r.chain]}</span>
              {r.change !== undefined && <span className={`ml-2 font-mono ${r.change >= 0 ? "text-up" : "text-down"}`}>{`${r.change >= 0 ? "+" : ""}${r.change.toFixed(1)}% 1h`}</span>}
              {r.mcap ? <span className="ml-2 font-mono text-muted">{fmtCompact(r.mcap)}</span> : null}
            </span>
            <span className="flex gap-1.5">
              <button type="button" onClick={() => onCommand(`${r.address} on ${r.chain}`, `Check $${r.symbol}`)} className="inline-flex min-h-9 items-center rounded-full bg-tint/[0.08] px-3.5 text-[13px] text-chrome transition-colors hover:bg-tint/[0.14]">
                Check
              </button>
              <button type="button" onClick={() => onCommand(`buy $5 of ${r.address} on ${r.chain}`, `Buy $5 of $${r.symbol}`)} className="inline-flex min-h-9 items-center rounded-full bg-tint/[0.08] px-3.5 text-[13px] text-chrome transition-colors hover:bg-tint/[0.14]">
                Buy $5
              </button>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] text-dim">{"Trending isn't safe by itself: tap Check to see a coin's warning signs first."}</p>
    </div>
  );
}

const ORDER_WORDS: Record<string, string> = { dip: "Buy the dip", rise: "Buy on the way up", takeProfit: "Take profit", stopLoss: "Stop loss", trailing: "Trailing stop", timed: "Timed sell" };

/** The login's open price orders, each with Cancel (and Cancel all when asked). */
function OrdersCard({ cancelAll }: { cancelAll: boolean }) {
  const crux = useCruxAccount();
  const o = useCoinOrders();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!crux.loggedIn) return <p className="text-down">Log in first to see your orders.</p>;
  if (o.orders === null) return <p className="text-muted">Reading your orders…</p>;
  const open = o.orders.filter((x) => x.status === "open" || x.status === "waiting");
  if (open.length === 0) return <p>{note ?? "You have no open orders. Want to set a take profit or stop loss on something you hold?"}</p>;
  const cancel = async (ids: string[]) => {
    setBusy(true);
    try {
      await o.cancel(ids);
      setNote(ids.length > 1 ? `Cancelled ${ids.length} orders.` : "Cancelled.");
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <p>
        {`You have ${open.length} open order${open.length === 1 ? "" : "s"}. They run on Crux's server, even with this page closed. `}
        <Link href="/portfolio#orders" className="text-signal underline">
          See them all in Portfolio
        </Link>
      </p>
      <ul className="mt-2 space-y-1.5">
        {open.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-2 rounded-2xl bg-tint/[0.05] px-3 py-1.5 text-[13px]">
            <span>
              {ORDER_WORDS[x.kind] ?? x.kind} <span className="font-medium">${x.symbol}</span>
              {x.status === "waiting" && <span className="text-muted"> · starts when the dip buy fills</span>}
              {x.status !== "waiting" && x.kind === "timed" && x.fireAt !== undefined && (
                <span className="font-mono text-muted"> at {new Date(x.fireAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
              )}
              {x.trigger !== undefined && <span className="font-mono text-muted"> at {fmtPrice(x.trigger)}</span>}
              {x.trailPct !== undefined && <span className="font-mono text-muted"> {x.trailPct}% under its high</span>}
            </span>
            <button type="button" disabled={busy} onClick={() => void cancel([x.id])} className="text-[12px] text-muted underline hover:text-chrome">
              Cancel
            </button>
          </li>
        ))}
      </ul>
      {cancelAll && open.length > 1 && (
        <button type="button" disabled={busy} onClick={() => void cancel(open.map((x) => x.id))} className={buttonClass("outline", "sm", "mt-3 w-full")}>
          {`Cancel all ${open.length} orders`}
        </button>
      )}
      {note && <p className="mt-2 text-[13px] text-muted">{note}</p>}
    </div>
  );
}

/** A pasted address or a coin's name: its facts and warning signs, then what to do with it. */
/**
 * "Alert me if the creator of BONK sells" (founder 2026-12-02): the coin found, then one tap turns on the creator-sell
 * alert (crux-solver solcreatoralert.ts: a push each time the creator sells 20%+). Solana coins: Crux reads the creator's
 * wallet live there. Other chains get a price alert instead, said plainly. Crux never trades on it.
 */
/**
 * The daily loss limit (crux-solver positions.ts): today's net loss against it, and setting it. New Desk buys stop once
 * the day's net realized loss reaches it (wins offset losses); sells never stop. Resets at 00:00 UTC.
 */
function LossLimitCard({ usd, spendUsd }: { usd?: number; spendUsd?: number }) {
  const crux = useCruxAccount();
  const pos = usePositions();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  if (!crux.loggedIn) return <p className="text-down">Log in first: the limit is kept with your account.</p>;
  const l = pos.limits;
  if (!l) return <p className="text-muted">{pos.loading ? "Reading your limits…" : "Couldn't read your limits right now. Try again in a minute."}</p>;
  const set = async (v: number) => {
    setBusy(true);
    setNote(null);
    try {
      const after = await pos.setLossLimit(v);
      setNote({ ok: true, text: `Done: your daily loss limit is $${after?.dailyLossLimitUsd ?? v}.` });
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const blocked = lossLimitBlock(l);
  const setSpend = async (v: number) => {
    setBusy(true);
    setNote(null);
    try {
      const after = await pos.setSpendLimit(v);
      const raise = after?.spendLimitRaise;
      setNote({ ok: true, text: raise ? `Saved: your limit becomes $${raise.toUsd.toLocaleString("en-US")} on ${new Date(raise.at).toLocaleString()}. Raises wait 24 hours, so someone who got into your login can't lift it.` : `Done: your daily spend limit is $${(after?.dailySpendLimitUsd ?? v).toLocaleString("en-US")}.` });
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const spendRow = l.dailySpendLimitUsd !== undefined && (
    <div className="mt-3 border-t border-line pt-3">
      <p className="text-[12px] text-dim">Daily spend limit</p>
      <p className="mt-1">{`Today: $${(l.spentTodayUsd ?? 0).toFixed(2)} spent on buys of your $${l.dailySpendLimitUsd.toLocaleString("en-US")} limit. It resets at 00:00 UTC.`}</p>
      <p className="mt-1 text-[13px] text-muted">Every buy counts, on every chain. Lowering it works at once; raising it waits 24 hours. Selling always works.</p>
      {l.spendLimitRaise && <p className="mt-1 text-[13px] text-muted">{`Raising to $${l.spendLimitRaise.toUsd.toLocaleString("en-US")} on ${new Date(l.spendLimitRaise.at).toLocaleString()}.`}</p>}
      {spendUsd !== undefined && spendUsd !== l.dailySpendLimitUsd ? (
        spendUsd < SPEND_LIMIT_RANGE.min || spendUsd > SPEND_LIMIT_RANGE.max ? (
          <p className="mt-2 text-[13px] text-down">{`The daily spend limit can be $${SPEND_LIMIT_RANGE.min} to $${SPEND_LIMIT_RANGE.max.toLocaleString("en-US")}.`}</p>
        ) : (
          <button type="button" disabled={busy} onClick={() => void setSpend(spendUsd)} className={buttonClass("primary", "sm", "mt-2")}>
            {busy ? "Saving…" : `Set my daily spend limit to $${spendUsd.toLocaleString("en-US")}`}
          </button>
        )
      ) : null}
    </div>
  );
  return (
    <div>
      <p className="text-[12px] text-dim">Daily loss limit</p>
      <p className="mt-1">
        {`Today: $${l.lossTodayUsd.toFixed(2)} lost of your $${l.dailyLossLimitUsd} limit. It resets at 00:00 UTC.`}
      </p>
      <p className="mt-1 text-[13px] text-muted">Counted from trades you closed today, wins offsetting losses. Once it&apos;s reached, Crux Desk stops new buys for the day. Selling always works.</p>
      {blocked && <p className="mt-2 text-[13px] text-down">{blocked}</p>}
      {usd !== undefined && usd !== l.dailyLossLimitUsd ? (
        usd < 10 || usd > 990 ? (
          <p className="mt-2 text-[13px] text-down">The daily loss limit can be $10 to $990.</p>
        ) : (
          <button type="button" disabled={busy} onClick={() => void set(usd)} className={buttonClass("primary", "sm", "mt-2")}>
            {busy ? "Saving…" : `Set my daily loss limit to $${usd}`}
          </button>
        )
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {[50, 150, 300].filter((v) => v !== l.dailyLossLimitUsd).map((v) => (
            <button key={v} type="button" disabled={busy} onClick={() => void set(v)} className={buttonClass("outline", "sm")}>
              {`Set to $${v}`}
            </button>
          ))}
        </div>
      )}
      {spendRow}
      {note && <p className={`mt-2 text-[13px] ${note.ok ? "text-up" : "text-down"}`}>{note.text}</p>}
    </div>
  );
}

function CreatorAlertCard({ query, chain, onCommand, onMissingCoin }: { query: string; chain?: FoundCoin["chain"]; onCommand: OnCommand; onMissingCoin: (word: string) => void }) {
  const launches = useLaunches();
  const crux = useCruxAccount();
  const ready = launches.data !== undefined || launches.isError;
  const found = useQuery({ queryKey: ["cmd-coin", query.toLowerCase(), chain ?? ""], enabled: ready, staleTime: 60_000, queryFn: () => findCoins(query, chain, launches.data ?? []) });
  const c = found.data?.[0];
  const alert = useCreatorAlert(c?.chain === "solana" ? c.address : "");
  if (!ready || found.isLoading) return <p className="text-muted">Looking it up…</p>;
  if (!c) return <NotFound word={query} onMissingCoin={onMissingCoin} />;
  if (c.chain !== "solana") {
    return (
      <div>
        <p>{`Creator-sell alerts read the creator's wallet live on Solana; for $${c.symbol} on ${CHAIN_NAME[c.chain]} that isn't ready yet. A price alert catches a dump instead:`}</p>
        <Choices options={[{ label: `Tell me if ${c.symbol} drops 20%`, command: `tell me if ${c.address} drops 20%`, say: `Tell me if ${c.symbol} drops 20%` }]} onCommand={onCommand} />
      </div>
    );
  }
  if (!crux.loggedIn) return <p className="text-down">Log in first: the alert goes to your devices.</p>;
  return (
    <div>
      <p>
        {alert.on
          ? `On: Crux tells you each time $${c.symbol}'s creator sells 20% or more of what they hold, even with this page closed. Nothing is sold for you.`
          : `Crux watches $${c.symbol}'s creator and tells you (a notification) each time they sell 20% or more. It never sells for you.`}
      </p>
      <button type="button" disabled={alert.busy} onClick={() => void alert.set(!alert.on)} className={buttonClass(alert.on ? "outline" : "primary", "sm", "mt-2")}>
        {alert.busy ? "Saving…" : alert.on ? "Turn it off" : "Alert me when the creator sells"}
      </button>
      {(alert.error || alert.note) && <p className={`mt-2 text-[13px] ${alert.error ? "text-down" : "text-muted"}`}>{alert.error ?? alert.note}</p>}
    </div>
  );
}

function CoinCard({ query, chain, onCommand, onMissingCoin }: { query: string; chain?: FoundCoin["chain"]; onCommand: OnCommand; onMissingCoin: (word: string) => void }) {
  const launches = useLaunches();
  const ready = launches.data !== undefined || launches.isError;
  const found = useQuery({ queryKey: ["cmd-coin", query.toLowerCase(), chain ?? ""], enabled: ready, staleTime: 60_000, queryFn: () => findCoins(query, chain, launches.data ?? []) });
  const [pick, setPick] = useState(0);
  const c = found.data?.[pick];
  const facts = useQuery({
    queryKey: ["cmd-facts", c?.chain, c?.address],
    enabled: !!c && !c.crux,
    staleTime: 60_000,
    queryFn: async () => {
      if (c!.chain === "solana") {
        const f = await solanaFacts(c!.address);
        return { warnings: f ? solanaWarnings(f) : null, volume1h: f?.volume1h, mcap: f?.mcap, liquidity: f?.liquidity, price: f?.price };
      }
      // No scanner covers Elysium yet: "couldn't check" (null), never Base's answer for the same address.
      if (c!.chain === "elysium") return { warnings: null, volume1h: undefined, mcap: undefined, liquidity: c!.liquidity, price: c!.price };
      const s = (await evmSafety(c!.chain === "bnb" ? "bsc" : c!.chain === "robinhood" ? "robinhood" : "base", [c!.address]))[c!.address.toLowerCase()];
      return { warnings: s ? s.warnings : null, volume1h: undefined, mcap: undefined, liquidity: c!.liquidity, price: c!.price };
    },
  });

  if (!ready || found.isLoading) return <p className="text-muted">Looking it up…</p>;
  if (!c) return <NotFound word={query} onMissingCoin={onMissingCoin} />;

  const on = ` on ${c.chain}`;
  const f = facts.data;
  const price = f?.price ?? c.price;
  const orders = !c.crux;
  const options: ChatOption[] = [
    ...BUY_SIZES.map((d) => ({ label: `Buy $${d}`, command: `buy $${d} of ${c.address}${on}`, say: `Buy $${d} of ${c.symbol}` })),
    { label: "Sell half", command: `sell half of ${c.address}${on}`, say: `Sell half my ${c.symbol}` },
    { label: "Sell all", command: `sell all ${c.address}${on}`, say: `Sell all my ${c.symbol}` },
    ...(orders
      ? [
          { label: "Take profit at 2×", command: `sell all ${c.address} at 2x${on}`, say: `Sell all my ${c.symbol} at 2×` },
          { label: "Stop loss 20%", command: `stop loss 20% on ${c.address}${on}`, say: `Stop loss 20% on ${c.symbol}` },
        ]
      : []),
  ];
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[26px] font-medium leading-tight tracking-[-0.03em] text-bright">{c.symbol}</p>
          <p className="text-[14px] text-muted">
            {c.name && c.name !== c.symbol ? `${c.name} · ` : ""}
            <CoinLink coin={{ ...c, symbol: undefined }} />
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-tint/[0.08] px-2.5 py-0.5 text-[12px] text-muted">{c.crux ? "Crux launch" : CHAIN_NAME[c.chain]}</span>
      </div>
      {found.data && found.data.length > 1 && (
        <label className="mt-1 flex items-center gap-2 text-[12px] text-muted">
          <span className="shrink-0">Not this one?</span>
          <select value={pick} onChange={(e) => setPick(Number(e.target.value))} className="h-9 min-w-0 max-w-full flex-1 truncate rounded-lg bg-tint/[0.08] px-2 text-[13px] text-chrome sm:flex-none">
            {found.data.map((x, j) => (
              <option key={`${x.chain}:${x.address}`} value={j}>
                {x.symbol} on {CHAIN_NAME[x.chain]}
                {x.name ? ` (${x.name})` : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {c.crux ? (
        <p className="mt-1 text-[13px] text-muted">A Crux launch. It trades on its launch curve until it graduates.</p>
      ) : (
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              ["Price", price ? fmtPrice(price) : null],
              ["Market cap", f?.mcap ? fmtCompact(f.mcap) : null],
              ["Pool money", f?.liquidity ? fmtCompact(f.liquidity) : null],
              ["Last hour", f?.volume1h ? moneyShort(Math.round(f.volume1h)) : null],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-tint/[0.05] px-3.5 py-3">
              <dt className="text-[13px] text-muted">{k}</dt>
              <dd className="mt-0.5 text-[16px] font-medium text-chrome">{v ?? (facts.isLoading ? "…" : "—")}</dd>
            </div>
          ))}
        </dl>
      )}
      {!c.crux &&
        (facts.isLoading ? (
          <p className="mt-3 text-[13px] text-dim">Checking it for warning signs…</p>
        ) : f?.warnings === null || f === undefined ? (
          <p className="mt-1 text-[13px] text-dim">{"Couldn't check it for warning signs yet. Trade carefully."}</p>
        ) : f.warnings.length > 0 ? (
          <ul className="mt-3 space-y-1 rounded-2xl bg-gold/10 p-4">
            {f.warnings.map((w) => (
              <li key={w} className="text-[14px] leading-snug text-chrome">
                {w}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[14px] text-up">No warning signs found. No check can rule out a rug.</p>
        ))}
      <Choices options={options} onCommand={onCommand} />
    </div>
  );
}

/** A coin Crux couldn't find: asks for its address, which the next message then stands in for. */
function NotFound({ word, onMissingCoin }: { word: string; onMissingCoin?: (word: string) => void }) {
  // Asked once, when this reply appears (later messages mustn't bring the question back).
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    onMissingCoin?.(word);
  }, [word, onMissingCoin]);
  // An address that isn't a coin: a wallet (live 2026-12-02: the trader's own wallet was planned as "COIN").
  const isAddress = /^(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(word);
  if (isAddress)
    return (
      <p>
        {`${word.slice(0, 6)}…${word.slice(-4)} is a wallet, not a coin, so there's nothing to buy. `}
        <span className="text-muted">{"Paste the coin's own address (from its page, next to its name) and I'll use that."}</span>
      </p>
    );
  return (
    <p>
      {`I couldn't find a coin called ${word} with real trading. `}
      <span className="text-muted">{"Paste its address here and I'll use that."}</span>
    </p>
  );
}

/**
 * A command's steps to confirm, then run in order (each through the same paths as the coin pages). `preset`: coins
 * already chosen (a scan's find), skipping the search; `auto`: runs without a Confirm (the scan was confirmed).
 */
function PlanCard({
  steps,
  preset,
  auto = false,
  onBusy,
  onMissingCoin,
  onCommand,
  slippagePct,
}: {
  steps: CommandStep[];
  preset?: FoundCoin;
  auto?: boolean;
  onBusy: (on: boolean) => void;
  onMissingCoin?: (word: string) => void;
  /** Where the next-step buttons send their command (none inside a scan or a copy). */
  onCommand?: OnCommand;
  /** "with 5% slippage": every trade and order in the plan. */
  slippagePct?: number;
}) {
  const crux = useCruxAccount();
  const launches = useLaunches();
  const [coins, setCoins] = useState<FoundCoin[][] | null>(preset ? steps.map((s) => (s.kind === "wait" ? [] : [preset])) : null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [pick, setPick] = useState<number[]>(steps.map(() => 0));
  const [running, setRunning] = useState<number | null>(null);
  const [outcomes, setOutcomes] = useState<(Outcome | undefined)[]>([]);
  const [cancelled, setCancelled] = useState(false);
  // A buy that went through: a popup right there to open the coin and watch it (each buy pops once).
  const [bought, setBought] = useState<FoundCoin | null>(null);
  const popped = useRef(new Set<number>());

  // The coins each step names, looked up once (Crux launches first).
  const launchList = launches.data;
  const launchesReady = launchList !== undefined || launches.isError;
  useEffect(() => {
    if (coins || !launchesReady) return;
    let live = true;
    const seen = new Map<string, Promise<FoundCoin[]>>();
    Promise.all(
      steps.map((s) => {
        if (s.kind === "wait") return Promise.resolve([] as FoundCoin[]);
        const k = `${s.coin.toLowerCase()}|${s.chain ?? ""}`;
        if (!seen.has(k)) seen.set(k, findCoins(s.coin, s.chain, launchList ?? []));
        return seen.get(k)!;
      }),
    )
      .then((found) => {
        if (!live) return;
        const missing = steps.findIndex((s, i) => s.kind !== "wait" && found[i].length === 0);
        if (missing >= 0) setMissing((steps[missing] as TradeStep).coin);
        else setCoins(found);
      })
      .catch(() => live && setError("Couldn't look the coins up just now. Try again in a moment."));
    return () => {
      live = false;
    };
  }, [coins, launchesReady, launchList, steps]);

  const chosen = (i: number): FoundCoin | undefined => coins?.[i]?.[pick[i]];
  // The summary grid on top of a one-coin buy plan.
  const summary = planSummary(steps);
  const summaryCoin = summary ? chosen(steps.findIndex((s) => s.kind === "buy" || s.kind === "dip")) : undefined;
  const summaryStock = summaryCoin?.chain === "base" ? coinbaseStock(summaryCoin.address) : undefined;
  // An exit after a dip buy in this plan (same coin) waits on that dip's order and counts from its fill.
  const dipBefore = (i: number): number => {
    const s = steps[i];
    if (s.kind === "wait" || s.kind === "buy" || s.kind === "dip" || s.kind === "sell") return -1;
    for (let j = i - 1; j >= 0; j--) {
      const t = steps[j];
      if (t.kind === "dip" && t.coin === s.coin) return j;
      if (t.kind === "buy" && t.coin === s.coin) return -1;
    }
    return -1;
  };
  const entryBefore = (i: number): "buy" | "dip" | undefined => {
    const s = steps[i];
    if (s.kind === "wait") return undefined;
    for (let j = i - 1; j >= 0; j--) {
      const t = steps[j];
      if (t.kind !== "wait" && t.coin === s.coin && (t.kind === "buy" || t.kind === "dip")) return t.kind;
    }
    return undefined;
  };
  const slippageBps = slippagePct !== undefined ? Math.round(slippagePct * 100) : undefined;
  // A take profit on a coin already held counts from the buy price when Crux has a record of the buy (else today's).
  const positions = usePositions();
  const holdsWithRecord = (c: FoundCoin) => {
    const chain = c.chain === "bnb" ? "bsc" : c.chain;
    return positions.positions.some((x) => x.chain === chain && x.coin.toLowerCase() === c.address.toLowerCase() && Number(x.boughtUnits) > 0);
  };

  // Every coin a step buys goes through the buy check (lib/buySafety): traps block the card, warning signs must be
  // seen and ticked. Crux's own launches are exempt (fixed supply, no tax); a scan or copy filtered its coin already.
  const buying = coins
    ? [...new Map(steps.flatMap((s, i) => ((s.kind === "buy" || s.kind === "dip") && chosen(i) && !chosen(i)!.crux ? [[`${chosen(i)!.chain}:${chosen(i)!.address}`, chosen(i)!] as const] : []))).values()]
    : [];
  const checks = useQuery({
    queryKey: ["plan-buy-checks", buying.map((c) => `${c.chain}:${c.address}`).join()],
    enabled: buying.length > 0 && !auto,
    staleTime: 5 * 60_000,
    queryFn: async () => Promise.all(buying.map(async (c) => ({ coin: c, check: await buyCheckOf(c.chain, c.address) }))),
  });
  const [ackWarnings, setAckWarnings] = useState(false);
  const blocked = (checks.data ?? []).flatMap((x) => x.check.blocks.map((b) => `Crux won't buy ${x.coin.symbol}: ${b.charAt(0).toLowerCase()}${b.slice(1)}.`));
  const missed = (checks.data ?? []).flatMap((x) => (x.check.missed ? [`${x.coin.symbol}: ${x.check.missed}.`] : []));
  const warned = (checks.data ?? []).flatMap((x) => x.check.warnings.map((w) => `${x.coin.symbol}: ${w}`));
  const checking = buying.length > 0 && !auto && checks.isLoading;

  // Ask Crux plans (docs/ask-crux-desk-phase1.md), on when the server says so: a single confirmed buy of a coin that
  // isn't a Crux launch gets a Desk Check and, unless "No plan" is picked, exits armed from the real fill.
  const askPlans = useAskCruxPlans();
  // A "No plan" buy is watched only for the coach (its alerts need the entry); with the coach off it stays a plain buy.
  const coachOn = useAskCruxCoach();
  const first = steps[0];
  const firstCoin = chosen(0);
  // One buy of a coin that isn't a Crux launch gets the Desk Check and a plan (exits armed from the fill) on every chain
  // Crux trades, Robinhood Chain and Elysium included (2026-12-16).
  const deskEligible = askPlans && !auto && steps.length === 1 && first.kind === "buy" && firstCoin !== undefined && !firstCoin.crux;
  const planEligible = deskEligible;
  const buyUsd = first.kind === "buy" ? first.usd : 0;
  const [planChoice, setPlanChoice] = useState<PlanChoice>("balanced");
  const desk = useDeskCheck(deskEligible ? firstCoin!.chain : null, deskEligible ? firstCoin!.address : null, buyUsd, deskEligible);
  const deskRed = deskEligible && desk.data?.level === "red";
  const placePlan = usePlacePlan();
  const [planNote, setPlanNote] = useState<Outcome | null>(null);
  const planSent = useRef(false);
  const missingStop =
    askPlans && !auto && steps.some((s) => s.kind === "buy") && steps.some((s) => s.kind === "takeProfit" || s.kind === "trailing") && !steps.some((s) => s.kind === "stopLoss");

  // The daily loss limit: once today's net loss reaches it, new buys stop (sells and exits on held coins still run).
  const lossBlocked = steps.some((s) => s.kind === "buy" || s.kind === "dip") ? lossLimitBlock(positions.limits) : null;
  const problems = coins ? [...planProblems(steps, steps.map((_, i) => chosen(i))), ...blocked, ...(lossBlocked ? [lossBlocked] : [])] : [];
  const canRun = coins !== null && problems.length === 0 && crux.loggedIn && !checking && !deskRed && (auto || warned.length === 0 || ackWarnings);
  // The step running now. A scan's buy starts as soon as its coin is set (the scan itself was confirmed).
  const active = running !== null ? running : auto && canRun && outcomes.length === 0 ? 0 : null;
  const done = active === null && outcomes.length > 0;

  useEffect(() => {
    onBusy(active !== null);
  }, [active, onBusy]);

  // The buy landed: hand its plan to the server once, with what actually filled.
  const firstOutcome = outcomes[0];
  useEffect(() => {
    if (!planEligible || (planChoice === "none" && !coachOn) || !firstOutcome?.ok || planSent.current || !firstCoin) return;
    planSent.current = true;
    const entryTx = firstOutcome.entryTx;
    const preset = planChoice;
    const coin = firstCoin;
    Promise.resolve()
      .then(() => {
        if (!entryTx) throw new Error("I couldn't find the buy's transaction.");
        const plan =
          preset === "none" ? watchPlan(coin.chain, coin.address, buyUsd) : preset === "testFloor" ? testFloorPlan(coin.chain, coin.address, buyUsd) : presetPlan(preset, coin.chain, coin.address, buyUsd);
        // Why it was bought, in the card's own words, kept with the plan (with the Desk Check's measurements).
        return placePlan(plan, entryTx, coin.symbol, steps.map((s) => describeStep(s, coin.symbol)).join("; ").slice(0, 200));
      })
      .then(
      () =>
        setPlanNote(
          preset === "none"
            ? { ok: true, text: "Crux is watching it for you. Nothing sells unless you say so." }
            : { ok: true, text: `Plan set: ${preset === "testFloor" ? TEST_FLOOR_NAME : PRESET_NAMES[preset]}. Crux watches the price and sells for you, even with this page closed.` }),
      // Watching a No plan buy is a bonus: if it can't be set (5 already watched), say nothing.
      (e: Error) => preset !== "none" && setPlanNote({ ok: false, text: `Bought, but couldn't set the plan: ${e.message.split("\n")[0]} Set exits on the coin's page.` }),
    );
  }, [planEligible, planChoice, coachOn, firstOutcome, firstCoin, buyUsd, placePlan, steps]);

  useEffect(() => {
    outcomes.forEach((o, i) => {
      if (!o?.ok || steps[i]?.kind !== "buy" || popped.current.has(i)) return;
      popped.current.add(i);
      const c = coins?.[i]?.[pick[i]];
      if (c) setBought(c);
    });
  }, [outcomes, steps, coins, pick]);

  // A card left open goes stale fast on a minutes-old coin: Confirm re-runs a check older than 30 s first, and stops if
  // the coin got worse (blocked, a new warning sign, or a red Desk Check), so the trader reads the card again.
  const [rechecking, setRechecking] = useState(false);
  const [recheckNote, setRecheckNote] = useState<string | null>(null);
  const confirm = async () => {
    const old = (q: { data?: unknown; dataUpdatedAt: number }) => q.data !== undefined && Date.now() - q.dataUpdatedAt > 30_000;
    const redoChecks = buying.length > 0 && !auto && old(checks);
    const redoDesk = deskEligible && old(desk);
    if (redoChecks || redoDesk) {
      const seen = new Set(warned);
      setRechecking(true);
      setRecheckNote(null);
      const [c, d] = await Promise.all([redoChecks ? checks.refetch() : null, redoDesk ? desk.refetch() : null]);
      setRechecking(false);
      if (c?.isError || d?.isError) {
        setRecheckNote("I couldn't check the coin again just now. Press Confirm to try again.");
        return;
      }
      const fresh = c?.data ?? [];
      const newWarnings = fresh.flatMap((x) => x.check.warnings.map((w) => `${x.coin.symbol}: ${w}`)).filter((w) => !seen.has(w));
      if (fresh.some((x) => x.check.blocks.length > 0) || newWarnings.length > 0 || d?.data?.level === "red") {
        if (newWarnings.length > 0) setAckWarnings(false);
        setRecheckNote("I checked the coin again and something changed since this card opened. Read it again before you confirm.");
        return;
      }
    }
    setRecheckNote(null);
    setOutcomes([]);
    setRunning(0);
  };

  const onStepDone = useCallback(
    (i: number, o: Outcome) => {
      setOutcomes((prev) => {
        const next = [...prev];
        next[i] = o;
        return next;
      });
      // A failed step stops the rest (a take profit after a buy that didn't happen would be wrong).
      setRunning(o.ok && i + 1 < steps.length ? i + 1 : null);
    },
    [steps.length],
  );

  // The popup closes first (it keeps this plan): the login window can't be seen over it.
  const logIn = () => {
    window.dispatchEvent(new Event(CLOSE_DESK_EVENT));
    crux.login();
  };

  if (missing) return <NotFound word={missing} onMissingCoin={onMissingCoin} />;
  if (error) return <p className="text-down">{error}</p>;
  if (!coins) return <p className="text-muted">Finding the coins…</p>;
  if (cancelled) return <p className="text-muted">Cancelled. Nothing was traded.</p>;

  return (
    // A plan that went through glows emerald once (the fill receipt); the popup says what was bought.
    <div className={done && outcomes.every((o) => o?.ok) ? "fill-pulse rounded-lg" : undefined}>
      {bought && <BoughtPopup coin={bought} onClose={() => setBought(null)} />}
      {summary && summaryCoin && (
        // One coin's buy plan at a glance: the coin, its chain and price, then size / take profit / stop.
        <div className="mb-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[26px] font-medium leading-tight tracking-[-0.03em] text-bright">{summaryCoin.symbol}</p>
              <p className="text-[14px] text-muted">{`${summaryStock ? `${summaryStock.name} ${summaryStock.etf ? "ETF token" : "stock token"} on ` : summaryCoin.crux ? "Crux launch on " : "on "}${CHAIN_NAME[summaryCoin.chain]}`}</p>
            </div>
            {summaryCoin.price !== undefined && <p className="shrink-0 pt-1.5 text-[16px] text-chrome">{fmtPrice(summaryCoin.price)}</p>}
          </div>
          {summaryStock && <p className="mt-2 text-[13px] text-muted">{`It follows ${summaryStock.name}'s price. It isn't the ${summaryStock.etf ? "fund" : "share"} itself.`}</p>}
          <dl className="mt-4 grid grid-cols-3 gap-2">
            {(
              [
                ["Buy", summary.size, "text-chrome"],
                ["Take profit", summary.take, summary.take === "Not set" ? "text-dim" : summary.bigTake ? "text-gold" : "text-up"],
                ["Stop loss", summary.stop, summary.stopSet ? "text-down" : "text-gold"],
              ] as const
            ).map(([k, v, tone]) => (
              <div key={k} className="rounded-2xl bg-tint/[0.05] px-3.5 py-3">
                <dt className="text-[13px] text-muted">{k}</dt>
                <dd className={`mt-0.5 text-[16px] font-medium leading-snug ${tone}`}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <p className="text-[13px] text-muted">{done ? "Done" : active !== null ? "Working…" : "Here's what I'll do"}</p>
      <ol className="mt-2 space-y-3">
        {steps.map((s, i) => {
          const c = chosen(i);
          const o = outcomes[i];
          // The coin and its picker once: later steps on the same coin follow the first.
          const first = s.kind !== "wait" && steps.findIndex((t) => t.kind !== "wait" && t.coin === s.coin) === i;
          return (
            <li key={i}>
              <div className="flex items-start justify-between gap-3">
                <span>
                  {i + 1}. {describeStep(s, c?.symbol, entryBefore(i) ?? (s.kind === "takeProfit" && c && holdsWithRecord(c) ? "buy" : undefined))}
                </span>
                {c && first && !(summary && summaryCoin) && <span className="shrink-0 rounded-full bg-tint/[0.08] px-2.5 py-0.5 text-[12px] text-muted">{c.crux ? "Crux launch" : CHAIN_NAME[c.chain]}</span>}
              </div>
              {c && first && !o && (
                <p className="mt-0.5 text-[12px] text-muted">
                  Coin: <CoinLink coin={c} />
                </p>
              )}
              {first && coins[i].length > 1 && active === null && !done && (
                <label className="mt-1 flex items-center gap-2 text-[12px] text-muted">
                  <span className="shrink-0">Not this one?</span>
                  <select
                    value={pick[i]}
                    onChange={(e) => {
                      const next = [...pick];
                      // The same coin word picks the same coin in every step.
                      steps.forEach((t, j) => t.kind !== "wait" && t.coin === s.coin && (next[j] = Number(e.target.value)));
                      setPick(next);
                    }}
                    className="h-9 min-w-0 max-w-full flex-1 truncate rounded-lg bg-tint/[0.08] px-2 text-[13px] text-chrome sm:flex-none"
                  >
                    {coins[i].map((x, j) => (
                      <option key={`${x.chain}:${x.address}`} value={j}>
                        {x.symbol} on {CHAIN_NAME[x.chain]}
                        {x.name ? ` (${x.name})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {o && (
                <p className={`mt-1 text-[13px] ${o.ok ? "text-up" : "text-down"}`}>
                  {o.text}
                  {o.link && (
                    <a href={o.link} target="_blank" rel="noreferrer" className="ml-2 underline">
                      receipt
                    </a>
                  )}
                  {o.ok && s.kind === "buy" && c && (
                    <Link href={coinHref(c)} onClick={() => window.dispatchEvent(new Event(CLOSE_DESK_EVENT))} className="ml-2 font-medium underline">
                      Open ${c.symbol}
                    </Link>
                  )}
                </p>
              )}
              {/* The step's runner: mounted while the card shows, so a buy is readied before Confirm. */}
              {!done &&
                (s.kind === "wait" ? (
                  <WaitRunner seconds={s.seconds} go={active === i} onDone={(o2) => onStepDone(i, o2)} />
                ) : (
                  c && (
                    <Runner
                      step={s}
                      coin={c}
                      go={active === i}
                      onDone={(o2) => onStepDone(i, o2)}
                      wantEntry={planEligible && (planChoice !== "none" || coachOn)}
                      deskUsd={deskEligible ? buyUsd : undefined}
                      slippageBps={slippageBps}
                      afterDip={dipBefore(i) >= 0 ? (outcomes[dipBefore(i)]?.orderId ?? null) : undefined}
                      fromEntry={s.kind === "takeProfit" && entryBefore(i) === undefined}
                    />
                  )
                ))}
            </li>
          );
        })}
      </ol>
      {slippagePct !== undefined && <p className="mt-2 text-[13px] text-muted">{`The price can move up to ${slippagePct}% on each trade in this plan while it fills.`}</p>}
      {planEligible && (
        <TradePlanSection
          choice={planChoice}
          onChoice={setPlanChoice}
          desk={desk.data}
          deskLoading={desk.isLoading}
          deskError={desk.isError}
          locked={active !== null || done}
          showDesk={crux.loggedIn}
        />
      )}
      {deskEligible && !planEligible && crux.loggedIn && (
        <div className="mt-3">
          <DeskBanner desk={desk.data} loading={desk.isLoading} error={desk.isError} />
        </div>
      )}
      {planNote && <p className={`mt-2 text-[13px] ${planNote.ok ? "text-up" : "text-gold"}`}>{planNote.text}</p>}
      {missingStop && active === null && !done && <p className="mt-3 text-[13px] text-gold">No stop-loss set. Add a floor, e.g. &quot;stop loss 25%&quot;, so a fall is capped.</p>}
      {problems.length > 0 && (
        <ul className="mt-3 space-y-1">
          {problems.map((p) => (
            <li key={p} className="text-[13px] text-down">
              {p}
            </li>
          ))}
        </ul>
      )}
      {checking && <p className="mt-3 text-[13px] text-dim">{"Checking the coin's safety…"}</p>}
      {!auto && warned.length > 0 && active === null && !done && (
        <div className="mt-3 rounded-2xl bg-gold/10 p-4 text-[14px]">
          <p className="text-[14px] font-medium text-gold">Safety check: {warned.length} warning sign{warned.length === 1 ? "" : "s"}</p>
          <ul className="mt-1.5 space-y-1 leading-snug text-chrome">
            {warned.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <label className="mt-3 flex min-h-10 items-center gap-2.5 text-chrome">
            <input type="checkbox" checked={ackWarnings} onChange={(e) => setAckWarnings(e.target.checked)} />
            {"I've seen the warning signs and want to buy anyway"}
          </label>
        </div>
      )}
      {!auto && !checking && buying.length > 0 && warned.length === 0 && blocked.length === 0 && active === null && !done && (
        <p className="mt-4 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
          {missed.length > 0 ? (
            <span className="text-gold">No warning signs in what could be read. {missed.join(" ")}</span>
          ) : (
            <span className="font-medium text-up">Safety check: no warning signs.</span>
          )}
          No check can rule out a rug, so size your buy.
        </p>
      )}
      {recheckNote && active === null && !done && <p className="mt-3 text-[13px] text-gold">{recheckNote}</p>}
      {done && onCommand && outcomes.every((o) => o?.ok) && <Choices options={nextSteps(steps, steps.map((_, i) => chosen(i)))} onCommand={onCommand} />}
      {active === null && !done && !auto && (
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            disabled={crux.loggedIn && (!canRun || rechecking)}
            onClick={() => (crux.loggedIn ? void confirm() : logIn())}
            className={buttonClass("primary", "md", "flex-1 !text-[16px]")}
          >
            {!crux.loggedIn ? "Log in to trade" : rechecking ? "Checking again…" : "Confirm"}
          </button>
          <button type="button" onClick={() => setCancelled(true)} className={buttonClass("outline", "md", "!bg-tint/[0.08] hover:!bg-tint/[0.14]")}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Finding a coin by its rules. "Buy a coin which…" (rule.watch false): every chain is searched once, right away, and
 * the best match is shown to confirm like any trade (with its buy check); none → "Keep looking" turns it into a watch.
 * "Scan / watch for 30 min": confirmed once, then the coins are re-read every 20 s while this page is open, the first
 * that passes is bought (at most one), and the exits are set as price orders (those keep running with the page closed).
 */
function ScanCard({
  rule,
  onBusy,
  onCommand,
  onMissingCoin,
  onCoin,
}: {
  rule: ScanRule;
  onBusy: (on: boolean) => void;
  onCommand: OnCommand;
  onMissingCoin: (word: string) => void;
  onCoin?: (coin: string) => void;
}) {
  const crux = useCruxAccount();
  // Strict (default) or Relaxed checks: said in the prompt or picked here, with a warning, before anything starts.
  const [relaxed, setRelaxed] = useState(!!rule.relaxed);
  const scanRule = useMemo(() => scanRuleFor(rule, relaxed), [rule, relaxed]);
  const [watching, setWatching] = useState(rule.watch);
  const [phase, setPhase] = useState<"confirm" | "searching" | "none" | "scanning" | "found" | "timeout" | "stopped" | "server">(rule.watch ? "confirm" : "searching");
  // Watching runs on Crux's server when it can (the page may close); else in this page, as before.
  const serverOn = useServerScansOn();
  const server = useServerScans(phase === "server");
  const [serverId, setServerId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const serverScan = serverId ? (server.scans?.find((x) => x.id === serverId) ?? null) : null;
  const handOver = async (minutes: number) => {
    setStartError(null);
    try {
      const s = await server.start({ ...scanRule, watch: true, minutes });
      setServerId(s.id);
      setWatching(true);
      setPhase("server");
    } catch (e) {
      setStartError((e as Error).message.split("\n")[0]);
    }
  };
  const [checked, setChecked] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [found, setFound] = useState<FoundCoin | null>(null);
  const [buying, setBuying] = useState(false);
  const onCoinRef = useRef(onCoin);
  useEffect(() => {
    onCoinRef.current = onCoin;
  });

  const serverWatching = phase === "server" && (!serverScan || serverScan.status === "watching" || serverScan.status === "buying");
  useEffect(() => {
    onBusy(phase === "scanning" || phase === "searching" || buying || serverWatching);
  }, [phase, buying, onBusy, serverWatching]);
  // A coin the server's scan bought becomes "it" for the next message.
  const boughtCoin = serverScan?.coin?.address;
  useEffect(() => {
    if (boughtCoin) onCoinRef.current?.(boughtCoin);
  }, [boughtCoin]);

  useEffect(() => {
    if (phase !== "scanning" && phase !== "searching") return;
    const once = phase === "searching";
    let live = true;
    const seen = new Set<string>();
    // Base/BNB coins whose code showed warning signs (or isn't checked yet): not asked again this scan.
    const refused = new Set<string>();
    void (async () => {
      while (live) {
        const t = Date.now();
        let hit: FoundCoin | null = null;
        // Every chain's list asked at once (each was asked only after the last one answered); still checked in order.
        const evmNet = (chain: string) => (chain === "bnb" ? "bsc" : chain === "robinhood" ? "robinhood" : chain === "elysium" ? "elysium" : "base") as "bsc" | "base" | "robinhood" | "elysium";
        const solList = rule.chains.includes("solana") ? scanSolana() : null;
        const evmLists = new Map(rule.chains.filter((c) => c !== "solana").map((c) => [c, scanEvmCoins(evmNet(c)).catch(() => [])] as const));
        for (const chain of rule.chains) {
          if (hit || !live) break;
          if (chain === "solana") {
            const list = (await solList) ?? [];
            list.forEach((c) => seen.add(c.mint));
            const s = pickScanCoin(list, scanRule, t);
            if (s) hit = { chain: "solana", address: s.mint, symbol: s.symbol, name: s.name, price: s.price, liquidity: s.liquidity };
          } else {
            const network = evmNet(chain);
            const list = (await evmLists.get(chain)) ?? [];
            list.forEach((c) => seen.add(c.address.toLowerCase()));
            // The most traded first; their code is checked (GoPlus) before one is bought.
            const top = evmCandidates(list, scanRule, t, refused).slice(0, 5);
            // "Is it a Crux launch" for every candidate at once, alongside the code check (it was read one coin at a time).
            const crux = Promise.all(top.map((c) => (chain === "base" ? isCruxV4Coin(c.address).catch(() => false) : false)));
            // Elysium has no GoPlus: the server's own reading (the one its Desk scans use).
            const safety: Record<string, ScanSafety | null> = top.length
              ? network === "elysium"
                ? await relay<{ safety: Record<string, ScanSafety | null> }>("/v1/scan-safety", { chain: "elysium", coins: top.map((c) => c.address) }).then((r) => r.safety).catch(() => ({}))
                : await evmSafety(network, top.map((c) => c.address)).catch(() => ({}) as Record<string, null>)
              : {};
            const cruxOf = await crux;
            for (const [i, c] of top.entries()) {
              const s = safety[c.address.toLowerCase()];
              // Every check known and passed: no warning signs, enough holders, its pool money locked, a small creator
              // share (unknown is a no: lib/coinScan evmSafetyRefusal). Crux's own launches: their pool is Crux-locked.
              const cruxLaunch = cruxOf[i] ?? false;
              if (evmSafetyRefusal(s, cruxLaunch, scanRule.relaxed) === null && evmAskedRefusal(s, scanRule) === null) {
                hit = { chain, address: c.address, symbol: c.symbol, name: c.name, price: c.price, liquidity: c.liquidity };
                break;
              }
              if (s) refused.add(c.address.toLowerCase());
            }
          }
        }
        if (!live) return;
        setChecked(seen.size);
        if (hit) {
          setFound(hit);
          onCoinRef.current?.(hit.address);
          setPhase("found");
          return;
        }
        // Finding now: one look across every chain, then the answer.
        if (once) {
          setPhase("none");
          return;
        }
        if (t >= endsAt) {
          setPhase("timeout");
          return;
        }
        await new Promise((r) => setTimeout(r, Math.min(SCAN_EVERY_MS, endsAt - t)));
      }
    })();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      live = false;
      clearInterval(tick);
    };
  }, [phase, scanRule, endsAt]);

  const problems = [rule.usd > BETA_MAX_BUY ? `During the beta, one buy can be at most $${BETA_MAX_BUY}.` : null, !crux.loggedIn ? "Log in first: I trade from your Crux balance." : null, rule.dipPct && !serverOn ? "Buying on a dip runs on Crux’s server, which is off right now. Try again in a minute." : null].filter((x): x is string => x !== null);
  const left = Math.max(0, Math.ceil((endsAt - now) / 60_000));
  const steps: CommandStep[] = found
    ? [
        { kind: "buy", coin: found.address, usd: rule.usd },
        ...(scanRule.takeProfit ? [{ kind: "takeProfit", coin: found.address, multiple: scanRule.takeProfit, pct: 100 } as const] : []),
        ...(scanRule.stopLossPct ? [{ kind: "stopLoss", coin: found.address, dropPct: scanRule.stopLossPct, pct: 100 } as const] : []),
      ]
    : [];

  return (
    <div>
      <p className="text-[13px] text-muted">{watching ? "Scan" : "Find a coin"}</p>
      <ul className="mt-2 space-y-1">
        {describeScan({ ...scanRule, watch: watching }, serverOn).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] text-muted">{relaxed ? SCAN_RELAXED_TEXT : SCAN_SAFETY_TEXT}</p>
      {rule.everyChainWithoutGrad && (phase === "confirm" || phase === "none") && (
        <div className="mt-2 rounded-2xl bg-tint/[0.05] p-2 text-[13px] text-muted">
          <p>
            Only Solana here: “about to graduate” means a pump.fun curve, which only Solana coins have. On Base, BNB Chain, Robinhood Chain and Elysium, coins trade on a normal pool from launch (BNB Chain&apos;s four.meme curve coins can&apos;t be bought until they graduate).
          </p>
          <Choices options={[{ label: "Every chain, without “about to graduate”", command: rule.everyChainWithoutGrad }]} onCommand={onCommand} />
        </div>
      )}
      {(phase === "confirm" || phase === "none") && (
        <div className="mt-2">
          <div className="flex gap-2" role="group" aria-label="Safety checks">
            {([["Strict", false], ["Relaxed", true]] as const).map(([label, on]) => (
              <button
                key={label}
                type="button"
                aria-pressed={relaxed === on}
                onClick={() => {
                  setRelaxed(on);
                  // A "find it now" answer that found nothing looks again with the new checks.
                  if (phase === "none" && relaxed !== on) setPhase("searching");
                }}
                className={pickClass(relaxed === on)}
              >
                {label === "Strict" ? "Strict checks" : "Relaxed checks"}
              </button>
            ))}
          </div>
          {relaxed && <p className="mt-2 text-[13px] text-down">{RELAXED_WARNING}</p>}
          {rule.chains.includes("elysium") && <p className="mt-2 text-[13px] text-down">{ELYSIUM_LOCK_NOTE}</p>}
        </div>
      )}
      {phase === "confirm" && (
        <>
          {problems.map((p) => (
            <p key={p} className="mt-2 text-[13px] text-down">
              {p}
            </p>
          ))}
          <button
            type="button"
            disabled={problems.length > 0}
            onClick={() => {
              if (serverOn) return void handOver(rule.minutes);
              setEndsAt(Date.now() + rule.minutes * 60_000);
              setNow(Date.now());
              setPhase("scanning");
            }}
            className={buttonClass("primary", "md", "mt-4 w-full !text-[15px]")}
          >
            {serverOn ? "Start scanning (runs on Crux, even with this page closed)" : "Start scanning"}
          </button>
          {startError && <p className="mt-2 text-[13px] text-down">{startError}</p>}
        </>
      )}
      {phase === "scanning" && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-[14px] text-chrome">
            Scanning… {checked} coins checked · {left} min left · none passed yet
          </p>
          <button type="button" onClick={() => setPhase("stopped")} className={buttonClass("outline", "sm")}>
            Stop
          </button>
        </div>
      )}
      {phase === "searching" && <p className="mt-3 text-[14px] text-chrome">{`Looking at ${checked || "the"} coins on every chain…`}</p>}
      {phase === "none" && (
        <div className="mt-3">
          <p className="text-[13px]">{`Nothing matches right now (${checked} coins checked). I didn't buy anything.`}</p>
          {!rule.showOnly && (
          <button
            type="button"
            disabled={problems.length > 0}
            onClick={() => {
              if (serverOn) return void handOver(60);
              setWatching(true);
              setEndsAt(Date.now() + 60 * 60_000);
              setNow(Date.now());
              setPhase("scanning");
            }}
            className={buttonClass("outline", "sm", "mt-2 w-full")}
          >
            {`Keep looking for 1 hour and buy the first match with $${rule.usd}`}
          </button>
          )}
        </div>
      )}
      {phase === "none" && startError && <p className="mt-2 text-[13px] text-down">{startError}</p>}
      {phase === "server" && <ServerScanStatus scan={serverScan} onStop={() => serverId && void server.stop(serverId)} />}
      {phase === "timeout" && <p className="mt-3 text-[13px] text-muted">{"Time's up: no coin passed the rules, so I didn't buy anything."}</p>}
      {phase === "stopped" && <p className="mt-3 text-[13px] text-muted">Stopped. Nothing was bought.</p>}
      {/* Show only: the coin's card (its numbers, safety check and buy buttons); nothing is bought. */}
      {phase === "found" && found && rule.showOnly && (
        <div className="mt-3">
          <p className="text-[13px]">
            Best match right now: <CoinLink coin={found} /> on {CHAIN_NAME[found.chain]}
            {found.liquidity ? ` (pool ${fmtCompact(found.liquidity)})` : ""}. Nothing bought.
          </p>
          <div className="mt-2">
            <CoinCard query={found.address} chain={found.chain} onCommand={onCommand} onMissingCoin={onMissingCoin} />
          </div>
        </div>
      )}
      {phase === "found" && found && !rule.showOnly && (
        <div className="mt-3 rounded-2xl bg-tint/[0.05] p-3">
          <p className="text-[13px]">
            {watching ? "Found " : "Best match right now: "}
            <CoinLink coin={found} /> on {CHAIN_NAME[found.chain]}
            {found.liquidity ? ` (pool ${fmtCompact(found.liquidity)})` : ""}.{watching ? " Buying now." : " Check it and confirm to buy."}
          </p>
          <div className="mt-2">
            <PlanCard steps={steps} preset={found} auto={watching} onBusy={setBuying} slippagePct={relaxed ? RELAXED_SLIPPAGE_PCT : undefined} />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A suggested coin as a link to its own page (new tab, so the card and its Confirm stay put), with the start and end
 * of its address: the trader can look at it, and make sure it's the right coin, before buying.
 */
function CoinLink({ coin, className = "" }: { coin: { chain: string; address: string; symbol?: string; crux?: boolean }; className?: string }) {
  const short = `${coin.address.slice(0, 4)}…${coin.address.slice(-4)}`;
  return (
    <a href={coinHref(coin)} target="_blank" rel="noreferrer" title="Open this coin's page in a new tab" className={`font-medium underline decoration-line-2 underline-offset-2 hover:text-chrome ${className}`}>
      {coin.symbol ? `$${coin.symbol}` : short}
      <span className="ml-1 font-mono text-[12px] font-normal text-dim">{coin.symbol ? short : ""} ↗</span>
    </a>
  );
}

/** "Last look: 312 coins. Skipped: 200 too old, 90 not enough trading, 3 too few holders, and 2 more." */
export function lastLookLine(look: ServerScan["lastLook"]): string | null {
  if (!look || look.coins === 0) return null;
  const top = look.skipped.slice(0, 3).map((s) => `${s.count} ${s.reason}`);
  const rest = look.skipped.slice(3).reduce((n, s) => n + s.count, 0);
  if (top.length === 0) return `Last look: ${look.coins} coins.`;
  return `Last look: ${look.coins} coins. Skipped: ${top.join(", ")}${rest > 0 ? `, and ${rest} more` : ""}.`;
}

/** A scan Crux's server runs: how it's going, what it bought, or why it ended (refreshed every 10 s). */
function ServerScanStatus({ scan, onStop }: { scan: ServerScan | null; onStop: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const [askStop, setAskStop] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);
  if (!scan) return <p className="mt-3 text-[14px] text-chrome">Handing the scan to Crux…</p>;
  const chainWord = (c: string) => (c === "solana" ? "Solana" : c === "bnb" ? "BNB Chain" : c === "robinhood" ? "Robinhood Chain" : c === "elysium" ? "Elysium" : "Base");
  const page = scan.coin ? coinHref(scan.coin) : null;
  switch (scan.status) {
    case "watching":
    case "buying": {
      const left = Math.max(0, Math.ceil((scan.endsAt - now) / 60_000));
      return (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[14px] text-chrome">
              {scan.status === "buying" ? `Found ${scan.coin?.symbol ?? "a coin"}: buying…` : `Crux is scanning · ${scan.looked} coins checked · ${left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`} left`}
            </p>
            {scan.status === "watching" && !askStop && (
              // Easy to take for "close this card": the scan keeps running with the page closed, so ask first.
              // Asked in the page, not with window.confirm, which freezes the whole page while it's open.
              <button type="button" onClick={() => setAskStop(true)} className={buttonClass("outline", "sm")}>
                Stop scanning
              </button>
            )}
          </div>
          {scan.status === "watching" && askStop && (
            <div className="mt-2 rounded-2xl bg-tint/[0.05] p-3">
              <p className="text-[13px] text-chrome">Stop this scan? Crux will stop looking and won&apos;t buy anything. To keep it running, just close this window instead.</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => { setAskStop(false); onStop(); }} className={buttonClass("outline", "sm", "border-down/60 text-down hover:border-down")}>
                  Yes, stop it
                </button>
                <button type="button" onClick={() => setAskStop(false)} className={buttonClass("outline", "sm")}>
                  Keep scanning
                </button>
              </div>
            </div>
          )}
          {scan.status === "watching" && lastLookLine(scan.lastLook) && <p className="mt-1 text-[12px] text-chrome/80">{lastLookLine(scan.lastLook)}</p>}
          <p className="mt-1 text-[12px] text-muted">You can close this page: Crux keeps looking and tells you when it buys.</p>
        </div>
      );
    }
    case "bought":
      return (
        <div className="mt-3 rounded-2xl bg-tint/[0.05] p-3 text-[13px]">
          <p className="text-up">
            Bought ${scan.bought?.usd ?? scan.rule.usd} of {scan.coin?.symbol} on {chainWord(scan.coin?.chain ?? "")}
            {scan.bought ? ` at about ${fmtPrice(scan.bought.price)}` : ""}.
          </p>
          {scan.exits && scan.exits.length > 0 && <p className="mt-1 text-muted">Then: {scan.exits.join(", ")}. Crux does it, even with this page closed.</p>}
          {page && (
            <a href={page} className="mt-1 inline-block text-[13px] underline">
              Open {scan.coin?.symbol}
            </a>
          )}
        </div>
      );
    case "expired":
      return (
        <div className="mt-3 text-[13px] text-muted">
          <p>{"Time's up: no coin passed your rules and the safety checks, so nothing was bought."}</p>
          {lastLookLine(scan.lastLook) && <p className="mt-1 text-[12px]">{lastLookLine(scan.lastLook)}</p>}
        </div>
      );
    case "stopped":
      return <p className="mt-3 text-[13px] text-muted">Stopped. Nothing was bought.</p>;
    case "failed":
      return <p className="mt-3 text-[13px] text-down">{`The scan stopped: ${scan.error ?? "the buy didn't go through"}.`}</p>;
  }
}

/** One of several choices: the picked one is white, so the orange button stays the one thing to do. */
const pickClass = (on: boolean) => `inline-flex h-10 items-center rounded-full px-4 text-[14px] font-medium transition-colors ${on ? "bg-chrome text-void" : "bg-tint/[0.08] text-chrome hover:bg-tint/[0.14]"}`;

const ignoreBusy = () => undefined;

type CopyEvent = { id: number; text: string; tone: "info" | "skip"; steps?: CommandStep[]; coin?: FoundCoin };

/**
 * Copy-trading a wallet on any chain: confirmed once, then the wallet is read every few seconds while this page is open
 * (lib/walletCopy: Solana holdings, or the server's read of a 0x wallet's swaps on Base, BNB Chain and Robinhood Chain).
 * Each coin it buys that passes the safety checks is bought for the trader, with the exits: sold when the wallet sells
 * it, and/or price orders (those keep running with the page closed). One copied coin at a time by default: its other
 * buys are skipped while that coin is held; once it's sold (or its buy didn't go through), the next buy is copied.
 */
/** Copy trading Crux's server runs: what it's done so far (refreshed every 10 s), and stopping it (asked first). */
function ServerCopyStatus({ copy, onStop }: { copy: ServerCopy | null; onStop: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const [askStop, setAskStop] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);
  if (!copy) return <p className="mt-3 text-[14px] text-chrome">Handing it to Crux…</p>;
  const left = Math.max(0, Math.ceil((copy.endsAt - now) / 60_000));
  const watching = copy.status === "watching";
  return (
    <div className="mt-3">
      {watching ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[14px] text-chrome">
            Crux is watching {shortWallet(copy.rule.wallet)} · {copy.reads} checks · {left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`} left
          </p>
          {!askStop && (
            <button type="button" onClick={() => setAskStop(true)} className={buttonClass("outline", "sm")}>
              Stop copying
            </button>
          )}
        </div>
      ) : (
        <p className="text-[13px] text-muted">{copy.status === "stopped" ? "Stopped." : copy.status === "done" ? "Done: it copied every coin you set." : copy.status === "expired" ? "Time's up." : "Stopped."} Coins already bought keep their take profit and stop loss.</p>
      )}
      {watching && askStop && (
        <div className="mt-2 rounded-2xl bg-tint/[0.05] p-3">
          <p className="text-[13px] text-chrome">Stop copying? Crux won&apos;t buy any more of this wallet&apos;s coins. Coins already bought keep their take profit and stop loss. To keep it running, just close this window instead.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => { setAskStop(false); onStop(); }} className={buttonClass("outline", "sm", "border-down/60 text-down hover:border-down")}>
              Yes, stop it
            </button>
            <button type="button" onClick={() => setAskStop(false)} className={buttonClass("outline", "sm")}>
              Keep copying
            </button>
          </div>
        </div>
      )}
      {copy.copied.filter((c) => c.status !== "failed").length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {copy.copied.filter((c) => c.status !== "failed").map((c) => (
            <li key={`${c.chain}:${c.address}`} className="flex items-center justify-between gap-3 rounded-2xl bg-tint/[0.05] px-3 py-2 text-[13px]">
              <a href={coinHref({ chain: c.chain, address: c.address })} className="font-medium text-chrome underline-offset-2 hover:underline">
                ${c.symbol}
              </a>
              <span className="text-muted">{c.status === "buying" ? "buying…" : c.status === "held" ? "holding" : "sold"}</span>
            </li>
          ))}
        </ul>
      )}
      {copy.events.length > 1 && (
        <ul className="mt-3 space-y-1 text-[13px] text-muted">
          {copy.events.slice(-6).reverse().map((e) => (
            <li key={`${e.at}-${e.text}`}>
              <span className="text-dim">{new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span> {e.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Copies have no automatic safety stop to drop and keep their usual price move, so only the rug risk is said. */
const COPY_DEGEN_TEXT =
  "Each coin is checked first (degen): only the traps you can't sell out of. Nobody can print more or freeze coins, no warning signs in its code on Base and BNB Chain, the creator holds under 20%. Any pool size and holder count; a brand-new pump.fun coin is bought before it's even listed.";
const COPY_DEGEN_WARNING = "Degen: buys in a coin's first minutes, before pools, holders or trading can be judged. Most of these coins go to zero; set a take profit and stop loss, and only use money you can lose. Buys fill even if the price moves up to 50%.";
const COPY_RELAXED_WARNING = "Relaxed checks: smaller pools, fewer holders, bot-like trading and coins mid-spike get through. Higher rug risk. Only use money you can lose.";

/** "$20k", "1.5m", "200": dollars typed in a form box; undefined when empty; NaN when unreadable. Pure. */
function dollarsIn(text: string): number | undefined {
  const t = text.trim().toLowerCase().replace(/[$,\s]/g, "");
  if (!t) return undefined;
  const m = t.match(/^(\d+(?:\.\d+)?)([kmb])?$/);
  return m ? Number(m[1]) * (m[2] === "b" ? 1e9 : m[2] === "m" ? 1e6 : m[2] === "k" ? 1e3 : 1) : NaN;
}

/**
 * A market cap box: no coin trades at a $20 market cap, so a number under 1,000 means thousands ("20" is $20k; live
 * 2026-12-05: a copy started with "under 20, over 7" read as $20 and $7 and could never buy).
 */
function capIn(text: string): number | undefined {
  const v = dollarsIn(text);
  return v !== undefined && v > 0 && v < 1_000 ? v * 1_000 : v;
}

const FORM_BOX = "h-10 min-w-0 rounded-xl border border-transparent bg-tint/[0.08] px-3 text-[14px] text-chrome outline-none placeholder:text-dim focus:border-chrome/30";

/** One row of the copy form: a label, a hint, quick picks and/or a box. */
function FormRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="mt-3">
      <p className="text-[13px] text-chrome">{label}</p>
      {hint && <p className="text-[12px] text-dim">{hint}</p>}
      <div className="mt-1.5 flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** Quick-pick buttons for one form value ("" is "none"). */
function Picks({ value, onPick, picks }: { value: string; onPick: (v: string) => void; picks: [string, string][] }) {
  return (
    <>
      {picks.map(([label, v]) => (
        <button key={label} type="button" aria-pressed={value === v} onClick={() => onPick(v)} className={pickClass(value === v)}>
          {label}
        </button>
      ))}
    </>
  );
}

/**
 * The copy form (founder 2026-12-04: "select the address, amount, hours"): every rule a trader combines, as boxes, e.g.
 * "when it buys $200 or more of a coin under $20k market cap with $50k traded in its last hour, buy $10, sell at +50%".
 * "Review" shows the usual copy card, which starts it.
 */
function CopyFormCard({ onBusy }: { onBusy: (on: boolean) => void }) {
  const saved = useSavedWallets();
  const [wallet, setWallet] = useState("");
  const [usd, setUsd] = useState("10");
  const [hours, setHours] = useState("1");
  const [minWalletUsd, setMinWalletUsd] = useState("");
  const [maxMcap, setMaxMcap] = useState("");
  const [minMcap, setMinMcap] = useState("");
  const [minVolume, setMinVolume] = useState("");
  const [tpPct, setTpPct] = useState("");
  const [tp2Pct, setTp2Pct] = useState("");
  const [tpShare, setTpShare] = useState("50");
  const [slPct, setSlPct] = useState("");
  const [followSells, setFollowSells] = useState(true);
  const [maxCopies, setMaxCopies] = useState(String(COPY_LIMITS.defaultCopies));
  const [error, setError] = useState<string | null>(null);
  const [rule, setRule] = useState<CopyRule | null>(null);
  const [started, setStarted] = useState(false);
  const onStarted = useCallback(() => setStarted(true), []);

  function review() {
    const w = wallet.trim();
    const n = {
      usd: dollarsIn(usd),
      hours: Number(hours),
      minWalletUsd: dollarsIn(minWalletUsd),
      maxMcap: capIn(maxMcap),
      minMcap: capIn(minMcap),
      minVolume: dollarsIn(minVolume),
      tp: tpPct.trim() ? Number(tpPct.replace("%", "")) : undefined,
      tp2: tp2Pct.trim() ? Number(tp2Pct.replace("%", "")) : undefined,
      sl: slPct.trim() ? Number(slPct.replace("%", "")) : undefined,
    };
    const unread = [
      [n.usd, "the amount"],
      [n.minWalletUsd, "the wallet's smallest buy"],
      [n.maxMcap, "the biggest market cap"],
      [n.minMcap, "the smallest market cap"],
      [n.minVolume, "the volume"],
      [n.tp, "the take profit"],
      [n.tp2, "the second take profit"],
      [n.sl, "the stop loss"],
    ].find(([v]) => typeof v === "number" && Number.isNaN(v));
    if (unread) return setError(`I couldn't read ${unread[1]}. Use a number like 200, 20k or 1.5m.`);
    if (n.usd === undefined) return setError("Type how much to buy each time.");
    if (!(n.hours > 0)) return setError("Pick how long to copy for.");
    if (n.tp2 !== undefined && n.tp === undefined) return setError("Set the first take profit before a second one.");
    if (n.tp2 !== undefined && n.tp !== undefined && !(n.tp2 > n.tp)) return setError("The second take profit is higher than the first.");
    if (n.tp === undefined && n.sl === undefined && !followSells) return setError("Pick at least one way out: sell when it sells, a take profit or a stop loss.");
    const r: CopyRule = {
      wallet: w,
      chains: w.startsWith("0x") ? ["base", "bnb", "robinhood"] : ["solana"],
      usd: n.usd,
      minutes: Math.round(n.hours * 60),
      maxCopies: Number(maxCopies),
      atOnce: 1,
      followSells,
      ...(n.tp !== undefined && n.tp2 !== undefined
        ? {
            takeProfitSteps: [
              { multiple: Math.round((1 + n.tp / 100) * 1e4) / 1e4, pct: Number(tpShare) },
              { multiple: Math.round((1 + n.tp2 / 100) * 1e4) / 1e4, pct: 100 - Number(tpShare) },
            ],
          }
        : n.tp !== undefined
          ? { takeProfit: Math.round((1 + n.tp / 100) * 1e4) / 1e4 }
          : {}),
      stopLossPct: n.sl,
      ...(n.minMcap !== undefined ? { minMcap: n.minMcap } : {}),
      ...(n.maxMcap !== undefined ? { maxMcap: n.maxMcap } : {}),
      ...(n.minWalletUsd !== undefined ? { minWalletUsd: n.minWalletUsd } : {}),
      ...(n.minVolume !== undefined ? { minVolume: n.minVolume } : {}),
    };
    const problem = copyRuleProblem(r);
    if (problem) return setError(problem);
    setError(null);
    setRule(r);
  }

  if (rule) {
    return (
      <div>
        <CopyCard rule={rule} onBusy={onBusy} onStarted={onStarted} />
        {!started && (
          <button type="button" onClick={() => setRule(null)} className={buttonClass("outline", "sm", "mt-2")}>
            Change these
          </button>
        )}
      </div>
    );
  }
  const savedPicks = saved.wallets.filter((x, i, all) => all.findIndex((y) => y.address.toLowerCase() === x.address.toLowerCase()) === i).slice(0, 8);
  return (
    <div>
      <p className="text-[13px] text-muted">Copy a wallet</p>
      <p className="mt-1 text-[13px] text-muted">Fill in what you want. Only the wallet and the amount are needed; leave the rest empty for no limit.</p>

      <FormRow label="Wallet to copy" hint="A Solana wallet, or a 0x wallet (copied on Base, BNB Chain and Robinhood Chain).">
        <input value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="Paste the wallet address" aria-label="Wallet to copy" className={`${FORM_BOX} w-full font-mono`} />
        {savedPicks.map((x) => (
          <button key={`${x.chain}:${x.address}`} type="button" aria-pressed={wallet.trim() === x.address} onClick={() => setWallet(x.address)} className={pickClass(wallet.trim() === x.address)}>
            ★ {walletLabel(x)}
          </button>
        ))}
      </FormRow>

      <FormRow label="Buy this much each time it buys">
        <Picks value={usd} onPick={setUsd} picks={BUY_SIZES.map((d) => [`$${d}`, String(d)])} />
        <input value={usd} onChange={(e) => setUsd(e.target.value)} inputMode="decimal" aria-label="Dollars per buy" className={`${FORM_BOX} w-[90px]`} />
      </FormRow>

      <FormRow label="Copy for">
        <Picks value={hours} onPick={setHours} picks={[["1 hour", "1"], ["4 hours", "4"], ["12 hours", "12"], ["24 hours", "24"]]} />
        <input value={hours} onChange={(e) => setHours(e.target.value)} inputMode="decimal" aria-label="Hours" className={`${FORM_BOX} w-[70px]`} />
        <span className="text-[12px] text-dim">hours</span>
      </FormRow>

      <FormRow label="Only when it buys at least" hint="Skips its small buys. Empty: copy every buy.">
        <input value={minWalletUsd} onChange={(e) => setMinWalletUsd(e.target.value)} placeholder="e.g. $200" aria-label="The wallet's smallest buy in dollars" className={`${FORM_BOX} w-[120px]`} />
      </FormRow>

      <FormRow label="Coin's market cap when it buys" hint="In dollars: 20 or 20k both mean $20,000.">
        <span className="text-[12px] text-dim">under</span>
        <input value={maxMcap} onChange={(e) => setMaxMcap(e.target.value)} placeholder="e.g. 20k" aria-label="Biggest market cap" className={`${FORM_BOX} w-[100px]`} />
        <span className="text-[12px] text-dim">over</span>
        <input value={minMcap} onChange={(e) => setMinMcap(e.target.value)} placeholder="e.g. 5k" aria-label="Smallest market cap" className={`${FORM_BOX} w-[100px]`} />
      </FormRow>

      <FormRow label="Traded in the coin's last hour, at least">
        <input value={minVolume} onChange={(e) => setMinVolume(e.target.value)} placeholder="e.g. 50k" aria-label="Smallest volume in the last hour" className={`${FORM_BOX} w-[120px]`} />
      </FormRow>

      <FormRow label={tp2Pct.trim() ? "Take profit: first sell some when it's up" : "Take profit: sell it all when it's up"}>
        <Picks value={tpPct} onPick={setTpPct} picks={[["None", ""], ["+50%", "50"], ["2x", "100"], ["3x", "200"]]} />
        <input value={tpPct} onChange={(e) => setTpPct(e.target.value)} inputMode="decimal" placeholder="%" aria-label="Take profit in percent" className={`${FORM_BOX} w-[70px]`} />
        <span className="text-[12px] text-dim">% profit</span>
      </FormRow>

      {tpPct.trim() && (
        <FormRow label="Then sell the rest when it's up (optional)" hint="Sells in two steps, e.g. half at +50% and the rest at 2x.">
          <Picks value={tp2Pct} onPick={setTp2Pct} picks={[["None", ""], ["2x", "100"], ["3x", "200"], ["5x", "400"]]} />
          <input value={tp2Pct} onChange={(e) => setTp2Pct(e.target.value)} inputMode="decimal" placeholder="%" aria-label="Second take profit in percent" className={`${FORM_BOX} w-[70px]`} />
          <span className="text-[12px] text-dim">% profit</span>
        </FormRow>
      )}

      {tpPct.trim() && tp2Pct.trim() && (
        <FormRow label="At the first take profit, sell">
          <Picks value={tpShare} onPick={setTpShare} picks={[["25%", "25"], ["Half", "50"], ["75%", "75"]]} />
          <span className="text-[12px] text-dim">of it; the rest at the second</span>
        </FormRow>
      )}

      <FormRow label="Stop loss: sell it all if it drops">
        <Picks value={slPct} onPick={setSlPct} picks={[["None", ""], ["20%", "20"], ["30%", "30"], ["50%", "50"]]} />
        <input value={slPct} onChange={(e) => setSlPct(e.target.value)} inputMode="decimal" placeholder="%" aria-label="Stop loss in percent" className={`${FORM_BOX} w-[70px]`} />
        <span className="text-[12px] text-dim">%</span>
      </FormRow>

      <label className="mt-3 flex items-center gap-2 text-[13px] text-chrome">
        <input type="checkbox" checked={followSells} onChange={(e) => setFollowSells(e.target.checked)} />
        Sell when that wallet sells
      </label>

      <FormRow label="Coins to copy in all" hint="One at a time: while I hold one, its other buys are skipped.">
        <Picks value={maxCopies} onPick={setMaxCopies} picks={[["1", "1"], ["3", "3"], ["5", "5"], ["10", "10"]]} />
      </FormRow>

      {error && <p className="mt-3 text-[13px] text-down">{error}</p>}
      <button type="button" onClick={review} className={buttonClass("primary", "md", "mt-4 w-full !text-[15px]")}>
        Review copy
      </button>
    </div>
  );
}

function CopyCard({ rule: asked, onBusy, onStarted }: { rule: CopyRule; onBusy: (on: boolean) => void; onStarted?: () => void }) {
  // Strict (default), Relaxed or Degen checks: said in the prompt or picked on the card, with a warning, before it starts.
  const [level, setLevel] = useState<"strict" | "relaxed" | "degen">(asked.degen ? "degen" : asked.relaxed ? "relaxed" : "strict");
  const relaxed = level === "relaxed";
  const rule = useMemo(() => ({ ...asked, relaxed, degen: level === "degen" }), [asked, relaxed, level]);
  const crux = useCruxAccount();
  const pos = usePositions();
  const [phase, setPhase] = useState<"confirm" | "watching" | "done" | "stopped" | "server">("confirm");
  const serverOn = useServerCopiesOn();
  const [startError, setStartError] = useState<string | null>(null);
  // Also read when starting failed ("At most 3 copies at once"): the running ones are listed there to stop.
  const server = useServerCopies(phase === "server" || startError !== null);
  const [serverId, setServerId] = useState<string | null>(null);
  const [handing, setHanding] = useState(false);
  const [stopping, setStopping] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [events, setEvents] = useState<CopyEvent[]>([]);
  // The account's coins, read by the watch loop to tell when a copied coin has been sold (its slot is free again).
  const account = useRef({ positions: pos.positions, closed: pos.closed });
  useEffect(() => {
    account.current = { positions: pos.positions, closed: pos.closed };
  }, [pos.positions, pos.closed]);

  useEffect(() => {
    onBusy(phase === "watching");
    if (phase !== "confirm") onStarted?.();
  }, [phase, onBusy, onStarted]);

  useEffect(() => {
    if (phase !== "watching") return;
    let live = true;
    let id = 0;
    const say = (e: Omit<CopyEvent, "id">) => setEvents((list) => [...list, { ...e, id: id++ }]);
    const keyOf = (chain: CommandChain, coin: string) => `${chain}:${chain === "solana" ? coin : coin.toLowerCase()}`;
    // Each copied coin: what the wallet held right after its buy (a sell is measured against it), and whether it sold.
    const copied = new Map<string, { peak: bigint; walletSold: boolean; coin: FoundCoin }>();
    // The copied coins still held (one at a time by default), until sold.
    const slots = new Map<string, CopySlot>();
    const tried = new Set<string>();
    let total = 0;
    let waitingSaid = false;

    // A coin the wallet just bought: checked, then copied when a slot is free.
    async function onBuy(chain: CommandChain, address: string) {
      const key = keyOf(chain, address);
      if (tried.has(key)) return;
      tried.add(key);
      if (total >= rule.maxCopies) {
        say({ text: `It bought another coin, but I've already copied ${rule.maxCopies}, the most you set.`, tone: "skip" });
        return;
      }
      let coin: FoundCoin;
      if (chain === "solana") {
        const f = await solanaFacts(address);
        if (!live) return;
        if (!f || !(f.price && f.price > 0)) return say({ text: "It bought a coin I couldn't read a price for, so I skipped it.", tone: "skip" });
        const warn = solanaWarnings(f);
        if (warn.length) return say({ text: `It bought ${f.symbol || "a coin"}, but I skipped it: ${warn[0].toLowerCase()}.`, tone: "skip" });
        coin = { chain, address, symbol: f.symbol, name: f.name, price: f.price, liquidity: f.liquidity };
      } else {
        const network = chain === "bnb" ? "bsc" : chain === "robinhood" ? "robinhood" : chain === "elysium" ? "elysium" : "base";
        const f = await bnbCoin(address, network).catch(() => null);
        if (!live) return;
        if (f && CASH_SYMBOL.test(f.symbol)) return;
        if (!f || !(f.price && f.price > 0)) return say({ text: `It bought a coin on ${CHAIN_NAME[chain]} I couldn't find a market for, so I skipped it.`, tone: "skip" });
        const cruxLaunch = chain === "base" && (await isCruxV4Coin(address).catch(() => false));
        const s = cruxLaunch ? null : (await evmSafety(network, [address]).catch(() => ({}) as Record<string, null>))[address.toLowerCase()];
        const why = evmSafetyRefusal(s, cruxLaunch);
        if (why) return say({ text: `It bought ${f.symbol} on ${CHAIN_NAME[chain]}, but I skipped it: ${why}.`, tone: "skip" });
        coin = { chain, address, symbol: f.symbol, name: f.name, price: f.price, liquidity: f.liquidity };
      }
      if (slots.size >= rule.atOnce) {
        const holding = [...slots.values()].map((s) => copied.get(keyOf(s.chain, s.coin))?.coin.symbol ?? "a coin").join(" and ");
        return say({ text: `It bought ${coin.symbol}, but I'm still holding ${holding} (${rule.atOnce === 1 ? "one coin at a time" : `${rule.atOnce} at a time`}). I'll copy its next buy once that's sold.`, tone: "skip" });
      }
      total++;
      waitingSaid = false;
      copied.set(key, { peak: BigInt(0), walletSold: false, coin });
      slots.set(key, { chain, coin: address, startedAt: Date.now(), seen: false });
      say({
        text: `It bought ${coin.symbol}${chain === "solana" ? "" : ` on ${CHAIN_NAME[chain]}`}. Copying with $${rule.usd}.`,
        tone: "info",
        coin,
        steps: [
          { kind: "buy", coin: address, usd: rule.usd },
          ...(rule.takeProfit ? [{ kind: "takeProfit", coin: address, multiple: rule.takeProfit, pct: 100 } as const] : []),
          ...(rule.stopLossPct ? [{ kind: "stopLoss", coin: address, dropPct: rule.stopLossPct, pct: 100 } as const] : []),
        ],
      });
    }

    // What the wallet holds now of a copied coin: a sell (half or more gone) sells the trader's too.
    function onHeld(chain: CommandChain, address: string, amount: bigint) {
      const c = copied.get(keyOf(chain, address));
      if (!c || c.walletSold) return;
      if (amount > c.peak) c.peak = amount;
      if (!rule.followSells || c.peak === BigInt(0) || !hasSold(c.peak, amount)) return;
      c.walletSold = true;
      if (slots.has(keyOf(chain, address))) say({ text: `It sold ${c.coin.symbol}. Selling yours.`, tone: "info", coin: c.coin, steps: [{ kind: "sell", coin: address, pct: 100 }] });
    }

    // Slots freed: the copied coin was sold (take profit, stop loss, the wallet's sell, or by hand), or never bought.
    function freeSlots() {
      for (const [key, s] of slots) {
        const end = copySlotEnd(s, account.current.positions, account.current.closed, Date.now());
        if (!end) continue;
        slots.delete(key);
        const sym = copied.get(key)?.coin.symbol ?? "That coin";
        if (total >= rule.maxCopies) say({ text: end === "sold" ? `${sym} is sold. That was the last of the ${rule.maxCopies} coins you set, so I've stopped copying.` : `The ${sym} buy didn't go through. That was the last of the ${rule.maxCopies} coins you set.`, tone: "info" });
        else if (!waitingSaid) {
          waitingSaid = true;
          say({ text: end === "sold" ? `${sym} is sold. Watching for its next buy.` : `The ${sym} buy didn't go through, so I'm watching for its next buy.`, tone: "info" });
        }
      }
    }

    void (async () => {
      const evm = rule.chains.filter((c): c is EvmCopyChain => c !== "solana");
      const from = new Map<EvmCopyChain, number>(evm.map((c) => [c, 0]));
      let before: Holdings | null = null;
      if (rule.chains.includes("solana")) {
        while (live && !before) {
          before = await holdingsOf(rule.wallet);
          if (!before) await sleep(COPY_EVERY_MS);
        }
      }
      let n = 0;
      let loops = 0;
      while (live) {
        if (Date.now() >= endsAt || (total >= rule.maxCopies && slots.size === 0)) {
          setPhase("done");
          return;
        }
        if (loops++ > 0) await sleep(COPY_EVERY_MS);
        if (!live) return;
        freeSlots();
        let ok = false;
        if (before) {
          const after = await holdingsOf(rule.wallet);
          if (!live) return;
          if (after) {
            ok = true;
            for (const mint of walletChanges(before, after).bought) await onBuy("solana", mint);
            for (const c of copied.values()) if (c.coin.chain === "solana") onHeld("solana", c.coin.address, after.get(c.coin.address) ?? BigInt(0));
            before = after;
          }
        }
        for (const chain of evm) {
          const following = [...copied.values()].filter((c) => c.coin.chain === chain && !c.walletSold).map((c) => c.coin.address);
          const r = await evmWalletRead(chain, rule.wallet, from.get(chain)!, following);
          if (!live) return;
          if (!r) continue;
          ok = true;
          // The first read only finds where the chain is: buys from before Start aren't copied.
          const first = from.get(chain) === 0;
          from.set(chain, r.next);
          for (const c of following) onHeld(chain, c, r.held.get(c.toLowerCase()) ?? BigInt(0));
          if (!first) for (const b of r.buys) await onBuy(chain, b.coin);
        }
        if (ok) setReads(++n);
      }
    })();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      live = false;
      clearInterval(tick);
    };
  }, [phase, rule, endsAt]);

  const serverOnly = !!rule.onSell || !!rule.firstBuys || !!rule.degen || rule.minMcap !== undefined || rule.maxMcap !== undefined || rule.minWalletUsd !== undefined || rule.minVolume !== undefined || !!rule.takeProfitSteps?.length;
  const problems = [
    rule.usd > BETA_MAX_BUY ? `During the beta, one buy can be at most $${BETA_MAX_BUY}.` : null,
    !crux.loggedIn ? "Log in first: I trade from your Crux balance." : null,
    serverOnly && !serverOn ? "These limits are checked on Crux’s server, which is off right now. Try again in a minute." : null,
  ].filter((x): x is string => x !== null);
  const left = Math.max(0, Math.ceil((endsAt - now) / 60_000));
  return (
    <div>
      <p className="text-[13px] text-muted">{rule.onSell ? "Buy when a wallet sells" : "Copy trades"}</p>
      <ul className="mt-2 space-y-1">
        {describeCopy(rule, serverOn).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      {/* A coin the trader named isn't run through the scans' checks (the card says so). */}
      {!rule.onSell && <p className="mt-2 text-[12px] text-muted">{level === "degen" ? COPY_DEGEN_TEXT : relaxed ? SCAN_RELAXED_TEXT.replace("Relaxed checks:", "Each coin is checked first (relaxed):") : SCAN_SAFETY_TEXT.replace("Safety checks:", "Each coin is checked first:")}</p>}
      {/* Relaxed is checked on Crux's server only (the page's own watch knows Strict alone). */}
      {phase === "confirm" && serverOn && !rule.onSell && (
        <div className="mt-2">
          <div className="flex gap-2" role="group" aria-label="Safety checks">
            {([["Strict", "strict"], ["Relaxed", "relaxed"], ["Degen", "degen"]] as const).map(([label, v]) => (
              <button key={v} type="button" aria-pressed={level === v} onClick={() => setLevel(v)} className={pickClass(level === v)}>
                {label}
              </button>
            ))}
          </div>
          {relaxed && <p className="mt-2 text-[13px] text-down">{COPY_RELAXED_WARNING}</p>}
          {level === "degen" && <p className="mt-2 text-[13px] text-down">{COPY_DEGEN_WARNING}</p>}
        </div>
      )}
      {phase === "confirm" && (
        <>
          {problems.map((p) => (
            <p key={p} className="mt-2 text-[13px] text-down">
              {p}
            </p>
          ))}
          <button
            type="button"
            disabled={problems.length > 0 || handing}
            onClick={() => {
              // On Crux's server when it copies (the page may close); else this page watches.
              if (serverOn) {
                setHanding(true);
                setStartError(null);
                server
                  .start(rule)
                  .then((c) => {
                    setServerId(c.id);
                    setPhase("server");
                  })
                  .catch((e: Error) => setStartError(e.message || "Couldn't start copying. Try again in a minute."))
                  .finally(() => setHanding(false));
                return;
              }
              setEndsAt(Date.now() + rule.minutes * 60_000);
              setNow(Date.now());
              setPhase("watching");
            }}
            className={buttonClass("primary", "md", "mt-4 w-full !text-[15px]")}
          >
            {handing ? "Starting…" : serverOn ? "Start copying (runs on Crux, even with this page closed)" : "Start copying"}
          </button>
          {startError && <p className="mt-2 text-[13px] text-down">{startError}</p>}
          {startError && (server.copies ?? []).some((c) => c.status === "watching") && (
            <div className="mt-2 rounded-lg border border-line p-2">
              <p className="text-[12px] text-dim">Copies running now (stop one, then tap Start copying again):</p>
              <ul className="mt-1 space-y-1">
                {(server.copies ?? [])
                  .filter((c) => c.status === "watching")
                  .map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="min-w-0 truncate">
                        {`Wallet ${c.rule.wallet.slice(0, 4)}…${c.rule.wallet.slice(-4)} · $${c.rule.usd} each · ${Math.max(0, Math.round((c.endsAt - now) / 60_000))} min left`}
                      </span>
                      <button
                        type="button"
                        disabled={stopping !== null}
                        onClick={() => {
                          setStopping(c.id);
                          server
                            .stop(c.id)
                            .then(() => setStartError(null))
                            .catch((e: Error) => setStartError(e.message || "Couldn't stop it. Try again."))
                            .finally(() => setStopping(null));
                        }}
                        className={buttonClass("outline", "sm")}
                      >
                        {stopping === c.id ? "Stopping…" : "Stop"}
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </>
      )}
      {phase === "server" && <ServerCopyStatus copy={server.copies?.find((c) => c.id === serverId) ?? null} onStop={() => serverId && void server.stop(serverId)} />}
      {phase === "watching" && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-[14px] text-chrome">
            Watching {shortWallet(rule.wallet)}… {reads} checks · {left} min left
          </p>
          <button type="button" onClick={() => setPhase("stopped")} className={buttonClass("outline", "sm")}>
            Stop
          </button>
        </div>
      )}
      {phase === "done" && <p className="mt-3 text-[13px] text-muted">{"Time's up: I've stopped watching. Any price orders I set keep running."}</p>}
      {phase === "stopped" && <p className="mt-3 text-[13px] text-muted">Stopped watching. Any price orders I set keep running.</p>}
      {events.length > 0 && (
        <ul className="mt-3 space-y-2">
          {events.map((e) => (
            <li key={e.id} className="rounded-2xl bg-tint/[0.05] p-3">
              <p className={`text-[13px] ${e.tone === "skip" ? "text-muted" : ""}`}>{e.text}</p>
              {e.steps && e.coin && (
                <div className="mt-2">
                  <PlanCard steps={e.steps} preset={e.coin} auto onBusy={ignoreBusy} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What to offer once a plan went through: exits after a buy, another go after a sell, the account after an order. */
function nextSteps(steps: CommandStep[], coins: (FoundCoin | undefined)[]): ChatOption[] {
  const i = steps.map((s) => s.kind !== "wait").lastIndexOf(true);
  const s = steps[i];
  const c = coins[i];
  if (!s || s.kind === "wait" || !c) return [];
  const on = ` on ${c.chain}`;
  if (s.kind === "buy") {
    return [
      ...(c.crux ? [] : [{ label: "Take profit 2×", command: `sell all ${c.address} at 2x${on}`, say: `Sell all my ${c.symbol} at 2×` }, { label: "Stop loss 20%", command: `stop loss 20% on ${c.address}${on}`, say: `Stop loss 20% on ${c.symbol}` }]),
      { label: "Sell half", command: `sell half of ${c.address}${on}`, say: `Sell half my ${c.symbol}` },
      { label: "What do I hold?", command: "what do I hold?" },
    ];
  }
  if (s.kind === "sell") {
    return [
      { label: `Buy $5 of ${c.symbol} again`, command: `buy $5 of ${c.address}${on}`, say: `Buy $5 of ${c.symbol}` },
      { label: "What's trending?", command: "what's trending?" },
      { label: "What do I hold?", command: "what do I hold?" },
    ];
  }
  return [
    { label: "Show my orders", command: "show my orders" },
    { label: "What do I hold?", command: "what do I hold?" },
  ];
}

/** What stops a plan from being confirmed, in plain words. Pure. */
export function planProblems(steps: CommandStep[], coins: (FoundCoin | undefined)[]): string[] {
  const p = new Set<string>();
  steps.forEach((s, i) => {
    const c = coins[i];
    if (s.kind === "wait" || !c) return;
    if ((s.kind === "buy" || s.kind === "dip") && s.usd > BETA_MAX_BUY) p.add(`During the beta, one buy can be at most $${BETA_MAX_BUY}.`);
    if (s.kind !== "buy" && s.kind !== "sell" && c.crux) p.add("Price orders don't work on Crux launches still on their launch curve yet. Buy or sell them right away instead.");
    if ((s.kind === "takeProfit" || s.kind === "stopLoss" || s.kind === "dip") && !c.crux && !(c.price && c.price > 0)) p.add(`Couldn't read ${c.symbol}'s price to set the order.`);
  });
  return [...p];
}

/**
 * `wantEntry`: an Ask Crux plan rides on this buy, so the outcome also carries its transaction. `deskUsd`: the card showed
 * the Desk Check, so the server re-reads its red items right before sending the buy.
 */
/**
 * `slippageBps`: the plan's ("with 5% slippage"), else Crux's. `afterDip`: this exit follows a dip buy in the plan: that
 * order's id (it waits on it), or null when the dip's order id is unknown (then it isn't placed: it would count from today's price).
 */
type RunnerProps = {
  step: TradeStep;
  coin: FoundCoin;
  go: boolean;
  onDone: (o: Outcome) => void;
  wantEntry?: boolean;
  deskUsd?: number;
  slippageBps?: number;
  afterDip?: string | null;
  /** A take profit with no buy before it in this plan: counted from what the trader paid, when Crux has the record. */
  fromEntry?: boolean;
};

/** A wait step: counts down on the card, then lets the next step run. */
function WaitRunner({ seconds, go, onDone }: { seconds: number; go: boolean; onDone: (o: Outcome) => void }) {
  const [left, setLeft] = useState<number | null>(null);
  useRunOnce(
    go,
    async () => {
      const end = Date.now() + seconds * 1000;
      for (let l = seconds; l > 0; l = Math.ceil((end - Date.now()) / 1000)) {
        setLeft(l);
        await sleep(Math.min(1000, Math.max(50, end - Date.now())));
      }
      setLeft(null);
      return { ok: true, text: `Waited ${waitText(seconds)}.` };
    },
    onDone,
  );
  return left !== null ? <p className="mt-1 text-[14px] text-chrome">{waitText(left)} left…</p> : null;
}

/**
 * The coin's profit / loss now against what Crux recorded paying (percent, `current`), kept current for a sale's voice
 * line, and that average entry price (`entry`, dollars per coin) for a take profit counted from the buy.
 */
function usePnlNow(coin: FoundCoin, decimals: number | undefined) {
  const pos = usePositions();
  const now = useRef<number | undefined>(undefined);
  const entryRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    const chain = coin.chain === "bnb" ? "bsc" : coin.chain;
    const p = pos.positions.find((x) => x.chain === chain && x.coin.toLowerCase() === coin.address.toLowerCase());
    const entry = p && decimals !== undefined ? entryPrice(p, decimals) : undefined;
    entryRef.current = entry;
    now.current = entry && coin.price ? (coin.price / entry - 1) * 100 : undefined;
  });
  return { pct: now, entry: entryRef };
}

/** A finished sale, with Crux's line for the moment (praise on a profit, empathy on a loss; a break after two). */
function voiced(o: Outcome, pnlPct: number | undefined): Outcome {
  if (!o.ok) return o;
  const losses = noteSell(pnlPct);
  const m = momentOf({ side: "sell", pnlPct, lossesToday: losses });
  return m ? { ...o, text: `${o.text} ${voice(m, Date.now())}` } : o;
}

/**
 * Right after a Desk buy goes through: a popup over the page with the coin and one button to open its page (closing
 * the Desk window on the way), so the trader sees the coin they just bought. Goes away by itself after 20 s.
 */
function BoughtPopup({ coin, onClose }: { coin: FoundCoin; onClose: () => void }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    // The fill tick (only with sound on).
    play("tick");
    const t = window.setTimeout(() => close.current(), 20_000);
    return () => window.clearTimeout(t);
  }, [coin]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div role="status" aria-live="polite" className="fixed bottom-6 left-1/2 z-[300] w-[min(92vw,380px)] -translate-x-1/2 rounded-3xl bg-panel-2 p-4 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-3 text-[15px] text-chrome">
          <FillMark state="done" className="h-11 w-11" />
          <span>
            <span className="block font-medium">Bought {coin.symbol}</span>
            <span className="block text-[13px] text-muted">on {CHAIN_NAME[coin.chain]}</span>
          </span>
        </p>
        <button type="button" aria-label="Close" onClick={onClose} className="-mr-1 -mt-1 h-7 w-7 rounded text-dim hover:text-chrome">
          <Glyph name="close" className="mx-auto h-3.5 w-3.5" />
        </button>
      </div>
      <Link
        href={coinHref(coin)}
        onClick={() => {
          window.dispatchEvent(new Event(CLOSE_DESK_EVENT));
          onClose();
        }}
        className={buttonClass("primary", "md", "mt-3 w-full font-semibold")}
      >
        Open {coin.symbol}
      </Link>
    </div>,
    document.body,
  );
}

function Runner(p: RunnerProps) {
  return p.coin.chain === "solana" ? <SolanaRunner {...p} /> : <WalletRunner {...p} />;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Re-reads `get` every 250 ms until it returns something, or gives up after `ms`. */
async function waitFor<T>(get: () => T | null | undefined, ms: number): Promise<T | null> {
  const end = Date.now() + ms;
  for (;;) {
    const v = get();
    if (v !== null && v !== undefined) return v;
    if (Date.now() > end) return null;
    await sleep(250);
  }
}

/** Runs a step once, the moment it's its turn. */
function useRunOnce(go: boolean, run: () => Promise<Outcome>, onDone: (o: Outcome) => void) {
  const started = useRef(false);
  const latest = useRef({ run, onDone });
  useEffect(() => {
    latest.current = { run, onDone };
  });
  useEffect(() => {
    if (!go || started.current) return;
    started.current = true;
    latest.current.run().then(
      (o) => latest.current.onDone(o),
      (e: Error) => latest.current.onDone({ ok: false, text: e.message.split("\n")[0] }),
    );
  }, [go]);
}

/** The coin's base units for `pct` of what's held, once the holding is known (after a buy, once it's landed). */
async function unitsOf(held: () => bigint | null | undefined, pct: number, symbol: string): Promise<bigint | "all"> {
  const amount = await waitFor(() => {
    const h = held();
    return h !== null && h !== undefined && h > BigInt(0) ? h : null;
  }, 10_000);
  if (amount === null) throw new Error(`You don't hold any ${symbol} yet.`);
  return pct >= 100 ? "all" : (amount * BigInt(Math.round(pct * 100))) / BigInt(10_000);
}

/** A price order (Solana and BNB Chain coins): Crux watches the price and trades with the page closed. */
async function placeOrder(
  place: (o: PlaceCoinOrder[]) => Promise<string[]>,
  s: TradeStep,
  c: FoundCoin,
  sellUnits: () => Promise<bigint | "all">,
  opts: { slippageBps?: number; afterDip?: string | null; entry?: number },
): Promise<Outcome> {
  const chain = c.chain === "bnb" ? "bsc" : c.chain === "base" ? "base" : c.chain === "robinhood" ? "robinhood" : c.chain === "elysium" ? "elysium" : "solana";
  const price = c.price ?? 0;
  const cashUnits = (usd: number) => (c.chain === "bnb" ? BigInt(Math.round(usd * 1e6)) * BigInt(1_000_000_000_000) : BigInt(Math.round(usd * 1e6)));
  const base = { chain, coin: c.address, symbol: c.symbol, slippageBps: opts.slippageBps } as const;
  // An exit after a dip buy waits on that order and is set from its fill (never from today's price).
  if (opts.afterDip !== undefined && s.kind !== "dip" && s.kind !== "buy" && s.kind !== "sell") {
    if (!opts.afterDip) throw new Error("The dip buy's order wasn't placed, so this exit wasn't either.");
    const linked: PlaceCoinOrder =
      s.kind === "takeProfit"
        ? { ...base, kind: "takeProfit", after: opts.afterDip, multiple: s.multiple, pct: s.pct }
        : s.kind === "stopLoss"
          ? { ...base, kind: "stopLoss", after: opts.afterDip, dropPct: s.dropPct, pct: s.pct }
          : s.kind === "trailing"
            ? { ...base, kind: "trailing", after: opts.afterDip, trailPct: s.trailPct, pct: s.pct }
            : { ...base, kind: "timed", after: opts.afterDip, afterSeconds: s.afterSeconds, pct: s.pct };
    const [id] = await place([linked]);
    return { ok: true, text: "Set. It starts when the dip buy fills, counted from the dip price. Crux does it, even with this page closed.", orderId: id };
  }
  let order: PlaceCoinOrder;
  if (s.kind === "timedSell") order = { ...base, kind: "timed", amount: String(await sellUnits()), afterSeconds: s.afterSeconds };
  else if (s.kind === "takeProfit" && opts.entry) {
    // On a coin already held: "2x" means twice what the trader paid (Crux's record of the buys), not today's price.
    const trigger = opts.entry * s.multiple;
    const [id] = await place([{ ...base, kind: "takeProfit", amount: String(await sellUnits()), trigger }]);
    const past = price > 0 && price >= trigger;
    return {
      ok: true,
      text: past
        ? `Order placed at ${fmtPrice(trigger)} (${s.multiple}× your buy price of ${fmtPrice(opts.entry)}). It's already above that, so Crux sells now.`
        : `Order placed: Crux sells at ${fmtPrice(trigger)}, ${s.multiple}× your buy price of ${fmtPrice(opts.entry)}, even with this page closed.`,
      orderId: id,
    };
  } else if (s.kind === "takeProfit") order = { ...base, kind: "takeProfit", amount: String(await sellUnits()), trigger: price * s.multiple };
  else if (s.kind === "stopLoss") order = { ...base, kind: "stopLoss", amount: String(await sellUnits()), trigger: price * (1 - s.dropPct / 100) };
  else if (s.kind === "trailing") order = { ...base, kind: "trailing", amount: String(await sellUnits()), trailPct: s.trailPct };
  else if (s.kind === "dip" && s.atMcap !== undefined) {
    // At a market cap: today's price × target ÷ today's market cap (one read, so the two agree). Under it now: a dip
    // order; over it: a buy on the way up (crux-solver coinorders "rise").
    // The coin page's own numbers first (its market cap ÷ price = the coin count it uses), so the order shows at the
    // market cap the trader typed (founder 2026-12-02: asked for 30k, the coin page showed 28.1k).
    const facts = await (chain === "solana" ? solanaCoin(c.address) : bnbCoin(c.address, chain)).catch(() => null);
    const stats = facts?.price && facts.mcap ? facts : await poolStats(chain, c.address).catch(() => null);
    if (!stats?.price || !stats.mcap) throw new Error(`Couldn't read ${c.symbol}'s market cap, so nothing was placed. Try again in a minute.`);
    const trigger = (stats.price * s.atMcap) / stats.mcap;
    const kind = s.atMcap < stats.mcap ? "dip" : "rise";
    const [id] = await place([{ ...base, kind, amount: cashUnits(s.usd).toString(), trigger }]);
    return { ok: true, text: `Order placed: Crux buys when ${c.symbol}'s market cap ${kind === "dip" ? "falls" : "climbs"} to about ${moneyShort(s.atMcap)} (it's about ${moneyShort(stats.mcap)} now), even with this page closed.`, orderId: id };
  }
  else if (s.kind === "dip") {
    // From its all-time high ("40% from its ATH"): the order waits at that price (fills now if it's already under).
    const high = s.fromHigh ? await coinAth(c.chain, c.address) : price;
    if (!high) throw new Error("Couldn't read this coin's all-time high, so nothing was placed. Try again in a minute.");
    order = { ...base, kind: "dip", amount: cashUnits(s.usd).toString(), trigger: high * (1 - s.dropPct / 100) };
  }
  else throw new Error("Not a price order.");
  const [id] = await place([order]);
  return { ok: true, text: s.kind === "timedSell" ? "Timed sell set. Crux sells it then, even with this page closed." : "Order placed. Crux watches the price and trades for you, even with this page closed.", orderId: id };
}

function SolanaRunner({ step, coin, go, onDone, wantEntry, deskUsd, slippageBps, afterDip, fromEntry }: RunnerProps) {
  // None set: auto slippage on the server (founder 2026-11-30: a fixed 3% failed a fast meme coin's buy on chain).
  const slip = slippageBps;
  const t = useSolanaTrading(coin.address);
  const cash = useCashMove();
  const orders = useCoinOrders();
  const pnl = usePnlNow(coin, t.holdings?.coin?.decimals ?? undefined);
  // What the step's run reads while it waits (kept current after each render).
  const result = useRef(t.result);
  const held = useRef<bigint | null>(null);
  useEffect(() => {
    result.current = t.result;
    held.current = t.holdings?.coin?.amount ?? (t.holdings ? BigInt(0) : null);
  });

  const usd6 = step.kind === "buy" ? BigInt(Math.round(step.usd * 1e6)) : BigInt(0);
  const { prepare } = t;
  useEffect(() => {
    if (step.kind === "buy") prepare("buy", usd6, { slippageBps: slip });
  }, [prepare, step.kind, usd6, slip]);

  // Done only once Solana confirms it (live 2026-11-30: a buy that failed on chain showed "Bought" the moment it was
  // sent, and the plan went on to its stop loss): a failure on chain comes back as the error, in plain words.
  const finish = async (): Promise<Outcome> => {
    const r = await waitFor(() => ((result.current.kind === "done" && result.current.confirmed) || result.current.kind === "error" ? result.current : null), 90_000);
    if (!r) return { ok: false, text: "Sent, but Solana hasn't confirmed it yet. Check your coins in a moment before doing anything else." };
    if (r.kind === "error") return { ok: false, text: r.message };
    if (r.kind !== "done") return { ok: false, text: "Something went wrong." };
    return { ok: true, text: `${r.side === "buy" ? "Bought" : "Sold"} in ${(r.ms / 1000).toFixed(1)} s.`, link: r.signature ? `https://solscan.io/tx/${r.signature}` : undefined };
  };

  useRunOnce(
    go,
    async () => {
      if (step.kind === "buy") {
        if (!IS_TESTNET) await cash.ensure("solana", usd6);
        void t.buy(usd6, { slippageBps: slip, deskUsd });
        const o = await finish();
        if (o.ok) noteBuy();
        const r = result.current;
        return wantEntry && o.ok && r.kind === "done" && r.signature ? { ...o, entryTx: r.signature } : o;
      }
      if (step.kind === "sell") {
        const before = pnl.pct.current;
        void t.sell(await unitsOf(() => held.current, step.pct, coin.symbol), { slippageBps: slip });
        return voiced(await finish(), before);
      }
      return placeOrder(orders.place, step, coin, () => unitsOf(() => held.current, "pct" in step ? step.pct : 100, coin.symbol), { slippageBps: slip, afterDip, entry: fromEntry ? pnl.entry.current : undefined });
    },
    onDone,
  );
  return null;
}

function WalletRunner({ step, coin, go, onDone, wantEntry, deskUsd, slippageBps, afterDip, fromEntry }: RunnerProps) {
  const slip = slippageBps ?? SLIPPAGE_BPS;
  const chain = coin.chain === "bnb" ? "bnb" : coin.chain === "robinhood" ? "robinhood" : coin.chain === "elysium" ? "elysium" : "base";
  const t = useWalletTrading(chain, coin.address);
  const pnl = usePnlNow(coin, t.holdings?.coin?.decimals ?? undefined);
  const cash = useCashMove();
  const orders = useCoinOrders();
  const held = useRef<bigint | null>(null);
  useEffect(() => {
    held.current = t.holdings?.coin?.amount ?? (t.holdings ? BigInt(0) : null);
  });

  const usd6 = step.kind === "buy" ? BigInt(Math.round(step.usd * 1e6)) : BigInt(0);
  // BNB Chain's cash (USDT) counts 18 decimals; Base's (USDC) 6.
  const cashUnits = chain === "bnb" ? usd6 * BigInt(1_000_000_000_000) : usd6;
  const { prepare } = t;
  useEffect(() => {
    if (step.kind === "buy") prepare("buy", cashUnits, slip);
  }, [prepare, step.kind, cashUnits, slip]);

  const scan = walletChainInfo(chain).explorer;
  const outcome = (r: Awaited<ReturnType<typeof t.buy>>): Outcome => {
    if (!r) return { ok: false, text: "Still loading this coin. Try again in a moment." };
    if (r.kind === "error") return { ok: false, text: r.message };
    if (r.kind !== "done") return { ok: false, text: "Something went wrong." };
    return { ok: true, text: `${r.side === "buy" ? "Bought" : "Sold"} in ${(r.ms / 1000).toFixed(1)} s.`, link: scan + r.hash };
  };

  useRunOnce(
    go,
    async () => {
      if (step.kind === "buy") {
        if (!IS_TESTNET) await cash.ensure(chain, usd6);
        const r = await t.buy(cashUnits, slip, deskUsd);
        const o = outcome(r);
        if (o.ok) noteBuy();
        return wantEntry && o.ok && r?.kind === "done" ? { ...o, entryTx: r.hash } : o;
      }
      if (step.kind === "sell") {
        const before = pnl.pct.current;
        return voiced(outcome(await t.sell(await unitsOf(() => held.current, step.pct, coin.symbol), slip)), before);
      }
      return placeOrder(orders.place, step, coin, () => unitsOf(() => held.current, "pct" in step ? step.pct : 100, coin.symbol), { slippageBps: slip, afterDip, entry: fromEntry ? pnl.entry.current : undefined });
    },
    onDone,
  );
  return null;
}
