"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** The browser's speech-to-text (Chrome, Edge, Safari; not Firefox): typed loosely, since TypeScript's DOM types lack it. */
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

const noSubscribe = () => () => {};
/** Quiet this long after talking = done: what was said is sent. */
export const SILENCE_MS = 2_500;
/** Nothing said yet: keep waiting this long before giving up. */
export const WAIT_FOR_SPEECH_MS = 20_000;
/** One message by voice at most this long. */
export const MAX_LISTEN_MS = 90_000;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Talk instead of type (Ask Crux's mic): the words appear as they're heard (`onText`), and once the trader stops
 * talking the whole sentence is handed to `onDone` (Ask Crux sends it). Free: the browser's own speech-to-text.
 * `supported` is false where the browser has none (the mic button is hidden there).
 */
export function useVoiceInput({ onText, onDone }: { onText: (text: string) => void; onDone: (text: string) => void }) {
  // Known only in the browser (false while the server renders the page).
  const supported = useSyncExternalStore(noSubscribe, () => recognitionCtor() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const heard = useRef("");
  const cb = useRef({ onText, onDone });
  useEffect(() => {
    cb.current = { onText, onDone };
  });
  useEffect(
    () => () => {
      finishing.current = true;
      rec.current?.abort();
    },
    [],
  );

  const silence = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAt = useRef(0);
  /** The trader tapped stop, or went quiet after talking: what was heard is sent when listening ends. */
  const finishing = useRef(false);
  /** Earlier stretches of speech, when the browser ended one and listening carried on. */
  const before = useRef("");

  const clearSilence = () => {
    if (silence.current) clearTimeout(silence.current);
    silence.current = null;
  };

  const stop = useCallback(() => {
    finishing.current = true;
    clearSilence();
    rec.current?.stop();
  }, []);

  /** One stretch of listening. The browser may end it on its own; until the trader is done, a new one picks up. */
  const listen = useCallback(function listen(Ctor: RecognitionCtor) {
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.continuous = true; // keeps listening through pauses; Crux decides when the trader is done
    r.interimResults = true;
    let gotSpeech = false;
    r.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      gotSpeech = gotSpeech || text.trim() !== "";
      heard.current = `${before.current} ${text}`.trim();
      cb.current.onText(heard.current);
      // Done talking: this long without a new word sends what was said.
      clearSilence();
      if (heard.current) silence.current = setTimeout(() => stop(), SILENCE_MS);
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return; // handled when listening ends
      finishing.current = true;
      setError(e.error === "not-allowed" || e.error === "service-not-allowed" ? "Allow the microphone for this site to talk to Crux." : "The mic didn't work just now. Try again, or type it.");
    };
    r.onend = () => {
      if (gotSpeech) before.current = heard.current;
      // Ended by the browser, not by the trader: keep listening (up to a while if nothing was said at all).
      const waited = Date.now() - startedAt.current;
      if (!finishing.current && (heard.current ? waited < MAX_LISTEN_MS : waited < WAIT_FOR_SPEECH_MS)) {
        try {
          listen(Ctor);
          return;
        } catch {
          // couldn't restart: finish with what was heard
        }
      }
      clearSilence();
      rec.current = null;
      setListening(false);
      if (heard.current) cb.current.onDone(heard.current);
      else if (!finishing.current) setError("I didn't hear anything. Tap the mic and try again.");
    };
    rec.current = r;
    r.start();
  }, [stop]);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || rec.current) return;
    heard.current = "";
    before.current = "";
    finishing.current = false;
    startedAt.current = Date.now();
    setError(null);
    try {
      listen(Ctor);
      setListening(true);
    } catch {
      rec.current = null;
      setError("The mic didn't work just now. Try again, or type it.");
    }
  }, [listen]);

  return { supported, listening, error, start, stop };
}
