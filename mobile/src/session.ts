/**
 * Signing in and out. The sign-in is the website's page in the system's sheet: the app shows it a hash of a
 * secret it just made, the page comes back with a code, and the code with the secret is traded for the app's
 * own key. The key is kept in the Keychain, on this phone only.
 *
 * The page comes back to one of two addresses. An app that isn't ours can claim the scheme, so the key of such a sign-in only
 * reads. The link is a page of the website that iOS opens in our app alone, and its key makes moves too (`useMayMove`).
 */
import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, getRandomBytes } from "expo-crypto";
import { modelName, osVersion } from "expo-device";
import * as SecureStore from "expo-secure-store";
import { openAuthSessionAsync } from "expo-web-browser";
import type { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { currentKey, currentSession, setSession } from "@cv/core/platform/auth";
import { toApiError } from "@cv/core/lib/api-error";
import { APP_LINK, appSignInPath, type AppDoor } from "@cv/core/lib/app-sign-in";
import { signOutApp, tradeAppCode, whoIsSignedIn } from "@cv/core/lib/generated/calls";
import { forgetDismissed } from "./dismissed";
import { forgetRecent } from "./recent";
import { closesOnLink, keptSession, notOurs, secretOf, urlSafe, type Kept } from "./session-words";
import { SITE } from "./site";

export { useMayMove } from "@cv/core/platform/auth";

const KEPT_AS = "cv.app.session";
/** Read once the phone has been unlocked since it started, and never copied to another phone. */
const HOW = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
/** Where the website's page sends the code when it can't go by the link (backend's services/app_sign_in.py writes both). */
const RETURN_ADDRESS = "visionapp://signed-in";

/**
 * The key was ended somewhere else (the website's Account desk). The sign-in screen says so until somebody signs in,
 * and it is kept: iOS closes an app that isn't on screen, often before its person has seen why it asks.
 */
export const useKeyEnded = create<{ ended: boolean }>()(
  persist((): { ended: boolean } => ({ ended: false }), { name: "cv.app.key-ended", storage: createJSONStorage(() => localStorage) })
);

/** On the phone while the Keychain holds a session that somebody signed out of and it didn't let go of. */
const LEFT = "cv.app.signed-out";

/** Takes the session out of the Keychain. One that stays there is marked as nobody's. */
const dropKept = () =>
  SecureStore.deleteItemAsync(KEPT_AS, HOW).then(
    () => localStorage.removeItem(LEFT),
    () => localStorage.setItem(LEFT, "1")
  );

/** Asks the server again what this phone may do, which only the server decides, and keeps what it says. */
async function askAgain(kept: Kept): Promise<void> {
  const { may_move } = await whoIsSignedIn({ getToken: async () => kept.key });
  const now: Kept = { ...kept, mayMove: may_move === true };
  // Signed out, or in again, since it was asked
  if (now.mayMove === kept.mayMove || currentKey() !== kept.key) return;
  setSession(now);
  await SecureStore.setItemAsync(KEPT_AS, JSON.stringify(now), HOW);
}

/** Reads who is signed in, once, as the app starts. A Keychain that can't be read is nobody. */
export async function openSession(): Promise<void> {
  const left = localStorage.getItem(LEFT) != null;
  if (left) await dropKept();
  const kept = left ? null : await SecureStore.getItemAsync(KEPT_AS, HOW).then(keptSession, () => null);
  setSession(kept ?? { key: null, userId: null });
  // The screens don't wait for it. A key that was ended is found out by whatever they read
  if (kept) void askAgain(kept).catch(() => {});
}

/**
 * Whether signing in on this phone can end in a key that makes moves. An older iOS closes the sheet on the scheme alone, and
 * so does a build that talks to another website than ours (a test's, on this machine).
 */
export const canSignInToMove = (): boolean => APP_LINK.startsWith(`${SITE}/`) && closesOnLink(osVersion ?? "");

/** The website's page in the system's sheet, which is asked to send its code back this way. */
function openPage(challenge: string, door: AppDoor) {
  const page = `${SITE}${appSignInPath({ challenge, name: modelName ?? "iPhone", door })}`;
  return door === "link" ? openAuthSessionAsync(page, APP_LINK, { preferUniversalLinks: true }) : openAuthSessionAsync(page, RETURN_ADDRESS);
}

/**
 * Signs in on the website's page. False when its person closed the sheet. Where nobody was signed in, `queryClient` starts
 * empty: a save of the person before may have been answered since they signed out, and left their settings in it.
 */
export async function signIn(queryClient?: QueryClient): Promise<boolean> {
  const secret = secretOf(getRandomBytes(32));
  const challenge = urlSafe(await digestStringAsync(CryptoDigestAlgorithm.SHA256, secret, { encoding: CryptoEncoding.BASE64 }));
  let sheet = canSignInToMove() ? await openPage(challenge, "link").catch(() => null) : null;
  // iOS asks Apple which website is ours as it installs the app, and now and then it has no answer. Then no sheet opened, and the
  // other way still signs in, to a key that only reads
  if (!sheet || notOurs(sheet)) sheet = await openPage(challenge, "scheme");
  if (sheet.type !== "success") return false;
  const code = new URL(sheet.url).searchParams.get("code");
  if (!code) throw new Error("The sign-in page sent no code.");
  const { key } = await tradeAppCode({ body: { code, secret } });
  const getToken = async () => key;
  try {
    const me = await whoIsSignedIn({ getToken });
    const kept: Kept = { key, userId: String(me.user_id), mayMove: me.may_move === true };
    await SecureStore.setItemAsync(KEPT_AS, JSON.stringify(kept), HOW);
    localStorage.removeItem(LEFT);
    queryClient?.clear();
    setSession(kept);
    useKeyEnded.setState({ ended: false });
  } catch (error) {
    // A key that was given but not kept: ended, so the account's list doesn't name a phone that isn't signed in
    await signOutApp.whole({ getToken }).catch(() => {});
    throw error;
  }
  return true;
}

/**
 * Signs in again on the screen that is open, for a key that makes moves in place of one that only reads. The screen stays, and so
 * does its person when the sheet is closed (false) or it fails. `useMayMove` says what came of it: on a phone where
 * `canSignInToMove` is false, or that didn't get the link, the new key only reads as well.
 */
export async function signInAgain(queryClient: QueryClient): Promise<boolean> {
  const { key: before, userId } = currentSession();
  if (!(await signIn())) return false;
  // Ended, so the account's list names this phone once. A read still out with it would come back as signed out
  await queryClient.cancelQueries();
  if (before) void signOutApp.whole({ getToken: async () => before }).catch(() => {});
  // Whoever signs in to another account doesn't keep the teams of the one before on screen
  void (currentSession().userId === userId ? queryClient.invalidateQueries() : queryClient.resetQueries());
  return true;
}

/** Nobody is signed in on this phone any more, and nothing they read is kept. */
export async function forgetSession(queryClient: QueryClient): Promise<void> {
  setSession({ key: null, userId: null });
  queryClient.clear();
  forgetRecent();
  forgetDismissed();
  await dropKept();
}

/** The server says this phone's key was ended. */
export async function sessionEnded(queryClient: QueryClient): Promise<void> {
  useKeyEnded.setState({ ended: true });
  await forgetSession(queryClient);
}

/** Signs out: the key ends at the server too. False when the server couldn't be told, so the key still stands there. */
export async function signOut(queryClient: QueryClient): Promise<boolean> {
  const key = currentKey();
  const ended = signOutApp.whole({ getToken: async () => key }).then(
    () => true,
    // Refused as already ended is ended
    (error) => toApiError(error).status === 401
  );
  await forgetSession(queryClient);
  return ended;
}
