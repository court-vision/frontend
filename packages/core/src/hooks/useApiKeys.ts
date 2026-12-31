import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import { createApiKey, listApiKeys, revokeApiKey } from "@cv/core/lib/generated/calls";
import type { CreateApiKeyRequest } from "@cv/core/types/api-keys";

export const apiKeysKeys = {
  all: ["api-keys"] as const,
  list: () => [...apiKeysKeys.all, "list"] as const,
};

export function useApiKeysQuery() {
  const { getToken, isSignedIn } = useAuth();

  return useQuery({
    queryKey: apiKeysKeys.list(),
    queryFn: () => listApiKeys({ getToken }, []),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

export function useCreateApiKeyMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: (body: CreateApiKeyRequest) => createApiKey.whole({ getToken, body }),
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
    mutationFn: (keyId: string) => revokeApiKey.whole({ getToken, path: { key_id: keyId } }),
    onSuccess: () => {
      toast.success("API key revoked.");
      queryClient.invalidateQueries({ queryKey: apiKeysKeys.list() });
    },
    onError: (error) => {
      console.error("Revoke API key error:", error);
    },
  });
}
