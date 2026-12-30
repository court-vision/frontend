/**
 * The page the iPhone app opens to sign in, and what its address carries. Pure, so it tests without a browser.
 */

/** Where the app sends its person. */
export const APP_SIGN_IN_PAGE = "/app/sign-in";

/** What the app put in the address: the hash of the secret it made, and what it calls its phone. */
export interface AppSignInAsked {
  challenge: string;
  name: string;
}

/** What the app asked, or null when somebody came here by hand. */
export function appSignInAsked(params: Record<string, string | string[] | undefined>): AppSignInAsked | null {
  const { challenge, name } = params;
  if (typeof challenge !== "string" || !/^[\w-]{43}$/.test(challenge)) return null;
  // One plain line, as the server keeps it: what would break it or print it backwards is dropped
  const line = typeof name === "string" ? name.replace(/[\p{C}\p{Z}]+/gu, " ").trim() : "";
  // Cut between characters: half an emoji is a name the server can't keep
  const plain = [...line].slice(0, 60).join("").trim();
  return { challenge, name: plain || "iPhone" };
}

/** The page's own address, for a sign-in that comes back to it. */
export function appSignInPath({ challenge, name }: AppSignInAsked): string {
  return `${APP_SIGN_IN_PAGE}?${new URLSearchParams({ challenge, name })}`;
}
