"use client";

/*
 * The terminal's commands. Step 1 reads only: where you are (cd, ls, pwd), players (stats, open),
 * and the shell's own (help, history, clear). Step 2 adds the writes (terminal-writes.tsx) and
 * `dime` (terminal-dime.tsx). Each returns what it prints, or null.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { playerStatsQuery } from "@/hooks/usePlayer";
import { playerSearchQuery } from "@/hooks/useScout";
import {
  DESK_DIRS,
  fold,
  matchPlayers,
  pathText,
  placeOf,
  resolvePath,
  type ArgKind,
  type Place,
  type ShellPlayer,
  type ShellWorld,
} from "@/lib/terminal";
import type { GameLog, PlayerStats } from "@/types/player";
import { Acc, B, D, Err, L, Mid, Tbl, V, num } from "./terminal-pieces";
import { PlayerName } from "./terminal-name";
import { MacroList, WRITE_COMMANDS, macroDay, macroPlayer, nextListId } from "./terminal-writes";
import { dime, type DimeAuth } from "./terminal-dime";
import type { TerminalContext } from "./useTerminal";

export { PlayerName };
import t from "./terminal.module.css";

/** What a command can reach: the world of paths, where you are, the desk's context, and the moves out. */
export interface Shell {
  world: ShellWorld;
  cwd: string[];
  ctx: TerminalContext | null;
  players: ShellPlayer[];
  history: string[];
  /** Moves the desks to a place (`cd`); `path` is the place's own path. */
  go: (place: Place, path: string[]) => void;
  /** Goes back to the place before the last `cd`. */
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

/** The path a place stands for, as the prompt writes it. */
export function placePath(place: Place): string[] {
  switch (place.kind) {
    case "home":
      return [];
    case "team":
      return [place.team.slug];
    case "day":
      return [place.team.slug, place.day?.key ?? place.key];
    case "desk":
      return [place.name];
  }
}

// ---------------------------------------------------------------------------
// The commands
// ---------------------------------------------------------------------------

const cd: Command = {
  name: "cd",
  arg: "path",
  usage: "cd [team | day | desk | .. | - | ~]",
  note: "go there: the desk follows",
  run: (args, sh) => {
    const arg = args[0] ?? "";
    const segs = arg === "-" ? sh.prev : resolvePath(sh.cwd, arg);
    if (!segs) return <Err cmd="cd">no place before this one</Err>;
    const place = placeOf(sh.world, segs);
    if ("error" in place) return <Err cmd="cd">{place.error}</Err>;
    sh.go(place, placePath(place));
    return null;
  },
};

const ls: Command = {
  name: "ls",
  arg: "path",
  usage: "ls [place | @macro]",
  note: "what is here: your teams, a roster, a day",
  run: (args, sh) => {
    if (args[0]?.startsWith("@")) return <MacroList word={args[0]} day={macroDay(sh)} id={nextListId()} />;
    const segs = args.length ? resolvePath(sh.cwd, args[0]) : sh.cwd;
    const place = placeOf(sh.world, segs);
    if ("error" in place) return <Err cmd="ls">{place.error}</Err>;
    const own = sh.ctx?.list?.(place);
    if (own) return own;
    switch (place.kind) {
      case "home":
        return <HomeList world={sh.world} />;
      case "desk":
        return <L><D>{place.name}/ has nothing to list yet: cd {place.name} opens the desk</D></L>;
      default:
        return (
          <Err cmd="ls">
            {place.team.name}&apos;s week isn&apos;t open: <V>cd</V> {pathText(placePath(place))} first
          </Err>
        );
    }
  },
};

const pwd: Command = {
  name: "pwd",
  arg: "none",
  usage: "pwd",
  note: "where you are",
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
      return one ? render(one) : <MacroList word={q} day={macroDay(sh)} id={nextListId()} cmd="stats" one={render} />;
    }
    const picked = pickPlayer(sh, q);
    if (picked === "many") return <Many cmd="stats" q={q} players={matchPlayers(sh.players, q)} />;
    if (picked) return <StatsOut player={picked} ctx={sh.ctx} />;
    return <SearchThen q={q} cmd="stats" render={(p) => <StatsOut player={p} ctx={sh.ctx} />} />;
  },
};

const open: Command = {
  name: "open",
  arg: "player",
  usage: "open <player>",
  note: "open a player: the desk's stats pane, else Scout",
  run: (_args, sh, rest) => {
    const q = unquote(rest);
    if (!q) return <Err cmd="open">name a player: open wemby</Err>;
    if (q.startsWith("@")) {
      const one = macroPlayer(sh.ctx, q, macroDay(sh));
      if (one) return openPlayer(sh, one);
      const token = ++openToken;
      return <MacroList word={q} day={macroDay(sh)} id={nextListId()} cmd="open" one={(p) => <OpenOnce token={token} run={() => openPlayer(sh, p)} />} />;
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
              <D>  places: ~ is your teams, ~/team its week, ~/team/tue one day; {DESK_DIRS.map((d) => `${d.name}/`).join(" ")} are desks</D>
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

export const COMMANDS: Command[] = [cd, ls, pwd, stats, open, ...WRITE_COMMANDS, dime, help, history, clear];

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
  const door = p.espnId != null ? sh.ctx?.door?.(p.espnId) : null;
  if (door) {
    door();
    return <L><D>opened {p.name} in the stats pane</D></L>;
  }
  if (p.nbaId == null) return <Err cmd="open">{p.name} has no sheet to open</Err>;
  sh.navigate(`/scout?p=${p.nbaId}`);
  return <L><D>opened {p.name} on the Scout desk</D></L>;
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
// ls ~ when the desk on screen has no list of its own
// ---------------------------------------------------------------------------

function HomeList({ world }: { world: ShellWorld }) {
  return (
    <>
      {world.teams.length ? (
        <Tbl
          cols="max-content max-content max-content"
          head={["TEAM", "NAME", ""]}
          rows={world.teams.map((tm) => [<Acc key="s">{tm.slug}/</Acc>, tm.name, <D key="n">{tm.note ?? ""}</D>])}
        />
      ) : (
        <L><D>  no teams yet: add one on the Account desk</D></L>
      )}
      <L>
        <D>  desks </D>
        <Acc>{DESK_DIRS.map((d) => `${d.name}/`).join("  ")}</Acc>
      </L>
    </>
  );
}
