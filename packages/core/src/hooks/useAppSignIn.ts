import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import { allowApp, listPhones, revokePhone } from "@cv/core/lib/generated/calls";
import type { AppSignInAsked } from "@cv/core/lib/app-sign-in";

// Keyed by the Clerk user too, as the terminals are
export const appKeys = {
  all: ["app"] as const,
  phones: (userId: string | null | undefined) => [...appKeys.all, "phones", userId ?? null] as const,
};

/** Let the app in. Answers with the app's own address, for the page to go to. */
export function useAllowApp() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: ({ challenge, name, door }: AppSignInAsked) => allowApp({ getToken, body: { challenge, name, door } }),
    meta: { toast: false },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: appKeys.all }),
  });
}

/** The phones signed in to the account. */
export function useAppPhonesQuery() {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: appKeys.phones(userId),
    queryFn: () => listPhones({ getToken }, []),
    enabled: isSignedIn === true,
    staleTime: 1000 * 30,
    // The Account desk's block says so itself
    meta: { toast: false },
  });
}

/** Sign one out: its next call is refused. */
export function useRevokeAppPhone() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: (phoneId: number) => revokePhone.whole({ getToken, path: { phone_id: phoneId } }),
    meta: { toast: false },
    onSuccess: () => {
      toast.success("That phone is signed out");
    },
    // Refused as already signed out, the list is out of date too
    onSettled: () => queryClient.invalidateQueries({ queryKey: appKeys.all }),
  });
}
