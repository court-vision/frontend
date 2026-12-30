import { useCallback } from "react";
import { useClerk } from "@clerk/nextjs";
import { useLastVisit } from "@/lib/last-visit";

/** The one way out of an account: what this browser keeps of its teams goes first, since the page after may have no Clerk to ask. */
export function useSignOut(): (redirectUrl: string) => void {
  const { signOut } = useClerk();
  return useCallback(
    (redirectUrl) => {
      useLastVisit.getState().forget();
      void signOut({ redirectUrl });
    },
    [signOut]
  );
}
