"use client";

import { useEffect, useRef, useState } from "react";
import { SantaHat, useChristmas } from "@/components/desk/Christmas";
import { useDeskScheme } from "@/components/desk/useDeskTheme";
import { useSport } from "@/components/desk/useSport";
import dk from "@/components/desk/desk.module.css";

/**
 * A player's portrait, by our own id for him in the sport he plays (`nbaId`: the nba_api id in
 * basketball, ESPN's in football, where a defense has its team's mark). Initials stand in where
 * there is no picture, when it doesn't load, and when there is no id at all. `hat` is for the one portrait
 * a panel is about: the Christmas themes put a Santa hat on it, and the portrait
 * steps down a little so the hat clears the edge above.
 */
export function Headshot({ nbaId, name, size = 30, hat = false }: { nbaId: number | null | undefined; name: string; size?: number; hat?: boolean }) {
  const [failed, setFailed] = useState<number | null>(null);
  const img = useRef<HTMLImageElement>(null);
  const hatted = useChristmas() && hat;
  const sport = useSport();
  const src = sport.headshot(nbaId ?? 0, useDeskScheme());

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
      {nbaId != null && src && failed !== nbaId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={img}
          src={src}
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
