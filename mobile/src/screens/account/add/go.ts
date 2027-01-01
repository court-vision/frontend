import { router, type Href } from "expo-router";
import { ACCOUNT } from "@cv/core/desks/desk/routes";

const at = (page: string) => `${ACCOUNT.href}/${page}` as Href;

export const toAdd = () => router.push(at("add"), { withAnchor: true });
/** ESPN's own sign-in. `team`: the one whose sign-in ended. */
export const toEspn = (team?: number) => router.push(at(team == null ? "espn" : `espn?team=${team}`), { withAnchor: true });
export const toLeague = () => router.push(at("league"));
/** The teams on a connected account. Once somebody has signed in, they take the place of ESPN's page. */
export const toFound = (connectionId: number, instead = false) => router[instead ? "replace" : "push"](at(`found?connection=${connectionId}`));
/** Back to Account, whatever was opened over it. */
export const toAccount = () => router.dismissTo(ACCOUNT.href as Href);
