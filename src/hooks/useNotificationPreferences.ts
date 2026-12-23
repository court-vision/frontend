import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { readBrowserPush } from "@/lib/push";
import type {
  NotificationPreferenceRequest,
  NotificationTeamPreference,
  NotificationTeamPreferenceRequest,
} from "@/types/notifications";

export const notificationKeys = {
  all: ["notifications"] as const,
  preferences: () => [...notificationKeys.all, "preferences"] as const,
  /** Every team's own preferences (the account's overrides). */
  teamPreferences: () => [...notificationKeys.all, "team-preferences"] as const,
  /** The account's push (its devices, how alerts go out); `pushBrowser` sits under it. */
  push: () => [...notificationKeys.all, "push"] as const,
  /** This browser's push: support, permission, its subscription. */
  pushBrowser: () => [...notificationKeys.all, "push", "browser"] as const,
};

export function useNotificationPreferencesQuery() {
  const { getToken, isSignedIn } = useAuth();

  return useQuery({
    queryKey: notificationKeys.preferences(),
    queryFn: () => apiClient.getNotificationPreferences(getToken),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

export function useUpdateNotificationPreferencesMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: (data: NotificationPreferenceRequest) =>
      apiClient.updateNotificationPreferences(getToken, data),
    onSuccess: () => {
      toast.success("Preferences saved.");
      queryClient.invalidateQueries({ queryKey: notificationKeys.preferences() });
    },
    onError: (error) => {
      console.error("Update notification preferences error:", error);
    },
  });
}

export function useTeamNotificationPreferencesQuery() {
  const { getToken, isSignedIn } = useAuth();
  return useQuery({
    queryKey: notificationKeys.teamPreferences(),
    queryFn: () => apiClient.getTeamNotificationPreferences(getToken),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 5,
  });
}

export function useUpsertTeamPreferenceMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  return useMutation({
    mutationFn: ({ teamId, data }: { teamId: number; data: NotificationTeamPreferenceRequest }) =>
      apiClient.upsertTeamNotificationPreference(getToken, teamId, data),
    onSuccess: async (saved) => {
      toast.success("Team settings saved.");
      // The saved row at once, so a write made right after builds on it (a team's channel picks are
      // sent as a whole map) rather than on the list as it was before this save; a read still on its
      // way began before the save, so it is dropped first and can't land over it
      await queryClient.cancelQueries({ queryKey: notificationKeys.teamPreferences() });
      queryClient.setQueryData<NotificationTeamPreference[]>(notificationKeys.teamPreferences(), (old) =>
        old ? [...old.filter((p) => p.team_id !== saved.team_id), saved] : old
      );
      queryClient.invalidateQueries({ queryKey: notificationKeys.teamPreferences() });
    },
  });
}

export function useDeleteTeamPreferenceMutation() {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  return useMutation({
    mutationFn: (teamId: number) =>
      apiClient.deleteTeamNotificationPreference(getToken, teamId),
    onSuccess: async (_res, teamId) => {
      toast.success("Back to the account's settings.");
      await queryClient.cancelQueries({ queryKey: notificationKeys.teamPreferences() });
      queryClient.setQueryData<NotificationTeamPreference[]>(notificationKeys.teamPreferences(), (old) =>
        old ? old.filter((p) => p.team_id !== teamId) : old
      );
      queryClient.invalidateQueries({ queryKey: notificationKeys.teamPreferences() });
    },
  });
}

/** The account's push: the server's switch and key, how alerts go out, the devices with push on. */
export function usePushStateQuery() {
  const { getToken, isSignedIn } = useAuth();
  return useQuery({
    queryKey: notificationKeys.push(),
    queryFn: () => apiClient.getPushState(getToken),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60,
  });
}

/**
 * This browser's push (read in the browser only; nothing to ask the server). Read again whenever
 * the card opens, the app comes back to the front, or the site's notification permission changes:
 * someone told to allow notifications in Settings comes back to a card that knows they did.
 */
export function useBrowserPushQuery() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let status: PermissionStatus | null = null;
    let gone = false;
    const reread = () => void queryClient.invalidateQueries({ queryKey: notificationKeys.pushBrowser() });
    navigator.permissions
      ?.query({ name: "notifications" })
      .then((s) => {
        if (gone) return;
        status = s;
        s.addEventListener("change", reread);
      })
      .catch(() => {}); // a browser without the Permissions API still re-reads on focus
    return () => {
      gone = true;
      status?.removeEventListener("change", reread);
    };
  }, [queryClient]);
  return useQuery({
    queryKey: notificationKeys.pushBrowser(),
    queryFn: readBrowserPush,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    retry: false,
  });
}
