import type { ReactNode } from "react";
import { ActivityIndicator, Image, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SymbolViewProps } from "expo-symbols";
import { Icon, T } from "~/ui/bits";
import { Say } from "~/ui/page";
import { useGrounds, useTheme } from "~/ui/theme";
import { Small } from "./cells";

const mark = require("../../../assets/mark.png") as number;
export const TITLE = 40;

const leave = () => (router.canGoBack() ? router.back() : router.replace("/home"));

/** The line over the wall: the way back, what it is, and what there is to press. */
export function Title({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <View style={{ height: TITLE, flexDirection: "row", alignItems: "center", paddingRight: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" testID="back" hitSlop={{ top: 6, bottom: 6 }} onPress={leave} style={({ pressed }) => ({ height: TITLE, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 9, paddingRight: 9, opacity: pressed ? 0.6 : 1 })}>
        <Icon name="chevron.left" size={14} />
        <Image source={mark} alt="" accessibilityIgnoresInvertColors style={{ width: 27, height: 27 }} />
      </Pressable>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>{children}</View>
      {aside}
    </View>
  );
}

/** "Round 2  you're up in 4". */
export const TitleWords = ({ first, then, loud }: { first: string; then?: string | null; loud?: boolean }) => (
  <View accessible accessibilityRole="header" style={{ flexDirection: "row", alignItems: "baseline", gap: 7, flexShrink: 1 }}>
    <T size={15} face="semi" lines={1} grows={1.1} style={{ letterSpacing: -0.1 }}>{first}</T>
    {then ? <T size={14} face="medium" ink={loud ? "text" : "text2"} lines={1} grows={1.1} style={{ letterSpacing: -0.1, flexShrink: 1 }}>{then}</T> : null}
  </View>
);

export function IconBtn({ name, label, onPress, off }: { name: SymbolViewProps["name"]; label: string; onPress: () => void; off?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} disabled={off} onPress={onPress} hitSlop={{ top: 4, bottom: 4 }} style={({ pressed }) => ({ width: 38, height: 38, alignItems: "center", justifyContent: "center", opacity: off ? 0.3 : pressed ? 0.5 : 1 })}>
      <Icon name={name} size={18} />
    </Pressable>
  );
}

/** A white line right under the wall: something about this draft, and the one thing to do about it. */
export function Strip({ title, say, door, onPress, busy }: { title: string; say: string; door?: string | null; onPress?: () => void; busy?: boolean }) {
  const { you } = useGrounds();
  return (
    <View style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 10, paddingVertical: 8, backgroundColor: you.bg }}>
      <View accessible style={{ flex: 1, gap: 3 }}>
        <T size={14} face="semi" lines={2} grows={1.1} style={{ color: you.ink, letterSpacing: -0.1 }}>{title}</T>
        <T size={12} face="medium" lines={2} grows={1.1} style={{ color: you.ink2 }}>{say}</T>
      </View>
      {door && onPress ? <Small on="you" busy={busy} onPress={onPress}>{door}</Small> : null}
    </View>
  );
}

/** A screen of the Draft desk, from under the phone's clock. */
export function Page({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const { top } = useSafeAreaInsets();
  return <View style={{ flex: 1, paddingTop: top, backgroundColor: c.bg }}>{children}</View>;
}

/** In place of a draft: it is being read, or why it isn't there. */
export function Instead({ title, reading, say, door, onPress }: { title: string; reading?: boolean; say?: { title: string; text: string | null }; door?: string; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Page>
      <Title><TitleWords first={title} /></Title>
      {reading ? <ActivityIndicator color={c.text3} accessibilityLabel="Reading the draft" style={{ paddingVertical: 120 }} /> : say ? <Say title={say.title} say={say.text} door={door ?? "Back"} onPress={onPress ?? leave} /> : null}
    </Page>
  );
}
