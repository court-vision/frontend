import { useState } from "react";
import { Pressable, View } from "react-native";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { periodRange, pts, signed } from "@cv/core/desks/week/format";
import { tonightOf } from "@cv/core/desks/week/say";
import { opens, weekOpp } from "@cv/core/lib/season-weeks";
import type { WeekGrid } from "@cv/core/types/week-desk";
import { setDemo } from "~/demo";
import { Chip, Icon, Label, Segments, T } from "~/ui/bits";
import { Choose } from "~/ui/choose";
import { Note } from "~/ui/page";
import { useTheme } from "~/ui/theme";
import type { WeekModel, Weeks } from "./model";

export type WeekView = "lineup" | "matchup" | "market";
const VIEWS = [["lineup", "Lineup"], ["matchup", "Matchup"], ["market", "Market"]] as const;

const toneOf = (n: number) => (Math.abs(n) < 0.05 ? "text3" : n > 0 ? "up" : "down");

/** Whose week it is and which, the score, and what of it to look at. It scrolls away with the page. */
export function Head({ model, grid, view, onView }: { model: WeekModel; grid: WeekGrid | null; view: WeekView; onView: (v: WeekView) => void }) {
  const [sheet, setSheet] = useState<"team" | "week" | null>(null);
  const { team, teams, weeks } = model;
  const source = model.desk.data?.desk.source ?? null;
  const { days } = source ?? { days: [] };
  const close = () => setSheet(null);
  const picked = weeks?.picked ? weeks.choices.find((w) => w.kind === weeks.picked!.kind && w.period === weeks.picked!.period) : null;
  const range = days.length ? periodRange(days[0].date, days[days.length - 1].date) : picked ? periodRange(picked.start, picked.end) : null;
  const period = picked?.period ?? source?.period;
  const opp = source?.opp.name || picked?.opp;
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14, gap: 14 }}>
      {model.demo ? <Note say="This is a sample team." door="Sign in" onPress={() => setDemo(false)} /> : null}
      <View style={{ gap: 3 }}>
        <Door on={weeks != null} label="Pick a week" onPress={() => { weeks?.want(); setSheet("week"); }}>
          <Label>{period != null ? `Week ${period}${range ? ` · ${range}` : ""}` : "This week"}</Label>
        </Door>
        <Door on={teams.length > 1} label="Pick a team" onPress={() => setSheet("team")}>
          <T size={27} face="display" lines={1} style={{ flexShrink: 1 }}>{team?.name ?? "Week"}</T>
        </Door>
        {opp ? <T size={14} ink="text2" lines={1}>vs {opp}</T> : null}
      </View>
      {grid ? <Score grid={grid} model={model} /> : null}
      <Segments value={view} onChange={onView} of={model.market ? VIEWS : VIEWS.slice(0, 2)} />
      <Choose title="Your teams" open={sheet === "team"} onClose={close} of={teams.map((t) => ({ key: t.id, title: t.name, say: t.tag }))} value={team?.id ?? null} onPick={model.selectTeam} />
      {weeks ? <WeekSheet weeks={weeks} open={sheet === "week"} onClose={close} /> : null}
    </View>
  );
}

/** A heading that opens a choice: one there is nothing to choose from is only a heading. */
function Door({ on, label, onPress, children }: { on: boolean; label: string; onPress: () => void; children: React.ReactNode }) {
  if (!on) return <View style={{ flexDirection: "row" }}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityHint={label} onPress={onPress} hitSlop={6} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}>
      {children}
      <Icon name="chevron.down" size={11} ink="text3" />
    </Pressable>
  );
}

function WeekSheet({ weeks, open, onClose }: { weeks: Weeks; open: boolean; onClose: () => void }) {
  const { choices, picked } = weeks;
  return (
    <Choose
      title="Weeks"
      open={open}
      onClose={onClose}
      of={choices.map((w) => ({
        key: w.period,
        title: `Week ${w.period} · ${periodRange(w.start, w.end)}`,
        say: [w.kind === "current" && "This week", w.playoffs && "Playoffs", weekOpp(w), w.partial].filter(Boolean).join(" · "),
        aside: w.result ? <Chip tone={w.result.kind === "win" ? "up" : w.result.kind === "loss" ? "down" : "text3"}>{`${w.result.letter} ${w.result.score}`}</Chip> : null,
        shut: !opens(w),
      }))}
      value={picked?.period ?? choices.find((w) => w.kind === "current")?.period ?? null}
      onPick={(period) => {
        const kind = choices.find((w) => w.period === period)?.kind;
        weeks.pick(kind && kind !== "current" ? { period, kind } : null);
      }}
      foot={weeks.reading || weeks.error ? <T size={13} ink="text3" style={{ padding: 20 }}>{weeks.error ?? "Reading the other weeks…"}</T> : null}
    />
  );
}

/** Where the week stands and where it is headed; a finished one's final, a later one's projection. */
function Score({ grid, model }: { grid: WeekGrid; model: WeekModel }) {
  const { c } = useTheme();
  const { words } = useSport();
  const gameTime = useGameTime();
  const kind = model.weeks?.picked?.kind ?? null;
  const final = kind === "past" ? (model.weeks?.choices.find((w) => w.kind === "past" && w.period === model.weeks?.picked?.period)?.result ?? null) : null;
  const tonight = tonightOf(grid, model.desk.data?.desk.source.todayIndex ?? null);
  if (final) {
    return (
      <View accessible style={{ gap: 3 }}>
        <Label>Final</Label>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <T size={22} face="mono">{final.score}</T>
          <Chip tone={final.kind === "win" ? "up" : final.kind === "loss" ? "down" : "text3"}>{final.kind === "win" ? "Won" : final.kind === "loss" ? "Lost" : "Tied"}</Chip>
        </View>
      </View>
    );
  }
  const sides = kind === "past" ? ([["Final", grid.now]] as const) : kind === "ahead" ? ([["Projected", grid.projected]] as const) : ([["Now", grid.now], ["Projected", grid.projected]] as const);
  return (
    <View style={{ gap: 9 }}>
      <View style={{ flexDirection: "row", gap: 18 }}>
        {sides.map(([word, s]) => (
          <View key={word} accessible accessibilityLabel={`${word}: ${pts(s.you)} to ${pts(s.opp)}`} style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Label>{word}</Label>
              <Chip tone={toneOf(s.you - s.opp)}>{signed(s.you - s.opp)}</Chip>
            </View>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 7 }}>
              <T size={22} face="mono">{pts(s.you)}</T>
              <T size={13} face="mono" ink="text3">{pts(s.opp)}</T>
            </View>
          </View>
        ))}
      </View>
      {kind == null ? (
        <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {tonight.live ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.live }} /> : null}
          <T size={13} ink="text2">
            {[
              tonight.live && `${tonight.live} live`,
              tonight.toTip && `${tonight.toTip} ${words.toStart}${tonight.nextTip ? `, next ${gameTime(tonight.nextTip, tonight.date)}` : ""}`,
            ]
              .filter(Boolean)
              .join(" · ") || `No games left ${words.during}`}
          </T>
        </View>
      ) : null}
    </View>
  );
}
