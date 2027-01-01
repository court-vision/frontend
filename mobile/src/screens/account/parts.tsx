import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Icon, T } from "~/ui/bits";
import { useGrounds, useTheme } from "~/ui/theme";

/** A line under the table: what is set there, and the page that sets it, or the website's. */
export function Foot({ title, value, onPress, site, busy, inset = 14 }: { title: string; value?: string | null; onPress: () => void; site?: boolean; busy?: boolean; inset?: number }) {
  const { page } = useGrounds();
  return (
    <Pressable
      accessibilityRole={site ? "link" : "button"}
      accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: inset, borderBottomWidth: 1, borderColor: page.line, opacity: pressed || busy ? 0.6 : 1 })}
    >
      <T size={15} face="semi" lines={1} grows={1.25} style={value ? { maxWidth: "60%" } : { flexShrink: 1 }}>{title}</T>
      <T size={14} ink="text2" lines={1} grows={1.25} style={{ flex: 1, textAlign: "right" }}>{value ?? ""}</T>
      {site != null ? <Icon name={site ? "arrow.up.right" : "chevron.right"} size={12} ink="text3" /> : null}
    </Pressable>
  );
}

interface ChoiceProps {
  title: string;
  say?: string | null;
  on: boolean;
  /** Shown, and not to be picked: `say` has why. */
  shut?: boolean;
  /** What stands before it; it is told whether the row is the picked one, whose ground is another. */
  lead?: (on: boolean) => ReactNode;
  onPress: () => void;
}

/** One of a few, a touch each. The picked one stands on your ground, with a tick. */
export function Choice({ title, say, on, shut, lead, onPress }: ChoiceProps) {
  const { c } = useTheme();
  const { you, page } = useGrounds();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityHint={say ?? undefined}
      accessibilityState={{ checked: on, disabled: shut }}
      disabled={shut}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 16, minHeight: say ? 62 : 52, paddingLeft: 16, paddingRight: 18, paddingVertical: 8, borderBottomWidth: 1, borderColor: on ? you.bg : page.line, backgroundColor: on ? you.bg : pressed ? c.surface2 : "transparent" })}
    >
      {lead ? <View style={{ opacity: shut ? 0.4 : 1 }}>{lead(on)}</View> : null}
      <View style={{ flex: 1, gap: 2, opacity: shut ? 0.55 : 1 }}>
        <T size={say ? 17 : 16} face="semi" lines={1} style={on ? { color: you.ink } : undefined}>{title}</T>
        {say ? <T size={14} ink="text2" lines={2} style={on ? { color: you.ink2 } : undefined}>{say}</T> : null}
      </View>
      {on ? <Icon name="checkmark" size={17} color={you.ink} /> : null}
    </Pressable>
  );
}

const [WIDE, HIGH] = [36, 30];
/** A level as the table draws it: a stair for each step up, solid as far as it goes. */
export function Stairs({ step, of, on }: { step: number; of: number; on: boolean }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  return (
    <View accessibilityElementsHidden style={{ flexDirection: "row", alignItems: "flex-end", width: WIDE, height: HIGH }}>
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={{ width: WIDE / of, height: i < step ? (HIGH / of) * (i + 1) : 2, backgroundColor: i < step ? (on ? you.ink : c.text2) : on ? you.ink2 : c.text3 }} />
      ))}
    </View>
  );
}
