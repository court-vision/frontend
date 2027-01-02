import { useState, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useSport } from "@cv/core/desks/desk/useSport";
import { FACE, alpha, useTheme } from "./theme";

type FaceName = keyof typeof FACE;
type Ink = "text" | "text2" | "text3" | "up" | "down" | "warn" | "live" | "accent" | "accentInk" | "slotInk" | "primaryInk";

interface TProps {
  children: ReactNode;
  size?: number;
  face?: FaceName;
  ink?: Ink;
  style?: StyleProp<TextStyle>;
  lines?: number;
  caps?: boolean;
  /** How far the phone's own text size may take it: less where it has a place to fit in. */
  grows?: number;
  /** Made smaller, down to this share, before it is cut. */
  fits?: number;
}

/** Numbers as wide as each other. A text without them leaves this out: `fontVariant: undefined` ends the app when a text that had it loses it. */
const TABULAR: TextStyle = { fontVariant: ["tabular-nums"] };

export function T({ children, size = 15, face = "sans", ink = "text", style, lines, caps, grows = 1.35, fits }: TProps) {
  const { c } = useTheme();
  return (
    <Text numberOfLines={lines} maxFontSizeMultiplier={grows} adjustsFontSizeToFit={fits != null} minimumFontScale={fits} style={[{ fontFamily: FACE[face], fontSize: size, color: c[ink] }, face.startsWith("mono") && TABULAR, caps && { textTransform: "uppercase", letterSpacing: size * 0.08 }, style]}>
      {children}
    </Text>
  );
}

export const Label = ({ children, ink = "text3" }: { children: ReactNode; ink?: Ink }) => <T size={11} face="monoMed" ink={ink} caps>{children}</T>;

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.raised, borderRadius: 16 * c.round, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line2, overflow: "hidden" }, style]}>{children}</View>;
}

/** One of Apple's own symbols (SF Symbols). It says nothing to a screen reader: what it stands in does. */
export function Icon({ name, size = 18, ink = "text2", color }: { name: SymbolViewProps["name"]; size?: number; ink?: Ink; color?: string }) {
  const { c } = useTheme();
  return <SymbolView name={name} size={size} tintColor={color ?? c[ink]} weight="medium" accessibilityElementsHidden />;
}

export function Chip({ children, tone }: { children: ReactNode; tone: "up" | "down" | "warn" | "text3" }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: alpha(c[tone], 0.16), borderRadius: 7 * c.round, paddingHorizontal: 7, paddingVertical: 3 }}>
      <T size={12} face="monoMed" ink={tone}>{children}</T>
    </View>
  );
}

export function Btn({ children, onPress, primary, busy, large }: { children: ReactNode; onPress?: () => void; primary?: boolean; busy?: boolean; large?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={onPress} hitSlop={large ? 0 : 4} style={({ pressed }) => ({ backgroundColor: primary ? c.primaryBg : c.surface2, borderColor: primary ? c.primaryLine : c.line2, borderWidth: 1, borderRadius: 10 * c.round, minHeight: large ? 50 : 36, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", opacity: pressed || busy ? 0.6 : 1 })}>
      <T size={large ? 16 : 14} face="medium" ink={primary ? "primaryInk" : "text"}>{children}</T>
    </Pressable>
  );
}

export function Segments<V extends string>({ value, onChange, of }: { value: V; onChange: (v: V) => void; of: readonly (readonly [V, string])[] }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: c.surface2, borderRadius: 11 * c.round, padding: 3, gap: 2 }}>
      {of.map(([v, word]) => (
        <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: v === value }} onPress={() => onChange(v)} style={{ flex: 1, minHeight: 32, alignItems: "center", justifyContent: "center", borderRadius: 9 * c.round, backgroundColor: v === value ? c.pill : "transparent" }}>
          <T size={13} face="medium" ink={v === value ? "text" : "text2"}>{word}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** A player's portrait, by our own id for him in the sport he plays; his initials where there is none. */
export function Face({ id, name, size = 36 }: { id: number | null | undefined; name: string; size?: number }) {
  const { c, dark } = useTheme();
  const sport = useSport();
  const [failed, setFailed] = useState<string | null>(null);
  const src = id != null ? sport.headshot(id, dark ? "dark" : "light") : null;
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  return (
    <View accessibilityElementsHidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.surface2, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
      <T size={size * 0.33} face="medium" ink="text3">{initials}</T>
      {src && failed !== src ? <Image alt="" source={{ uri: src }} onError={() => setFailed(src)} style={{ position: "absolute", width: size * 1.36, height: size, top: size * 0.05, backgroundColor: c.surface2 }} resizeMode="cover" /> : null}
    </View>
  );
}

/** The same portrait as it is cut out: head and shoulders on the row's own ground. */
export function Bust({ id, name, width, height, faded }: { id: number | null | undefined; name: string; width: number; height: number; faded?: boolean }) {
  const { c, dark } = useTheme();
  const sport = useSport();
  const [failed, setFailed] = useState<string | null>(null);
  const src = id != null ? sport.headshot(id, dark ? "dark" : "light") : null;
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  return (
    <View accessibilityElementsHidden style={{ width, height, overflow: "hidden", alignItems: "center", justifyContent: "center", opacity: faded ? 0.45 : 1 }}>
      {src && failed !== src ? (
        <Image alt="" source={{ uri: src }} onError={() => setFailed(src)} style={{ position: "absolute", bottom: 0, width: height * 1.37, height }} resizeMode="cover" />
      ) : (
        <View style={{ width: width - 4, height: width - 4, borderRadius: width / 2, backgroundColor: c.surface2, alignItems: "center", justifyContent: "center" }}>
          <T size={width * 0.33} face="medium" ink="text3" grows={1}>{initials}</T>
        </View>
      )}
    </View>
  );
}

export const Rule = () => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: useTheme().c.line2, opacity: 0.6 }} />;

/** A lineup slot: "PG", "UT", "BE". */
export function SlotChip({ children, ink = "slotInk", width = 38 }: { children: ReactNode; ink?: Ink; width?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ minWidth: width, alignItems: "center", paddingHorizontal: 5, paddingVertical: 3, borderRadius: 6 * c.round, borderWidth: 0.5, borderColor: c.slotLine, backgroundColor: c.slotBg }}>
      <T size={10.5} face="monoMed" ink={ink}>{children}</T>
    </View>
  );
}
