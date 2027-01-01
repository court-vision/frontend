import { useEffect, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useToday } from "@cv/core/desks/scout/model";
import { focusFromSearch } from "@cv/core/lib/scout";
import { T } from "~/ui/bits";
import { useTheme } from "~/ui/theme";
import { Players } from "./Players";
import { Slate } from "./Slate";
import { Teams } from "./Teams";
import { toPlayer, toTeam } from "./go";

const PARTS = [
  { key: "slate", label: "Slate" },
  { key: "players", label: "Players" },
  { key: "teams", label: "Teams" },
] as const;
type Part = (typeof PARTS)[number]["key"];

/** Scout's first page: the night's games, every player, or the standings, a word each on top. */
export function ScoutScreen() {
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const today = useToday();
  const [part, setPart] = useState<Part>("slate");
  const [asked, setAsked] = useState<{ day: string; game: string | null; at: number } | null>(null);

  // An address of the website's opens the same thing here: a player, a team, a game, or one of its lists
  const params = useLocalSearchParams<Record<"p" | "t" | "g" | "m" | "o", string>>();
  const search = (["p", "t", "g", "m", "o"] as const).map((k) => (params[k] ? `${k}=${encodeURIComponent(params[k])}` : "")).filter(Boolean).join("&");
  useEffect(() => {
    if (!search) return;
    const to = focusFromSearch(new URLSearchParams(search));
    // Heard once: the same address can be asked for again
    router.setParams({ p: undefined, t: undefined, g: undefined, m: undefined, o: undefined });
    if (to?.kind === "player") toPlayer(to.id);
    else if (to?.kind === "team") toTeam(to.abbrev);
    else if (to?.kind === "game") {
      setPart("slate");
      setAsked({ day: to.date, game: to.gameId, at: Date.now() });
    } else if (to) setPart(to.kind === "market" || to.lens === "pool" || to.lens === "market" ? "players" : to.lens === "teams" ? "teams" : "slate");
  }, [search]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top }}>
      <View accessibilityRole="tablist" style={{ height: 44, flexDirection: "row", alignItems: "center", paddingLeft: 12 }}>
        <Image alt="" accessibilityElementsHidden source={require("../../../assets/mark.png")} style={{ width: 30, height: 30, marginRight: 4 }} />
        {PARTS.map((p) => (
          <Pressable
            key={p.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: p.key === part }}
            accessibilityLabel={p.label}
            onPress={() => {
              // On the slate already: back to today
              if (p.key === "slate" && part === "slate") setAsked({ day: today, game: null, at: Date.now() });
              setPart(p.key);
            }}
            style={{ height: 44, justifyContent: "center", paddingHorizontal: 10 }}
          >
            <T size={16} face={p.key === part ? "semi" : "medium"} ink={p.key === part ? "text" : "text3"} lines={1} grows={1.15}>{p.label}</T>
          </Pressable>
        ))}
      </View>
      {part === "slate" ? <Slate today={today} asked={asked} /> : part === "players" ? <Players today={today} /> : <Teams />}
    </View>
  );
}
