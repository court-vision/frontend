import { useState } from "react";
import { useIsFocused } from "expo-router";
import { useDemo } from "~/demo";
import { WeekScreen } from "~/screens/week/Week";
import { useLiveWeek, useSampleWeek } from "~/screens/week/model";

export default function Week() {
  const seen = useIsFocused();
  const demo = useDemo((s) => s.on);
  // Every tab is there from the start: this one reads nothing before it is first opened
  const [opened, setOpened] = useState(seen);
  if (seen && !opened) setOpened(true);
  if (!opened) return null;
  return demo ? <Sample seen={seen} /> : <Mine seen={seen} />;
}

const Mine = ({ seen }: { seen: boolean }) => <WeekScreen model={useLiveWeek(seen)} />;
const Sample = ({ seen }: { seen: boolean }) => <WeekScreen model={useSampleWeek(seen)} />;
