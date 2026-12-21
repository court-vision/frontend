"use client";

/*
 * The terminal's commands. Where you are (cd, ls, pwd) moves only the prompt, and `nav` moves the
 * page (James, 2026-12-21); players (stats, view, open); the writes (terminal-writes.tsx); `dime`
 * (terminal-dime.tsx); and the shell's own (help, history, clear). Each returns what it prints, or
 * null.
 */

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { playerStatsQuery } from "@/hooks/usePlayer";
import { playerSearchQuery } from "@/hooks/useScout";
import { overviewKeys } from "@/hooks/useTeamsOverview";
import { apiClient } from "@/lib/api";
import { useDeskAuth } from "@/lib/demo-auth";
import {
  DESK_DIRS,
  WEEK_DIR,
  fold,
  matchPlayers,
  pathText,
  placeOf,
  placePath,
  placeTeam,
  resolvePath,
  type ArgKind,
  type Place,
  type ShellPlayer,
  type ShellTeam,
  type ShellWorld,
} from "@/lib/terminal";
import type { GameLog, PlayerStats } from "@/types/player";
import type { TeamsOverviewData } from "@/types/team-overview";
import { HomeList } from "@/components/home/terminal-list";
import { Acc, B, D, Err, L, Mid, Tbl, V, num } from "./terminal-pieces";
import { PlayerName } from "./terminal-name";
import { MacroList, WRITE_COMMANDS, macroAt, macroDay, macroPlayer, nextListId } from "./terminal-writes";
import { dime, type DimeAuth } from "./terminal-dime";
import { currentContext, useTerminal, type PageContext, type TerminalContext } from "./useTerminal";

export { PlayerName };

/** What a command can reach: the world of paths, where you are, the team read there, the page, and the moves out. */
export interface Shell {
  world: ShellWorld;
  cwd: string[];
  /** The team the cwd is in, as the terminal has read it; null outside a team and while it reads. */
  ctx: TerminalContext | null;
  /** The page on screen, if it told the terminal where it is. */
  page: PageContext | null;
  /** Sample data: the demo's team, and nothing is sent anywhere. */
  demo: boolean;
  players: ShellPlayer[];
  history: string[];
  /** Moves the prompt (`cd`). */
  cd: (path: string[]) => void;
  /** Moves the page to a place (`nav`); why it can't, or null. */
  nav: (place: Place) => string | null;
  /** The path before the last `cd`, for `cd -`. */
  prev: string[] | null;
  /** Opens a page (a player's Scout sheet). */
  navigate: (href: string) => void;
  clear: () => void;
  /** The account `dime` asks as; absent where nobody can be asked for (a test's shell). */
  ai?: DimeAuth;
}

export interface Command {
  name: string;
  /** What Tab completes after it. */
  arg: ArgKind;
  usage: string;
  note: string;
  /** `rest`: the line after the command's name, as typed. */
  run: (args: string[], sh: Shell, rest: string) => React.ReactNode | null;
}

// ---------------------------------------------------------------------------
// The commands
// ---------------------------------------------------------------------------

const cd: Command = {
  name: "cd",
  arg: "path",
  usage: "cd [place | .. | - | ~]",
  note: "move the prompt (the page stays: nav moves it)",
  run: (args, sh) => {
    const arg = args[0] ?? "";
    const segs = arg === "-" ? sh.prev : resolvePath(sh.cwd, arg);
    if (!segs) return <Err cmd="cd">no place before this one</Err>;
    const place = placeOf(sh.world, segs);
    if ("error" in place) return <Err cmd="cd">{place.error}</Err>;
    sh.cd(placePath(place));
    return null;
  },
};

const nav: Command = {
  name: "nav",
  arg: "path",
  usage: "nav [place]",
  note: "open a place on the page: bare nav opens where the prompt is",
  run: (args, sh) => {
    const segs = args.length ? resolvePath(sh.cwd, args[0]) : sh.cwd;
    const place = placeOf(sh.world, segs);
    if ("error" in place) return <Err cmd="nav">{place.error}</Err>;
    const refused = sh.nav(place);
    return refused ? <Err cmd="nav">{refused}</Err> : null;
  },
};

const ls: Command = {
  name: "ls",
  arg: "path",
  usage: "ls [place | @macro]",
  note: "what is here: your teams, a week, a day",
  run: (args, sh) => {
    if (args[0]?.startsWith("@")) return <MacroList word={args[0]} at={macroAt(sh)} id={nextListId()} />;
    const segs = args.length ? resolvePath(sh.cwd, args[0]) : sh.cwd;
    const place = placeOf(sh.world, segs);
    if ("error" in place) return <Err cmd="ls">{place.error}</Err>;
    switch (place.kind) {
      case "root":
        return <RootList />;
      case "teams":
        return <TeamsList id={nextListId()} teams={sh.world.teams} demo={sh.demo} />;
      case "desk":
        return (
          <L>
            <D>
              /{place.name} is a desk, {DESK_DIRS.find((d) => d.name === place.name)?.note}: <V>nav</V> /{place.name} opens it
            </D>
          </L>
        );
      default: {
        // The terminal reads the team its cwd is in: another team's week waits for a cd there.
        const here = placeTeam(placeOf(sh.world, sh.cwd));
        if (here?.id !== place.team.id) {
          return (
            <Err cmd="ls">
              the terminal reads the team you&apos;re in: <V>cd</V> {pathText(placePath(place))} first
            </Err>
          );
        }
        // Read again with the team's days in: a weekday taken on trust becomes that day of its week.
        const read = (ctx: TerminalContext) => ({ teams: sh.world.teams, daysOf: (id: number) => (id === ctx.teamId ? ctx.days ?? null : null) });
        return (
          <TeamOut
            id={nextListId()}
            team={place.team}
            cmd="ls"
            render={(ctx) => {
              const there = placeOf(read(ctx), segs);
              if ("error" in there) return <Err cmd="ls">{there.error}</Err>;
              return ctx.list?.(there, macroDay({ world: read(ctx), cwd: sh.cwd })) ?? null;
            }}
          />
        );
      }
    }
  },
};

const pwd: Command = {
  name: "pwd",
  arg: "none",
  usage: "pwd",
  note: "where the prompt is",
  run: (_args, sh) => <L>{pathText(sh.cwd)}</L>,
};

const stats: Command = {
  name: "stats",
  arg: "player",
  usage: "stats <player>",
  note: "a player's season and last five games",
  run: (_args, sh, rest) => {
    const q = unquote(rest);
    if (!q) return <Err cmd="stats">name a player: stats wemby</Err>;
    if (q.startsWith("@")) {
      const one = macroPlayer(sh.ctx, q, macroDay(sh));
      const render = (p: ShellPlayer) => <StatsOut player={p} ctx={sh.ctx} />;
      return one ? render(one) : <MacroList word={q} at={macroAt(sh)} id={nextListId()} cmd="stats" one={render} />;
    }
    const picked = pickPlayer(sh, q);
    if (picked === "many") return <Many cmd="stats" q={q} players={matchPlayers(sh.players, q)} />;
    if (picked) return <StatsOut player={picked} ctx={sh.ctx} />;
    return <SearchThen q={q} cmd="stats" render={(p) => <StatsOut player={p} ctx={sh.ctx} />} />;
  },
};

/**
 * A player's season as a full-pane view: a program in Rust (ratatui, compiled to Wasm) drawing into
 * a terminal emulator in the pane, like a TUI in a real terminal (terminal-view.tsx). The same
 * view built natively is the `cv` command line (features/terminal).
 */
const view: Command = {
  name: "view",
  arg: "player",
  usage: "view <player>",
  note: "a player's season drawn full-pane by Rust (Wasm): chart, sparklines, games · q closes",
  run: (_args, sh, rest) => {
    const q = unquote(rest);
    if (!q) return <Err cmd="view">name a player: view wemby</Err>;
    const token = ++viewToken;
    useTerminal.getState().setViewWant(token);
    const render = (p: ShellPlayer) => <ViewOpen player={p} token={token} />;
    if (q.startsWith("@")) {
      const one = macroPlayer(sh.ctx, q, macroDay(sh));
      return one ? render(one) : <MacroList word={q} at={macroAt(sh)} id={nextListId()} cmd="view" one={render} />;
    }
    const picked = pickPlayer(sh, q);
    if (picked === "many") return <Many cmd="view" q={q} players={matchPlayers(sh.players, q)} />;
    if (picked) return render(picked);
    return <SearchThen q={q} cmd="view" render={render} />;
  },
};

const open: Command = {
  name: "open",
  arg: "player",
  usage: "open <player>",
  note: "open a player on the page: the Week desk's stats pane, else Scout",
  run: (_args, sh, rest) => {
    const q = unquote(rest);
    if (!q) return <Err cmd="open">name a player: open wemby</Err>;
    if (q.startsWith("@")) {
      const one = macroPlayer(sh.ctx, q, macroDay(sh));
      if (one) return openPlayer(sh, one);
      const token = ++openToken;
      return <MacroList word={q} at={macroAt(sh)} id={nextListId()} cmd="open" one={(p) => <OpenOnce token={token} run={() => openPlayer(sh, p)} />} />;
    }
    const picked = pickPlayer(sh, q);
    if (picked === "many") return <Many cmd="open" q={q} players={matchPlayers(sh.players, q)} />;
    if (picked) return openPlayer(sh, picked);
    const token = ++openToken;
    return <SearchThen q={q} cmd="open" render={(p) => <OpenOnce token={token} run={() => openPlayer(sh, p)} />} />;
  },
};

const help: Command = {
  name: "help",
  arg: "command",
  usage: "help [command]",
  note: "the commands, or one of them",
  run: (args) => {
    const one = args[0] ? COMMANDS.find((c) => c.name === fold(args[0])) : null;
    if (args[0] && !one) return <Err cmd="help">no command {args[0]}</Err>;
    const list = one ? [one] : COMMANDS;
    return (
      <>
        <Tbl
          cols="max-content max-content"
          rows={list.map((c) => [
            <span key="u">
              <V>{c.name}</V>
              {c.usage.slice(c.name.length)}
            </span>,
            <D key="n">{c.note}</D>,
          ])}
        />
        {one ? null : (
          <>
            <L>
              <D>  ⇥ completes commands, places and names · ↑↓ history · ⌃L clears · esc gives the desk its keys · ` closes</D>
            </L>
            <L>
              <D>  places: /week is your teams (~ for short), /week/team its week, /week/team/tue one day; {DESK_DIRS.map((d) => `/${d.name}`).join(" ")} are desks</D>
            </L>
            <L>
              <D>  cd moves the prompt and the page stays; nav opens a place on the page, bare nav where the prompt is</D>
            </L>
            <L>
              <D>  writes print what they do, then Send to ESPN? [y/N]: y sends · -y sends without asking · --dry sends nothing · in a day&apos;s folder they act on that day</D>
            </L>
          </>
        )}
      </>
    );
  },
};

const history: Command = {
  name: "history",
  arg: "none",
  usage: "history",
  note: "the lines you ran",
  run: (_args, sh) => {
    const last = sh.history.slice(-20);
    if (!last.length) return <L><D>nothing yet</D></L>;
    const first = sh.history.length - last.length + 1;
    return <Tbl cols="max-content max-content" rows={last.map((line, i) => [<D key="n">{first + i}</D>, line])} />;
  },
};

const clear: Command = {
  name: "clear",
  arg: "none",
  usage: "clear",
  note: "empty the pane (⌃L)",
  run: (_args, sh) => {
    sh.clear();
    return null;
  },
};

export const COMMANDS: Command[] = [cd, ls, pwd, nav, stats, view, open, ...WRITE_COMMANDS, dime, help, history, clear];

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------

/** The one player a name names on the desk, "many" when it names several, null when none. */
function pickPlayer(sh: Shell, q: string): ShellPlayer | "many" | null {
  const hits = matchPlayers(sh.players, q);
  if (!hits.length) return null;
  if (hits.length === 1 || fold(hits[0].name) === fold(q)) return hits[0];
  return "many";
}

/** The argument without the shell's quotes around it: `stats "Nikola Jokić"`; an apostrophe inside stays. */
export function unquote(rest: string): string {
  const q = rest.trim();
  return q.length >= 2 && (q[0] === '"' || q[0] === "'") && q[q.length - 1] === q[0] ? q.slice(1, -1).trim() : q;
}

function openPlayer(sh: Shell, p: ShellPlayer): React.ReactNode {
  const door = p.espnId != null ? sh.page?.door?.(p.espnId) : null;
  if (door) {
    door();
    return <L><D>opened {p.name} in the stats pane</D></L>;
  }
  if (p.nbaId == null) return <Err cmd="open">{p.name} has no sheet to open</Err>;
  sh.navigate(`/scout?p=${p.nbaId}`);
  return <L><D>opened {p.name} on the Scout desk</D></L>;
}

let viewToken = 0;
/** Views that found a write waiting at its y/N: an entry drawn again says so again. */
const VIEW_HELD = new Set<number>();

/**
 * Reads the player's season, then opens it as a full-pane view: only while it is still the pane's
 * latest line (the store's `viewWant`), once, and never over a write waiting for its y/N.
 */
function ViewOpen({ player, token }: { player: ShellPlayer; token: number }) {
  const byNba = player.nbaId != null;
  const q = useQuery({ ...playerStatsQuery((byNba ? player.nbaId : player.espnId) ?? 0, byNba ? "nba" : "espn"), enabled: byNba || player.espnId != null });
  const stats = q.data;
  const [held, setHeld] = useState(() => VIEW_HELD.has(token));
  useEffect(() => {
    const s = useTerminal.getState();
    if (!stats || s.viewWant !== token) return;
    s.setViewWant(null);
    if (s.ask != null) {
      VIEW_HELD.add(token);
      setHeld(true);
      return;
    }
    s.setView({ id: token, title: player.name, input: JSON.stringify({ stats, pos: player.pos ?? null }) });
  }, [stats, token, player.name, player.pos]);
  if (q.isLoading) return <L><D>  reading {player.name}…</D></L>;
  if (!stats) return <L>  {player.name} <D>· no stats stored</D></L>;
  if (held) return <Err cmd="view">a write is waiting for its y/N: answer it, then run this again</Err>;
  return (
    <L>
      {"  "}
      <PlayerName name={player.name} nbaId={player.nbaId} espnId={player.espnId} />
      <D> · his season, drawn by Rust in Wasm (ratatui)</D>
    </L>
  );
}

/** Searches that opened their player already: an entry drawn again (the pane reopened) opens nothing. */
const OPENED = new Set<number>();
let openToken = 0;

/** Opens a player found by search, once, when the search answers. */
function OpenOnce({ token, run }: { token: number; run: () => React.ReactNode }) {
  const [out] = useState<React.ReactNode>(() => {
    if (OPENED.has(token)) return null;
    OPENED.add(token);
    return run();
  });
  return <>{out ?? <L><D>opened</D></L>}</>;
}

function Many({ cmd, q, players }: { cmd: string; q: string; players: ShellPlayer[] }) {
  return (
    <>
      <Err cmd={cmd}>
        &quot;{q}&quot; could be {players.length} players: ⇥ picks one
      </Err>
      <Tbl
        cols="max-content max-content"
        rows={players.slice(0, 8).map((p, i) => [p.name, <D key={i}>{[p.pos, p.team, p.where === "roster" ? "yours" : p.where === "opp" ? "theirs" : "free agent"].filter(Boolean).join(" · ")}</D>])}
      />
    </>
  );
}

/** A name the desk doesn't show: the player directory finds him, then `render` prints. */
function SearchThen({ q, cmd, render }: { q: string; cmd: string; render: (p: ShellPlayer) => React.ReactNode }) {
  const search = useQuery(playerSearchQuery(q));
  if (q.trim().length < 2) return <Err cmd={cmd}>a name needs two letters</Err>;
  if (search.isLoading || search.isPlaceholderData) return <L><D>looking for {q}…</D></L>;
  if (search.isError) return <Err cmd={cmd}>the player directory didn&apos;t answer</Err>;
  const hits = search.data?.players ?? [];
  if (!hits.length) return <Err cmd={cmd}>no player named {q}</Err>;
  const exact = hits.find((h) => fold(h.name) === fold(q));
  const one = exact ?? (hits.length === 1 ? hits[0] : null);
  if (!one) {
    return (
      <Many
        cmd={cmd}
        q={q}
        players={hits.map((h) => ({ name: h.name, team: h.team, pos: h.position, nbaId: h.id, espnId: h.espn_id, where: "fa" as const }))}
      />
    );
  }
  return <>{render({ name: one.name, team: one.team, pos: one.position, nbaId: one.id, espnId: one.espn_id, where: "fa" })}</>;
}

/** A player's season and his last five games, with today's game first where the desk has it. */
function StatsOut({ player, ctx }: { player: ShellPlayer; ctx: TerminalContext | null }) {
  const byNba = player.nbaId != null;
  const q = useQuery({ ...playerStatsQuery((byNba ? player.nbaId : player.espnId) ?? 0, byNba ? "nba" : "espn"), enabled: byNba || player.espnId != null });
  const name = <PlayerName name={player.name} nbaId={player.nbaId} espnId={player.espnId} />;
  const tonight = ctx?.tonight?.(player) ?? null;
  const tl = tonight?.line ?? null;
  if (q.isLoading) return <L><D>  reading {player.name}…</D></L>;
  const s: PlayerStats | null | undefined = q.data;
  if (!s) return <L>  {name} <D>· no stats stored</D></L>;
  const a = s.avg_stats;
  const logs = [...s.game_logs].sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 5);
  return (
    <>
      <L>
        {"  "}
        <B>{name}</B>
        <D>
          {"  "}
          {[s.team || player.team, player.pos, `${s.games_played} games`].filter(Boolean).join(" · ")}
        </D>
        {tonight ? <D> · tonight </D> : null}
        {tonight?.label}
      </L>
      <Tbl
        cols="11ch 4ch 5ch 5ch 4ch 4ch 4ch 4ch 10ch 8ch 4ch 6ch"
        head={["", ">MIN", ">PTS", ">REB", ">AST", ">STL", ">BLK", ">TO", ">FG", ">FT", ">3PM", ">FPTS"]}
        rows={[
          ...(tonight && tl
            ? [
                [
                  <Mid key="r">tonight</Mid>,
                  num(tl.min, 0),
                  String(tl.pts),
                  String(tl.reb),
                  String(tl.ast),
                  String(tl.stl),
                  String(tl.blk),
                  String(tl.tov),
                  `${tl.fgm}/${tl.fga}`,
                  `${tl.ftm}/${tl.fta}`,
                  String(tl.fg3m),
                  <B key="f">{num(tonight.fpts)}</B>,
                ],
              ]
            : []),
          [
            <Mid key="r">season</Mid>,
            num(a.avg_minutes, 0),
            num(a.avg_points),
            num(a.avg_rebounds),
            num(a.avg_assists),
            num(a.avg_steals),
            num(a.avg_blocks),
            num(a.avg_turnovers),
            `${num(a.avg_fgm)}/${num(a.avg_fga)}`,
            `${num(a.avg_ftm)}/${num(a.avg_fta)}`,
            num(a.avg_fg3m),
            <B key="f">{num(a.avg_fpts)}</B>,
          ],
          ...logs.map((g) => logRow(g)),
        ]}
      />
    </>
  );
}

function logRow(g: GameLog): React.ReactNode[] {
  const [, m, d] = g.date.split("-").map(Number);
  const where = g.opponent ? `${g.home === false ? "@" : g.home ? "v " : ""}${g.opponent}` : "";
  return [
    <D key="r">{`${m}/${d} ${where}`.trim()}</D>,
    String(Math.round(g.min)),
    String(g.pts),
    String(g.reb),
    String(g.ast),
    String(g.stl),
    String(g.blk),
    String(g.tov),
    `${g.fgm}/${g.fga}`,
    `${g.ftm}/${g.fta}`,
    String(g.fg3m),
    num(g.fpts),
  ];
}

// ---------------------------------------------------------------------------
// ls: the top, your teams, and a team the terminal has read
// ---------------------------------------------------------------------------

function RootList() {
  return (
    <>
      <L>
        {"  "}
        <Acc>{WEEK_DIR}/</Acc>
        <D>  your teams</D>
      </L>
      <Tbl cols="max-content max-content" rows={DESK_DIRS.map((d) => [<Acc key="d">{d.name}/</Acc>, <D key="n">{d.note}</D>])} />
    </>
  );
}

/** Lists drawn once, kept as first drawn (the pane reopened, a poll since): an `ls` is a snapshot. */
const KEPT = new Map<number, React.ReactNode>();

/**
 * `ls /week`: each team as a folder, with where it stands (the Home desk's state word, this week's
 * score, the chance to win it) once the overview is read. Read once, not polled: the line is a
 * snapshot.
 */
function TeamsList({ id, teams, demo }: { id: number; teams: readonly ShellTeam[]; demo: boolean }) {
  const { getToken, userId } = useDeskAuth();
  const kept = KEPT.get(id);
  const overview = useQuery<TeamsOverviewData>({
    queryKey: overviewKeys.mine(userId),
    queryFn: ({ signal }) => apiClient.getTeamsOverview(getToken, { signal }),
    enabled: !kept && !demo && teams.length > 0,
    staleTime: 20_000,
    refetchOnWindowFocus: false,
    meta: { toast: false },
  });
  const settled = demo || !teams.length || overview.isSuccess || overview.isError;
  const plain = (
    <Tbl cols="max-content max-content max-content" head={["TEAM", "NAME", ""]} rows={teams.map((tm) => [<Acc key="s">{tm.slug}/</Acc>, tm.name, <D key="n">{tm.note ?? ""}</D>])} />
  );
  // The demo's team has no overview (and one that couldn't be read leaves the plain list)
  const node = kept ?? (!settled ? null : teams.length && overview.data ? <HomeList teams={teams} overview={overview.data.teams} /> : teams.length ? plain : <HomeList teams={teams} overview={[]} />);
  useEffect(() => {
    if (!kept && node) KEPT.set(id, node);
  });
  return node ? <>{node}</> : <L><D>  reading your teams…</D></L>;
}

/**
 * What a command prints from a team's week once the terminal has read it (it may still be reading
 * when the line runs), kept as first drawn.
 */
export function TeamOut({ id, team, cmd, render }: { id: number; team: ShellTeam; cmd: string; render: (ctx: TerminalContext) => React.ReactNode }) {
  const ctx = useTerminal((s) => currentContext(s.contexts));
  const kept = KEPT.get(id);
  const ready = ctx && ctx.teamId === team.id && !ctx.failed ? ctx : null;
  const node = kept ?? (ready ? render(ready) ?? null : null);
  useEffect(() => {
    if (!kept && node) KEPT.set(id, node);
  });
  if (node) return <>{node}</>;
  if (ctx?.teamId === team.id && ctx.failed) return <Err cmd={cmd}>{ctx.failed}</Err>;
  if (ctx && ctx.teamId !== team.id) return <Err cmd={cmd}>the terminal left {team.slug} before its week was read</Err>;
  return <L><D>  reading {team.name}&apos;s week…</D></L>;
}
