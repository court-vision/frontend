import { useLocalSearchParams } from "expo-router";
import { SCOUT_DESK, scoutPlayerHref } from "@cv/core/desks/desk/routes";
import { Site } from "~/screens/Site";

/** The website's Scout desk, on a player when a name in the app was touched. */
export default function Scout() {
  const { p } = useLocalSearchParams<{ p?: string }>();
  const id = Number(p);
  return <Site path={id > 0 ? scoutPlayerHref(id) : SCOUT_DESK} />;
}
