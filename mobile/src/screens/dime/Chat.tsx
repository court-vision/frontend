import { useEffect, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { TRY } from "@cv/core/desks/dime/chats";
import { offerOf } from "@cv/core/desks/dime/offer";
import { Icon, T } from "~/ui/bits";
import { Quiet, Say } from "~/ui/page";
import { useTheme } from "~/ui/theme";
import { OfferBar } from "./Offer";
import { Thread } from "./Thread";
import type { DimeModel } from "./model";

/** The chat that is open, kept at its newest words unless a finger went back up. Each chat has a page of its own (its `key`). */
export function ChatPage({ model, onAsk }: { model: DimeModel; onAsk: (text: string) => void }) {
  const list = useRef<ScrollViewInstance>(null);
  const atEnd = useRef(true);
  const settled = useRef(false);
  // A question asked from further up is gone to, and its answer followed
  const asked = model.live?.key;
  useEffect(() => {
    if (asked == null) return;
    atEnd.current = true;
    list.current?.scrollToEnd({ animated: true });
  }, [asked]);
  if (model.error) return <Say title="This chat couldn't be read" say={model.error} door="Try again" onPress={model.again} />;
  if (model.reading) return <View style={{ flex: 1, padding: 16 }}><Quiet>Reading the chat…</Quiet></View>;
  if (!model.turns.length && !model.live) return <NewChat model={model} onAsk={onAsk} />;
  const toEnd = () => {
    if (!atEnd.current) return;
    // A chat opens at its end; words that come in after that are seen to
    list.current?.scrollToEnd({ animated: settled.current && !model.running });
    settled.current = true;
  };
  return (
    <ScrollView
      ref={list}
      style={{ flex: 1 }}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={32}
      onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
        atEnd.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 80;
      }}
      onContentSizeChange={toEnd}
      onLayout={toEnd}
    >
      <Thread model={model} />
    </ScrollView>
  );
}

/** Nothing asked yet: what waits for the user first, then a few things to ask. */
function NewChat({ model, onAsk }: { model: DimeModel; onAsk: (text: string) => void }) {
  const { c } = useTheme();
  const { waits, refusal } = model;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: "space-between", gap: 28 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
      <View style={{ gap: 20, paddingTop: 16 }}>
        {waits.map((w) => (
          <View key={w.proposal_id} style={{ gap: 11 }}>
            <T size={15.5} style={{ lineHeight: 22, paddingHorizontal: 16 }}>{offerOf(w, model.now()).why}</T>
            <OfferBar chip={w} acts={model.acts} />
          </View>
        ))}
        {refusal ? <T size={15.5} ink="text2" style={{ lineHeight: 22, paddingHorizontal: 16 }}>{refusal}</T> : null}
      </View>
      {refusal ? null : (
        <View>
          <View accessible accessibilityRole="header" style={{ paddingHorizontal: 16, paddingBottom: 11 }}><T size={20} face="semi">Ask Dime anything</T></View>
          {TRY.map((q) => (
            <Pressable key={q} accessibilityRole="button" onPress={() => onAsk(q)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", minHeight: 45, paddingLeft: 16, paddingRight: 14, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line2, opacity: pressed ? 0.6 : 1 })}>
              <T size={15.5} face="medium" lines={1} style={{ flex: 1 }}>{q}</T>
              <Icon name="chevron.right" size={12} ink="text3" />
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
