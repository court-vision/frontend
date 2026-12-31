/**
 * Signing in and out. The sign-in is the website's page in the system's sheet: the app shows it a hash of a
 * secret it just made, the page comes back with a code, and the code with the secret is traded for the app's
 * own key. The key is kept in the Keychain, on this phone only.
 */
import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, getRandomBytes } from "expo-crypto";
import { modelName } from "expo-device";
import * as SecureStore from "expo-secure-store";
import { openAuthSessionAsync } from "expo-web-browser";
import type { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { currentKey, setSession } from "@cv/core/platform/auth";
import { toApiError } from "@cv/core/lib/api-error";
import { appSignInPath } from "@cv/core/lib/app-sign-in";
import { signOutApp, tradeAppCode, whoIsSignedIn } from "@cv/core/lib/generated/calls";
import { keptSession, secretOf, urlSafe, type Kept } from "./session-words";
import { SITE } from "./site";

const KEPT_AS = "cv.app.session";
/** Read once the phone has been unlocked since it started, and never copied to another phone. */
const HOW = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
/** Where the website's page sends the code: the address the server is told of too (backend's core/app_keys.py). */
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

/** What a phone keeps beside the Keychain, which a full one refuses: no reason to stop a sign-in or a sign-out halfway. */
function note(write: () => void): void {
  try {
    write();
  } catch {
    // not kept
  }
}

/** Whether what the Keychain holds is marked so. A phone whose notes can't be read has no mark: the app has to open there too. */
function isLeft(): boolean {
  try {
    return localStorage.getItem(LEFT) != null;
  } catch {
    return false;
  }
}

/** Takes the session out of the Keychain. One that stays there is marked as nobody's. */
const dropKept = () =>
  SecureStore.deleteItemAsync(KEPT_AS, HOW).then(
    () => note(() => localStorage.removeItem(LEFT)),
    () => note(() => localStorage.setItem(LEFT, "1"))
  );

/** Reads who is signed in, once, as the app starts. A Keychain that can't be read is nobody. */
export async function openSession(): Promise<void> {
  const left = isLeft();
  if (left) await dropKept();
  const kept = left ? null : await SecureStore.getItemAsync(KEPT_AS, HOW).then(keptSession, () => null);
  setSession(kept ?? { key: null, userId: null });
}

/** Signs in on the website's page. False when its person closed the sheet. */
export async function signIn(): Promise<boolean> {
  const secret = secretOf(getRandomBytes(32));
  const challenge = urlSafe(await digestStringAsync(CryptoDigestAlgorithm.SHA256, secret, { encoding: CryptoEncoding.BASE64 }));
  const sheet = await openAuthSessionAsync(`${SITE}${appSignInPath({ challenge, name: modelName ?? "iPhone" })}`, RETURN_ADDRESS);
  if (sheet.type !== "success") return false;
  const code = new URL(sheet.url).searchParams.get("code");
  if (!code) throw new Error("The sign-in page sent no code.");
  const { key } = await tradeAppCode({ body: { code, secret } });
  const getToken = async () => key;
  try {
    const me = await whoIsSignedIn({ getToken });
    const kept: Kept = { key, userId: String(me.user_id) };
    await SecureStore.setItemAsync(KEPT_AS, JSON.stringify(kept), HOW);
    note(() => localStorage.removeItem(LEFT));
    setSession(kept);
    note(() => useKeyEnded.setState({ ended: false }));
  } catch (error) {
    // A key that was given but not kept: ended, so the account's list doesn't name a phone that isn't signed in
    await signOutApp.whole({ getToken }).catch(() => {});
    throw error;
  }
  return true;
}

/** Nobody is signed in on this phone any more, and nothing they read is kept. */
export async function forgetSession(queryClient: QueryClient): Promise<void> {
  setSession({ key: null, userId: null });
  queryClient.clear();
  await dropKept();
}

/** The server says this phone's key was ended. */
export async function sessionEnded(queryClient: QueryClient): Promise<void> {
  note(() => useKeyEnded.setState({ ended: true }));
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
