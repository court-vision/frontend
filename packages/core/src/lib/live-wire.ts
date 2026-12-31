/**
 * The live wire: tonight's box scores pushed to this tab as they are written.
 *
 * gofer hands each live run's sheet (every game's score, every player's
 * line) to the live wire, a small service of its own (gofer's
 * cmd/live-wire), which streams what changed to every open tab as server-sent
 * events (packages/core/src/lib/wire-stream.ts holds one). One stream per tab, opened while a
 * screen that shows live stats is up and the pipeline is writing (the same
 * moments the 15 s beat would run: `liveReadMs`), closed when the tab is hidden.
 * Every event carries a sheet:
 *
 *   snapshot  on connect, and on a new night: the whole of it;
 *   lines     after a run that changed something: only what changed, whole;
 *   final     a game that went final on that run.
 *
 * The sheet's types are generated from the data-platform's own models, which
 * write it (typestry). To change one, change it there and pin the new commit.
 *
 * What a push does:
 *
 *   Scout's live leaders   written from the sheet itself (no read);
 *   today's slate          each game's score, status, period and clock patched
 *                          in place (no read);
 *   a live matchup         (Home, the terminal) read again when a pushed line
 *                          is one of its players, its provider read handed back
 *                          as on the beat (`readLiveMatchup`);
 *   the Week desk          read again when a pushed line is one of its players
 *                          (tonight's box scores only: packages/core/src/lib/week-desk-link.ts).
 *
 * While the stream is up those screens drop the beat for their slow timers,
 * which every push re-arms, so they read on their own only when pushes stop
 * (a quiet stretch of a game, or the stream gone). When the stream drops and
 * doesn't come back within a few seconds, they are read at once, which puts
 * them back on the beat. Without NEXT_PUBLIC_LIVE_WIRE_URL there is no stream
 * and nothing here changes how anything reads.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { LiveSheet, LiveSheetGame, LiveSheetLine } from "typestry/data-platform";
import { getTodayDate } from "@cv/core/lib/nba-date";
import { LIVE_WIRE_URL, WireStream, browserStream, canStream, followVisibility, type StreamDeps } from "@cv/core/lib/wire-stream";
import type { GamesOnDateData } from "@cv/core/types/games";
import type { LivePlayerData } from "@cv/core/types/live";
import type { LiveMatchupData } from "@cv/core/types/matchup";
import type { WeekDeskData } from "@cv/core/types/week-desk";

// The caches the pushes write. They are the hooks' own keys (useScout's live
// leaders, useGames' gamesKeys.onDate, useMatchup's matchupKeys.live), spelled
// here so this file needs no hook; a test holds them equal.
export const LEADERS_KEY = ["live", "players", "today", "scout"] as const;
export const slateKey = (date: string) => ["games", "date", date] as const;
export const LIVE_MATCHUPS_KEY = ["matchups", "live"] as const;
/** Every team's week; the Week desk's own answer is each one's child ending in "desk". */
export const WEEKS_KEY = ["matchups", "week"] as const;
const isDesk = (key: QueryKey) => key[3] === "desk";

/** Scout's live leaders, as useLiveLeadersQuery holds them. */
export interface LeadersData {
  gameDate: string;
  players: LivePlayerData[];
  liveAgeMs: number | null;
}

const lineKey = (l: LiveSheetLine) => `${l.game_id}|${l.player_id}`;

/** A sheet with a `lines` event's games and lines put over it (null without a sheet to put them on). */
export function mergeSheet(held: LiveSheet | null, change: LiveSheet): LiveSheet | null {
  if (!held || held.game_date !== change.game_date) return null;
  const games = new Map(held.games.map((g) => [g.game_id, g]));
  for (const g of change.games) games.set(g.game_id, g);
  const lines = new Map(held.lines.map((l) => [lineKey(l), l]));
  for (const l of change.lines) lines.set(lineKey(l), l);
  return { game_date: held.game_date, written_at: change.written_at ?? held.written_at, games: [...games.values()], lines: [...lines.values()] };
}

/** Every stamp moves on every run: two lines are the same when all else is. */
function sameLine(a: LiveSheetLine, b: LiveSheetLine): boolean {
  for (const k of Object.keys(a) as (keyof LiveSheetLine)[]) {
    if (k !== "last_updated" && a[k] !== b[k]) return false;
  }
  return true;
}

/** The lines of `next` that are new or differ from `prev` (a snapshot after a gap). */
export function changedLines(prev: LiveSheet | null, next: LiveSheet): LiveSheetLine[] {
  if (!prev || prev.game_date !== next.game_date) return [];
  const before = new Map(prev.lines.map((l) => [lineKey(l), l]));
  return next.lines.filter((l) => {
    const old = before.get(lineKey(l));
    return !old || !sameLine(old, l);
  });
}

/** Scout's live leaders from the sheet: every line, most points first. */
export function leadersFrom(sheet: LiveSheet): LeadersData {
  const players = sheet.lines.map((l) => ({ ...l, on_court: l.on_court ?? false })).sort((a, b) => b.fpts - a.fpts);
  return { gameDate: sheet.game_date, players, liveAgeMs: 0 };
}

const STATUS: Record<number, string> = { 1: "scheduled", 2: "in_progress", 3: "final" };
const STATUS_ORDER: Record<string, number> = { scheduled: 1, in_progress: 2, final: 3 };

const matchKey = (away: string, home: string) => `${away}@${home}`;

/**
 * Today's slate with the pushed games' scores, status, period and clock, as the
 * backend lays a snapshot over a game (services/games_service.py): before the
 * tip a period of 0 and an empty clock are null, and a status never goes back.
 * A listed game without an NBA id is found by its teams (as GameSheet finds
 * one) and takes the pushed game's id. The same object when nothing on it changed.
 */
export function patchSlate(slate: GamesOnDateData, games: LiveSheetGame[]): GamesOnDateData {
  const pushed = new Map(games.map((g) => [g.game_id, g]));
  const byTeams = new Map(games.map((g) => [matchKey(g.away_team, g.home_team), g]));
  let changed = false;
  const next = slate.games.map((game) => {
    const g = game.game_id ? pushed.get(game.game_id) : byTeams.get(matchKey(game.away_team, game.home_team));
    if (!g) return game;
    const status = STATUS[g.game_status] ?? game.status;
    const fields = {
      game_id: game.game_id ?? g.game_id,
      home_score: g.home_score,
      away_score: g.away_score,
      status: (STATUS_ORDER[status] ?? 0) < (STATUS_ORDER[game.status] ?? 0) ? game.status : status,
      period: g.period || null,
      game_clock: g.game_clock || null,
    };
    if (Object.entries(fields).every(([k, v]) => game[k as keyof typeof fields] === v)) return game;
    changed = true;
    return { ...game, ...fields };
  });
  return changed ? { ...slate, games: next, live_age_ms: 0 } : slate;
}

/** Whether a pushed line is one of this matchup's players (either side). */
export function matchupTouched(live: LiveMatchupData | undefined, lines: LiveSheetLine[]): boolean {
  if (!live || lines.length === 0) return false;
  const nba = new Set(lines.map((l) => l.player_id));
  const espn = new Set(lines.flatMap((l) => (l.espn_id == null ? [] : [l.espn_id])));
  return [...live.your_team.roster, ...live.opponent_team.roster].some(
    (p) => (p.nba_player_id != null && nba.has(p.nba_player_id)) || espn.has(p.player_id)
  );
}

/** Whether a pushed line is of a player on the Week desk (either side), and the desk's today is that night. */
export function deskTouched(data: WeekDeskData | null | undefined, night: string, lines: LiveSheetLine[]): boolean {
  const source = data?.desk.source;
  if (!source || source.todayIndex == null || source.days[source.todayIndex]?.date !== night) return false;
  const nba = new Set(lines.map((l) => l.player_id));
  const espn = new Set(lines.flatMap((l) => (l.espn_id == null ? [] : [l.espn_id])));
  return [...source.mine, ...source.opponents].some((p) => (p.nbaId != null && nba.has(p.nbaId)) || espn.has(p.id));
}

export interface WireDeps extends StreamDeps {
  url: string;
  client: QueryClient;
  today: () => string;
}

/** The tab's one stream of the night's sheet, and what it does with each event. */
export class LiveWire {
  private demand = 0;
  private readonly stream: WireStream;
  private sheet: LiveSheet | null = null;
  // The sheet a closed stream left (the tab was hidden): what the next stream's
  // first snapshot is compared with, so the lines that moved meanwhile still
  // refresh their matchups. Not a sheet to be live on.
  private baseline: LiveSheet | null = null;

  constructor(private readonly deps: WireDeps) {
    this.stream = new WireStream(deps, `${deps.url}/v1/live/stream`, {
      events: {
        snapshot: (data) => this.onSnapshot(data),
        lines: (data) => this.onLines(data),
        final: (data) => this.onFinal(data),
      },
      // Back to the beat, if the screens had left it.
      lost: () => {
        if (this.sheet && !this.live()) this.backToTheBeat();
      },
      closed: () => {
        this.baseline = this.sheet ?? this.baseline;
        this.sheet = null;
      },
    });
  }

  /** A screen wants the stream (true) or no longer does (false). */
  want(on: boolean): void {
    this.demand = Math.max(0, this.demand + (on ? 1 : -1));
    this.stream.want(this.demand > 0);
  }

  /** The tab was shown or hidden. */
  visibilityChanged(): void {
    this.stream.visibilityChanged();
  }

  /** The stream is open and holds tonight's sheet: the screens can leave the beat. */
  live(): boolean {
    return this.stream.isOpen() && this.sheet?.game_date === this.deps.today();
  }

  /** Ends the stream for good (the page is going). */
  stop(): void {
    this.demand = 0;
    this.stream.want(false);
    this.sheet = null;
    this.baseline = null;
  }

  /** Read the live screens now, so their timers go back on the beat. */
  private backToTheBeat(): void {
    const { client } = this.deps;
    for (const queryKey of [LEADERS_KEY, slateKey(this.deps.today()), LIVE_MATCHUPS_KEY] as QueryKey[]) {
      void client.refetchQueries({ queryKey, type: "active" });
    }
    void client.refetchQueries({ queryKey: WEEKS_KEY, type: "active", predicate: (q) => isDesk(q.queryKey) });
  }

  private parse(data: string): LiveSheet | null {
    try {
      const s = JSON.parse(data) as LiveSheet;
      return s && typeof s.game_date === "string" ? { ...s, games: s.games ?? [], lines: s.lines ?? [] } : null;
    } catch {
      return null;
    }
  }

  private onSnapshot(data: string): void {
    const next = this.parse(data);
    if (!next) return;
    const changed = changedLines(this.sheet ?? this.baseline, next);
    this.sheet = next;
    this.baseline = null;
    this.write(next, next.games, changed);
  }

  private onLines(data: string): void {
    const change = this.parse(data);
    if (!change) return;
    const merged = mergeSheet(this.sheet, change);
    if (!merged) return; // no sheet to put it on: the next snapshot brings it
    this.sheet = merged;
    this.write(merged, change.games, change.lines);
  }

  private onFinal(data: string): void {
    // Its lines and game came on the `lines` event before it; the server's own
    // answer for the game (its final state) is read once.
    const final = this.parse(data);
    if (final) void this.deps.client.refetchQueries({ queryKey: slateKey(final.game_date), type: "active" });
  }

  // Each updater returns undefined when it has nothing to write: any write,
  // even of the same data, restarts that query's polling timer, and a query
  // the push can't fill must keep polling.
  private write(sheet: LiveSheet, games: LiveSheetGame[], lines: LiveSheetLine[]): void {
    const { client } = this.deps;
    client.setQueryData<LeadersData>(LEADERS_KEY, (old) =>
      old && old.gameDate === sheet.game_date ? leadersFrom(sheet) : undefined
    );
    if (games.length > 0) {
      client.setQueryData<GamesOnDateData | null>(slateKey(sheet.game_date), (old) => {
        if (!old) return undefined;
        const patched = patchSlate(old, games);
        return patched === old ? undefined : patched;
      });
    }
    if (lines.length === 0) return;
    for (const [queryKey, live] of client.getQueriesData<LiveMatchupData>({ queryKey: LIVE_MATCHUPS_KEY })) {
      if (live?.game_date === sheet.game_date && matchupTouched(live, lines)) {
        // A refetch, not an invalidation: the provider read under it is handed back (`readLiveMatchup`).
        void client.refetchQueries({ queryKey, exact: true, type: "active" });
      }
    }
    for (const [queryKey, desk] of client.getQueriesData<WeekDeskData | null>({ queryKey: WEEKS_KEY, predicate: (q) => isDesk(q.queryKey) })) {
      if (deskTouched(desk, sheet.game_date, lines)) this.readDesk(queryKey);
    }
  }

  /**
   * A desk's read can be of its whole week, longer than pushes are apart. One already out is let
   * finish, not started over, and followed by another: it may have left before the pushed lines.
   */
  private readDesk(queryKey: QueryKey): void {
    const { client } = this.deps;
    const read = () => client.refetchQueries({ queryKey, exact: true, type: "active" }, { cancelRefetch: false });
    const out = client.isFetching({ queryKey, exact: true }) > 0;
    void read().then(() => (out ? read() : undefined));
  }
}

let wire: LiveWire | null = null;
let pending = 0; // screens that asked before the wire started

/** Starts the tab's wire over `client` (QueryProvider); a no-op without LIVE_WIRE_URL or EventSource. */
export function startLiveWire(client: QueryClient): () => void {
  if (!canStream() || wire) return () => {};
  const w = new LiveWire({ ...browserStream(), url: LIVE_WIRE_URL, client, today: () => getTodayDate() });
  wire = w;
  for (; pending > 0; pending--) w.want(true);
  const unfollow = followVisibility(w);
  return () => {
    unfollow();
    w.stop();
    if (wire === w) wire = null;
  };
}

/** A screen wants the stream (true) or no longer does (false). */
export function wantLiveWire(on: boolean): void {
  if (!LIVE_WIRE_URL) return;
  if (wire) wire.want(on);
  else pending = Math.max(0, pending + (on ? 1 : -1));
}

/** The stream is up with tonight's sheet: live screens leave the 15 s beat for their slow timers. */
export function wireLive(): boolean {
  return wire?.live() ?? false;
}
