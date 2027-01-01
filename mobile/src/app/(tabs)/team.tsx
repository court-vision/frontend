import { useState } from "react";
import { useIsFocused } from "expo-router";
import { useDemoTeam, useLiveTeam, type PartnerPickState } from "@cv/core/desks/team/model";
import { SPORTS } from "@cv/core/lib/sports";
import { DEFAULT_WINDOW } from "@cv/core/lib/team-desk";
import type { ValueWindowKey } from "@cv/core/types/team-desk";
import { useDemo } from "~/demo";
import { TeamScreen } from "~/screens/team/Team";

export default function Team() {
  const seen = useIsFocused();
  const demo = useDemo((s) => s.on);
  // Every tab is there from the start: this one reads nothing before it is first opened
  const [opened, setOpened] = useState(seen);
  if (seen && !opened) setOpened(true);
  if (!opened) return null;
  return demo ? <Sample /> : <Mine />;
}

function useLook() {
  const [window, onWindow] = useState<ValueWindowKey>(DEFAULT_WINDOW);
  const [pick, onPick] = useState<PartnerPickState | null>(null);
  return { window, onWindow, pick, onPick };
}

function Mine() {
  const { pick, ...look } = useLook();
  // The streaming line is the website's alone, and the slowest to work out
  return <TeamScreen model={useLiveTeam(look.window, pick, { line: false })} {...look} />;
}

function Sample() {
  const { pick, ...look } = useLook();
  return <TeamScreen model={useDemoTeam(SPORTS.nba.key, look.window, pick)} {...look} />;
}
