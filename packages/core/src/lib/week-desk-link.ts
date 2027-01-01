/**
 * How the Week desk asks the server for what it draws (`packages/core/src/types/week-desk.ts`).
 *
 * The server answers an ask with the whole desk after it, so the latest answer is the desk's state:
 * it lives in the query cache under the desk's key, with the choices in it. Two kinds of ask change it.
 *
 * - **Presses and redraws** go one at a time, each on the choices the one before it left. They read
 *   nothing from ESPN (`read: "kept"`), so they answer in a round trip. A redraw is an ask with no
 *   press: the pointer moved to another free agent, today's moves arrived. Any number of them waiting
 *   are one ask, of the desk as it is when it goes out.
 * - **Reads** are the query's own: opening the desk, coming back to the tab, a write anywhere in the
 *   app that says this week may have changed (`matchupKeys.week` is invalidated), and one timer. They
 *   can take ESPN a second or more, so they go beside the presses rather than between them. One that
 *   comes back to a desk that has moved on in the meantime isn't drawn: the server keeps what it read,
 *   and a redraw shows it with the choices as they are now.
 *
 * While the tray is being sent, reads wait (`hold`): each write would start one, over a week that is
 * half sent. The press that ends the send reads everything once. Until an answer has let go of what
 * was sent, nothing more is staged or sent (`settled`).
 *
 * Once the desk is left (`leave`), nothing asked before that goes on screen: the next desk on the
 * same week has a link of its own, and what was staged here is gone.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { livePaceMs, lineupPollMs, liveSpan } from "@cv/core/lib/week-polling";
import type { LineupState } from "@cv/core/types/lineup-editor";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import type {
  WeekAct,
  WeekChoices,
  WeekDeskData,
  WeekDeskRequest,
  WeekFreeAgent,
  WeekLook,
  WeekMarketAsk,
  WeekMarketData,
  WeekMarketRequest,
  WeekRead,
  WeekRow,
} from "@cv/core/types/week-desk";

/** Where a desk's asks go: a real team's routes, or the demo's. Null: the team has no matchup now. */
export interface DeskIo {
  key: QueryKey;
  /**
   * How the week changes without a press here. Left out, it is live: read on a timer too. "elsewhere":
   * only by a change made somewhere else (a later week's lineups, on ESPN), so opening it and coming
   * back to the tab read it again. "never" (a finished week, the demo's): read once.
   */
  changes?: "elsewhere" | "never";
  desk: (body: WeekDeskRequest, signal?: AbortSignal) => Promise<WeekDeskData | null>;
  market: (body: WeekMarketRequest, signal?: AbortSignal) => Promise<WeekMarketData | null>;
}

/** What of the choices is only a way of looking at the week: nothing to send, nothing to take back. */
export type DeskView = Pick<WeekChoices, "mode" | "view_day">;

export const NO_CHOICES: WeekChoices = { staged: {}, held: [], drops: [], add: null, mode: "espn", view_day: null };
/** A team with no protected players (and one whose provider can't have them). */
export const NO_PROTECTED: ReadonlySet<number> = new Set();
const NO_LOOK: WeekLook = { matchup: false };
/** The free agents one ask may name (`MAX_NAMED` in the backend's schemas/week_desk.py). */
const MAX_NAMED = 60;
const WEEK_POOL = "week";
/** Never schedule a read sooner than this. */
const MIN_WAIT = 5_000;

const LEVELS: readonly WeekRead[] = ["kept", "live", "lineup", "all"];
const deeper = (a: WeekRead | null, b: WeekRead): WeekRead => (a && LEVELS.indexOf(a) > LEVELS.indexOf(b) ? a : b);

/** Nothing is staged: the week as ESPN holds it, whichever way it is looked at. */
export function nothingStaged(c: WeekChoices): boolean {
  return !c.add && c.drops.length === 0 && c.held.length === 0 && Object.values(c.staged).every((day) => Object.keys(day).length === 0);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The same staged, whichever way the week is looked at. */
const sameStaged = ({ mode: _m, view_day: _v, ...a }: WeekChoices, { mode: _n, view_day: _w, ...b }: WeekChoices) => same(a, b);

/** A free agent as an ask names him: the fields the week's math reads. */
export function namedAgent(fa: StreamerPlayer): WeekFreeAgent {
  return {
    player_id: fa.player_id,
    nba_player_id: fa.nba_player_id ?? null,
    name: fa.name,
    team: fa.team,
    valid_positions: fa.valid_positions,
    injury_status: fa.injury_status ?? null,
    acquisition_status: fa.acquisition_status ?? null,
    avg_points_last_n: fa.avg_points_last_n ?? null,
    avg_points_season: fa.avg_points_season,
    game_days: fa.game_days,
    live_values: fa.live_values ?? null,
    games_remaining: fa.games_remaining,
  };
}

/** One search's free agents, best first; `id` null for those that came from elsewhere. */
interface Pool {
  id: string | null;
  rows: StreamerPlayer[];
}

/** An answer about the free agents, and the search it is about (`list`, by the name the link keeps it under). */
export interface MarketAnswer {
  market: WeekMarketData["market"];
  pool: StreamerPlayer[];
  poolId: string;
  list: string;
}

type Answer = WeekDeskData | null;
/** An answer, and what it was asked with: the choices, and the switched view among them. */
interface Asked {
  answer: Answer;
  from: WeekChoices;
  view: Partial<DeskView>;
  act: WeekAct | null;
}

export class WeekDeskLink {
  private look: WeekLook = NO_LOOK;
  private rows: readonly WeekRow[] = [];
  /** Free agents every ask names: today's moves' pickups and the open lanes' plans. */
  private listed: readonly number[] = [];
  private marks = "";
  /** What was last on screen of the above, and who of the free agents it names is known. */
  private told = "";
  private pools = new Map<string, Pool>();
  private known: ReadonlyMap<number, StreamerPlayer> = new Map();

  /** Moves on with anything that changes what should be on screen. */
  private rev = 0;
  /** Asks in line or out, reads left out. */
  private busy = 0;
  /** Presses whose answer isn't on screen yet. */
  private presses = 0;
  /** Presses that failed, since the desk was opened. */
  private missedPresses = 0;
  private queue: Promise<unknown> = Promise.resolve();
  /** The view the user last switched to; every ask carries it. */
  private view: Partial<DeskView> = {};
  private readonly watchers = new Set<() => void>();
  private waiting: Promise<Answer> | null = null;
  private want: WeekRead | null = "all";
  private held = false;
  /** What waits for the send to be over (`free`). */
  private afterSend: Array<() => void> = [];
  /** What was sent, until an answer has let go of it: whatever fails after a send, it isn't offered again. */
  private owed: WeekAct | null = null;
  /** What was staged before each press since nothing was, the latest last: where `back` goes. */
  private steps: WeekChoices[] = [];
  /** The last answer with nothing staged, and when its week was read: what the desk opens on when it is next visited. */
  private rest: { answer: Answer; at: number } = { answer: null, at: 0 };
  /** The desk is no longer on screen: nothing asked for it is drawn. */
  private left = false;
  /** Why the week couldn't be drawn again; null while it is tried, and once it was. */
  private missed: unknown = null;

  // On this machine's clock: when each part of the week was last asked for, whether or not it could be
  // read (the timer counts from these)...
  private liveAt = 0;
  private lineupAt = 0;
  // ...when it was last read whole, and when the week on screen was read.
  private fullAt = 0;
  private readAt = 0;
  private stamp: number | null = null;

  constructor(
    private readonly client: QueryClient,
    readonly io: DeskIo,
    private readonly now: () => number = Date.now
  ) {}

  get data(): Answer {
    return this.client.getQueryData<Answer>(this.io.key) ?? null;
  }

  private get choices(): WeekChoices {
    return { ...(this.data?.desk.choices ?? NO_CHOICES), ...this.view };
  }

  /** The view as the user last switched it, ahead of the answer that shows it. Watched with `watch`. */
  get switched(): Partial<DeskView> {
    return this.view;
  }

  /** A press is still out: what it stages isn't in the choices yet. Watched with `watch`. */
  get pressing(): boolean {
    return this.presses > 0;
  }

  /** Why the week on screen isn't drawn as it is looked at now: the last redraw failed. Watched with `watch`. */
  get undrawn(): unknown {
    return this.missed;
  }

  watch = (fn: () => void): (() => void) => {
    this.watchers.add(fn);
    return () => this.watchers.delete(fn);
  };

  private setView(view: Partial<DeskView>): void {
    this.view = view;
    this.notify();
  }

  private notify(): void {
    this.watchers.forEach((fn) => fn());
  }

  // ---- what is on screen ----

  /**
   * Switch how the week is looked at: the lineups as set or at their best, the player view's day.
   * Rejects when it couldn't be drawn, the switch back where the week on screen has it.
   */
  async show(view: Partial<DeskView>): Promise<void> {
    const switched = { ...this.view, ...view };
    this.setView(switched);
    try {
      await this.drawAgain();
    } catch (err) {
      if (this.view === switched) this.setView({});
      throw err;
    }
  }

  /** What the user is looking at. */
  setLook(look: WeekLook): void {
    if (JSON.stringify(look) === JSON.stringify(this.look)) return;
    this.look = look;
    this.redraw();
  }

  /**
   * What goes with every ask beside the choices: today's moves on screen, and the free agents to name
   * (`listed`) whether or not one is picked. `marks` changes when something the server reads itself
   * does (a lane, a pickup, a protected player).
   */
  setKnown(rows: readonly WeekRow[], listed: readonly number[], marks: string): void {
    this.rows = rows;
    this.listed = listed;
    this.marks = marks;
    this.tell();
  }

  /** Every free agent the desk has loaded. Watched with `watch`. */
  get agents(): ReadonlyMap<number, StreamerPlayer> {
    return this.known;
  }

  /** The rest of the week's free agents, best first; null until they are asked for. Watched with `watch`. */
  get pool(): StreamerPlayer[] | null {
    return this.pools.get(WEEK_POOL)?.rows ?? null;
  }

  /** Free agents that came with something else (today's moves). */
  learn(list: string, rows: StreamerPlayer[]): void {
    this.keep(list, { id: null, rows });
  }

  private keep(list: string, pool: Pool): void {
    if (this.pools.get(list) === pool || (this.pools.get(list)?.rows === pool.rows && pool.id === null)) return;
    this.pools.set(list, pool);
    // The week's record of a player knows his whole week; a day's, or a move's, only its own day.
    const lists = [...this.pools].sort(([a], [b]) => Number(a === WEEK_POOL) - Number(b === WEEK_POOL));
    this.known = new Map(lists.flatMap(([, p]) => p.rows).map((f) => [f.player_id, f]));
    this.notify();
    this.tell();
  }

  /** Draw again when what goes with the asks is not what it was. */
  private tell(): void {
    const now = JSON.stringify([this.rows, this.named().map((f) => f.player_id), this.marks]);
    if (now === this.told) return;
    this.told = now;
    this.redraw();
  }

  /** Draw the week again as it is now: the pointer moved, a list changed, today's first game tipped. */
  redraw(): void {
    this.miss(null);
    void this.drawAgain().catch((err: unknown) => this.miss(err));
  }

  private miss(why: unknown): void {
    if (this.missed === why) return;
    this.missed = why;
    this.notify();
  }

  private async drawAgain(): Promise<void> {
    this.rev++;
    // Before the first answer there is nothing to draw again: the first read carries it all. While the
    // tray is being sent there is only a week half sent to draw: the press that ends the send draws it.
    if (this.data && !this.held && !this.left) await this.draw();
  }

  // ---- asks ----

  private named(act: WeekAct | null = null, { add } = this.choices): WeekFreeAgent[] {
    const picked = act?.do === "add" ? act.pick?.player : undefined;
    const ids = [picked, add?.player, this.look.add?.player, this.look.stats, ...this.listed];
    const named = [...new Set(ids)].flatMap((id) => (id != null && this.known.has(id) ? [namedAgent(this.known.get(id)!)] : []));
    return named.slice(0, MAX_NAMED);
  }

  private async ask(read: WeekRead, press: WeekAct | null = null, signal?: AbortSignal, from = this.choices): Promise<Asked> {
    const held = this.data;
    const view = this.view;
    const act = press ?? this.owed;
    const asked = this.io.desk(
      { choices: from, look: this.look, rows: [...this.rows], free_agents: this.named(act, from), act: act ?? undefined, read, boards: held?.boards_id },
      signal
    );
    const answer = await asked.finally(() => {
      if (read !== "kept") this.liveAt = this.now();
      if (read === "lineup" || read === "all") this.lineupAt = this.now();
    });
    if (!answer) return { answer: null, from, view, act };
    // The same `read_at`: a press, or a read the provider failed, over the week as it was.
    if (answer.read_at !== this.stamp) {
      this.stamp = answer.read_at;
      this.readAt = this.now();
    }
    if (read === "all") this.fullAt = this.now();
    // The boards come only when they aren't the ones the ask named.
    return { answer: { ...answer, boards: answer.boards ?? held?.boards ?? [] }, from, view, act };
  }

  /** An answer goes on screen. A press can switch the view too (autoslot over the week shows the lineups as set). */
  private drawn({ answer, from, view, act }: Asked): Answer {
    const sent = act != null && act === this.owed;
    if (sent) this.owed = null;
    const got = answer?.desk.choices;
    if (got && this.view === view && ((view.mode ?? got.mode) !== got.mode || (view.view_day ?? got.view_day) !== got.view_day)) this.setView({});
    if (!answer || nothingStaged(answer.desk.choices)) this.rest = { answer, at: this.readAt };
    // What was sent is on ESPN: there is no way back over it from here
    if (!got || nothingStaged(got) || sent) this.steps = [];
    else if (act && !sameStaged(got, from)) this.steps.push(from);
    return answer;
  }

  private next(ask: () => Promise<Asked>): Promise<Answer> {
    this.busy++;
    const run = this.queue
      .then(() => (this.left ? null : ask()))
      .then((asked) => {
        if (!asked || this.left) return this.data;
        const answer = this.drawn(asked);
        // As old as the week in it: the status line says when that was read, not when it was last drawn.
        this.client.setQueryData<Answer>(this.io.key, answer, { updatedAt: this.readAt || undefined });
        return answer;
      })
      .finally(() => {
        this.busy--;
      });
    this.queue = run.catch(() => {});
    return run;
  }

  private draw(): Promise<Answer> {
    this.waiting ??= this.next(() => {
      this.waiting = null;
      return this.ask("kept");
    });
    return this.waiting;
  }

  /** A press: the desk after it, once that is on screen. Rejects with the API's error, the desk left as it was. */
  press(act: WeekAct, read: WeekRead = "kept"): Promise<Answer> {
    return this.pressed(() => this.ask(read, act), act);
  }

  /** One press taken back: what was staged before it is staged again. All of it goes when no step is known. */
  back(): Promise<Answer> {
    return this.pressed(async () => {
      const to = this.steps[this.steps.length - 1];
      if (!to) return this.ask("kept", { do: "reset" });
      const { mode, view_day } = this.choices;
      const asked = await this.ask("kept", null, undefined, { ...to, mode, view_day });
      this.steps.pop();
      return asked;
    });
  }

  private async pressed(ask: () => Promise<Asked>, act?: WeekAct): Promise<Answer> {
    this.rev++;
    this.presses++;
    this.notify();
    try {
      // One press at a time: what is still owed goes first.
      if (this.owed && act !== this.owed) await this.settled();
      const answer = await this.next(ask);
      // The cache tells its watchers in a task of its own, already in line.
      await new Promise((done) => setTimeout(done, 0));
      return answer;
    } catch (err) {
      this.missedPresses++;
      throw err;
    } finally {
      this.presses--;
      this.notify();
    }
  }

  /**
   * The tray was sent, as it stood in `from`: the week read whole again, without what was made. If that
   * fails, the next ask lets go of it. What was changed while it went out stays staged: a day with
   * another move on it, another add. So every press in line goes first, one made while it waits too.
   */
  async sent(made: { days: number[]; drops: number[]; add: boolean }, from: WeekChoices): Promise<Answer> {
    let line;
    do await (line = this.queue);
    while (line !== this.queue);
    const now = this.choices;
    const days = made.days.filter((day) => same(now.staged[day], from.staged[day]));
    this.owed = { do: "sent", days, drops: made.drops, add: made.add && same(now.add, from.add) };
    return this.press(this.owed, "all");
  }

  /** The week on screen, once it has let go of what the last send made: what is sent from it isn't sent twice. */
  async settled(): Promise<Answer> {
    if (this.owed) await this.draw();
    return this.data;
  }

  /** The week a send goes by, once every press is answered and it is settled. Null when one of them failed: what it was to take back is still in there. */
  async ready(): Promise<Answer> {
    const { missedPresses } = this;
    if (this.presses) {
      await new Promise<void>((done) => {
        const off = this.watch(() => {
          if (this.presses) return;
          off();
          done();
        });
      });
    }
    return this.missedPresses === missedPresses ? this.settled() : null;
  }

  /** What the last send made is still in the week on screen. */
  get owes(): boolean {
    return this.owed != null;
  }

  /** The query's read. */
  read = async (signal?: AbortSignal): Promise<Answer> => {
    if (this.held) return this.data;
    const { rev, data, readAt } = this;
    const level = this.level();
    this.want = null;
    let asked: Asked;
    try {
      asked = await this.ask(level, null, signal);
    } catch (err) {
      this.want = deeper(this.want, level);
      throw err;
    }
    if (asked.answer && (this.rev !== rev || this.data !== data || this.busy > 0)) {
      if (this.data) return this.draw();
      // The first answer goes up as it is, and what arrived while it was out is drawn on it next.
      setTimeout(() => this.redraw(), 0);
    }
    // Nothing newer could be read: once the query has stamped it as new, it is as old as it was.
    if (asked.answer && this.readAt === readAt) {
      setTimeout(() => this.client.setQueryData<Answer>(this.io.key, (d) => d, { updatedAt: readAt }), 0);
    }
    return this.drawn(asked);
  };

  private level(): WeekRead {
    const state = this.client.getQueryState(this.io.key);
    if (!state?.data || state.isInvalidated) return "all";
    if (this.want) return this.want;
    // Both timers may run out together: a lineup about to be due comes with this read, not a moment after it.
    return this.lineupDue() <= this.now() + MIN_WAIT ? "lineup" : "live";
  }

  // ---- when to read ----

  /** The next read takes at least this much of the week. */
  wants(read: WeekRead): void {
    this.want = deeper(this.want, read);
  }

  /** Coming back to the tab after `ms`: the whole week again when it was last read before that. */
  wantsAfter(ms: number): boolean {
    if (this.now() - this.fullAt < ms) return false;
    this.wants("all");
    return true;
  }

  private today(): LineupState | null {
    const data = this.data;
    return data?.today_day != null ? data.boards?.[data.today_day] ?? null : null;
  }

  private lineupDue(): number {
    const pace = lineupPollMs(this.today());
    return pace === false ? Infinity : this.lineupAt + pace;
  }

  /** The timer: ms to the next read, by whichever part of the week is due first; false for none. */
  nextMs(): number | false {
    const data = this.data;
    if (!data || this.io.changes) return false;
    const now = this.now();
    // The box scores' age counts on from when they were read; the wait, from when they were last asked for.
    const live = this.liveAt + livePaceMs(liveSpan(this.today()), { playing: data.playing, ageMs: data.live_age_ms }, this.liveAt, this.readAt);
    return Math.max(MIN_WAIT, Math.min(live, this.lineupDue()) - now);
  }

  // ---- a send ----

  /** No reads until `release`: the tray is being sent. */
  hold(): void {
    this.held = true;
  }

  release(): void {
    this.held = false;
    for (const go of this.afterSend.splice(0)) go();
  }

  /** No send is under way, or it is over: a read asked for during one only gets the week on screen back. */
  free(): Promise<void> {
    return this.held ? new Promise((go) => this.afterSend.push(go)) : Promise.resolve();
  }

  /** The desk is on screen, over the week its last visit left in the cache if it is still there. */
  enter(): void {
    this.left = false;
    const kept = this.client.getQueryState<Answer>(this.io.key);
    if (!kept?.data || !nothingStaged(kept.data.desk.choices)) return;
    this.stamp ??= kept.data.read_at;
    this.readAt ||= kept.dataUpdatedAt;
    this.rest = { answer: kept.data, at: this.readAt };
  }

  /** Leaving the desk lets go of everything staged on it, as it always has, and of every ask still out. */
  leave(): void {
    const sending = this.held || this.owed != null;
    this.left = true;
    this.owed = null;
    this.waiting = null;
    if (this.data && !nothingStaged(this.choices)) {
      this.client.setQueryData<Answer>(this.io.key, this.rest.answer, { updatedAt: this.rest.at || undefined });
    }
    // Left in the middle of a send: what was sent isn't in the week kept, so the next visit reads it.
    if (sending) void this.client.invalidateQueries({ queryKey: this.io.key, exact: true, refetchType: "none" });
  }

  // ---- the market ----

  /** The free agents weighed against the week as it is staged. The list itself is sent once. */
  async market(ask: WeekMarketAsk, signal?: AbortSignal): Promise<MarketAnswer | null> {
    const list = ask.day != null ? `day:${ask.day}` : WEEK_POOL;
    const held = this.pools.get(list);
    const answer = await this.io.market(
      { ...ask, choices: this.choices, free_agents: this.asked(ask), pool: held?.id ?? undefined },
      signal
    );
    if (!answer) return null;
    const rows = (answer.pool as StreamerPlayer[] | null) ?? held?.rows ?? [];
    if (held?.id !== answer.pool_id) this.keep(list, { id: answer.pool_id, rows });
    return { market: answer.market, pool: rows, poolId: answer.pool_id, list };
  }

  /** An answer the desk took from the cache: another desk's link asked for it, so this one learns its free agents here. */
  recall({ list, pool, poolId }: MarketAnswer): void {
    if (!this.pools.has(list)) this.keep(list, { id: poolId, rows: pool });
  }

  /** Who a market ask names: the desk's own, and the free agent weighed against the roster. */
  private asked(ask: WeekMarketAsk): WeekFreeAgent[] {
    const picked = ask.ask === "drops" && ask.player != null ? this.known.get(ask.player) : undefined;
    const named = this.named();
    return picked && !named.some((f) => f.player_id === picked.player_id) ? [namedAgent(picked), ...named].slice(0, MAX_NAMED) : named;
  }
}
