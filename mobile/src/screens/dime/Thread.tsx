import { memo, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { OUTCOME_COPY, UNFINISHED } from "@cv/core/desks/dime/say";
import { writing, type LivePart, type LiveTurn } from "@cv/core/lib/ai-live";
import { isSteering } from "@cv/core/lib/steering";
import { localizeProseClocks } from "@cv/core/lib/local-time";
import { getTodayDate } from "@cv/core/lib/nba-date";
import type { AiPart, AiTurn } from "@cv/core/types/ai";
import { Icon, T } from "~/ui/bits";
import { useGrounds, useTheme } from "~/ui/theme";
import { AskRow, DecisionRow, PlaceRow } from "./Blocks";
import { OfferBar, SteerBar } from "./Offer";
import { Prose } from "./Prose";
import { ChartBlock, TableBlock } from "./Tables";
import type { ChatActs, DimeModel } from "./model";

/** What was asked, on your own ground, from the edge of the screen. */
function Mine({ children }: { children: string }) {
  const { you } = useGrounds();
  return (
    <View style={{ alignSelf: "flex-end", maxWidth: "84%", minHeight: 38, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 8, borderTopLeftRadius: 9, borderBottomLeftRadius: 9, backgroundColor: you.bg }}>
      <T size={15.5} face="medium" grows={1.5} style={{ color: you.ink, lineHeight: 21 }}>{children}</T>
    </View>
  );
}

/** What Dime was asked to look at, by itself: there for who wants to know. */
function Brief({ children }: { children: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ paddingHorizontal: 16, gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28 }}>
        <T size={13} face="medium" ink="text2">What Dime was asked to check</T>
        <Icon name={open ? "chevron.up" : "chevron.down"} size={10} ink="text3" />
      </Pressable>
      {open ? <T size={13} ink="text2" style={{ lineHeight: 19 }}>{children}</T> : null}
    </View>
  );
}

/** Between two parts of a chat. */
const GAP = 13;

interface PartsProps {
  parts: ReadonlyArray<AiPart | LivePart>;
  acts: ChatActs;
  date?: string;
}

/** An answer: words, and what stands between them over the whole width. */
function Parts({ parts, acts, date }: PartsProps) {
  // A move stands right under the table it is taken from
  const under = (i: number) => {
    const last = parts[i - 1];
    return last?.kind === "block" && last.block.type === "table" ? { marginTop: -GAP } : undefined;
  };
  return parts.map((p, i) => {
    if (p.kind === "text") return <Prose key={i} text={p.text} date={date} />;
    const { block } = p;
    const key = `${block.id}-${i}`;
    switch (block.type) {
      case "table":
        return <TableBlock key={key} table={block} />;
      case "chart":
        return <ChartBlock key={key} chart={block} />;
      case "proposal":
        return isSteering(block) ? <SteerBar key={key} chip={block} acts={acts} /> : <View key={key} style={under(i)}><OfferBar chip={block} acts={acts} /></View>;
      case "decision":
        return <DecisionRow key={key} decision={block} date={date} />;
      case "place":
        return <PlaceRow key={key} place={block} />;
      case "ask":
        return <AskRow key={key} ask={block} sign={acts.sign} onOpen={acts.openChat} />;
    }
  });
}

const Wrong = ({ children }: { children: string }) => <T size={14.5} ink="text2" style={{ paddingHorizontal: 16, lineHeight: 21 }}>{children}</T>;

const Turn = memo(function Turn({ turn, brief, acts }: { turn: AiTurn; brief: boolean; acts: ChatActs }) {
  const written = Date.parse(turn.created_at);
  const date = Number.isNaN(written) ? undefined : getTodayDate(new Date(written));
  return (
    <View style={{ gap: GAP }}>
      {brief ? <Brief>{localizeProseClocks(turn.message, date)}</Brief> : <Mine>{turn.message}</Mine>}
      <Parts parts={turn.parts} acts={acts} date={date} />
      {turn.outcome === "ok" ? null : <Wrong>{OUTCOME_COPY[turn.outcome] ?? UNFINISHED}</Wrong>}
    </View>
  );
});

/** What Dime is at, while there is nothing to read yet. */
function Doing({ children }: { children: string }) {
  const { c } = useTheme();
  const beat = useSharedValue(1);
  useEffect(() => {
    beat.value = withRepeat(withTiming(0.25, { duration: 620 }), -1, true);
  }, [beat]);
  const style = useAnimatedStyle(() => ({ opacity: beat.value }));
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={children} style={{ flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 16, minHeight: 24 }}>
      <Animated.View style={[{ width: 9, height: 9, borderRadius: 2.5, backgroundColor: c.text }, style]} />
      <T size={14.5} ink="text2">{children}</T>
    </View>
  );
}

function Live({ turn, acts }: { turn: LiveTurn; acts: ChatActs }) {
  const busy = writing(turn);
  return (
    <View style={{ gap: GAP }}>
      <Mine>{turn.message}</Mine>
      <Parts parts={turn.parts} acts={acts} />
      {busy && (turn.status || !turn.parts.length) ? <Doing>{`${turn.status ?? "Thinking"}…`}</Doing> : null}
      {turn.error ? <Wrong>{OUTCOME_COPY[turn.error.code] ?? turn.error.message}</Wrong> : null}
    </View>
  );
}

export function Thread({ model }: { model: DimeModel }) {
  const { turns, live, conversation, acts } = model;
  return (
    <View style={{ gap: 24, paddingTop: 16, paddingBottom: 18 }}>
      {turns.map((t, i) => <Turn key={t.id} turn={t} brief={i === 0 && conversation?.kind === "checkin"} acts={acts} />)}
      {live ? <Live turn={live} acts={acts} /> : null}
    </View>
  );
}
