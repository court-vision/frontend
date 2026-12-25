import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";
import { ask, call } from "@/lib/api";
import type { CreateApiKeyRequest } from "@/types/api-keys";

export const apiKeysKeys = {
  all: ["api-keys"] as const,
  list: () => [...apiKeysKeys.all, "list"] as const,
};

export function useApiKeysQuery() {
  const { getToken, isSignedIn } = useAuth();

  return useQuery({
    queryKey: apiKeysKeys.list(),
    queryFn: () => ask("GET /v1/internal/api-keys/", { getToken }, []),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

export function useCreateApiKeyMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: (body: CreateApiKeyRequest) =>
      call("POST /v1/internal/api-keys/", { getToken, body }),
    onSuccess: () => {
      toast.success("API key created successfully!");
      queryClient.invalidateQueries({ queryKey: apiKeysKeys.list() });
    },
    onError: (error) => {
      console.error("Create API key error:", error);
    },
  });
}

export function useRevokeApiKeyMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: (keyId: string) => call("DELETE /v1/internal/api-keys/{key_id}", { getToken, path: { key_id: keyId } }),
    onSuccess: () => {
      toast.success("API key revoked.");
      queryClient.invalidateQueries({ queryKey: apiKeysKeys.list() });
    },
    onError: (error) => {
      console.error("Revoke API key error:", error);
    },
  });
}
