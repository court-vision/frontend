/**
 * The approve page's code (`cv login` prints it and puts it in the page's address), and the words on
 * a signed-in terminal's row. Pure, so they test without a browser.
 */
import { shortDay } from "./push-copy";
import { formatRelativeTime } from "./relative-time";
import type { CvLogin, CvTerminal } from "@/types/cv";

/** Where `cv login` sends its person. */
export const CV_PAGE = "/cv";

/** The code as the terminal shows it, WDJB-MJHT, however it was typed or linked; null when it can't be one. */
export function cvCode(typed: string | null | undefined): string | null {
  const letters = (typed ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z]{8}$/.test(letters) ? `${letters.slice(0, 4)}-${letters.slice(4)}` : null;
}

/** The approve page for a code. */
export function cvPagePath(code: string): string {
  return `${CV_PAGE}?code=${encodeURIComponent(code)}`;
}

const ASK_AGAIN_MS = 30_000;

/** How long until a login on the page is worth asking about again: when it ends, by its own word. */
export function untilOver(login: CvLogin, now: number): number | false {
  if (login.state !== "pending") return false;
  // A computer whose clock is ahead asks early, so not at once, and then every so often.
  return Math.max(ASK_AGAIN_MS, Date.parse(login.expires_at) + 1_000 - now);
}

/** A signed-in terminal's line: since when, and when it last asked for something. */
export function terminalSub(terminal: CvTerminal, now: number, tz?: string): string {
  const since = shortDay(terminal.signed_in_at, tz);
  return `${since ? `Signed in ${since} · ` : ""}last used ${formatRelativeTime(Date.parse(terminal.last_used_at), now)}`;
}
