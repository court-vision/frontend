/**
 * A fantasy league that has changed, told to the tab that has it open.
 *
 * The server keeps one copy of each league and asks ESPN every ten seconds whether an open one has
 * changed. Every change is a new version of the copy, and the live wire says which version a league
 * is at (gofer's cmd/live-wire, topic `league:<id>`): an id and a number, since anybody can listen to
 * it. What changed is read from the API, as the pages do anyway (packages/core/src/hooks/useLeagueWire.ts).
 *
 *   league        it has just moved to this version: news;
 *   league_held   as the stream opens, where each league stands: news to a tab that knew another
 *                 version, which was hidden or cut off when it changed, and to one that knew none
 *                 because it was in the background until now, long after its pages may have been read.
 *
 * One stream a tab, on all of the account's leagues, open while the tab is shown.
 */
import type { LeagueAt } from "typestry/data-platform";
import { WireStream, type StreamDeps } from "@cv/core/lib/wire-stream";

/** The wire takes this many topics a stream. */
const MAX_LEAGUES = 32;

export interface LeagueWireDeps extends StreamDeps {
  url: string;
  /** The leagues to hear of, by our own ids. */
  leagues: readonly number[];
  /** This one is no longer as it was. */
  changed: (leagueId: number) => void;
}

export class LeagueWire {
  /** The version each league was last said to be at. Kept while the tab is hidden. */
  private readonly at = new Map<number, number>();
  /** The tab has been hidden, so its stream may open long after what it shows was read. */
  private late = false;
  private readonly stream: WireStream;

  constructor(private readonly deps: LeagueWireDeps) {
    const topics = deps.leagues.slice(0, MAX_LEAGUES).map((id) => `league:${id}`);
    this.stream = new WireStream(deps, `${deps.url}/v1/live/stream?topics=${topics.join(",")}`, {
      events: {
        league: (data) => this.heard(data, true),
        league_held: (data) => this.heard(data, false),
      },
    });
  }

  start(): void {
    this.stream.want(true);
  }

  stop(): void {
    this.stream.want(false);
  }

  /** The tab was shown or hidden. */
  visibilityChanged(): void {
    this.late = true;
    this.stream.visibilityChanged();
  }

  private heard(data: string, news: boolean): void {
    let said: LeagueAt;
    try {
      said = JSON.parse(data) as LeagueAt;
    } catch {
      return;
    }
    if (typeof said?.league_id !== "number" || typeof said.version !== "number") return;
    const known = this.at.get(said.league_id);
    if (known === said.version) return;
    this.at.set(said.league_id, said.version);
    if (news || known !== undefined || this.late) this.deps.changed(said.league_id);
  }
}
