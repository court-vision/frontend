import { useMemo } from "react";
import { router, type Href } from "expo-router";
import type { SymbolViewProps } from "expo-symbols";
import { useQueryClient } from "@tanstack/react-query";
import { ACCOUNT, DESKS, HOME_DESK, SCOUT_DESK } from "@cv/core/desks/desk/routes";
import type { HomeModel } from "@cv/core/desks/home/model";
import type { PaletteEntry } from "@cv/core/lib/palette";
import { focusToSearch, lensInfo, type Lens } from "@cv/core/lib/scout";
import { setDemo } from "~/demo";
import { useLook } from "~/look";
import { PAIRS } from "~/screens/account/Appearance";
import { toAdd } from "~/screens/account/add/go";
import { askToSignOut } from "~/sign-out";
import { toWeek } from "~/to-week";
import { TABS } from "~/ui/tabs";
import { useTheme } from "~/ui/theme";

/** Something the search opens or does besides players and NBA teams. */
export interface Command extends PaletteEntry {
  key: string;
  icon: SymbolViewProps["name"];
  /** So already: the team that is picked, the colors that are on. */
  on?: boolean;
  /** Where it stands before anything is typed. Without it, only its name finds it: the tabs are right there. */
  under?: "teams" | "more";
  /** The search stays open after it. */
  stays?: boolean;
  run: () => void;
}

const go = (href: string) => () => router.navigate(href as Href, { withAnchor: true });
/** One of Scout's lists. Whatever was open over it closes. */
const list = (lens: Lens) => () => router.dismissTo(`${SCOUT_DESK}${focusToSearch({ kind: "overview", lens })}` as Href);
const desk = (id: (typeof DESKS)[number]["id"]) => DESKS.find((d) => d.id === id)!;

/** What the website's ⌘K has, as far as the app has it: your teams, its pages, its look and the account. */
export function useCommands(model: HomeModel): Command[] {
  const client = useQueryClient();
  const { dark } = useTheme();
  const light = useLook((s) => s.light);
  const { data, picked, pick, demo } = model;
  return useMemo(() => {
    const [standings, draft, team] = [lensInfo("teams"), desk("draft"), desk("team")];
    const account = `${ACCOUNT.href}`;
    return [
      ...TABS.map((t): Command => {
        const d = DESKS.find((x) => x.href === t.href)!;
        return { key: t.name, label: t.label, note: d.note, icon: t.sf, group: "Pages", keywords: d.keywords, run: () => router.dismissTo(t.href as Href) };
      }),
      ...(data?.teams ?? []).map((team): Command => ({
        key: `team-${team.team_id}`,
        label: team.team_name,
        note: team.league_name ?? undefined,
        icon: "person.2",
        group: "Your teams",
        keywords: ["team", "switch"],
        on: team.team_id === picked,
        under: "teams",
        run: () => toWeek({ demo, pick }, team),
      })),
      { key: "team", label: team.label, note: "The rest of its season, the standings and trades", icon: "person", group: "Pages", keywords: [...team.keywords, "season", "trade"], under: "more", run: go(team.href) },
      { key: "players", label: "Players", note: "Tonight, the season, and who is being added", icon: "list.number", group: "Scout", keywords: ["scout", "rankings", "market", "adds", "drops", "free agents", "leaders"], under: "more", run: list("pool") },
      { key: "standings", label: standings.overview, note: "Every NBA team, its record and ratings", icon: "trophy", group: "Scout", keywords: ["scout", "nba", "teams", "ratings"], under: "more", run: list("teams") },
      { key: "slate", label: "Slate", note: "The week's games, as they run", icon: "sportscourt", group: "Scout", keywords: ["scout", "games", "scores", "tonight", "live", "tracker", "schedule"], run: list("slate") },
      { key: "draft", label: draft.label, note: draft.note, icon: "list.clipboard", group: "Pages", keywords: draft.keywords, under: "more", run: go(`${HOME_DESK}/draft`) },
      { key: "account", label: ACCOUNT.label, note: "What runs by itself, and your alerts", icon: "person.crop.circle", group: "Account", keywords: ACCOUNT.keywords, under: "more", run: go(account) },
      { key: "add", label: "Add a team", note: "From ESPN", icon: "plus", group: "Account", keywords: ["connect", "espn", "league", "new"], under: "more", run: toAdd },
      { key: "devices", label: "Signed-in devices", icon: "iphone", group: "Account", keywords: ["phones", "terminals", "sign out"], run: go(`${account}/devices`) },
      { key: "side", label: dark ? "Light mode" : "Dark mode", icon: dark ? "sun.max" : "moon", group: "Appearance", keywords: ["theme", "swap", "light", "dark"], under: "more", stays: true, run: () => useLook.setState({ mode: dark ? "light" : "dark" }) },
      { key: "appearance", label: "Appearance", note: "Light or dark, and the colors", icon: "paintpalette", group: "Appearance", keywords: ["theme", "colors", "automatic"], run: go(`${account}/appearance`) },
      ...PAIRS.map((p): Command => ({ key: `look-${p.id}`, label: p.title, icon: "paintpalette", group: "Appearance", keywords: ["theme", "colors"], on: p.id === light, stays: true, run: () => useLook.setState({ light: p.id }) })),
      demo
        ? { key: "sign-in", label: "Sign in", icon: "person.crop.circle.badge.checkmark", group: "Account", keywords: ["log in", "login"], run: () => setDemo(false) }
        : { key: "sign-out", label: "Sign out", icon: "rectangle.portrait.and.arrow.right", group: "Account", keywords: ["log out", "logout"], stays: true, run: () => askToSignOut(client) },
    ];
  }, [data?.teams, picked, pick, demo, dark, light, client]);
}
