"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useLinkAccount, usePrivy } from "@privy-io/react-auth";
import { Avatar, ProfilePic } from "@/components/account/Avatar";
import { buttonClass } from "@/components/ui/Button";
import { avatarBack, avatarChoices, nameHint } from "@/lib/avatars";
import { BIO_MAX, checkName, useLinkableSocials, useProfile, type SocialKind } from "@/hooks/useProfile";
import { squareImage } from "@/lib/squareImage";
import { postRelay } from "@/lib/session";
import { testOverride } from "@/lib/testOverrides";

const SOCIAL_LABEL: Record<SocialKind, string> = { twitter: "X (Twitter)", discord: "Discord", telegram: "Telegram" };

/**
 * Pick your name: the name and picture (a pixel avatar, or the login's own uploaded photo) a login shows on boards
 * and share cards; then, optionally, a bio and its X / Telegram handles (and, when Crux's Privy app has them switched
 * on, proving them by linking the account). `welcome`: the first-login dialog, with Skip (remembered on the
 * server); `edit`: from the account page, with Cancel.
 */
export function ProfileDialog({ mode, onClose }: { mode: "welcome" | "edit"; onClose: () => void }) {
  const { profile, save, refetch } = useProfile();
  const socials = useLinkableSocials();
  const [step, setStep] = useState<1 | 2>(1);
  const [page, setPage] = useState(0);
  const choices = avatarChoices(page);
  const [avatar, setAvatar] = useState<number>(() => (profile && (profile.name || mode === "edit") ? profile.avatar : avatarChoices(0)[0]));
  const [photo, setPhoto] = useState<string | undefined>(profile?.photo);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile?.name ?? "");
  const [check, setCheck] = useState<{ name: string; available: boolean; reason?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const steps = 2;
  const ring = photo ? "#ff5500" : avatarBack(avatar);

  /** Your own picture: shrunk to a small square here, kept in Crux's image store (the same one launches use). */
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setUploading(true);
    setError(null);
    try {
      const data = await squareImage(f);
      // Test build: the picture stays in the page.
      if (testOverride("profile")) setPhoto(`data:image/webp;base64,${data}`);
      else {
        const res = await postRelay("/v1/images", { data });
        if (typeof res.url !== "string") throw new Error("Couldn't upload that picture. Try another one.");
        setPhoto(res.url);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  };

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
      await save({ name, avatar, photo: photo ?? "" });
      setStep(2);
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
              <span className="rounded-full p-[3px]" style={{ boxShadow: `0 0 0 2px ${ring}, 0 0 28px ${ring}55` }}>
                <ProfilePic avatar={avatar} photo={photo} size={104} title="Your picture" />
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2" role="radiogroup" aria-label="Picture">
              <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
              <button
                type="button"
                role="radio"
                aria-checked={Boolean(photo)}
                onClick={() => file.current?.click()}
                disabled={uploading}
                aria-label="Upload your own picture"
                title="Upload your own picture"
                className={`grid h-[36px] w-[36px] place-items-center overflow-hidden rounded-full transition-transform duration-150 hover:scale-105 disabled:opacity-60 ${photo ? "ring-2 ring-signal" : "border border-dashed border-signal/70 text-signal"}`}
              >
                {uploading ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-signal border-t-transparent" />
                ) : photo ? (
                  <ProfilePic avatar={avatar} photo={photo} size={32} />
                ) : (
                  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
                    <path d="M3 6.5h3l1.5-2h5L14 6.5h3v9H3z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                    <circle cx="10" cy="11" r="2.6" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                )}
              </button>
              {choices.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={!photo && avatar === n}
                  aria-label={`Avatar ${n}`}
                  onClick={() => {
                    setAvatar(n);
                    setPhoto(undefined);
                  }}
                  className={`rounded-full p-[2px] transition-transform duration-150 hover:scale-105 ${!photo && avatar === n ? "ring-2 ring-signal" : "ring-1 ring-line-2"}`}
                >
                  <Avatar n={n} size={32} />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                aria-label="Show other avatars"
                title="Show other avatars"
                className="grid h-[36px] w-[36px] place-items-center rounded-full border border-dashed border-line-2 text-[16px] text-muted hover:border-chrome/50 hover:text-chrome"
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
                {busy ? "Saving…" : "Continue"}
              </button>
            </div>
          </>
        ) : (
          <AboutYou kinds={socials} onDone={onClose} onBack={() => setStep(1)} refetch={refetch} titleId={`${inputId}-title`} />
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

/**
 * Step 2 (optional): a bio, and the login's X and Telegram handles, shown on its profile as links. When Crux's Privy
 * app has a social login switched on, it can also be linked (proven): a linked handle is shown with a tick.
 */
function AboutYou({ kinds, onDone, onBack, refetch, titleId }: { kinds: SocialKind[]; onDone: () => void; onBack: () => void; refetch: () => Promise<unknown>; titleId: string }) {
  const { profile, save } = useProfile();
  const { user } = usePrivy();
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [x, setX] = useState(profile?.links?.x ?? "");
  const [telegram, setTelegram] = useState(profile?.links?.telegram ?? "");
  const [busy, setBusy] = useState(false);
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
  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      await save({ bio: bio.trim(), links: { x: x.trim(), telegram: telegram.trim() } });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const field = "h-11 w-full min-w-0 bg-transparent pl-1 font-mono text-[14.5px] font-normal text-chrome outline-none placeholder:text-dim/60";
  const box = "mt-1.5 flex items-center rounded-lg border border-line-2 bg-void px-3 focus-within:border-signal";
  return (
    <>
      <p className="text-center font-mono text-[10.5px] uppercase tracking-[0.18em] text-dim">Optional</p>
      <h2 id={titleId} className="mt-1.5 text-center text-[22px] font-semibold text-chrome">
        About you
      </h2>
      <p className="mt-1 text-balance text-center text-[13px] text-muted">A line about how you trade, and where people can find you.</p>

      <label className="mt-5 block text-[13px] font-medium text-chrome">
        Bio
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value.replace(/\n/g, " ").slice(0, BIO_MAX))}
          rows={2}
          maxLength={BIO_MAX}
          placeholder="Memecoin scalper. Base and Solana. In and out."
          className="mt-1.5 block w-full resize-none rounded-lg border border-line-2 bg-void px-3 py-2.5 text-[14px] font-normal text-chrome outline-none placeholder:text-dim/60 focus:border-signal"
        />
      </label>
      <p className="mt-1 text-right font-mono text-[11px] text-dim">
        {bio.length}/{BIO_MAX}
      </p>

      <div className="mt-1 grid gap-3 sm:grid-cols-2">
        <label className="block text-[13px] font-medium text-chrome">
          X
          <span className={box}>
            <span className="font-mono text-[14.5px] text-dim">@</span>
            <input value={x} onChange={(e) => setX(e.target.value.trim().slice(0, 40))} placeholder="handle" autoComplete="off" autoCapitalize="off" spellCheck={false} className={field} />
            {linked.twitter && (
              <span className="text-[12px] text-up" title={`Linked: @${linked.twitter}`}>
                ✓
              </span>
            )}
          </span>
        </label>
        <label className="block text-[13px] font-medium text-chrome">
          Telegram
          <span className={box}>
            <span className="font-mono text-[14.5px] text-dim">@</span>
            <input value={telegram} onChange={(e) => setTelegram(e.target.value.trim().slice(0, 40))} placeholder="username" autoComplete="off" autoCapitalize="off" spellCheck={false} className={field} />
            {linked.telegram && (
              <span className="text-[12px] text-up" title={`Linked: @${linked.telegram}`}>
                ✓
              </span>
            )}
          </span>
        </label>
      </div>

      {kinds.length > 0 && (
        <div className="mt-4">
          <p className="text-[12px] text-dim">Prove it&rsquo;s you (a tick shows next to your handle). Crux never posts for you.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {kinds.map((k) => (
              <button
                key={k}
                type="button"
                disabled={Boolean(linked[k])}
                onClick={() => link[k]()}
                className="h-9 rounded-full border border-line-2 px-3.5 text-[12.5px] text-chrome hover:border-chrome/50 disabled:cursor-default disabled:border-up/40 disabled:text-up"
              >
                {linked[k] ? `✓ ${SOCIAL_LABEL[k]} linked` : `Link ${SOCIAL_LABEL[k]}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && <p className="mt-3 text-[12px] text-down">{error}</p>}
      <div className="mt-6 grid grid-cols-[auto_1fr] items-center gap-3">
        <button type="button" onClick={onBack} disabled={busy} className="h-11 px-5 text-[14px] text-muted hover:text-chrome disabled:opacity-50">
          Back
        </button>
        <button type="button" onClick={() => void finish()} disabled={busy} className={buttonClass("primary", "md", "h-11 w-full disabled:opacity-40")}>
          {busy ? "Saving…" : bio.trim() || x.trim() || telegram.trim() ? "Save" : "Done"}
        </button>
      </div>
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
