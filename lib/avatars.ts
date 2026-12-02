// Pixel avatars drawn in code from a number (0-9999), so a profile stores only that number and every page draws the
// same face: the header, the account page, the first-login dialog and the share card's picture. Crux's own art: a
// 12×12 grid with a background, a face, hair or a hat, eyes (some with shades or a visor) and a mouth.

export const AVATAR_COUNT = 10_000;
export const GRID = 12;

export type Px = { x: number; y: number; w: number; h: number; c: string };

const BACKS = ["#ff5500", "#1f6feb", "#2ee774", "#a371f7", "#ffc53d", "#ff4d5e", "#14b8a6", "#f472b6", "#64748b", "#0ea5e9"];
const SKINS = ["#f5d0b5", "#e8b48f", "#c98e66", "#a46a44", "#7a4a2c", "#5a3520", "#ffe0bd", "#d9a37a"];
const HAIRS = ["#1b1b1f", "#4a2f1d", "#8a5a2b", "#d9a441", "#e8e3d9", "#c2410c", "#6d28d9", "#0f766e", "#be123c"];
const SHIRTS = ["#111111", "#f5f3ee", "#1e3a8a", "#7c2d12", "#14532d", "#3f3f46", "#ff5500", "#581c87"];
const SHADES = ["#0b0b0f", "#ff5500", "#22d3ee", "#e11d48"];

/** A small fixed random from the number (mulberry32), so a number is always the same face. Pure. */
function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length)];

/** The avatar's background colour (for rings and fallbacks). Pure. */
export const avatarBack = (n: number) => BACKS[Math.floor(rng(clampAvatar(n))() * BACKS.length)];

/** A valid avatar number from anything (bad input: 0). Pure. */
export function clampAvatar(n: unknown): number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n < AVATAR_COUNT ? n : 0;
}

/** The face's squares, back to front, on a 12×12 grid. Pure. */
export function avatarPixels(n: number): Px[] {
  const r = rng(clampAvatar(n));
  const back = pick(r, BACKS);
  const skin = pick(r, SKINS);
  const hair = pick(r, HAIRS);
  const shirt = pick(r, SHIRTS);
  const hairStyle = Math.floor(r() * 6);
  const eyeStyle = Math.floor(r() * 5);
  const mouthStyle = Math.floor(r() * 4);
  const shade = pick(r, SHADES);
  const out: Px[] = [];
  const px = (x: number, y: number, w: number, h: number, c: string) => out.push({ x, y, w, h, c });

  px(0, 0, GRID, GRID, back);
  // Shoulders and neck, then the head.
  px(2, 11, 8, 1, shirt);
  px(5, 10, 2, 1, skin);
  px(3, 3, 6, 7, skin);
  px(2, 6, 1, 2, skin); // ears
  px(9, 6, 1, 2, skin);

  // Hair or a hat.
  if (hairStyle === 0) px(3, 2, 6, 2, hair); // short
  else if (hairStyle === 1) {
    px(3, 1, 6, 3, hair); // tall, with a side part
    px(3, 4, 1, 2, hair);
  } else if (hairStyle === 2) {
    px(2, 2, 8, 2, hair); // long
    px(2, 4, 1, 6, hair);
    px(9, 4, 1, 6, hair);
  } else if (hairStyle === 3) {
    px(5, 0, 2, 3, hair); // a crest
  } else if (hairStyle === 4) {
    px(3, 1, 6, 2, shirt === "#111111" ? "#ff5500" : shirt); // a cap with its peak
    px(8, 3, 3, 1, shirt === "#111111" ? "#ff5500" : shirt);
  } else {
    px(3, 2, 6, 1, hair); // curls
    for (const x of [3, 5, 7]) px(x, 1, 1, 1, hair);
    for (const x of [4, 6, 8]) px(x, 3, 1, 1, hair);
  }

  // Eyes.
  if (eyeStyle === 3) {
    px(3, 5, 6, 2, shade); // shades
    px(4, 5, 1, 1, "#ffffff");
    px(7, 5, 1, 1, "#ffffff");
  } else if (eyeStyle === 4) {
    px(3, 6, 6, 1, shade); // a visor
  } else {
    const eye = eyeStyle === 2 ? "#1d4ed8" : "#111111";
    px(4, 6, 1, eyeStyle === 1 ? 1 : 2, eye);
    px(7, 6, 1, eyeStyle === 1 ? 1 : 2, eye);
    if (eyeStyle === 1) {
      px(4, 5, 1, 1, "#ffffff");
      px(7, 5, 1, 1, "#ffffff");
    }
  }

  // Mouth.
  if (mouthStyle === 0) px(5, 8, 2, 1, "#7f1d1d");
  else if (mouthStyle === 1) {
    px(4, 8, 1, 1, "#7f1d1d"); // a grin
    px(5, 9, 2, 1, "#7f1d1d");
    px(7, 8, 1, 1, "#7f1d1d");
  } else if (mouthStyle === 2) px(5, 8, 3, 1, "#3f1d1d"); // a smirk
  else px(5, 8, 2, 2, "#3f0d0d"); // surprised
  return out;
}

/** Six avatar numbers to choose from, from a page number (shuffle: the next page). Pure. */
export function avatarChoices(page: number, size = 6): number[] {
  const r = rng(page * 7919 + 13);
  const seen = new Set<number>();
  while (seen.size < size) seen.add(Math.floor(r() * AVATAR_COUNT));
  return [...seen];
}

/** Draws the avatar on a canvas at (x, y), `size` pixels wide (the share card). */
export function drawAvatar(g: CanvasRenderingContext2D, n: number, x: number, y: number, size: number) {
  const s = size / GRID;
  for (const p of avatarPixels(n)) {
    g.fillStyle = p.c;
    g.fillRect(Math.round(x + p.x * s), Math.round(y + p.y * s), Math.ceil(p.w * s), Math.ceil(p.h * s));
  }
}

// Usernames, as Crux's server checks them (crux-solver scripts/profiles.ts): 3-20 letters, numbers or _, with a
// letter. Reserved and rude names are the server's to refuse.
export const NAME_RULE = /^[A-Za-z0-9_]{3,20}$/;

/** What's wrong with a typed name before asking the server, or null. Pure. */
export function nameHint(name: string): string | null {
  if (name.length === 0) return null;
  if (/[^A-Za-z0-9_]/.test(name)) return "Only letters, numbers or _.";
  if (name.length < 3) return "At least 3 characters.";
  if (name.length > 20) return "At most 20 characters.";
  if (!/[A-Za-z]/.test(name)) return "Use at least one letter.";
  return null;
}
