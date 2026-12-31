import { useMemo } from "react";
import { create } from "zustand";

/**
 * Who is signed in, in the app. It holds a key of its own (as `cv` does), which it keeps in the
 * Keychain: Clerk's sign-in happens on the website's page, and never runs on the phone.
 */
interface Session {
  /** The Keychain has been read. */
  ready: boolean;
  key: string | null;
  userId: string | null;
  /** The key can change a team too (the backend's core/app_keys.py). */
  mayMove: boolean;
}
const useSession = create<Session>()(() => ({ ready: false, key: null, userId: null, mayMove: false }));
/** Whoever says nothing of `mayMove` has a key that only reads. */
export const setSession = ({ key, userId, mayMove = false }: Pick<Session, "key" | "userId"> & { mayMove?: boolean }) =>
  useSession.setState({ ready: true, key, userId, mayMove });
export const currentSession = () => useSession.getState();
export const currentKey = () => currentSession().key;
/** Whether this phone can make moves: without it they are refused, and a screen offers to sign in again. */
export const useMayMove = () => useSession((s) => s.mayMove);

/** The key as it is at the time, so a desk that is open goes on when its person signs in again. */
const getToken = async () => currentKey();

export function useAuth() {
  const { ready, key, userId } = useSession();
  return useMemo(() => ({ isLoaded: ready, isSignedIn: key != null, userId, getToken }), [ready, key, userId]);
}
