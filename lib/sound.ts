/**
 * Optional sound (off until the user turns it on in the header): a soft mechanical tick when a buy fills and a short
 * rising chime when a take profit sells. Made with the Web Audio API on the spot, no sound files. Losses make no
 * sound: the sound rewards a fill or a win, it never pushes anyone to trade.
 */
const KEY = "crux-sound";
const listeners = new Set<() => void>();
let ctx: AudioContext | null = null;

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Private window or blocked storage: sound stays off.
  }
  listeners.forEach((l) => l());
  if (on) play("tick");
}

export function subscribeSound(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!A) return null;
  ctx ??= new A();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** One short note: a sine that starts at `gain` and fades out. */
function note(c: AudioContext, freq: number, at: number, length: number, gain: number, type: OscillatorType = "sine") {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + length + 0.02);
}

export function play(kind: "tick" | "chime") {
  if (!soundOn()) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.01;
  if (kind === "tick") {
    // A dry click with a little body: a high triangle blip over a low one.
    note(c, 2400, t, 0.04, 0.05, "triangle");
    note(c, 180, t, 0.06, 0.06);
  } else {
    // Three rising notes (an E major arpeggio), quiet and quick.
    [659.25, 830.61, 987.77].forEach((f, i) => note(c, f, t + i * 0.085, 0.42, 0.06));
  }
}
