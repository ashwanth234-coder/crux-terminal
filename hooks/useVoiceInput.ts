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
  useEffect(() => () => rec.current?.abort(), []);

  const stop = useCallback(() => rec.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || rec.current) return;
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.continuous = false; // one sentence: it ends by itself when the trader pauses
    r.interimResults = true;
    heard.current = "";
    setError(null);
    r.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      heard.current = text.trim();
      cb.current.onText(heard.current);
    };
    r.onerror = (e) => {
      setError(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "Allow the microphone for this site to talk to Crux."
          : e.error === "no-speech"
            ? "I didn't hear anything. Tap the mic and try again."
            : e.error === "aborted"
              ? null
              : "The mic didn't work just now. Try again, or type it.",
      );
    };
    r.onend = () => {
      rec.current = null;
      setListening(false);
      if (heard.current) cb.current.onDone(heard.current);
    };
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      rec.current = null;
      setError("The mic didn't work just now. Try again, or type it.");
    }
  }, []);

  return { supported, listening, error, start, stop };
}
