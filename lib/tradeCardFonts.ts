import { Anton, Instrument_Serif, Playfair_Display } from "next/font/google";

/**
 * The trade card's own type (founder 2026-12-11: "creative, epic, classic, better font"): Anton, tall and loud, for
 * the result; Playfair Display black italic for the coin; Instrument Serif italic for the line under it. Not preloaded:
 * fetched only when a card is drawn.
 */
const anton = Anton({ weight: "400", subsets: ["latin"], display: "swap", preload: false });
const playfair = Playfair_Display({ weight: "900", style: "italic", subsets: ["latin"], display: "swap", preload: false });
const serif = Instrument_Serif({ weight: "400", style: "italic", subsets: ["latin"], display: "swap", preload: false });

export const CARD_FONTS = { result: anton.style.fontFamily, coin: playfair.style.fontFamily, line: serif.style.fontFamily };
