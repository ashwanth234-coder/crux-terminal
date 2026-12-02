"use client";

import { useMemo, useState } from "react";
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

/**
 * The login's picture: its own uploaded photo when it has one (falling back to the pixel avatar if it can't load),
 * else its pixel avatar.
 */
export function ProfilePic({ avatar, photo, size = 24, className = "", title }: { avatar: number; photo?: string | null; size?: number; className?: string; title?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (photo && broken !== photo)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a small uploaded square from Crux's own image store
      <img
        src={photo}
        alt={title ?? ""}
        width={size}
        height={size}
        onError={() => setBroken(photo)}
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  return <Avatar n={avatar} size={size} className={className} title={title} />;
}
