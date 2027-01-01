import { Pressable, View, useWindowDimensions } from "react-native";
import { quietSay, type Count } from "@cv/core/desks/home/bands";
import type { Tier } from "@cv/core/lib/home";
import type { TeamsOverviewData } from "@cv/core/types/team-overview";
import { Icon, T } from "~/ui/bits";
import { useGrounds } from "~/ui/theme";

const INK = { lineup: "down", cant_read: "down", pickup: "warn", ir: "text", covered: "up" } as const satisfies Record<Tier, string>;

interface CountsProps {
  data: TeamsOverviewData;
  counts: readonly Count[];
  now: number;
  tz: string;
  /** What is set to run without you is shown under its teams. */
  open: boolean;
  onOpen: () => void;
}

/** Over all the teams: how much there is to do, most severe first, or that there is nothing. */
export function Counts({ data, counts, now, tz, open, onOpen }: CountsProps) {
  const { page } = useGrounds();
  const { width } = useWindowDimensions();
  const covers = counts.some((t) => t.tier === "covered");
  const strip = { minHeight: 50, flexDirection: "row", marginTop: 6, marginBottom: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: page.line } as const;
  const door = { accessibilityRole: "button", accessibilityState: { expanded: open }, accessibilityHint: open ? "Hides those moves" : "Shows those moves", onPress: onOpen } as const;
  const arrow = <Icon name={open ? "chevron.up" : "chevron.down"} size={10} color={page.ink2} />;

  if (counts.every((t) => t.tier === "covered")) {
    const aside = quietSay(data, now, tz);
    return (
      <Pressable accessible disabled={!covers} {...(covers ? door : null)} accessibilityLabel={["Nothing to do", aside].filter(Boolean).join(", ")} style={({ pressed }) => ({ ...strip, alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}>
        <T size={17} face="semi" lines={1} grows={1.15}>Nothing to do</T>
        <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 5 }}>
          <T size={13} ink="text2" lines={1} grows={1.15} style={{ flexShrink: 1 }}>{aside}</T>
          {covers ? arrow : null}
        </View>
      </Pressable>
    );
  }
  // Five of them have no room for a word beside the number, and on a small phone four don't
  const over = width / counts.length < 90;
  return (
    <View style={strip}>
      {counts.map(({ tier, n, label, sub }, i) => {
        const shows = tier === "covered";
        return (
          <Pressable
            key={tier}
            accessible
            disabled={!shows}
            {...(shows ? door : null)}
            accessibilityLabel={[`${n} ${label}`, sub].filter(Boolean).join(", ")}
            style={({ pressed }) => ({ flexGrow: 1, flexDirection: over ? "column" : "row", alignItems: "center", justifyContent: over ? "center" : "flex-start", gap: over ? 1 : 7, paddingLeft: over ? 4 : i ? 11 : 14, paddingRight: 4, paddingVertical: over ? 6 : 0, borderLeftWidth: i ? 1 : 0, borderColor: page.line, opacity: pressed ? 0.6 : 1 })}
          >
            <T size={25} face="monoMed" ink={INK[tier]} lines={1} grows={1.1} style={{ letterSpacing: -1 }}>{n}</T>
            <View style={{ gap: 1, alignItems: over ? "center" : "flex-start" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <T size={12.5} face="semi" lines={1} grows={1.1}>{label}</T>
                {shows ? arrow : null}
              </View>
              {sub ? <T size={11} ink="text2" lines={1} grows={1.1}>{sub}</T> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
