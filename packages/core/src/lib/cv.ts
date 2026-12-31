/**
 * The approve page's code (`cv login` prints it and puts it in the page's address), and the words on
 * a signed-in device's row. Pure, so they test without a browser.
 */
import { ApiError } from "@cv/core/lib/api-error";
import { shortDay } from "@cv/core/lib/push-copy";
import { formatRelativeTime } from "@cv/core/lib/relative-time";
import type { CvLogin, SignedInDevice } from "@cv/core/types/cv";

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

/** The code expired, was used already, or somebody else answered it: this one won't come back. */
export function cvLoginGone(error: unknown): boolean {
  return error instanceof ApiError && error.code === "CV_LOGIN_NOT_FOUND";
}

const ASK_AGAIN_MS = 30_000;

/**
 * When to read a login on the page again: every so often while it waits, since only the server knows
 * when its time is up (this computer's clock may be off). A read that failed is tried again too.
 */
export function cvLoginAskAgain(login: CvLogin | undefined, error: unknown): number | false {
  return login?.state === "pending" && !cvLoginGone(error) ? ASK_AGAIN_MS : false;
}

/** A signed-in terminal's or phone's line: since when, and when it last asked for something. */
export function deviceSub(device: SignedInDevice, now: number, tz?: string): string {
  const since = shortDay(device.signed_in_at, tz);
  return `${since ? `Signed in ${since} · ` : ""}last used ${formatRelativeTime(Date.parse(device.last_used_at), now)}`;
}
