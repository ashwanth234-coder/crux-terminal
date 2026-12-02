"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useLinkAccount, usePrivy } from "@privy-io/react-auth";
import { Avatar } from "@/components/account/Avatar";
import { buttonClass } from "@/components/ui/Button";
import { avatarBack, avatarChoices, nameHint } from "@/lib/avatars";
import { checkName, useLinkableSocials, useProfile, type SocialKind } from "@/hooks/useProfile";

const SOCIAL_LABEL: Record<SocialKind, string> = { twitter: "X (Twitter)", discord: "Discord", telegram: "Telegram" };

/**
 * Pick your name: the name and pixel avatar a login shows on boards and share cards, then (when Crux's Privy app has
 * them switched on) linking X, Discord or Telegram. `welcome`: the first-login dialog, with Skip (remembered on the
 * server); `edit`: from the account page, with Cancel.
 */
export function ProfileDialog({ mode, onClose }: { mode: "welcome" | "edit"; onClose: () => void }) {
  const { profile, save, refetch } = useProfile();
  const socials = useLinkableSocials();
  const [step, setStep] = useState<1 | 2>(1);
  const [page, setPage] = useState(0);
  const choices = avatarChoices(page);
  const [avatar, setAvatar] = useState<number>(() => (profile && (profile.name || mode === "edit") ? profile.avatar : avatarChoices(0)[0]));
  const [name, setName] = useState(profile?.name ?? "");
  const [check, setCheck] = useState<{ name: string; available: boolean; reason?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const steps = socials.length > 0 ? 2 : 1;

  useEffect(() => input.current?.focus(), []);
  // Escape closes the edit dialog (the first-login one closes by Skip or Continue).
  useEffect(() => {
    if (mode !== "edit") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, onClose]);

  // Is the name free? Asked 350 ms after typing stops.
  const hint = nameHint(name);
  const unchanged = profile?.name !== null && profile?.name !== undefined && profile.name.toLowerCase() === name.toLowerCase();
  useEffect(() => {
    if (!name || hint || unchanged) return;
    let live = true;
    const t = setTimeout(() => {
      checkName(name)
        .then((r) => live && setCheck({ name, ...r }))
        .catch(() => live && setCheck(null));
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [name, hint, unchanged]);
  const current = check?.name === name ? check : null;
  const problem = hint ?? (current && !current.available ? (current.reason ?? "That name can't be used.") : null);
  const canContinue = name.length > 0 && !hint && !busy && (unchanged || current?.available === true);

  const finishStep1 = async () => {
    if (!canContinue) return;
    setBusy(true);
    setError(null);
    try {
      await save({ name, avatar });
      if (steps === 2) setStep(2);
      else onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const skip = async () => {
    setBusy(true);
    try {
      await save({ skip: true, avatar });
    } catch {
      // The server couldn't be reached: the page remembers the skip (FirstLoginProfile), and asks again another day.
    } finally {
      setBusy(false);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/70 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={mode === "edit" ? onClose : undefined}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${inputId}-title`}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92svh] w-full max-w-[440px] overflow-y-auto rounded-t-2xl border border-line-2 bg-panel px-5 pb-5 pt-6 sm:rounded-2xl sm:px-7"
      >
        {step === 1 ? (
          <>
            <p className="text-center font-mono text-[10.5px] uppercase tracking-[0.18em] text-dim">{mode === "welcome" ? "Welcome to Crux" : "Your profile"}</p>
            <h2 id={`${inputId}-title`} className="mt-1.5 text-center text-[22px] font-semibold text-chrome">
              Pick your name
            </h2>
            <p className="mt-1 text-balance text-center text-[13px] text-muted">How you show up on boards and on the trades you share.</p>

            <div className="mt-5 flex justify-center">
              <span className="rounded-full p-[3px]" style={{ boxShadow: `0 0 0 2px ${avatarBack(avatar)}, 0 0 28px ${avatarBack(avatar)}55` }}>
                <Avatar n={avatar} size={104} title="Your avatar" />
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2" role="radiogroup" aria-label="Avatar">
              {choices.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={avatar === n}
                  aria-label={`Avatar ${n}`}
                  onClick={() => setAvatar(n)}
                  className={`rounded-full p-[2px] transition-transform duration-150 hover:scale-105 ${avatar === n ? "ring-2 ring-signal" : "ring-1 ring-line-2"}`}
                >
                  <Avatar n={n} size={34} />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                aria-label="Show other avatars"
                title="Show other avatars"
                className="grid h-[38px] w-[38px] place-items-center rounded-full border border-dashed border-line-2 text-[16px] text-muted hover:border-chrome/50 hover:text-chrome"
              >
                ↻
              </button>
            </div>

            <label htmlFor={inputId} className="mt-6 block text-[13px] font-medium text-chrome">
              Username
            </label>
            <div className={`mt-1.5 flex items-center rounded-lg border bg-void px-3 focus-within:border-signal ${problem ? "border-down/70" : "border-line-2"}`}>
              <span className="font-mono text-[15px] text-dim">@</span>
              <input
                ref={input}
                id={inputId}
                value={name}
                onChange={(e) => setName(e.target.value.trim().slice(0, 24))}
                onKeyDown={(e) => e.key === "Enter" && void finishStep1()}
                maxLength={24}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="yourname"
                aria-invalid={problem ? true : undefined}
                aria-describedby={`${inputId}-hint`}
                className="h-11 w-full bg-transparent pl-1 font-mono text-[15px] text-chrome outline-none placeholder:text-dim/60"
              />
              {current?.available && !hint && !unchanged && <span className="text-[12px] text-up">Free</span>}
            </div>
            <p id={`${inputId}-hint`} className={`mt-1.5 text-[12px] ${problem || error ? "text-down" : "text-dim"}`} aria-live="polite">
              {error ?? problem ?? "3–20 letters, numbers or _ · you can change it later"}
            </p>

            <div className="mt-6 grid grid-cols-[auto_1fr] items-center gap-3">
              {mode === "welcome" ? (
                <button type="button" onClick={() => void skip()} disabled={busy} className="h-11 px-5 text-[14px] text-muted hover:text-chrome disabled:opacity-50">
                  Skip
                </button>
              ) : (
                <button type="button" onClick={onClose} className="h-11 px-5 text-[14px] text-muted hover:text-chrome">
                  Cancel
                </button>
              )}
              <button type="button" onClick={() => void finishStep1()} disabled={!canContinue} className={buttonClass("primary", "md", "h-11 w-full disabled:opacity-40 disabled:shadow-none")}>
                {busy ? "Saving…" : mode === "edit" && steps === 1 ? "Save" : "Continue"}
              </button>
            </div>
          </>
        ) : (
          <LinkSocials kinds={socials} onDone={onClose} refetch={refetch} titleId={`${inputId}-title`} />
        )}

        {steps === 2 && (
          <div className="mt-5 flex justify-center gap-1.5" aria-hidden="true">
            <span className={`h-1.5 rounded-full transition-all ${step === 1 ? "w-5 bg-signal" : "w-1.5 bg-line-2"}`} />
            <span className={`h-1.5 rounded-full transition-all ${step === 2 ? "w-5 bg-signal" : "w-1.5 bg-line-2"}`} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Step 2: link socials through Privy (optional). Only the ones switched on in Crux's Privy app are offered. */
function LinkSocials({ kinds, onDone, refetch, titleId }: { kinds: SocialKind[]; onDone: () => void; refetch: () => Promise<unknown>; titleId: string }) {
  const { user } = usePrivy();
  const [error, setError] = useState<string | null>(null);
  const { linkTwitter, linkDiscord, linkTelegram } = useLinkAccount({
    onSuccess: () => {
      setError(null);
      // Crux's server reads the linked handle from Privy.
      void refetch();
    },
    onError: (e) => {
      if (String(e) !== "exited_link_flow") setError("Couldn't link that account. Try again.");
    },
  });
  const linked: Record<SocialKind, string | null | undefined> = {
    twitter: user?.twitter?.username,
    discord: user?.discord?.username,
    telegram: user?.telegram?.username,
  };
  const link: Record<SocialKind, () => void> = { twitter: linkTwitter, discord: linkDiscord, telegram: () => linkTelegram() };
  return (
    <>
      <p className="text-center font-mono text-[10.5px] uppercase tracking-[0.18em] text-dim">Optional</p>
      <h2 id={titleId} className="mt-1.5 text-center text-[22px] font-semibold text-chrome">
        Link your socials
      </h2>
      <p className="mt-1 text-center text-[13px] text-muted">Show your handle next to your name. Crux never posts for you.</p>
      <div className="mt-5 flex flex-col gap-2">
        {kinds.map((k) => (
          <button
            key={k}
            type="button"
            disabled={Boolean(linked[k])}
            onClick={() => link[k]()}
            className="flex h-12 items-center justify-between rounded-lg border border-line-2 px-4 text-left text-[14px] text-chrome hover:border-chrome/50 disabled:cursor-default disabled:hover:border-line-2"
          >
            <span>{SOCIAL_LABEL[k]}</span>
            {linked[k] ? <span className="font-mono text-[12.5px] text-up">✓ @{linked[k]}</span> : <span className="text-[12.5px] text-signal">Link</span>}
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-[12px] text-down">{error}</p>}
      <button type="button" onClick={onDone} className={buttonClass("primary", "md", "mt-6 h-11 w-full")}>
        Done
      </button>
    </>
  );
}

/**
 * The first-login dialog, once: a login with no profile on Crux's server sees it right after signing up. Skip is
 * remembered on the server (and in this browser, in case the server couldn't be reached).
 */
export function FirstLoginProfile() {
  const { userId, profile, known } = useProfile();
  const askedKey = userId ? `crux.profile.asked.${userId}` : null;
  const [state, setState] = useState<"waiting" | "open" | "closed">("waiting");
  let askedHere = false;
  try {
    askedHere = askedKey !== null && localStorage.getItem(askedKey) === "1";
  } catch {
    askedHere = false;
  }
  // Opened once and kept open through step 2 (the profile exists by then).
  if (state === "waiting" && known && profile === null && !askedHere) setState("open");
  if (state !== "open") return null;
  return (
    <ProfileDialog
      mode="welcome"
      onClose={() => {
        try {
          if (askedKey) localStorage.setItem(askedKey, "1");
        } catch {
          // Private mode: the server's skip still holds.
        }
        setState("closed");
      }}
    />
  );
}
