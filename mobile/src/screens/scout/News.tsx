import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";
import { LONG_BODY, NEWS_DAYS, NEWS_SHOWN, kindLabel, newsAge, type NewsStory } from "@cv/core/lib/player-news";
import { T } from "~/ui/bits";
import { useGrounds, useTheme } from "~/ui/theme";
import { toPlayer } from "./go";
import { Bar, None } from "./parts";

export interface NewsRead {
  stories: NewsStory[];
  reading: boolean;
  failed: boolean;
}

/** What was said about him in the last two weeks, the newest first. */
export function News({ stories, reading, failed, name, now, tz }: NewsRead & { name: string; now: number; tz: string }) {
  const { c } = useTheme();
  const { page } = useGrounds();
  const [all, setAll] = useState(false);
  const more = stories.length - NEWS_SHOWN;
  return (
    <View>
      <Bar part title="News" aside={`Last ${NEWS_DAYS} days`} />
      {reading ? (
        <ActivityIndicator color={c.text3} accessibilityLabel="Reading the news" style={{ paddingVertical: 30 }} />
      ) : failed ? (
        <None>The news could not be read.</None>
      ) : !stories.length ? (
        <None>{`Nothing about ${name} in the last ${NEWS_DAYS} days.`}</None>
      ) : (
        (all ? stories : stories.slice(0, NEWS_SHOWN)).map((s) => <Story key={s.key} story={s} now={now} tz={tz} />)
      )}
      {more > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={all ? "Less" : `More, ${more} ${more === 1 ? "story" : "stories"}`} accessibilityState={{ expanded: all }} onPress={() => setAll((v) => !v)} style={({ pressed }) => ({ height: 42, alignItems: "center", justifyContent: "center", borderBottomWidth: 1, borderColor: page.line, opacity: pressed ? 0.5 : 1 })}>
          <T size={13.5} face="semi">{all ? "Less" : "More"}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

function Story({ story, now, tz }: { story: NewsStory; now: number; tz: string }) {
  const { page } = useGrounds();
  const [open, setOpen] = useState(false);
  const age = newsAge(story.at, now, tz);
  const kind = kindLabel(story.kind);
  const long = (story.body?.length ?? 0) > LONG_BODY;
  const link = (key: string | number, say: string, onPress: (() => void) | null) => (
    <Pressable key={key} accessibilityRole={onPress ? "link" : "text"} disabled={!onPress} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} onPress={onPress ?? undefined} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
      <T size={12} face="medium" grows={1.2} style={onPress ? { textDecorationLine: "underline" } : { color: page.ink2 }}>{say}</T>
    </Pressable>
  );
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 11, gap: 5, borderBottomWidth: 1, borderColor: page.line }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 8 }}>
        <T size={12} face="medium" grows={1.2} ink={age.fresh ? "live" : "text2"}>{[age.text, kind].filter(Boolean).join(", ")}</T>
        {story.sources.map((s) => link(s.label, s.label, s.url ? () => void Linking.openURL(s.url!) : null))}
      </View>
      <T size={15} face="semi" style={{ lineHeight: 20, letterSpacing: -0.2 }}>{story.headline}</T>
      {story.body ? (
        <Pressable accessibilityRole={long ? "button" : "text"} accessibilityState={long ? { expanded: open } : undefined} disabled={!long} onPress={() => setOpen((v) => !v)}>
          <T size={13.5} lines={long && !open ? 3 : undefined} style={{ lineHeight: 19, color: page.ink2 }}>{story.body}</T>
          {long ? <T size={12.5} face="semi" style={{ marginTop: 3 }}>{open ? "Less" : "More"}</T> : null}
        </Pressable>
      ) : null}
      {story.attribution || story.others.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6, rowGap: 4 }}>
          {story.attribution ? <T size={12} grows={1.2} ink="text2">{`via ${story.attribution}${story.others.length ? "," : ""}`}</T> : null}
          {story.others.length ? <T size={12} grows={1.2} ink="text2">also about</T> : null}
          {story.others.map((o) => link(o.id, o.name, () => toPlayer(o.id)))}
        </View>
      ) : null}
    </View>
  );
}
