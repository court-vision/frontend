import { useLocalSearchParams } from "expo-router";
import { SportProvider } from "@cv/core/desks/desk/useSport";
import { PlayerPage } from "~/screens/scout/Player";

export default function Player() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SportProvider sport="nba"><PlayerPage key={id} id={Number(id)} /></SportProvider>;
}
