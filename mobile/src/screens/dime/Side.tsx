import { useMemo, useState, type ReactNode } from "react";
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router, type Href } from "expo-router";
import type { SymbolViewProps } from "expo-symbols";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACCOUNT_DESK } from "@cv/core/desks/desk/routes";
import { chatRows } from "@cv/core/desks/dime/chats";
import { dayLine, mayLine, nowOf } from "@cv/core/desks/dime/day";
import { wentOf } from "@cv/core/desks/dime/went";
import { useAiNotesQuery, useMoveOutcomesQuery } from "@cv/core/hooks/useAi";
import { signed } from "@cv/core/lib/dime";
import { Icon, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { FACE, alpha, useGrounds, useTheme } from "~/ui/theme";
import { BAND } from "../week/seam";
import type { DrawerState } from "./Drawer";
import type { DimeModel, Page } from "./model";

const mark = require("../../../assets/mark.png") as number;

/** What Dime knows and did, then the chats there were. */
export function Side({ model, drawer }: { model: DimeModel; drawer: DrawerState }) {
  const { c, dark } = useTheme();
  const { them, theirs, you } = useGrounds();
  const { top, bottom } = useSafeAreaInsets();
  const { team, day, waits, runs, looks, today } = model;
  const [find, setFind] = useState<string | null>(null);
  const now = model.now();
  // Read once the sidebar is on its way in: what is in it can wait for that
  const [wanted, setWanted] = useState(false);
  if (drawer.open && !wanted) setWanted(true);
  const reads = model.seen && wanted;
  const notes = useAiNotesQuery(reads, false).data;
  const outcomes = useMoveOutcomesQuery(team?.id ?? null, "team", reads && !model.refusal).data;
  const went = useMemo(() => (outcomes ? wentOf(outcomes, "days", today) : null), [outcomes, today]);
  const kept = notes?.filter((n) => n.retired_on == null && (n.team_id == null || n.team_id === team?.id)).length;
  const next = looks ? nowOf(runs, day, now).say : null;
  const chats = chatRows(model.chats, { find: find ?? "", open: model.chat, now });
  const go = (page: Page) => {
    model.open(page);
    drawer.go(false);
  };
  const line = { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 } as const;
  return (
    <View style={{ flex: 1, backgroundColor: theirs.bg }}>
      <View style={{ paddingTop: top, backgroundColor: them.bg, ...(dark ? null : line) }}>
        <View style={{ height: BAND, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 13, paddingRight: 12 }}>
          <Image source={mark} alt="" accessibilityIgnoresInvertColors style={{ width: 29, height: 29 }} />
          <View accessible accessibilityRole="header" style={{ flex: 1 }}><T size={17} face="display" grows={1.1} style={{ color: them.ink }}>Dime</T></View>
          {next ? <T size={12.5} lines={1} grows={1.1} style={{ color: them.ink2 }}>{next[0]!.toLowerCase() + next.slice(1)}</T> : null}
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" stickyHeaderIndices={[1]} contentContainerStyle={{ paddingBottom: 12 }}>
        <View>
          <BrainRow icon="clock" title="Dime's day" say={looks ? (dayLine(day, waits.length) ?? "Reading it…") : "It isn't looking at this team"} on={model.page === "day"} onPress={() => go("day")}>
            {waits.length ? (
              <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: you.bg }}>
                <T size={13} face="monoSemi" grows={1} style={{ color: you.ink }}>{waits.length}</T>
              </View>
            ) : null}
          </BrainRow>
          <BrainRow icon="bookmark" title="Memory" say="What it knows about you and the team" on={model.page === "memory"} onPress={() => go("memory")}>
            {kept ? <T size={15} face="monoMed" ink="text2" grows={1.1}>{kept}</T> : null}
          </BrainRow>
          <BrainRow icon="chart.bar.fill" title="How its moves went" say="Last 7 days" on={model.page === "went"} onPress={() => go("went")}>
            {went?.say ? <T size={16} face="monoSemi" ink={went.tone === "flat" ? "text2" : went.tone} grows={1.1} style={{ letterSpacing: -0.8 }}>{signed(went.net, went.points ? 1 : 0)}</T> : null}
          </BrainRow>
          <BrainRow
            icon="slider.horizontal.3"
            title="What it may do"
            say={mayLine(runs)}
            onPress={() => {
              drawer.go(false);
              router.push(ACCOUNT_DESK as Href);
            }}
          />
        </View>
        {/* Sticky: React Native hands this view's style to a wrapper of its own, so the row is a view further in */}
        <View style={{ backgroundColor: theirs.bg, ...line }}>
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 42, paddingLeft: 15 }}>
            {find == null ? (
              <View accessible accessibilityRole="header" style={{ flex: 1 }}><T size={12.5} face="semi" ink="text2" grows={1.15}>Chats</T></View>
            ) : (
              <TextInput autoFocus value={find} onChangeText={setFind} placeholder="Search your chats" placeholderTextColor={c.text3} accessibilityLabel="Search your chats" autoCorrect={false} returnKeyType="search" selectionColor={c.accent} maxFontSizeMultiplier={1.2} style={{ flex: 1, height: 42, fontFamily: FACE.sans, fontSize: 16, color: c.text }} />
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={find == null ? "Search your chats" : "Stop searching"} onPress={() => setFind(find == null ? "" : null)} style={({ pressed }) => ({ width: 48, height: 42, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
              <Icon name={find == null ? "magnifyingglass" : "xmark"} size={15} />
            </Pressable>
          </View>
        </View>
        <View>
          {chats.map((r) => {
            const on = r.id === model.chat && model.page === "chat";
            return (
              <Pressable key={r.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${r.title}, ${r.at}`} onPress={() => { model.openChat(r.id); drawer.go(false); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 43, paddingLeft: 15, paddingRight: 13, backgroundColor: on ? alpha(c.text, 0.09) : "transparent", opacity: pressed ? 0.6 : 1, ...line })}>
                <T size={15} face={on ? "semi" : "medium"} lines={1} grows={1.2} style={{ flex: 1 }}>{r.title}</T>
                <T size={12} face="monoMed" ink="text2" grows={1.1} style={{ letterSpacing: -0.5 }}>{r.at}</T>
              </Pressable>
            );
          })}
          {chats.length ? null : <T size={14} ink="text2" style={{ padding: 15 }}>{find ? "No chat by those words." : model.chatsLoading ? "Reading your chats…" : "What you ask Dime is kept here."}</T>}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 15, paddingTop: 10, paddingBottom: bottom + 10 }}>
        <MainButton onPress={() => { model.openChat(null); drawer.go(false); }}>New chat</MainButton>
      </View>
    </View>
  );
}

function BrainRow({ icon, title, say, on = false, onPress, children }: { icon: SymbolViewProps["name"]; title: string; say: string; on?: boolean; onPress: () => void; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 13, minHeight: 53, paddingLeft: 15, paddingRight: 13, paddingVertical: 7, backgroundColor: on ? alpha(c.text, 0.09) : "transparent", borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 20, alignItems: "center" }}><Icon name={icon} size={18} /></View>
      <View style={{ flex: 1, gap: 1 }}>
        <T size={15.5} face="semi" lines={1} grows={1.15}>{title}</T>
        <T size={12} ink="text2" lines={2} grows={1.15}>{say}</T>
      </View>
      {children}
    </Pressable>
  );
}
