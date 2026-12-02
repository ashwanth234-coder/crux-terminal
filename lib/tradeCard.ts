import { CRUX_MARK_PATH } from "@/components/site/Logo";
import { drawAvatar } from "@/lib/avatars";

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

export async function drawTradeCard(c: TradeCard): Promise<Blob> {
  const photo = await loadPhoto(c.trader?.photo);
  const W = 1200;
  const H = 675;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("This browser can't draw the card.");
  const up = c.pnl.usd >= 0;
  const tone = up ? "#2ee774" : "#ff4d5e";
  const font = (px: number, weight = 600) => `${weight} ${px}px Inter, "Segoe UI", system-ui, sans-serif`;

  // The ground: deep plum, a glow in the result's colour and a warm one behind the logo.
  g.fillStyle = "#0b0a13";
  g.fillRect(0, 0, W, H);
  const glow = (x: number, y: number, r: number, color: string) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(11,10,19,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  };
  glow(W * 0.78, H * 0.42, 520, up ? "rgba(46,231,116,0.20)" : "rgba(255,77,94,0.20)");
  glow(80, 60, 360, "rgba(255,90,10,0.16)");
  g.strokeStyle = "#2f2b47";
  g.lineWidth = 2;
  g.strokeRect(24, 24, W - 48, H - 48);

  // CRUX, with the orange X.
  g.fillStyle = "#f5f3ee";
  g.font = font(34, 500);
  g.textBaseline = "middle";
  const word = "C R U";
  g.fillText(word, 72, 92);
  const markX = 72 + g.measureText(word).width + 14;
  g.save();
  g.translate(markX, 92 - 17);
  g.scale(34 / 24, 34 / 24);
  g.fillStyle = "#ff5a0a";
  g.fill(new Path2D(CRUX_MARK_PATH), "evenodd");
  g.restore();
  g.textAlign = "right";
  g.fillStyle = "#b9b6cc";
  g.font = font(22, 500);
  g.fillText(`${c.title.toUpperCase()} · ${c.chain.toUpperCase()}`, W - 72, 92);

  // The coin and the result.
  g.textAlign = "left";
  g.fillStyle = "#f5f3ee";
  g.font = font(64, 700);
  g.fillText(`$${c.symbol}`, 72, 230);
  g.fillStyle = tone;
  g.font = font(168, 800);
  g.fillText(pctText(c.pnl.pct), 64, 370);
  g.font = font(44, 600);
  g.fillText(usdText(c.pnl.usd), 72, 470);

  // Who traded it: the pixel avatar and @name, right of the coin.
  if (c.trader) {
    const size = 72;
    const ax = W - 72 - size;
    const ay = 230 - size / 2;
    g.save();
    g.beginPath();
    g.arc(ax + size / 2, ay + size / 2, size / 2, 0, Math.PI * 2);
    g.clip();
    if (photo) g.drawImage(photo, ax, ay, size, size);
    else drawAvatar(g, c.trader.avatar, ax, ay, size);
    g.restore();
    g.textAlign = "right";
    g.fillStyle = "#f5f3ee";
    g.font = font(30, 600);
    g.fillText(`@${c.trader.name}`, ax - 18, 230);
    g.textAlign = "left";
  }

  // The two facts, the date and the address.
  g.font = font(24, 500);
  let x = 72;
  for (const [label, value] of c.facts) {
    g.fillStyle = "#b9b6cc";
    g.fillText(label, x, 560);
    g.fillStyle = "#f5f3ee";
    g.font = font(30, 600);
    g.fillText(value, x, 600);
    g.font = font(24, 500);
    x += 300;
  }
  g.textAlign = "right";
  g.fillStyle = "#b9b6cc";
  g.fillText(new Date(c.at ?? Date.now()).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }), W - 72, 560);
  g.fillStyle = "#ffc53d";
  g.font = font(28, 700);
  g.fillText("cruxprotocol.xyz", W - 72, 600);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the picture."))), "image/png"));
}
