import { useCallback, useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Linking, Pressable, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACCOUNT_DESK } from "@cv/core/desks/desk/routes";
import { SPANS, type Span } from "@cv/core/desks/dime/went";
import { aiMessage, useAiUsageQuery, useCreateAiNote } from "@cv/core/hooks/useAi";
import { checkinBanner } from "@cv/core/lib/ai-autonomy";
import { toApiError } from "@cv/core/lib/api-error";
import { askForDimeLink } from "@cv/core/lib/contact";
import { DEMO_REFUSAL } from "@cv/core/lib/demo-auth";
import { NOTE_MAX } from "@cv/core/lib/dime";
import { toast } from "@cv/core/platform/toast";
import { setDemo } from "~/demo";
import { openOnSite } from "~/site";
import { Icon, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { Note, Say } from "~/ui/page";
import { useGrounds, useTheme } from "~/ui/theme";
import { ChatPage } from "./Chat";
import { DayPage } from "./Day";
import { Band, BandTitle, Drawer, useDrawer } from "./Drawer";
import { Field } from "./Field";
import { MemoryPage } from "./Memory";
import { Side } from "./Side";
import { Moves } from "./Moves";
import { WentPage } from "./Went";
import { useDime, type DimeModel, type Page } from "./model";

/** Whether this account has Dime, before anything of it is read. */
export function DimeGate({ seen }: { seen: boolean }) {
  const { c } = useTheme();
  const { top } = useSafeAreaInsets();
  const usage = useAiUsageQuery();
  if (usage.data?.access) return <DimeScreen seen={seen} />;
  const off = usage.error != null && toApiError(usage.error).code === "AI_DISABLED";
  return (
    <View style={{ flex: 1, justifyContent: "center", paddingTop: top, backgroundColor: c.bg }}>
      {usage.error ? (
        <Say title={off ? "Dime is turned off" : "Dime couldn't be reached"} say={off ? "It's switched off for now." : aiMessage(usage.error)} door="Try again" busy={usage.isFetching} onPress={() => void usage.refetch()} />
      ) : usage.data ? (
        <Say title="Dime is invite-only for now" say="It answers questions about your teams and can look after one by itself. Ask for it, and you hear back by email." door="Ask for access" onPress={() => void Linking.openURL(askForDimeLink()).catch(() => toast.error("No mail app opened."))} />
      ) : (
        <ActivityIndicator color={c.text2} />
      )}
    </View>
  );
}

const TITLES: Record<Exclude<Page, "chat">, string> = { day: "Dime's day", memory: "Memory", went: "How its moves went" };
const FIELDS: Record<Page, string> = { chat: "Ask Dime", day: "Ask about today", memory: "Tell Dime something to keep", went: "Ask about a move" };

/** Dime: a chat, and beside it a sidebar with what it knows, what it did and the chats before. */
export function DimeScreen({ seen, demo = false }: { seen: boolean; demo?: boolean }) {
  const model = useDime(seen, demo);
  const { width } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const drawer = useDrawer(width);
  const { sign, sheet } = model;
  const [high, setHigh] = useState(0);
  const [teams, setTeams] = useState(false);
  const [spans, setSpans] = useState(false);
  const [span, setSpan] = useState<Span>("days");
  const keep = useCreateAiNote();
  const { page, team, about, conversation, turns, live } = model;

  // The website's address of a chat, `/ai?c=12`, from another screen: gone once it is open, so the same one can come again
  const { c: linked } = useLocalSearchParams<{ c?: string }>();
  const { openChat } = model;
  useEffect(() => {
    if (!linked || demo) return;
    if (/^\d+$/.test(linked)) openChat(Number(linked));
    router.setParams({ c: undefined });
  }, [linked, demo, openChat]);

  /** Asks once this phone may, which it says by the promise: the field gives the words back if not. */
  const ask = useCallback(
    (text: string) => {
      if (model.mayMove) return model.ask(text, page !== "chat");
      sign(() => void model.ask(text, page !== "chat"));
      return Promise.resolve(false);
    },
    [model, page, sign]
  );
  const tell = async (text: string): Promise<boolean> => {
    if (demo) {
      toast.info(DEMO_REFUSAL);
      return false;
    }
    const put = () =>
      keep.mutateAsync({ kind: "preference", text, team_id: null }).then(
        () => true,
        (err) => {
          toast.error(aiMessage(err, "Couldn't save the note"));
          return false;
        }
      );
    if (model.mayMove) return put();
    sign(() => void put());
    return false;
  };

  if (!team && !model.teamsLoading) return <NoTeam top={top} />;
  const full = page === "chat" && conversation?.full === true;
  const banner = page !== "chat" || !conversation ? null : full ? "This chat is full." : conversation.kind === "checkin" ? checkinBanner(conversation) : null;
  return (
    <Drawer drawer={drawer} side={<Side model={model} drawer={drawer} />}>
      <View style={{ flex: 1, paddingTop: top }}>
        <Band drawer={drawer} dot={model.waits.length > 0} dark={page !== "chat"}>
          {page === "chat" ? null : <BandTitle>{TITLES[page]}</BandTitle>}
          {page === "went" ? <BandPick say={SPANS.find((s) => s.key === span)!.title} hint="Pick how far back" onPress={() => setSpans(true)} /> : <TeamPick model={model} onPress={() => setTeams(true)} />}
          {page === "chat" ? <NewButton onPress={() => model.openChat(null)} /> : null}
        </Band>
        {demo ? <View style={{ paddingHorizontal: 14, paddingTop: 8 }}><Note say="This is a sample team." door="Sign in" onPress={() => setDemo(false)} /></View> : null}
        <View style={{ flex: 1 }}>
          {page === "chat" ? <ChatPage model={model} onAsk={ask} /> : page === "day" ? <DayPage key={team?.id} model={model} /> : page === "memory" ? <MemoryPage model={model} /> : <WentPage model={model} span={span} />}
        </View>
        {banner ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 6 }}>
            <T size={12.5} ink="text2" style={{ flex: 1, lineHeight: 17 }}>{banner}</T>
            {full ? <Pressable accessibilityRole="button" hitSlop={8} onPress={() => model.openChat(null)}><T size={13} face="semi">New chat</T></Pressable> : null}
          </View>
        ) : null}
        <Field
          key={page === "chat" ? `chat${model.chat ?? "new"}` : page}
          words={live && model.running && page === "chat" ? "Answering…" : FIELDS[page]}
          onSend={page === "memory" ? tell : ask}
          busy={page === "memory" ? keep.isPending : page === "chat" && model.running}
          disabled={full || (model.refusal != null && page !== "memory" && !turns.length)}
          draft={page === "chat" ? model.draft : null}
          most={page === "memory" ? NOTE_MAX : undefined}
          over={high}
        />
        <Moves model={model} onHeight={setHigh} />
      </View>
      <Choose title="Your teams" open={teams} onClose={() => setTeams(false)} of={model.teams.map((t) => ({ key: t.id, title: t.name, say: t.tag }))} value={(about ?? team)?.id ?? null} onPick={model.selectTeam} />
      <Choose title="How far back" open={spans} onClose={() => setSpans(false)} of={SPANS} value={span} onPick={setSpan} />
      {sheet}
    </Drawer>
  );
}

function NoTeam({ top }: { top: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: "center", paddingTop: top, backgroundColor: c.bg }}>
      <Say title="No teams yet" say="Add an ESPN or Yahoo team on the website, and Dime can tell you about it." door="Add a team" onPress={() => openOnSite(`${ACCOUNT_DESK}?add`)} />
    </View>
  );
}

/** The team the chat is about, on the white of the band. */
function TeamPick({ model, onPress }: { model: DimeModel; onPress: () => void }) {
  const { you } = useGrounds();
  const { about, page, teams } = model;
  if (page !== "chat") return <BandPick say={about?.name ?? ""} hint="Pick a team" onPress={onPress} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={about?.name ?? "Your team"} accessibilityHint="Pick a team" disabled={teams.length < 2} onPress={onPress} style={({ pressed }) => ({ flex: 1, height: "100%", flexDirection: "row", alignItems: "center", gap: 7, paddingLeft: 13, opacity: pressed ? 0.6 : 1 })}>
      <T size={16} face="display" lines={1} grows={1.1} style={{ color: you.ink, flexShrink: 1 }}>{about?.name ?? ""}</T>
      {teams.length > 1 ? <Icon name="chevron.down" size={11} color={you.ink2} /> : null}
    </Pressable>
  );
}

function BandPick({ say, hint, onPress }: { say: string; hint: string; onPress: () => void }) {
  const { them } = useGrounds();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={say} accessibilityHint={hint} onPress={onPress} hitSlop={6} style={({ pressed }) => ({ flexShrink: 1, height: "100%", flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 10, paddingRight: 13, opacity: pressed ? 0.6 : 1 })}>
      <T size={14} face="medium" lines={1} grows={1.1} style={{ color: them.ink2, flexShrink: 1 }}>{say}</T>
      <Icon name="chevron.down" size={10} color={them.ink2} />
    </Pressable>
  );
}

function NewButton({ onPress }: { onPress: () => void }) {
  const { you } = useGrounds();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="New chat" onPress={onPress} style={({ pressed }) => ({ width: 50, height: "100%", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
      <Icon name="square.and.pencil" size={19} color={you.ink} />
    </Pressable>
  );
}
