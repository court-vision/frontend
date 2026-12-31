import { useMemo } from "react";
import { View } from "react-native";
import { useSport } from "@cv/core/desks/desk/useSport";
import { daySide } from "@cv/core/desks/week/say";
import { sideSpots } from "@cv/core/desks/week/spots";
import type { DuelDay } from "@cv/core/types/week-desk";
import { openPlayer } from "~/player";
import { useGrounds } from "~/ui/theme";
import { Heads, Row, Total, starters } from "./Table";

/** Your opponent's lineup of a day, to look at: a press on one of them opens Scout. */
export function Theirs({ day, date, width, word, left }: { day: DuelDay; date: string | null; width: number; word: string; left: number }) {
  const { theirs, them, you } = useGrounds();
  const { does } = useSport();
  const spots = useMemo(() => sideSpots(day, "opp", date).filter((s) => s.player || s.group === "active"), [day, date]);
  const active = starters(spots);
  const row = (s: (typeof spots)[number]) => {
    const id = s.player?.nbaId;
    return <Row key={s.key} spot={s} width={width} ground={theirs} left={left} onPress={id != null && does.scout ? () => openPlayer(id) : undefined} />;
  };
  return (
    <View style={{ width, backgroundColor: theirs.bg }}>
      <Heads width={width} word={word} ground={theirs} left={left} />
      {spots.slice(0, active).map(row)}
      <Total day={day} side={day.opp} points={daySide(day.opp, day.kind).points} width={width} ground={them} left={left} />
      {spots.slice(active).map(row)}
      {/* The edge of your own sheet, as theirs shows beside yours */}
      <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: left, backgroundColor: you.bg }} />
    </View>
  );
}
