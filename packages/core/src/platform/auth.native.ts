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
}
const useSession = create<Session>()(() => ({ ready: false, key: null, userId: null }));
export const setSession = (s: Omit<Session, "ready">) => useSession.setState({ ...s, ready: true });
export const currentKey = () => useSession.getState().key;

export function useAuth() {
  const { ready, key, userId } = useSession();
  return useMemo(
    () => ({ isLoaded: ready, isSignedIn: key != null, userId, getToken: async () => key }),
    [ready, key, userId]
  );
}
