/**
 * Crux's own icons, cut like its mark: square ends, sharp corners, straight lines and 45° turns, on the same 24 grid.
 * One weight everywhere. Add a new icon here instead of drawing one in place.
 */
const PATHS = {
  home: "M4 11 L12 3 L20 11 V20 H14.5 V14 H9.5 V20 H4 Z",
  markets: "M3 18 L9 12 L13 16 L21 8 M15 8 H21 V14",
  launch: "M12 21 V5 M5 12 L12 5 L19 12",
  wallet: "M20 10 V6 H4 V19 H20 V16 M22 10 H16 L13 13 L16 16 H22 Z",
  search: "M8 4 H13 L17 8 V13 L13 17 H8 L4 13 V8 Z M15 15 L21 21",
  close: "M5 5 L19 19 M19 5 L5 19",
  plus: "M12 4 V20 M4 12 H20",
  mic: "M9 3 H15 V13 H9 Z M5 11 V14 L8 17 H16 L19 14 V11 M12 17 V22",
  arrow: "M4 12 H19 M12 5 L19 12 L12 19",
  lock: "M5 11 H19 V20 H5 Z M8 11 V7 L11 4 H13 L16 7 V11",
  star: "M12 3 L14.8 9 L21 9.8 L16.5 14.2 L17.6 20.5 L12 17.5 L6.4 20.5 L7.5 14.2 L3 9.8 L9.2 9 Z",
  receipt: "M6 3 H18 V21 L15 18 L12 21 L9 18 L6 21 Z M9 8 H15 M9 12 H15",
} as const;

export type GlyphName = keyof typeof PATHS;

export function Glyph({ name, className = "h-5 w-5", filled = false }: { name: GlyphName; className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="butt" strokeLinejoin="miter" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
