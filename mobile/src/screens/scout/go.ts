import { router, type Href } from "expo-router";
import { SCOUT_DESK } from "@cv/core/desks/desk/routes";
import type { GameRow } from "@cv/core/desks/scout/slate";

/** From one page of Scout to another: each goes over the last, and Back returns to it. */
export const toPlayer = (id: number) => router.push(`${SCOUT_DESK}/player/${id}` as Href);
export const toTeam = (team: string) => router.push(`${SCOUT_DESK}/team/${team}` as Href);
/** A game is a row of the slate: the pages over it close. */
export const toGame = (g: GameRow) => router.dismissTo(`${SCOUT_DESK}?g=${g.date}:${encodeURIComponent(g.key)}` as Href);
