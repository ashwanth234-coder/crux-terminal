import { CRUX_MARK_PATH } from "@/components/site/Logo";
import { drawAvatar } from "@/lib/avatars";
import { CARD_FONTS } from "@/lib/tradeCardFonts";

/**
 * A trade as a shareable picture (1200×675, X's large card size), drawn in the browser from the trader's own numbers:
 * there's no public link that turns any numbers into a Crux card.
 */
export type TradeCard = {
  symbol: string;
  chain: string;
  /** "Closed trade" or "Open trade". */
  title: string;
  pnl: { usd: number; pct: number };
  /** Two facts under the result, e.g. ["Paid", "$5.00"], ["Got back", "$12.40"]. */
  facts: [string, string][];
  /** When it closed (an open trade: now, when the picture is made). */
  at?: number;
  /** Who traded it: the login's public name and pixel avatar (lib/avatars), when it picked one. */
  trader?: { name: string; avatar: number; photo?: string };
};

export const pctText = (pct: number) => `${pct >= 0 ? "+" : "−"}${Math.abs(pct) >= 1000 ? Math.abs(pct).toFixed(0) : Math.abs(pct).toFixed(1)}%`;
export const usdText = (usd: number) => {
  const a = Math.abs(usd);
  return `${usd >= 0 ? "+" : "−"}$${a >= 1000 ? a.toFixed(0) : a >= 1 ? a.toFixed(2) : a.toFixed(a >= 0.01 ? 2 : 4)}`;
};

/** What the trade did to the money, as a multiple ("2.9×"), from its percentage. */
export const multipleText = (pct: number) => {
  const m = Math.max(0, 1 + pct / 100);
  return `${m >= 10 ? m.toFixed(0) : m.toFixed(m >= 1 ? 1 : 2)}×`;
};

/** The line under the coin, in plain words: as honest about a loss as about a win. */
export function tagline(c: Pick<TradeCard, "title" | "pnl">): string {
  const open = /^open/i.test(c.title);
  if (c.pnl.pct >= 100) return open ? `${multipleText(c.pnl.pct)} the money, and still in` : `Turned it into ${multipleText(c.pnl.pct)}`;
  if (c.pnl.pct >= 0) return open ? "Still riding it" : "In and out, in profit";
  return open ? "Down for now, still holding" : "Took the loss, on to the next";
}

/** The words posted with the picture. */
export const tradeCardText = (c: TradeCard) => `${pctText(c.pnl.pct)} on $${c.symbol}, traded on Crux. cruxprotocol.xyz`;

/** The trader's own picture, ready to draw (Crux's image store allows any page to read it), or null to use the pixel avatar. */
function loadPhoto(url: string | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    setTimeout(() => resolve(null), 4_000);
    img.src = url;
  });
}

/** The site's own families (app/layout), read from the page, with plain fallbacks. */
function siteFont(variable: string, fallback: string): string {
  const v = typeof document !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue(variable).trim() : "";
  return v ? `${v}, ${fallback}` : fallback;
}

/** The card's fonts, fetched before drawing (a canvas doesn't wait for them); a slow one just falls back. */
async function loadFonts(fonts: string[]) {
  if (typeof document === "undefined" || !document.fonts) return;
  const wait = Promise.all(fonts.map((f) => document.fonts.load(f).catch(() => [])));
  await Promise.race([wait, new Promise((r) => setTimeout(r, 2_500))]);
}

/** A small number generator, so the grain is the same on every card. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** A colour between two "#rrggbb" colours (t 0: a, 1: b). */
function mixHex(a: string, b: string, t: number): string {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t)).join(",")})`;
}

export async function drawTradeCard(c: TradeCard): Promise<Blob> {
  const sans = siteFont("--font-geist", `"Segoe UI", system-ui, sans-serif`);
  const mono = siteFont("--font-geist", `"Segoe UI", system-ui, sans-serif`);
  const big = `${CARD_FONTS.result}, Impact, "Arial Narrow Bold", sans-serif`;
  const serif = `${CARD_FONTS.line}, Georgia, serif`;
  const coinFont = `${CARD_FONTS.coin}, Georgia, serif`;
  const [photo] = await Promise.all([
    loadPhoto(c.trader?.photo),
    loadFonts([`200px ${big}`, `italic 40px ${serif}`, `italic 900 60px ${coinFont}`, `800 40px ${sans}`, `600 30px ${mono}`]),
  ]);

  const W = 1200;
  const H = 675;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("This browser can't draw the card.");
  const up = c.pnl.usd >= 0;
  const tone = up ? "#2ee774" : "#ff4d5e";
  const toneLight = up ? "#d6ffe6" : "#ffd6da";
  const toneA = (a: number) => (up ? `rgba(46,231,116,${a})` : `rgba(255,77,94,${a})`);
  const GOLD = "#ffc53d";
  const CREAM = "#f6f1e4";
  const MUTED = "#a9a3bd";
  const spaced = (px: number) => {
    (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${px}px`;
  };
  const sideTone: [string, string] = up ? ["#1fae58", "#052a15"] : ["#c22b42", "#33070f"];

  /**
   * Raised lettering: a solid side built up layer by layer, down and to the right, a soft shadow on the ground under
   * it, a dark rim, the lit face (with its glow) and a thin shine along the top edges.
   */
  const raised = (text: string, x: number, y: number, depth: number, side: [string, string], face: string | CanvasGradient, glowColor?: string) => {
    const dx = 0.55;
    g.save();
    g.shadowColor = "rgba(0,0,0,0.8)";
    g.shadowBlur = depth * 2.4;
    g.shadowOffsetY = depth * 0.9;
    g.fillStyle = side[1];
    g.fillText(text, x + depth * dx, y + depth);
    g.restore();
    for (let i = depth; i >= 1; i--) {
      g.fillStyle = mixHex(side[0], side[1], i / depth);
      g.fillText(text, x + i * dx, y + i);
    }
    g.save();
    g.lineJoin = "round";
    g.lineWidth = 3;
    g.strokeStyle = "rgba(0,0,0,0.45)";
    g.strokeText(text, x, y);
    if (glowColor) {
      g.shadowColor = glowColor;
      g.shadowBlur = 44;
    }
    g.fillStyle = face;
    g.fillText(text, x, y);
    g.restore();
    g.save();
    g.lineWidth = Math.max(1, depth / 8);
    g.strokeStyle = "rgba(255,255,255,0.32)";
    g.strokeText(text, x - 0.6, y - 1.2);
    g.restore();
  };

  /** A raised pill, like a gold casino button: a darker edge under it, a lit top, a fine shine line. */
  const pill = (x: number, y: number, w: number, h: number, top: string, bottom: string, edge: string) => {
    g.save();
    g.shadowColor = "rgba(0,0,0,0.6)";
    g.shadowBlur = 14;
    g.shadowOffsetY = 6;
    g.beginPath();
    g.roundRect(x, y + 4, w, h, h / 2);
    g.fillStyle = edge;
    g.fill();
    g.restore();
    const face = g.createLinearGradient(0, y, 0, y + h);
    face.addColorStop(0, top);
    face.addColorStop(1, bottom);
    g.beginPath();
    g.roundRect(x, y, w, h, h / 2);
    g.fillStyle = face;
    g.fill();
    g.beginPath();
    g.roundRect(x + h / 4, y + 2, w - h / 2, 1.5, 1);
    g.fillStyle = "rgba(255,255,255,0.45)";
    g.fill();
  };

  // The ground: near-black, the result's glow on the right, a warm one top left, light falling in from above.
  g.fillStyle = "#07060c";
  g.fillRect(0, 0, W, H);
  const glow = (x: number, y: number, r: number, color: string) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(7,6,12,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  };
  glow(W * 0.8, H * 0.5, 560, toneA(0.2));
  glow(60, 40, 420, "rgba(255,90,10,0.18)");
  glow(W * 0.45, H + 60, 420, "rgba(255,197,61,0.07)");
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const [x, spread, a] of [
    [W * 0.66, 90, 0.05],
    [W * 0.78, 60, 0.04],
    [W * 0.9, 120, 0.035],
  ] as const) {
    const ray = g.createLinearGradient(0, 0, 0, H);
    ray.addColorStop(0, `rgba(255,236,200,${a})`);
    ray.addColorStop(1, "rgba(255,236,200,0)");
    g.fillStyle = ray;
    g.beginPath();
    g.moveTo(x - 18, 0);
    g.lineTo(x + 18, 0);
    g.lineTo(x + spread - 260, H);
    g.lineTo(x - spread - 260, H);
    g.closePath();
    g.fill();
  }
  g.restore();

  // A big faint Crux X behind the result.
  g.save();
  g.translate(W - 500, 110);
  g.scale(470 / 24, 470 / 24);
  g.fillStyle = "rgba(255,255,255,0.03)";
  g.fill(new Path2D(CRUX_MARK_PATH), "evenodd");
  g.restore();

  // Fine grain, so it reads as print rather than a screen.
  const rnd = seeded(7);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(255,255,255,${0.015 + rnd() * 0.03})`;
    g.fillRect(rnd() * W, rnd() * H, 1.2, 1.2);
  }

  // A gold double frame with diamonds at the corners, like a winning ticket.
  const gold = g.createLinearGradient(0, 0, W, H);
  gold.addColorStop(0, "rgba(255,197,61,0.9)");
  gold.addColorStop(0.5, "rgba(255,138,40,0.5)");
  gold.addColorStop(1, "rgba(255,197,61,0.9)");
  g.strokeStyle = gold;
  g.lineWidth = 2;
  g.strokeRect(22, 22, W - 44, H - 44);
  g.strokeStyle = "rgba(255,197,61,0.2)";
  g.lineWidth = 1;
  g.strokeRect(32, 32, W - 64, H - 64);
  g.fillStyle = GOLD;
  for (const [x, y] of [
    [22, 22],
    [W - 22, 22],
    [22, H - 22],
    [W - 22, H - 22],
  ]) {
    g.beginPath();
    g.moveTo(x, y - 9);
    g.lineTo(x + 9, y);
    g.lineTo(x, y + 9);
    g.lineTo(x - 9, y);
    g.closePath();
    g.fill();
  }

  // CRUX, with the orange X.
  g.textBaseline = "middle";
  g.fillStyle = CREAM;
  g.font = `700 30px ${sans}`;
  spaced(10);
  g.fillText("CRU", 72, 92);
  const markX = 72 + g.measureText("CRU").width + 2;
  spaced(0);
  g.save();
  g.translate(markX, 92 - 15);
  g.scale(30 / 24, 30 / 24);
  g.fillStyle = "#ff5a0a";
  g.fill(new Path2D(CRUX_MARK_PATH), "evenodd");
  g.restore();

  // A stamp: closed / open, and the chain.
  const stamp = `${c.title.replace(/\s*trade$/i, "").toUpperCase()} · ${c.chain.toUpperCase()}`;
  g.font = `600 17px ${mono}`;
  spaced(3);
  const sw = g.measureText(stamp).width + 36;
  const sx = W - 72 - sw;
  pill(sx, 70, sw, 40, up ? "#1d6b3d" : "#7a2030", up ? "#0f3d22" : "#4a1019", up ? "#062012" : "#26070c");
  g.fillStyle = up ? "#bfffd7" : "#ffd0d6";
  g.fillText(stamp, sx + 18, 91);
  spaced(0);

  // The coin, and its line in italic.
  g.font = `italic 900 66px ${coinFont}`;
  const coinFace = g.createLinearGradient(0, 160, 0, 212);
  coinFace.addColorStop(0, "#fffaf0");
  coinFace.addColorStop(1, "#e8d3a0");
  raised(`$${c.symbol}`, 72, 186, 6, ["#b8862a", "#3d2906"], coinFace);
  g.fillStyle = "#cfc6dd";
  g.font = `italic 36px ${serif}`;
  g.fillText(tagline(c), 76, 244);

  // The result: tall, glowing, sized to fit beside the trader.
  const pct = pctText(c.pnl.pct);
  let size = 220;
  g.font = `${size}px ${big}`;
  while (g.measureText(pct).width > 740 && size > 120) {
    size -= 10;
    g.font = `${size}px ${big}`;
  }
  g.textBaseline = "alphabetic";
  const base = 472;
  const fill = g.createLinearGradient(0, -size * 0.8, 0, 0); // drawn after a move to the baseline (below)
  fill.addColorStop(0, toneLight);
  fill.addColorStop(0.5, tone);
  fill.addColorStop(1, tone);
  g.save();
  g.translate(70, base);
  g.transform(1, 0, -0.08, 1, 0, 0);
  raised(pct, 0, 0, 16, sideTone, fill, toneA(0.45));
  g.restore();

  // The dollars, and a gold chip with the multiple.
  g.textBaseline = "middle";
  g.font = `800 42px ${sans}`;
  const usd = usdText(c.pnl.usd);
  raised(usd, 72, 516, 4, sideTone, tone);
  const chip = multipleText(c.pnl.pct);
  const cx = 72 + g.measureText(usd).width + 24;
  g.font = `800 22px ${mono}`;
  const cw = g.measureText(chip).width + 30;
  pill(cx, 496, cw, 38, "#ffe08a", "#e0a11f", "#7a4d00");
  g.fillStyle = "#2a1600";
  g.fillText(chip, cx + 15, 516);

  // Who traded it: the avatar in a gold ring and @name.
  if (c.trader) {
    const sz = 108;
    const ax = W - 72 - sz;
    const ay = 168;
    const ox = ax + sz / 2;
    const oy = ay + sz / 2;
    g.save();
    g.shadowColor = "rgba(0,0,0,0.7)";
    g.shadowBlur = 24;
    g.shadowOffsetY = 12;
    g.beginPath();
    g.arc(ox, oy + 7, sz / 2 + 8, 0, Math.PI * 2);
    g.fillStyle = "#6b4300";
    g.fill();
    g.restore();
    const rim = g.createLinearGradient(0, ay - 8, 0, ay + sz + 8);
    rim.addColorStop(0, "#fff0b8");
    rim.addColorStop(0.45, "#ffc53d");
    rim.addColorStop(1, "#b0700a");
    g.beginPath();
    g.arc(ox, oy, sz / 2 + 8, 0, Math.PI * 2);
    g.fillStyle = rim;
    g.fill();
    g.beginPath();
    g.arc(ox, oy, sz / 2 + 2, 0, Math.PI * 2);
    g.fillStyle = "#5a3800";
    g.fill();
    g.save();
    g.beginPath();
    g.arc(ax + sz / 2, ay + sz / 2, sz / 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "#07060c";
    g.fillRect(ax, ay, sz, sz);
    if (photo) g.drawImage(photo, ax, ay, sz, sz);
    else drawAvatar(g, c.trader.avatar, ax, ay, sz);
    const shine = g.createLinearGradient(0, ay, 0, ay + sz);
    shine.addColorStop(0, "rgba(255,255,255,0.22)");
    shine.addColorStop(0.45, "rgba(255,255,255,0)");
    shine.addColorStop(1, "rgba(0,0,0,0.25)");
    g.fillStyle = shine;
    g.fillRect(ax, ay, sz, sz);
    g.restore();
    g.textAlign = "center";
    g.fillStyle = CREAM;
    g.font = `700 26px ${sans}`;
    g.fillText(`@${c.trader.name}`, ax + sz / 2, ay + sz + 42);
    g.textAlign = "left";
  }

  // A gold rule, then the two facts, the date and the address.
  const rule = g.createLinearGradient(72, 0, W - 72, 0);
  rule.addColorStop(0, "rgba(255,197,61,0.55)");
  rule.addColorStop(1, "rgba(255,197,61,0.05)");
  g.fillStyle = rule;
  g.fillRect(72, 562, W - 144, 1);
  let x = 72;
  for (const [label, value] of c.facts) {
    g.fillStyle = MUTED;
    g.font = `600 15px ${mono}`;
    spaced(3);
    g.fillText(label.toUpperCase(), x, 592);
    spaced(0);
    g.fillStyle = CREAM;
    g.font = `600 28px ${mono}`;
    g.fillText(value, x, 624);
    x += 260;
  }
  g.textAlign = "right";
  g.fillStyle = MUTED;
  g.font = `600 15px ${mono}`;
  spaced(3);
  g.fillText(new Date(c.at ?? Date.now()).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }).toUpperCase(), W - 72, 592);
  spaced(0);
  g.font = `800 28px ${sans}`;
  raised("cruxprotocol.xyz", W - 72, 622, 3, ["#a8700a", "#3d2700"], GOLD);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the picture."))), "image/png"));
}
