"use client";

import { useMemo } from "react";
import { GRID, avatarPixels } from "@/lib/avatars";

/** A login's pixel avatar (lib/avatars), drawn from its number at any size. */
export function Avatar({ n, size = 24, className = "", title }: { n: number; size?: number; className?: string; title?: string }) {
  const px = useMemo(() => avatarPixels(n), [n]);
  return (
    <svg
      viewBox={`0 0 ${GRID} ${GRID}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`shrink-0 rounded-full ${className}`}
    >
      {px.map((p, i) => (
        <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill={p.c} />
      ))}
    </svg>
  );
}
