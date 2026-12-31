import { router, type Href } from "expo-router";
import { scoutPlayerHref } from "@cv/core/desks/desk/routes";

/** Opens a player in Scout. `asked` tells one touch from the next: the page may have moved on to somebody else since the last. */
export const openPlayer = (nbaId: number) => router.navigate(`${scoutPlayerHref(nbaId)}&asked=${Date.now()}` as Href);
