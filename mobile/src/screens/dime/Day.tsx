import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router, type Href } from "expo-router";
import { selectionAsync } from "expo-haptics";
import { ACCOUNT_DESK } from "@cv/core/desks/desk/routes";
import { bareClock } from "@cv/core/desks/dime/chats";
import { dayRows, daysTo, dayWord, leftOf, nowOf, type DayRow } from "@cv/core/desks/dime/day";
import { offerOf } from "@cv/core/desks/dime/offer";
import { useProposals } from "@cv/core/desks/dime/useProposals";
import { aiMessage, useAiTimelineQuery, useCancelAiAsk, useRunAiCheckin } from "@cv/core/hooks/useAi";
import { patchChip } from "@cv/core/lib/ai-proposals";
import { shortDay } from "@cv/core/lib/ai-timeline";
import { localClock } from "@cv/core/lib/local-time";
import { DEMO_REFUSAL } from "@cv/core/lib/demo-auth";
import { toast } from "@cv/core/platform/toast";
import { Bust, Icon, T } from "~/ui/bits";
import { Quiet, Say } from "~/ui/page";
import { alpha, useGrounds, useTheme } from "~/ui/theme";
import { OfferTray } from "./Offer";
import type { DimeModel } from "./model";

/** A day of Dime's on this team: what it did and why, what waits for the user, and what is still to come. */
export function DayPage({ model }: { model: DimeModel }) {
  const { today, team, looks, seen, now, runs } = model;
  const [picked, setPicked] = useState(today);
  const days = useMemo(() => daysTo(today), [today]);
  // The night went on to another day while a past one was looked at
  const day = days.includes(picked) ? picked : today;
  const past = useAiTimelineQuery(team?.id ?? null, day === today ? null : day, seen && looks);
  const read = past.data;
  const chips = useProposals(useMemo(() => leftOf(read), [read]), seen);
  const at = now();
  if (!looks) {
    return <Say title="Dime isn't looking at this team" say="Let it take care of something by itself, and its day is here: what it did, why, and what waits for you." door="What it may do" onPress={() => router.push(ACCOUNT_DESK as Href)} />;
  }
  return (
    <View style={{ flex: 1 }}>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", height: 49 }}>
        {days.map((d) => <Step key={d} model={model} day={d} on={d === day} onPress={() => { void selectionAsync(); setPicked(d); }} />)}
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
        {read ? (
          dayRows(read, { now: at, chips }).map((r) => (r.kind === "now" ? <Now key={r.key} model={model} {...nowOf(runs, read, at)} /> : <Row key={r.key} row={r} model={model} />))
        ) : (
          <View style={{ padding: 16 }}><Quiet>{past.isError ? aiMessage(past.error, "This day couldn't be read.") : "Reading the day…"}</Quiet></View>
        )}
        {read && !read.checkins.length && day !== today ? <View style={{ padding: 16 }}><Quiet>Dime didn&apos;t look at the team that day.</Quiet></View> : null}
      </ScrollView>
    </View>
  );
}

/** A day of the last seven, and how much Dime did on it. */
function Step({ model, day, on, onPress }: { model: DimeModel; day: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const isToday = day === model.today;
  const read = useAiTimelineQuery(model.team?.id ?? null, isToday ? null : day, model.seen && model.looks).data;
  const name = isToday ? "Today" : shortDay(day).split(" ")[0]!;
  const word = read ? dayWord(read) : "";
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${name}, ${word}`} onPress={onPress} style={{ flex: 1, alignItems: "center", paddingTop: 7, gap: 2, backgroundColor: on ? alpha(c.text, 0.09) : "transparent", borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 }}>
      <T size={13.5} face={on ? "semi" : "medium"} ink={on ? "text" : "text2"} lines={1} grows={1.1}>{name}</T>
      <T size={11} ink={on ? "text" : "text2"} lines={1} grows={1.05}>{word}</T>
    </Pressable>
  );
}

function Time({ at, soft }: { at: number; soft: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ width: 43, height: 22, alignItems: "center", justifyContent: "center", borderRadius: 6 * c.round, borderWidth: soft ? 1 : 0.5, borderStyle: soft ? "dashed" : "solid", borderColor: soft ? c.line2 : c.slotLine, backgroundColor: soft ? "transparent" : c.slotBg }}>
      <T size={11.5} face="monoMed" ink={soft ? "text2" : "slotInk"} lines={1} grows={1} style={{ letterSpacing: -0.5 }}>{bareClock(at)}</T>
    </View>
  );
}

function Row({ row: r, model }: { row: DayRow; model: DimeModel }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const cancel = useCancelAiAsk();
  const [open, setOpen] = useState(false);
  const quiet = r.kind === "quiet";
  const { chat } = r;
  const { tray } = model.acts;
  const waits = r.waits && patchChip(r.waits, tray.patches);
  const offer = waits && offerOf(waits, model.now());
  const staged = waits != null && tray.stagedIds.has(waits.proposal_id);
  // Sent or let go of a moment ago: the day says so once it is read again
  const door = offer?.state === "proposed" && !staged ? offer.door : null;
  const mark = staged ? { say: "In the tray", tone: "text2" as const } : r.mark;
  const line = { flexDirection: "row", alignItems: "center", minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 } as const;
  const rest = { flex: 1, flexDirection: "row", alignItems: "center", minHeight: 44, paddingLeft: 6, paddingRight: door ? 8 : 12, gap: 6 } as const;
  const inside = (
    <>
      <Time at={r.at} soft={r.kind === "later" || r.kind === "ask"} />
      {r.face ? <View style={{ alignSelf: "flex-end", marginLeft: -2 }}><Bust id={r.face.nbaId} name={r.face.name} width={36} height={39} /></View> : null}
      <View style={{ flex: 1, gap: 1, paddingVertical: 5, paddingLeft: r.face ? 0 : 2 }}>
        <T size={14.5} face="semi" ink={quiet ? "text2" : "text"} lines={2} grows={1.2}>{door ? offer!.brief : r.title}</T>
        {r.sub ? <T size={12} ink="text2" lines={r.kind === "did" ? 2 : 1} grows={1.2}>{r.sub}</T> : null}
      </View>
      {mark ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          {mark.tone === "up" ? <Icon name="checkmark" size={12} ink="up" /> : null}
          <T size={12.5} face="medium" ink={mark.tone === "up" ? "text2" : mark.tone} grows={1.1}>{mark.say}</T>
        </View>
      ) : null}
    </>
  );
  const cancels =
    r.askId != null ? (
      <Pressable accessibilityRole="button" accessibilityLabel={`Cancel: ${r.title}`} disabled={cancel.isPending} hitSlop={10} onPress={() => model.sign(() => cancel.mutate(r.askId!, { onError: (err) => toast.error(aiMessage(err, "Couldn't cancel it")) }))} style={({ pressed }) => ({ minHeight: 40, justifyContent: "center", paddingRight: chat != null ? 12 : 0, opacity: pressed ? 0.6 : 1 })}>
        <T size={13} face="medium" ink="text2" grows={1.1}>{cancel.isPending ? "Cancelling…" : "Cancel"}</T>
      </Pressable>
    ) : null;
  // What waits opens the move; anything else, what Dime wrote about it
  if (waits || chat != null) {
    return (
      <View style={line}>
        <Pressable accessibilityRole="button" accessibilityLabel={[localClock(r.at), r.title, r.sub, door ? "waits for you" : mark?.say].filter(Boolean).join(", ")} accessibilityHint={waits ? "Shows the whole move" : cancels ? "Opens the chat you asked in" : "Opens what Dime wrote"} onPress={() => (waits ? setOpen(true) : model.openChat(chat))} style={({ pressed }) => ({ ...rest, opacity: pressed ? 0.6 : 1 })}>
          {inside}
        </Pressable>
        {door ? (
          <Pressable accessibilityRole="button" accessibilityLabel={door} accessibilityHint="Puts it in the tray" disabled={tray.busy} hitSlop={6} onPress={() => tray.stage(waits!)} style={({ pressed }) => ({ height: 32, maxWidth: 140, justifyContent: "center", marginRight: 10, paddingHorizontal: 11, borderRadius: 8 * c.round, backgroundColor: you.bg, opacity: pressed || tray.busy ? 0.6 : 1 })}>
            <T size={13.5} face="semi" lines={1} grows={1.1} fits={0.8} style={{ color: you.ink }}>{door}</T>
          </Pressable>
        ) : null}
        {cancels}
        {waits ? <OfferTray chip={waits} acts={model.acts} open={open} onClose={() => setOpen(false)} /> : null}
      </View>
    );
  }
  return (
    <View style={{ ...line, ...rest }}>
      {inside}
      {cancels}
    </View>
  );
}

/** Where the day stands, and a look before Dime's own next one. */
function Now({ model, say, running }: { model: DimeModel; say: string | null; running: boolean }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const run = useRunAiCheckin();
  const busy = running || run.isPending;
  const look = () => {
    if (model.demo) return toast.info(DEMO_REFUSAL);
    if (model.team) run.mutate({ teamId: model.team.id }, { onError: (err) => toast.error(aiMessage(err, "Dime couldn't look now")) });
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", minHeight: 46, paddingLeft: 12, paddingRight: 10, backgroundColor: you.bg }}>
      <View style={{ flex: 1, gap: 1 }}>
        <T size={15} face="semi" grows={1.15} style={{ color: you.ink }}>Now</T>
        {say ? <T size={12} grows={1.15} style={{ color: you.ink2 }}>{say}</T> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={() => model.sign(look)} hitSlop={6} style={({ pressed }) => ({ minHeight: 33, justifyContent: "center", paddingHorizontal: 13, borderRadius: 8 * c.round, backgroundColor: you.ink, opacity: pressed || busy ? 0.6 : 1 })}>
        <T size={14} face="semi" grows={1.1} style={{ color: you.bg }}>{busy ? "Looking…" : "Look now"}</T>
      </Pressable>
    </View>
  );
}
