/**
 * The page the iPhone app opens to sign in, and what its address carries. Pure, so it tests without a browser.
 */

/** Where the app sends its person. */
export const APP_SIGN_IN_PAGE = "/app/sign-in";

/**
 * Where the page sends the code when the app asks for it by a link (`door`, below): a page of the website that iOS opens in
 * our app alone, since the website names it (src/app/.well-known/apple-app-site-association). It has to be on www: iOS follows
 * no redirect there. The server writes the address itself (its services/app_sign_in.py), and the app waits for this one.
 */
export const APP_SIGNED_IN_PAGE = "/app/signed-in";
export const APP_LINK = `https://www.courtvision.dev${APP_SIGNED_IN_PAGE}`;
/** The app as Apple names it: the team that signs it, and mobile/app.json's bundleIdentifier. */
export const APP_ID = "H84ZW2M29A.dev.jlkendrick.vision";

/** The way the code goes back: by the link, or by the app's scheme, which any app can claim. Only the link ends in a key that may move. */
export type AppDoor = "link" | "scheme";

/** What the app put in the address: the hash of the secret it made, what it calls its phone, and how it wants its code. */
export interface AppSignInAsked {
  challenge: string;
  name: string;
  door: AppDoor;
}

/** What the app asked, or null when somebody came here by hand. */
export function appSignInAsked(params: Record<string, string | string[] | undefined>): AppSignInAsked | null {
  const { challenge, name, door } = params;
  if (typeof challenge !== "string" || !/^[\w-]{43}$/.test(challenge)) return null;
  // One plain line, as the server keeps it: what would break it or print it backwards is dropped
  const line = typeof name === "string" ? name.replace(/[\p{C}\p{Z}]+/gu, " ").trim() : "";
  // Cut between characters: half an emoji is a name the server can't keep
  const plain = [...line].slice(0, 60).join("").trim();
  // Its two builds from before the link say nothing. Where the code goes is never taken from here, only which of the two ways
  return { challenge, name: plain || "iPhone", door: door === "link" ? "link" : "scheme" };
}

/** The page's own address, for a sign-in that comes back to it. */
export function appSignInPath({ challenge, name, door }: AppSignInAsked): string {
  return `${APP_SIGN_IN_PAGE}?${new URLSearchParams({ challenge, name, door })}`;
}
