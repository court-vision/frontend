import { useState } from "react";
import { ScrollView, View } from "react-native";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { useQuery } from "@tanstack/react-query";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { localDateTime } from "@cv/core/lib/local-time";
import { toast } from "@cv/core/platform/toast";
import { Btn, T } from "~/ui/bits";
import { useGrounds, useTheme } from "~/ui/theme";
import { lookForNewer, openPull, openVersion, restart } from "~/version";
import { Heading } from "./Appearance";
import { Choice } from "./parts";

const build = Constants.platform?.ios?.buildNumber ?? null;
/** The version on this phone in a word or two, for the line that opens the page. */
export const versionLine = openPull ? `Pull request ${openPull}` : build ? `Build ${build}` : null;

interface Pull {
  number: number;
  title: string;
}
/** The open pull requests that have a version to open. The workflow that sends one puts the label on (app-version-send.yml). */
const LIST = process.env.EXPO_PUBLIC_PULLS ?? "https://api.github.com/repos/court-vision/frontend/issues?state=open&labels=app%20version&per_page=50";
async function pulls(): Promise<Pull[]> {
  const answer = await fetch(LIST, { headers: { accept: "application/vnd.github+json" } });
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
  return ((await answer.json()) as Pull[]).map(({ number, title }) => ({ number, title }));
}

/** Which version of the app is on, and the others that can be: what is merged, or what a pull request would make of it. */
export function VersionScreen() {
  const { c } = useTheme();
  const { page } = useGrounds();
  const tz = useViewerZone();
  const [busy, setBusy] = useState<number | "merged" | "newer" | null>(null);
  const open = useQuery({ queryKey: ["app-versions"], queryFn: pulls, enabled: Updates.isEnabled, staleTime: 30_000, meta: { toast: false } });
  const at = Updates.createdAt ? localDateTime(Updates.createdAt.getTime(), { tz }) : null;
  const commit = (Constants.expoConfig?.extra?.commit as string | undefined)?.slice(0, 7);
  const on = Updates.isEmbeddedLaunch || !at ? `As it came${build ? ` with build ${build}` : ""}` : `From ${at}${commit ? `, ${commit}` : ""}`;

  const go = (pull: number | null) => {
    if (busy != null) return;
    setBusy(pull ?? "merged");
    openVersion(pull)
      .then((why) => why && toast.warning("That version can't be opened", { description: why }))
      .catch(() => toast.error("That version didn't load", { description: "Try again in a moment." }))
      .finally(() => setBusy(null));
  };
  const newer = () => {
    if (busy != null) return;
    setBusy("newer");
    lookForNewer()
      .then((is) => (is ? restart() : void toast.info("This is the newest version")))
      .catch(() => toast.error("That didn't load", { description: "Try again in a moment." }))
      .finally(() => setBusy(null));
  };
  const say = (is: boolean, mine: number | "merged", otherwise: string) => (busy === mine ? "Opening…" : is ? on : otherwise);
  // One that was merged or closed since is off the list, and still on
  const list = [...(openPull && !open.data?.some((p) => p.number === openPull) ? [{ number: openPull, title: `Pull request ${openPull}` }] : []), ...(open.data ?? [])];

  if (!Updates.isEnabled) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: 72, alignItems: "center" }}><T size={15} ink="text2">{`${on}. It takes no others.`}</T></View>;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}>
      <Heading>The app</Heading>
      <Choice title="What is merged" say={say(!openPull, "merged", "The app as everybody has it")} on={!openPull} shut={busy != null && busy !== "merged"} onPress={() => (openPull ? go(null) : newer())} />
      <Heading>Pull requests</Heading>
      {list.map((p) => (
        <Choice key={p.number} title={p.title} say={say(p.number === openPull, p.number, `Pull request ${p.number}`)} on={p.number === openPull} shut={busy != null && busy !== p.number} onPress={() => (p.number === openPull ? newer() : go(p.number))} />
      ))}
      {open.data?.length || (openPull && !open.error) ? null : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 62, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: page.line }}>
          <T size={15} ink="text2" style={{ flex: 1 }}>{open.isPending ? "Reading…" : open.error ? "GitHub's list didn't load." : "None has a version to open."}</T>
          {open.error ? <Btn onPress={() => void open.refetch()}>Try again</Btn> : null}
        </View>
      )}
      <View style={{ padding: 16 }}><Btn busy={busy === "newer"} onPress={newer}>Look for a newer one</Btn></View>
      {Updates.isEmergencyLaunch ? <T size={14} ink="text2" style={{ paddingHorizontal: 16 }}>A newer version closed the app as it opened, so the one that came with the build is on.</T> : null}
    </ScrollView>
  );
}
