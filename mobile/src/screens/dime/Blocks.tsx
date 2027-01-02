import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { ACCOUNT_DESK, AI_DESK, DRAFT_DESK, HOME_DESK, SCOUT_DESK, WEEK_DESK } from "@cv/core/desks/desk/routes";
import { APP_PATH, ASK_SPEND, LET_DIME_SEND, TAKE_BACK } from "@cv/core/desks/dime/say";
import { aiMessage, useAiAsksQuery, useApproveAiAsk, useCancelAiAsk } from "@cv/core/hooks/useAi";
import { actionLine } from "@cv/core/lib/ai-autonomy";
import { ASK_STATE_LABEL, askAsItStands, askClosedLine, askMoveLine, askWords } from "@cv/core/lib/ai-timeline";
import { localDateTime, localizeProseClocks } from "@cv/core/lib/local-time";
import { toast } from "@cv/core/platform/toast";
import type { AiAskBlock, AiDecisionBlock, AiPlace } from "@cv/core/types/ai";
import { openOnSite } from "~/site";
import { Btn, Icon, T } from "~/ui/bits";
import { useGrounds } from "~/ui/theme";
import type { Sign } from "./Sign";

/** The desks the app has itself; every other opens on the website. */
const HERE = [HOME_DESK, WEEK_DESK, SCOUT_DESK, AI_DESK, ACCOUNT_DESK];
/** The drafts stand under Home here; a room has the website's own address. */
const LOBBY = `${HOME_DESK}/draft`;
const openPath = (at: string) => {
  const path = at === DRAFT_DESK ? LOBBY : at;
  const here = path === LOBBY || /^\/draft\/\d+(\/recap)?$/.test(path) || HERE.some((d) => path === d || path.startsWith(`${d}?`));
  if (!here) return openOnSite(path);
  // The season may be open over the week: it closes
  return path.startsWith(WEEK_DESK) ? router.dismissTo(path as Href) : router.navigate(path as Href);
};

const box = { gap: 6, paddingHorizontal: 16, paddingVertical: 11 } as const;

/** Where something is in Court Vision, and the way there. */
export function PlaceRow({ place }: { place: AiPlace }) {
  const { theirs } = useGrounds();
  const goes = APP_PATH.test(place.href);
  return (
    <Pressable disabled={!goes} accessibilityRole={goes ? "link" : undefined} onPress={() => openPath(place.href)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingLeft: 16, paddingRight: 14, paddingVertical: 8, backgroundColor: theirs.bg, opacity: pressed ? 0.6 : 1 })}>
      <T size={14.5} face="medium" grows={1.2} style={{ flex: 1 }}>{place.steps}</T>
      {goes ? <Icon name="chevron.right" size={13} ink="text3" /> : null}
    </Pressable>
  );
}

/** One call of a look Dime took by itself: what it did or left, and why. `date`: the day it was written on. */
export function DecisionRow({ decision: d, date }: { decision: AiDecisionBlock; date?: string }) {
  const { theirs } = useGrounds();
  const did = d.action ? actionLine(d.action) : null;
  const sent = d.action?.outcome === "sent";
  return (
    <View style={[box, { backgroundColor: theirs.bg }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T size={15} face="semi" grows={1.2} style={{ flex: 1 }}>{localizeProseClocks(d.summary, date)}</T>
        {sent ? <Icon name="checkmark" size={12} ink="up" /> : null}
        <T size={12.5} face="medium" ink={d.action && !sent ? "warn" : "text2"} grows={1.15}>{sent ? "Sent" : did ? did.label : d.call === "change" ? "Not sent" : "Kept"}</T>
      </View>
      <T size={13} ink="text2" style={{ lineHeight: 18 }}>{localizeProseClocks(d.reason, date)}</T>
      {did && !sent ? <T size={13} ink="text2" style={{ lineHeight: 18 }}>{did.text}</T> : null}
    </View>
  );
}

/** Something the user asked Dime to do at a time, where Dime wrote it down. */
export function AskRow({ ask, sign, onOpen }: { ask: AiAskBlock; sign: Sign; onOpen: (chat: number) => void }) {
  const { theirs } = useGrounds();
  // As the chat was last read. While it waits or runs, the team's own list says how it stands
  const open = ask.state === "pending" || ask.state === "running";
  const team = useAiAsksQuery(ask.team_id, open);
  const cancel = useCancelAiAsk();
  const approve = useApproveAiAsk();
  const [gone, setGone] = useState(false);
  const was = askAsItStands(ask, team.data);
  const now = gone && was.state === "pending" ? { ...was, state: "cancelled" as const, reason: "user" } : was;
  const chat = now.state === "running" ? null : now.conversation_id;
  const move = askMoveLine(now);
  const lets = move?.lets ?? null;
  return (
    <View style={[box, { backgroundColor: theirs.bg }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
        <Icon name="clock" size={13} />
        <T size={13} face="medium" ink="text2" grows={1.2} style={{ flex: 1 }}>{localDateTime(Date.parse(now.due_at))}</T>
        <T size={12.5} face="medium" ink="text2" grows={1.15}>{ASK_STATE_LABEL[now.state]}</T>
      </View>
      <T size={15} face="semi" grows={1.2}>{askWords(now)}</T>
      {now.move ? (
        <View style={{ gap: 8, paddingVertical: 4 }}>
          <View style={{ gap: 2 }}>
            <T size={14.5} face="medium" grows={1.2}>{now.move.summary}</T>
            {move ? <T size={13} ink="text2" style={{ lineHeight: 18 }}>{move.says}</T> : null}
          </View>
          {lets != null ? (
            <Btn primary={lets} busy={approve.isPending} onPress={() => sign(() => approve.mutate({ askId: now.ask_id, approved: lets }, { onError: (err) => toast.error(aiMessage(err, lets ? "Couldn't let Dime send it" : "Couldn't take it back")) }))}>{lets ? LET_DIME_SEND : TAKE_BACK}</Btn>
          ) : null}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T size={12.5} ink="text2" style={{ flex: 1, lineHeight: 17 }}>{askClosedLine(now) ?? (now.state === "pending" ? ASK_SPEND : "")}</T>
        {now.state === "pending" ? (
          <Btn busy={cancel.isPending} onPress={() => sign(() => cancel.mutate(now.ask_id, { onSuccess: () => setGone(true), onError: (err) => toast.error(aiMessage(err, "Couldn't cancel it")) }))}>Cancel</Btn>
        ) : chat != null ? (
          <Btn onPress={() => onOpen(chat)}>Open</Btn>
        ) : null}
      </View>
    </View>
  );
}
