"use client";

import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { Braces, Search, Sparkles, UserRound } from "lucide-react";
import { LogoMark, Wordmark } from "@/components/brand/Logo";
import { GuestMenu } from "@/components/guest/GuestMenu";
import { useViewer } from "@cv/core/lib/viewer";
import { BarTrim, SnowYard, StringLights, useChristmas } from "./Christmas";
import { PaletteBar } from "./CommandPalette";
import { CrustLeaves } from "./FallLeaves";
import { RefreshButton, type Reread } from "./RefreshButton";
import { ACCOUNT, DESKS, DEVELOPER, deskHref, type DeskId } from "@cv/core/desks/desk/routes";
import { TERMINAL_KEY, TERMINAL_KEYS, TERMINAL_VIEW_KEYS, TerminalPane, terminalKeys } from "./Terminal";
import { ThemePicker } from "./ThemePicker";
import { themeLeaves } from "@cv/core/desks/desk/themes";
import { useDeskTheme } from "./useDeskTheme";
import { usePalette } from "./usePalette";
import { useTerminal, useTerminalSide } from "./useTerminal";
import type { SportKey } from "@cv/core/lib/sports";
import dk from "./desk.module.css";

/** The command palette's key, the same on every desk, listed after the desk's own. Nothing else of it is on screen until pressed. */
const PALETTE_KEY: [string, string] = ["⌘K", "commands"];

interface DeskBarProps {
  desk: DeskId;
  /** Sample data (of a sport, where the page names one): the desk tabs stay in the demo, and a badge says so. */
  demo?: boolean | SportKey | null;
  /** The desk's context: which team, which room. */
  children?: React.ReactNode;
  /** Desk-specific status on the right, before refresh and theme. */
  right?: React.ReactNode;
  /** Reads the desk from the provider again; without it there is no refresh button. */
  onRefresh?: Reread;
}

/**
 * The top of every desk: the mark, the desks, the desk's context, then status.
 * The mark and the desk tabs stay put; everything after them scrolls sideways
 * when it does not fit, so no control is squeezed or pushed off screen. While
 * the command palette is open its field stands where the tabs were. A theme's
 * trim hangs from the bar's bottom edge (Harvest's leaves, the Christmas
 * lights), and the Christmas themes stand a tree in the bar's spare room.
 *
 * Phones: the desk tabs move to a bar of their own at the bottom of the screen
 * (`PhoneTabs`), so the top bar keeps its room for the desk's context and
 * controls. The account door stays pinned at the end, a search button opens
 * the command palette (no ⌘K on a phone), and the Developer desk is reached
 * through the palette.
 */
export function DeskBar({ desk, demo = null, children, right, onRefresh }: DeskBarProps) {
  const paletteOpen = usePalette((s) => s.open);
  const openPalette = usePalette((s) => s.setOpen);
  const leaves = useDeskTheme((s) => themeLeaves(s.theme));
  const christmas = useChristmas();
  const { guest } = useViewer();
  return (
    <>
      <header className={dk.bar} data-desk-bar="" data-palette={paletteOpen ? "" : undefined}>
        {leaves && !paletteOpen ? <CrustLeaves /> : null}
        {christmas && !paletteOpen ? <StringLights /> : null}
        {/* The logo in the theme's colors; phones show the mark alone. */}
        <Link href="/" className={dk.mark} title="Back to Court Vision" aria-label="Court Vision">
          <LogoMark size={26} />
          <Wordmark className={dk.markText} />
        </Link>
        {paletteOpen ? (
          <PaletteBar />
        ) : (
          <nav className={dk.tabs} aria-label="Desks">
            {DESKS.map((x) => (
              <Link
                key={x.id}
                href={deskHref(x.href, demo)}
                className={dk.tab}
                aria-current={x.id === desk ? "page" : undefined}
              >
                {x.label}
              </Link>
            ))}
          </nav>
        )}
        <div className={dk.barScroll}>
          <span className={dk.divider} />
          {children}
          {christmas ? <BarTrim /> : <span className={dk.spacer} />}
          {right}
          {demo ? (
            <span className={`${dk.badge} ${dk.badgeDemo}`} title="Sample data. Nothing is sent anywhere.">
              <Sparkles size={11} /> Demo
            </span>
          ) : null}
          {onRefresh ? <RefreshButton onRefresh={onRefresh} /> : null}
          <ThemePicker />
          <Link
            href={deskHref(DEVELOPER.href, demo)}
            className={`${dk.iconBtn} ${dk.iconLink} ${dk.wideOnly}`}
            aria-label="Developer desk"
            aria-current={desk === DEVELOPER.id ? "page" : undefined}
            title="Developer desk: the API, keys and the query builder"
          >
            <Braces size={14} />
          </Link>
        </div>
        {paletteOpen ? null : (
          <button type="button" className={`${dk.iconBtn} ${dk.phoneOnly}`} onClick={() => openPalette(true)} aria-label="Search and commands">
            <Search size={15} />
          </button>
        )}
        {/* After the scrolling row, not in it, so a phone always shows it; on a wide screen it stands where it did. */}
        {guest && !demo ? <GuestMenu /> : <AccountDoor desk={desk} demo={demo} />}
      </header>
      <PhoneTabs desk={desk} demo={demo} />
    </>
  );
}

/**
 * The desk tabs on a phone: a bar of their own along the bottom edge, where
 * a thumb reaches them (phones have no status line). The tab you are on carries the
 * same mark as in the top bar, on the edge it sits against. Hidden on wider
 * screens, where the tabs stay in the top bar.
 */
function PhoneTabs({ desk, demo }: { desk: DeskId; demo: DeskBarProps["demo"] }) {
  return (
    <nav className={dk.phoneTabs} aria-label="Desks">
      {DESKS.map((x) => (
        <Link key={x.id} href={deskHref(x.href, demo)} className={dk.tab} aria-current={x.id === desk ? "page" : undefined}>
          {x.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * The Account desk's door: your avatar, last on the bar. Signed out it is a
 * plain figure; the desk behind it asks you to sign in.
 */
function AccountDoor({ desk, demo }: { desk: DeskId; demo: DeskBarProps["demo"] }) {
  const { user, isSignedIn } = useUser();
  const initials = (user?.firstName?.[0] ?? "") + (user?.lastName?.[0] ?? "");
  const email = user?.primaryEmailAddress?.emailAddress;
  const fallback = initials || (email ? email[0].toUpperCase() : "");
  return (
    <Link
      href={deskHref(ACCOUNT.href, demo)}
      className={`${dk.iconBtn} ${dk.iconLink}`}
      aria-label="Account desk"
      aria-current={desk === ACCOUNT.id ? "page" : undefined}
      title="Account: your teams, the accounts they read through, alerts"
    >
      {isSignedIn && user?.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={dk.avatar} src={user.imageUrl} alt="" draggable={false} />
      ) : isSignedIn && fallback ? (
        <span className={dk.avatarInitials}>{fallback}</span>
      ) : (
        <UserRound size={14} />
      )}
    </Link>
  );
}

/**
 * The bottom line of every desk: the keys that work here (then the terminal's key and ⌘K, which
 * work everywhere), then whatever the desk reports. When the line runs short, the desk's own keys
 * give way from the end, whole, so ⌘K and the desk's report always show. The terminal pane, when
 * open, hangs from the line's top edge, and while you type in it the line lists the terminal's keys
 * instead of the desk's. The Christmas themes put their yard (trees and presents in the snow) in a
 * strip of its own just above the line. Phones have no keys and no terminal: the line shows the
 * desk's report alone, above the desk tabs, and none at all when there is no report.
 *
 * `terminal={false}` leaves the pane out: a desk drawn twice (the Week desk kept mounted behind a
 * past week) shows it once.
 */
export function DeskStatus({
  keys,
  children,
  terminal = true,
}: {
  keys: Array<[string, string]>;
  children?: React.ReactNode;
  terminal?: boolean;
}) {
  const hint = ([k, label]: [string, string]) => (
    <span key={`${k}-${label}`}>
      <span className={dk.kbd}>{k}</span> {label}
    </span>
  );
  const christmas = useChristmas();
  const open = useTerminal((s) => s.open) && terminal;
  const typing = useTerminal((s) => s.focused) && open;
  const viewing = useTerminal((s) => s.viewTitle != null) && typing;
  const side = useTerminalSide();
  return (
    <>
      {christmas ? <SnowYard /> : null}
      {terminal ? <TerminalPane /> : null}
      <footer className={dk.status} style={open && !side ? { borderTop: 0 } : undefined}>
        <span className={dk.keys}>
          <div className={dk.keyList}>{(viewing ? terminalKeys(TERMINAL_VIEW_KEYS, side) : typing ? terminalKeys(TERMINAL_KEYS, side) : keys).map(hint)}</div>
          {typing ? null : hint(TERMINAL_KEY)}
          {hint(PALETTE_KEY)}
        </span>
        <span className={dk.spacer} />
        {children}
      </footer>
    </>
  );
}
