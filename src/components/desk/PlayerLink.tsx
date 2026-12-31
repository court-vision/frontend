"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { SCOUT_DESK } from "@cv/core/desks/desk/routes";
import { useSport } from "@cv/core/desks/desk/useSport";
import dk from "./desk.module.css";

/** A player's sheet on the Scout desk, by his NBA id (`nba.players.id`). */
export const scoutPlayerHref = (nbaId: number) => `${SCOUT_DESK}?p=${nbaId}`;

/**
 * What a player shown in a desk opens in the desk's own pane, by his provider (ESPN) id: a function
 * that opens him there, or null when the pane doesn't know him (his name then links to Scout by his
 * NBA id, a real link).
 */
export type PlayerDoor = (id: number) => (() => void) | null;

/** An NBA id Scout can open: a stand-in id (a draft roster's negative one for a pick with none) is not. */
const sheetId = (nbaId: number | null | undefined): number | null => (nbaId != null && nbaId > 0 ? nbaId : null);

/** What a player's link opens, for a desk's status line. */
export const scoutHint = (name: string) => `Opens ${name} on the Scout desk`;

type DataAttributes = { [key: `data-${string}`]: string | boolean | undefined };

interface PlayerLinkProps extends DataAttributes {
  /** His NBA id: Scout's sheets go by it. Without one there is nothing to open. */
  nbaId: number | null | undefined;
  /** Opens him in the desk's own player pane (the Week desk's stats) instead of on Scout. */
  onOpen?: (() => void) | null;
  /** The name's own class: the link takes the name element's place, so the row keeps its layout. */
  className?: string;
  /** Scout in a tab of its own, so the page stays open (a draft room, whose ESPN sync must not drop). */
  newTab?: boolean;
  title?: string;
  style?: React.CSSProperties;
  /** A desk's status line, told what the name under the pointer or the focus opens (Scout only). */
  hint?: ((text: string | null) => void) | null;
  /** His full name, for the hint, where the name shown is short. */
  name?: string;
  children: React.ReactNode;
}

/**
 * A player's name as the door to him, wherever a desk shows a player: his sheet on the Scout desk,
 * or the desk's own pane where it has one (`onOpen`). It stands in for the name's own element, so
 * the name looks as it did until the pointer or the keyboard is on it. A click on it is the
 * player's, never the row's or the control's it sits in. With no pane, and no NBA id or a sport
 * Scout has no sheets of, the name stays plain text.
 */
export function PlayerLink({ nbaId, onOpen, className, newTab = false, title, style, hint, name, children, ...data }: PlayerLinkProps) {
  const { does } = useSport();
  const cls = `${dk.plink} ${className ?? ""}`;
  if (onOpen) {
    return (
      <button
        type="button"
        className={cls}
        title={title}
        style={style}
        {...data}
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      >
        {children}
      </button>
    );
  }
  const id = does.scout ? sheetId(nbaId) : null;
  if (id == null) {
    return (
      <span className={className} title={title} style={style} {...data}>
        {children}
      </span>
    );
  }
  return (
    <Link
      href={scoutPlayerHref(id)}
      className={cls}
      title={title}
      style={style}
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener" : undefined}
      onClick={(e) => e.stopPropagation()}
      onMouseEnter={hint && name ? () => hint(scoutHint(name)) : undefined}
      onMouseLeave={hint ? () => hint(null) : undefined}
      onFocus={hint && name ? () => hint(scoutHint(name)) : undefined}
      onBlur={hint ? () => hint(null) : undefined}
      {...data}
    >
      {children}
    </Link>
  );
}

/**
 * A table row that opens its player the way Scout's tables do: a click anywhere on it goes to his
 * sheet. A click on a control of its own (the name's link, a button) is left to that control, and
 * the name's link is the keyboard's way in. Returns no handler for a player without an NBA id.
 */
export function usePlayerRow() {
  const router = useRouter();
  return useCallback(
    (nbaId: number | null | undefined) => {
      const id = sheetId(nbaId);
      if (id == null) return undefined;
      return (e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest("a, button, input, label")) return;
        // Text being selected in the row is not a click on it
        if (window.getSelection()?.toString()) return;
        router.push(scoutPlayerHref(id));
      };
    },
    [router]
  );
}
