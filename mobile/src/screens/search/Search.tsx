import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ScrollView } from "react-native";
import { Stack, useIsFocused, useNavigation } from "expo-router";
import type { SearchBarCommands } from "react-native-screens";
import type { HomeModel } from "@cv/core/desks/home/model";
import { usePeople, useYours } from "@cv/core/desks/scout/model";
import { LEAST, find, type Found } from "@cv/core/desks/search/find";
import { useDebouncedValue } from "@cv/core/hooks/useDebouncedValue";
import { usePlayerSearchQuery } from "@cv/core/hooks/useScout";
import { directoryMatches } from "@cv/core/lib/scout";
import { remember, useRecent, type Opened } from "~/recent";
import { toPlayer, toTeam } from "~/screens/scout/go";
import { Bar, None } from "~/screens/scout/parts";
import { withHome } from "~/screens/with-home";
import { useCommands, type Command } from "./commands";
import { Recent } from "./Recent";
import { CommandLine, NbaTeamLine, PlayerLine } from "./rows";

/** How long typing rests before the server's list is asked, as on the website. */
const REST_MS = 150;

/** What the keyboard's own key does: opens the first of the list. */
type First = RefObject<(() => void) | null>;

/** The app's ⌘K, on the round button beside the tabs: iOS's own field, which comes up with the keyboard, and what it finds. */
export function SearchScreen() {
  const seen = useIsFocused();
  // Its list stands there from the start, drawn from what Home has read; the players are read once it is first opened
  const [opened, setOpened] = useState(seen);
  if (seen && !opened) setOpened(true);
  const [q, setQ] = useState("");
  const bar = useRef<SearchBarCommands>(null);
  const first: First = useRef(null);
  const navigation = useNavigation();
  // Left for another tab: the button opens an empty field again, whatever was open over the list
  useEffect(
    () =>
      navigation.getParent()?.addListener("blur" as never, () => {
        bar.current?.clearText();
        setQ("");
        const stack = navigation.getState();
        // By its own key: with nothing open here it would close what the button's own page lies under, such as Account
        if (stack && stack.routes.length > 1) navigation.dispatch({ type: "POP_TO_TOP", target: stack.key });
      }),
    [navigation],
  );
  return (
    <>
      <Stack.SearchBar
        ref={bar}
        placeholder="Players, teams, pages"
        autoCapitalize="none"
        obscureBackground={false}
        hideWhenScrolling={false}
        onChangeText={(e) => setQ(e.nativeEvent.text)}
        onSearchButtonPress={() => first.current?.()}
      />
      <Results q={q} first={first} opened={opened} onLeave={() => bar.current?.blur()} />
    </>
  );
}

interface ResultsProps {
  q: string;
  first: First;
  opened: boolean;
  /** Another page is about to open. */
  onLeave: () => void;
}

const Results = withHome<ResultsProps>(({ q, first, opened, onLeave, model }) => {
  const commands = useCommands(model);
  const season = usePeople(opened);
  const yours = useYours();
  const recent = useRecent((s) => s.of);
  const typed = q.trim();
  const wanted = typed.length >= LEAST ? typed : "";
  const asked = useDebouncedValue(wanted, REST_MS);
  const directory = usePlayerSearchQuery(asked);

  const found = useMemo(
    () => find(q, { commands, season: season.people?.byId.values() ?? [], listed: directoryMatches(directory.data, q) }),
    [q, commands, season.people, directory.data],
  );

  const open = (o: Opened) => {
    onLeave();
    remember(o);
    if (o.kind === "player") toPlayer(o.id);
    else toTeam(o.team);
  };
  const run = (c: Command) => {
    if (!c.stays) onLeave();
    c.run();
  };
  const press = (f: Found<Command>) => {
    if (f.kind === "command") run(f.command);
    else if (f.kind === "player") open({ kind: "player", id: f.player.id, name: f.player.name });
    else open({ kind: "team", team: f.team.abbrev });
  };
  useEffect(() => {
    first.current = found[0] ? () => press(found[0]!) : null;
  });

  const searching = wanted !== "" && (wanted !== asked || directory.isFetching || season.isPending);
  const failed = directory.isError && season.isError;
  const teams = commands.filter((c) => c.under === "teams");
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 24 }}>
      {typed ? (
        <>
          {found.map((f, i) => {
            const at = { first: i === 0, onPress: () => press(f) };
            if (f.kind === "player") return <PlayerLine key={`p${f.player.id}`} player={f.player} yours={yours.has(f.player.id)} {...at} />;
            if (f.kind === "team") return <NbaTeamLine key={f.team.abbrev} team={f.team} {...at} />;
            return <CommandLine key={f.command.key} command={f.command} {...at} />;
          })}
          {searching && !found.length ? <None>Searching…</None> : null}
          {!searching && failed ? <None>Players couldn’t be read. Check your connection and type again.</None> : null}
          {!searching && !failed && !found.length ? <None>{`Nothing for “${typed}”.`}</None> : null}
        </>
      ) : (
        <>
          {recent.length ? <Recent of={recent} onOpen={open} /> : null}
          {teams.length > 1 ? (
            <>
              <Bar title="Your teams" />
              {teams.map((c) => <CommandLine key={c.key} command={c} onPress={() => run(c)} />)}
            </>
          ) : null}
          <Bar title="Go to" />
          {commands.filter((c) => c.under === "more").map((c) => <CommandLine key={c.key} command={c} onPress={() => run(c)} />)}
        </>
      )}
    </ScrollView>
  );
});
