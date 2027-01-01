import { router, type Href } from "expo-router";
import { SCOUT_DESK } from "@cv/core/desks/desk/routes";

/** Opens a player in Scout, from any tab: Back goes to Scout's own first page. */
export const openPlayer = (nbaId: number) => router.navigate(`${SCOUT_DESK}/player/${nbaId}` as Href, { withAnchor: true });
