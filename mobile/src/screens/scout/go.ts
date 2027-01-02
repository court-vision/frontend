import { router, type Href } from "expo-router";
import { SCOUT_DESK } from "@cv/core/desks/desk/routes";
import type { GameRow } from "@cv/core/desks/scout/slate";
import { currentPath } from "@cv/core/platform/page.native";

/** The search has Scout's pages under its own address, so that Back from them is what was found. */
const root = () => (currentPath().startsWith("/search") ? "/search" : SCOUT_DESK);

/** From one page of Scout to another: each goes over the last, and Back returns to it. */
export const toPlayer = (id: number) => router.push(`${root()}/player/${id}` as Href);
export const toTeam = (team: string) => router.push(`${root()}/team/${team}` as Href);
/** A game is a row of the slate: the pages over it close. */
export const toGame = (g: GameRow) => router.dismissTo(`${SCOUT_DESK}?g=${g.date}:${encodeURIComponent(g.key)}` as Href);
