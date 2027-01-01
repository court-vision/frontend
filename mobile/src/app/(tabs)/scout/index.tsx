import { useState } from "react";
import { useIsFocused } from "expo-router";
import { SportProvider } from "@cv/core/desks/desk/useSport";
import { ScoutScreen } from "~/screens/scout/Scout";

export default function Scout() {
  const seen = useIsFocused();
  // Every tab is there from the start: this one reads nothing before it is first opened
  const [opened, setOpened] = useState(seen);
  if (seen && !opened) setOpened(true);
  return opened ? <SportProvider sport="nba"><ScoutScreen /></SportProvider> : null;
}
