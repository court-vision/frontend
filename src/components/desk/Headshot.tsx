"use client";

import { useEffect, useRef, useState } from "react";
import { SantaHat, useChristmas } from "@/components/desk/Christmas";
import dk from "@/components/desk/desk.module.css";

/**
 * NBA's portrait, keyed by the nba_api id (`nba.players.id`). The CDN answers
 * an unknown id with its own silhouette, so a failure means the network; initials
 * stand in then, and when there is no id at all. `hat` is for the one portrait
 * a panel is about: the Christmas themes put a Santa hat on it, and the portrait
 * steps down a little so the hat clears the edge above.
 */
export function Headshot({ nbaId, name, size = 30, hat = false }: { nbaId: number | null | undefined; name: string; size?: number; hat?: boolean }) {
  const [failed, setFailed] = useState<number | null>(null);
  const img = useRef<HTMLImageElement>(null);
  const hatted = useChristmas() && hat;

  // An image that failed before hydration never fires React's onError.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0 && nbaId != null) setFailed(nbaId);
  }, [nbaId]);

  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  const face = (
    <span className={dk.face} style={{ width: size, height: size }} data-face aria-hidden>
      {nbaId != null && failed !== nbaId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={img}
          src={`https://cdn.nba.com/headshots/nba/latest/260x190/${nbaId}.png`}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(nbaId)}
        />
      ) : (
        <span className={dk.faceInitials}>{initials}</span>
      )}
    </span>
  );
  if (!hat) return face;
  return (
    <span className={dk.faceHat} style={{ width: size, height: size, marginTop: hatted ? size * 0.12 : undefined }}>
      {face}
      <SantaHat size={size} />
    </span>
  );
}
