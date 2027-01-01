import { useLocalSearchParams } from "expo-router";
import { SportProvider } from "@cv/core/desks/desk/useSport";
import { TeamPage } from "~/screens/scout/Team";

export default function Team() {
  const { team } = useLocalSearchParams<{ team: string }>();
  return <SportProvider sport="nba"><TeamPage team={(team ?? "").toUpperCase()} /></SportProvider>;
}
