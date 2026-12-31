import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Btn, Label, T } from "./bits";
import { alpha, useTheme } from "./theme";

/** A part of a page under its heading, with what is said beside it. */
export function Section({ title, aside, children }: { title: string; aside?: string | null; children: ReactNode }) {
  return (
    <View style={{ gap: 9 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingHorizontal: 2 }}>
        <View accessible accessibilityRole="header"><Label>{title}</Label></View>
        {aside ? <T size={12.5} ink="text3">{aside}</T> : null}
      </View>
      {children}
    </View>
  );
}

/** Why a part has nothing in it. */
export const Quiet = ({ children }: { children: ReactNode }) => <T size={14} ink="text2" style={{ paddingHorizontal: 2 }}>{children}</T>;

/** A line above the page: what it is showing, and the way on. */
export function Note({ say, door, onPress }: { say: string; door: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 6, paddingVertical: 6, borderRadius: 12 * c.round, backgroundColor: alpha(c.warn, 0.12) }}>
      <T size={13} ink="text2" style={{ flex: 1 }}>{say}</T>
      <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={{ paddingHorizontal: 8, minHeight: 32, justifyContent: "center" }}>
        <T size={13} face="semi">{door}</T>
      </Pressable>
    </View>
  );
}

/** In place of the page: why it has nothing to show, and what to do about it. */
export function Say({ title, say, door, onPress, busy }: { title: string; say: string | null; door: string; onPress: () => void; busy?: boolean }) {
  return (
    <View style={{ alignItems: "center", gap: 10, paddingVertical: 72, paddingHorizontal: 20 }}>
      <T size={19} face="semi" style={{ textAlign: "center" }}>{title}</T>
      {say ? <T size={14.5} ink="text2" style={{ textAlign: "center", lineHeight: 21 }}>{say}</T> : null}
      <View style={{ height: 4 }} />
      <Btn primary busy={busy} onPress={onPress}>{door}</Btn>
    </View>
  );
}
