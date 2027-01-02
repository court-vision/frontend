import { useEffect } from "react";
import { AppState } from "react-native";
import * as Updates from "expo-updates";
import { toast } from "@cv/core/platform/toast";

/**
 * The app's JavaScript comes with the app, and a newer one comes over the air, for an app that was compiled from the same
 * libraries (README, "Versions"). iOS starts the newest that is on the phone, and looks for a newer one as it does.
 */
const CHANNEL = "expo-channel-name";
/** Back in front after this long, the app looks again: until then nobody had the time to send one. */
const AWAY_MS = 60_000;
/** One is being opened: what comes in on the way is not news. */
let opening = false;

/** The pull request a channel is of, or null for what is merged. */
export const pullOf = (channel: string | null): number | null => Number(/^pr-(\d+)$/.exec(channel ?? "")?.[1] ?? 0) || null;
/** The pull request whose version this phone goes by. */
export const openPull = pullOf(Updates.channel);

/** Brings a newer version onto the phone. It is started by `restart`, or the next time the app is. */
export async function lookForNewer(): Promise<boolean> {
  const said = await Updates.checkForUpdateAsync();
  if (!said.isAvailable && !said.isRollBackToEmbedded) return false;
  const got = await Updates.fetchUpdateAsync();
  return got.isNew || got.isRollBackToEmbedded;
}

export const restart = () => Updates.reloadAsync();

const { UPDATE_REJECTED_BY_SELECTION_POLICY: OLDER, UPDATE_PREVIOUSLY_FAILED: BROKE } = Updates.UpdateCheckResultNotAvailableReason;
/** Why a pull request's version can't be opened, by Expo's reason. */
export const whyNot = (reason: string | undefined): string =>
  reason === OLDER
    ? "It is older than the app on this phone. Run its check \"App version\" on GitHub again."
    : reason === BROKE
      ? "It closed the app the last time it was opened."
      : "It needs a new build from TestFlight, because more than its JavaScript changed.";

/** Opens the version of a pull request, or with null goes back to what is merged. Comes back only to say why it can't. */
export async function openVersion(pull: number | null): Promise<string> {
  const ask = (n: number | null) => Updates.setUpdateRequestHeadersOverride(n == null ? null : { [CHANNEL]: `pr-${n}` });
  opening = true;
  try {
    ask(pull);
    const said = await Updates.checkForUpdateAsync();
    if (said.isAvailable || (pull == null && said.isRollBackToEmbedded)) {
      const got = await Updates.fetchUpdateAsync();
      if (pull != null && !got.isNew) throw new Error("It was gone before it was read");
    } else if (pull != null) {
      ask(openPull);
      return whyNot(said.reason);
    }
    await restart();
  } catch (error) {
    // The way back needs no network: what is merged, or came with the app, is on the phone
    if (pull == null) await restart();
    else {
      ask(openPull);
      throw error;
    }
  } finally {
    opening = false;
  }
  return "";
}

/** Says when a newer version has come onto the phone, and looks for one as the app comes back to the front. */
export function useNewerVersion() {
  const { isUpdatePending: ready } = Updates.useUpdates();
  useEffect(() => {
    if (ready && !opening) toast.success("A new version of the app is here", { description: "Touch to open it now.", onPress: restart });
  }, [ready]);
  useEffect(() => {
    if (!Updates.isEnabled) return;
    let left: number | null = null;
    const on = AppState.addEventListener("change", (state) => {
      if (state === "background") left = Date.now();
      if (state !== "active" || left == null) return;
      const away = Date.now() - left;
      left = null;
      // No network, or Expo is down: the next time will do
      if (away > AWAY_MS) void lookForNewer().catch(() => false);
    });
    return () => on.remove();
  }, []);
}
