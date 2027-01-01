import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { aiKeys } from "@cv/core/hooks/useAi";
import { useDeskAuth } from "@cv/core/lib/demo-auth";
import { getProposal } from "@cv/core/lib/generated/calls";
import type { AiProposalChip } from "@cv/core/types/ai";

export const proposalKeys = (userId: string | null | undefined) => [...aiKeys.user(userId), "proposal"] as const;

/** Moves of Dime's by their number, as they stand now: the server looks at each again. One that is gone is left out. */
export function useProposals(ids: readonly number[], enabled: boolean): ReadonlyMap<number, AiProposalChip> {
  const { getToken, isSignedIn, userId } = useDeskAuth();
  const read = useQueries({
    queries: ids.map((id) => ({
      queryKey: [...proposalKeys(userId), id],
      queryFn: ({ signal }: { signal: AbortSignal }) => getProposal({ getToken, signal, path: { proposal_id: id } }),
      enabled: enabled && isSignedIn === true,
      staleTime: 60_000,
      retry: false,
      meta: { toast: false },
    })),
    combine: (all) => all.flatMap((q) => (q.data ? [q.data.chip] : [])),
  });
  return useMemo(() => new Map(read.map((c) => [c.proposal_id, c])), [read]);
}
