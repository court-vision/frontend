import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import { approveLogin, denyLogin, getLogin, listTerminals, revokeTerminal } from "@cv/core/lib/generated/calls";
import { cvLoginAskAgain } from "@cv/core/lib/cv";

// Keyed by the Clerk user too, as connections are: one account's terminals are not the next one's.
export const cvKeys = {
  all: ["cv"] as const,
  terminals: (userId: string | null | undefined) => [...cvKeys.all, "terminals", userId ?? null] as const,
  login: (userId: string | null | undefined, code: string) => [...cvKeys.all, "login", userId ?? null, code] as const,
};

/** The terminal that shows this code and waits to be signed in. The page says why when there is none. */
export function useCvLoginQuery(code: string | null, waiting: boolean) {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: cvKeys.login(userId, code ?? ""),
    queryFn: () => getLogin({ getToken, path: { code: code! } }),
    enabled: code !== null && waiting && isSignedIn === true,
    refetchInterval: ({ state }) => cvLoginAskAgain(state.data, state.error),
    // People leave for their terminal and come back.
    refetchIntervalInBackground: true,
    staleTime: 0,
    gcTime: 0,
    meta: { toast: false },
  });
}

/** Sign that terminal in, or turn it away. */
export function useAnswerCvLogin() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: ({ code, approve }: { code: string; approve: boolean }) => {
      const login = { getToken, path: { code } };
      return approve ? approveLogin(login) : denyLogin(login);
    },
    meta: { toast: false },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: [...cvKeys.all, "terminals"] }),
  });
}

/** The terminals signed in to the account. */
export function useCvTerminalsQuery() {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: cvKeys.terminals(userId),
    queryFn: () => listTerminals({ getToken }, []),
    enabled: isSignedIn === true,
    staleTime: 1000 * 30,
    // The Account desk's block says so itself
    meta: { toast: false },
  });
}

/** Sign one out: its next call is refused. */
export function useRevokeCvTerminal() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: (terminalId: number) => revokeTerminal.whole({ getToken, path: { terminal_id: terminalId } }),
    meta: { toast: false },
    onSuccess: () => {
      toast.success("That terminal is signed out");
    },
    // Refused as already signed out, the list is out of date too
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...cvKeys.all, "terminals"] }),
  });
}
