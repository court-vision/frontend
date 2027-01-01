import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import {
  deleteTeamPreference,
  getPreferences,
  getPush,
  getTeamPreferences,
  upsertTeamPreference,
} from "@cv/core/lib/generated/calls";
import { followBrowserPush, readBrowserPush } from "@cv/core/platform/device-push";
import type {
  NotificationTeamPreference,
  NotificationTeamPreferenceRequest,
} from "@cv/core/types/notifications";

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
    queryFn: () => getPreferences({ getToken }),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 5, // 5 minutes
    // They may have been changed on another screen meanwhile
    refetchOnWindowFocus: "always",
  });
}

export function useTeamNotificationPreferencesQuery() {
  const { getToken, isSignedIn } = useAuth();
  return useQuery({
    queryKey: notificationKeys.teamPreferences(),
    queryFn: () => getTeamPreferences({ getToken }, []),
    enabled: isSignedIn === true,
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: "always",
  });
}

/** `silent`: whoever saves says how it went (the app's table shows it). */
export function useUpsertTeamPreferenceMutation({ silent = false }: { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  return useMutation({
    mutationFn: ({ teamId, data }: { teamId: number; data: NotificationTeamPreferenceRequest }) =>
      upsertTeamPreference({ getToken, path: { team_id: teamId }, body: data }),
    onSuccess: async (saved) => {
      if (!silent) toast.success("Team settings saved.");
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
    mutationFn: (teamId: number) => deleteTeamPreference.whole({ getToken, path: { team_id: teamId } }),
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
    queryFn: () => getPush({ getToken }),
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
  useEffect(
    () => followBrowserPush(() => void queryClient.invalidateQueries({ queryKey: notificationKeys.pushBrowser() })),
    [queryClient]
  );
  return useQuery({
    queryKey: notificationKeys.pushBrowser(),
    queryFn: readBrowserPush,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    retry: false,
  });
}
