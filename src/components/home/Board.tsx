"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, MessagesSquare } from "lucide-react";
import dk from "@/components/desk/desk.module.css";
import { ACCOUNT } from "@cv/core/desks/desk/routes";
import { Credit } from "@/components/desk/Credit";
import { SportProvider, useSport } from "@cv/core/desks/desk/useSport";
import { pts, signed } from "@cv/core/desks/week/format";
import {
  STATE_WORD,
  chanceText,
  coveredWords,
  edgeColor,
  edgeOf,
  leadItem,
  leadMove,
  moreItems,
  nextWord,
  rowHead,
  seatParts,
  seatsPlaying,
  seatsTotal,
  tapeOf,
  tipsAfterLock,
  todayOf,
  nextInTier,
  tiersOf,
  untilText,
  weekCells,
  type LastCheckin,
  seasonSay,
  type Tape,
  type Tier,
  type TierCount,
} from "@cv/core/lib/home";
import { ordinal } from "@cv/core/lib/draft-recap";
import { diffWords, moveDiff, type MoveDiff, type MoveGame } from "@cv/core/lib/home-moves";
import { localClock, localClockAhead, localizeEtClocks, localizeProseClocks, localWeekdayTime } from "@cv/core/lib/local-time";
import { sportOf, type SportWords } from "@cv/core/lib/sports";
import type { TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";
import { MoveRows } from "./MoveRows";
import { DoorMarks, Parts, stageHint, type Doors } from "./TeamSide";
import s from "./home.module.css";

const HOUR = 3_600_000;

/** A team's row, and the week strip in it: what grows into the desk the row opens. */
export const rowEl = (teamId: number) => document.getElementById(`home-row-${teamId}`);
export const weekEl = (teamId: number) => document.getElementById(`home-week-${teamId}`) ?? rowEl(teamId);
/** The team as it is on screen: its card where cards take the rows' place, else its row. */
export const teamEl = (teamId: number) => {
  const card = document.getElementById(`home-card-${teamId}`);
  return card && card.getClientRects().length ? card : rowEl(teamId);
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** 1339.4 → "1,339": a projection, which is not known to the decimal. */
const whole = (n: number) => Math.round(n).toLocaleString("en-US");

// ---- what a row says, shared by the row and the phone card

interface RowSay {
  say: string;
  detail: string | null;
  /** "before 5:30 PM" and "in 48 min", or the quiet words for a team that needs nothing. Nothing for a move with no deadline. */
  when: React.ReactNode;
  whenText: string;
  /** The team has a move the user could make (the row offers its Week desk). */
  open: boolean;
  /** The move the row leads with, as player rows; null when it leads with words (no move, or a team that can't be read). */
  diff: MoveDiff | null;
}

function rowSay(team: TeamOverview, last: LastCheckin | undefined, now: number, tz: string, games: Map<string, MoveGame> | null): RowSay {
  const head = rowHead(team);
  const lead = leadItem(team);
  const open = lead != null && lead.standing !== "covered";
  const made = lead && team.state !== "cant_read" ? moveDiff(lead.action, team, games) : null;
  const diff = made?.rows.length ? made : null;
  let say = head.say;
  let detail = localizeEtClocks(head.detail, team.nba_date, { tz }) ?? null;
  // A team Dime drives with nothing open leads with Dime's own last word on it
  if (team.state === "autopilot" && !lead && last) {
    detail = say.replace(/^Dime is driving\. /, "");
    say = localizeProseClocks(last.title, team.nba_date, { tz });
  }
  if (team.state === "cant_read") return { say, detail, when: null, whenText: "", open: false, diff: null };
  if (open) {
    if (head.deadlineAt != null) {
      const before = `before ${localClockAhead(head.deadlineAt, now, { tz })}`;
      // A cutoff that has gone by since the read stays named, as passed, until the next read
      const until = untilText(head.deadlineAt - now) ?? "passed";
      return {
        say,
        detail,
        open,
        diff,
        whenText: before,
        when: (
          <>
            <b className={s.t1}>{before}</b> <span>{until}</span>
          </>
        ),
      };
    }
    // A move with no deadline says nothing about when: it can be made any time today
    return { say, detail, open, diff, whenText: "", when: null };
  }
  const quiet = team.state === "autopilot" ? "Dime is driving" : lead ? coveredWords(lead.covered_by) : "nothing to do";
  return { say, detail, open, diff, whenText: quiet, when: <span>{quiet}</span> };
}

/** The lead move's player rows in a team's row or card: two lines of it, the rest counted. */
const ROW_LINES = 2;

/** "5:10 PM" for a check-in in the last day, "Wed 5:10 PM" for an older one. */
function checkinWhen(last: LastCheckin, now: number, tz: string): string {
  const at = Date.parse(last.at);
  return now - at < 20 * HOUR ? localClock(at, { tz }) : localWeekdayTime(at, { tz });
}

function StateChip({ team }: { team: TeamOverview }) {
  return (
    <span className={s.st} data-state={team.state}>
      {team.state === "autopilot" ? <span className={dk.spectrumText}>{STATE_WORD.autopilot}</span> : STATE_WORD[team.state]}
    </span>
  );
}

function Score({ team }: { team: TeamOverview }) {
  const m = team.matchup;
  if (!m) return <span className={s.t3}>no matchup</span>;
  const live = (team.tonight?.counts.live ?? 0) > 0;
  if (team.scoring_format === "categories") {
    return (
      <span className={s.score}>
        {live ? <span className={dk.liveDot} /> : null}
        <b>{m.categories?.wins ?? 0}</b> <span className={s.t3}>–</span> {m.categories?.losses ?? 0}
        {m.categories?.ties ? (
          <>
            {" "}
            <span className={s.t3}>–</span> {m.categories.ties}
          </>
        ) : null}
      </span>
    );
  }
  return (
    <span className={s.score}>
      {live ? <span className={dk.liveDot} /> : null}
      <b>{pts(m.your_score)}</b> <span className={s.t3}>–</span> {pts(m.opponent_score)}
    </span>
  );
}

function WinBar({ chance, width = 84 }: { chance: number; width?: number }) {
  return (
    <span className={s.wb} style={{ width }} data-losing={chance < 0.5}>
      <i style={{ width: `${Math.round(chance * 100)}%` }} />
    </span>
  );
}

// ---- the strip above the rows

// ---- what stands across the teams: a box a tier, most severe first, its count the big number

const TIER_LABEL: Record<Tier, string> = { lineup: "Lineup", cant_read: "Can't read", pickup: "Pickups", ir: "IR moves", covered: "Covered" };

/** What a tier counts, for the status line. */
const tierHint = (tier: Tier, words: SportWords): string => TIER_HINT[tier].replace("{during}", words.during);
const TIER_HINT: Record<Tier, string> = {
  lineup: "Lineup fixes nothing is set to make: a starter who sits {during}, a bench player who plays, or a healthy player on IR who plays.",
  cant_read: "Teams whose board could not be read, so nothing is known about them.",
  pickup: "Free agents worth picking up today. Yours to make or skip.",
  ir: "Players to move onto IR, or off it on a night they don't play. Yours to make or skip.",
  covered: "Moves an automation is set to make today without you.",
};

/** The line under a box's number. Short: the boxes share one tile's width. */
function tierSub(t: TierCount, now: number, tz: string): string {
  if (!t.n) return "none";
  if (t.tier === "cant_read") return t.n === 1 ? "team" : "teams";
  if (t.tier === "lineup" && t.deadlineAt != null) return `by ${localClockAhead(t.deadlineAt, now, { tz })}`;
  if (t.tier === "covered") return "automatic";
  return `on ${plural(t.teamIds.length, "team", "teams")}`;
}

interface SeverityProps {
  data: TeamsOverviewData;
  words: SportWords;
  picked: number | null;
  now: number;
  tz: string;
  /** A press on a box goes to the next team that has what it counts, as a click on that team would. */
  onJump: (team: TeamOverview) => void;
  hint: (text: string | null) => void;
}

function Severity({ data, words, picked, now, tz, onJump, hint }: SeverityProps) {
  const tiers = tiersOf(data, now);
  return (
    <div className={s.sev} role="group" aria-label="What stands across your teams, most severe first">
      {tiers.map((t) => {
        const sub = tierSub(t, now, tz);
        const say = `${tierHint(t.tier, words)}${t.n ? " A press picks the next team with one." : ""}`;
        return (
          <button
            key={t.tier}
            type="button"
            className={s.sevBox}
            data-tier={t.tier}
            data-on={t.n > 0}
            aria-disabled={t.n === 0}
            aria-label={`${TIER_LABEL[t.tier]}: ${t.n}, ${sub}`}
            onClick={() => {
              const to = nextInTier(t, data.teams, picked);
              const team = to != null ? data.teams.find((x) => x.team_id === to) : null;
              if (team) onJump(team);
            }}
            onMouseEnter={() => hint(say)}
            onMouseLeave={() => hint(null)}
            onFocus={() => hint(say)}
            onBlur={() => hint(null)}
          >
            <span className={`${dk.label} ${s.sevLabel}`}>{TIER_LABEL[t.tier]}</span>
            <span className={s.sevN}>{t.n}</span>
            <span className={s.sevSub}>{sub}</span>
          </button>
        );
      })}
    </div>
  );
}

function Tile({ label, value, small, sub }: { label: string; value: React.ReactNode; small?: string | null; sub: string }) {
  return (
    <div className={s.tile}>
      <span className={dk.label}>{label}</span>
      <span className={s.tileV}>
        {value}
        {small ? <small>{small}</small> : null}
      </span>
      <span className={s.tileS}>{sub}</span>
    </div>
  );
}

function TapeStrip({ data, tape, now, tz, severity }: { data: TeamsOverviewData; tape: Tape; now: number; tz: string; severity: Omit<SeverityProps, "data" | "words" | "now" | "tz"> }) {
  const { words } = tape;
  const tonight: string[] = [];
  if (tape.seats.live) tonight.push(`${tape.seats.live} live`);
  if (tape.seats.toCome) tonight.push(`${tape.seats.toCome} to come`);
  if (tape.seats.final) tonight.push(`${tape.seats.final} final`);

  const matchups = data.teams.filter((t) => t.matchup);
  // The chance when there is one, else the projected finals. A matchup with neither (the engine
  // couldn't price it) is no prediction, so it counts on neither side.
  const predicted = matchups.filter((t) => t.matchup!.win_chance != null || (t.matchup!.your_projected != null && t.matchup!.opponent_projected != null));
  const favored = predicted.filter((t) => {
    const m = t.matchup!;
    return m.win_chance != null ? m.win_chance > 0.5 : m.your_projected! > m.opponent_projected!;
  }).length;

  return (
    <div className={s.tape}>
      <Severity data={data} words={words} now={now} tz={tz} {...severity} />
      <Tile
        label="Next lock"
        value={tape.nextLockAt != null ? localClockAhead(tape.nextLockAt, now, { tz }) : "—"}
        small={tape.nextLockAt != null ? untilText(tape.nextLockAt - now) : null}
        sub={
          tape.nextLockAt != null
            ? tape.lockSeats
              ? `${tape.lockSeats} of your starters ${tape.lockSeats === 1 ? words.starts : words.start} then`
              : `none of your starters ${words.start} then`
            : tape.lockPending
              ? `more of your starters ${words.start} later`
              : tape.seats.playing
                ? `every game of yours has ${words.started}`
                : `no games ${words.during}`
        }
      />
      <Tile label={words.now} value={`${tape.seats.playing} of ${tape.seats.total}`} small="starters" sub={tonight.join(" · ") || `no games ${words.during}`} />
      <Tile
        label="Matchups"
        value={matchups.length ? `${tape.ahead} ahead` : "—"}
        small={matchups.length ? `${tape.behind} behind${tape.level ? ` · ${tape.level} level` : ""}` : null}
        sub={!matchups.length ? "no matchups this week" : predicted.length ? `${favored} of ${predicted.length} projected to win` : "no projections just now"}
      />
      <Tile
        label="Season"
        value={tape.leagues ? `${tape.wins}–${tape.losses}${tape.ties ? `–${tape.ties}` : ""}` : "—"}
        small={tape.leagues ? `across ${plural(tape.leagues, "league", "leagues")}` : null}
        sub={seasonSay(tape)}
      />
    </div>
  );
}

// ---- a team's row

interface RowProps {
  team: TeamOverview;
  demo: boolean;
  guest: boolean;
  picked: boolean;
  last: LastCheckin | undefined;
  now: number;
  tz: string;
  /** The night's games by NBA team: where a free agent a move picks up plays. */
  games: Map<string, MoveGame> | null;
  doors: Doors;
  onPick: (team: TeamOverview, open: boolean) => void;
}

function seasonLines(team: TeamOverview): [string, string] {
  const se = team.season;
  if (!se) return [team.season_state === "pending" ? "reading the standings…" : "", ""];
  const record = `${se.wins}–${se.losses}${se.ties ? `–${se.ties}` : ""}`;
  const place = se.standing ? ` · ${ordinal(se.standing)} of ${se.teams}` : "";
  const odds =
    se.playoff_odds != null
      ? se.playoff_odds >= 0.995
        ? "all but in the playoffs"
        : `${Math.round(se.playoff_odds * 100)}% to make the playoffs`
      : team.season_state === "pending"
        ? "projecting the season…"
        : "";
  return [`${record}${place}`, odds];
}

/** The row's edge: how the week is going, red through yellow to green. Nothing without a chance to go on. */
function edgeStyle(team: TeamOverview): React.CSSProperties | undefined {
  const color = edgeColor(edgeOf(team.matchup?.win_chance));
  return color ? ({ "--edge": color } as React.CSSProperties) : undefined;
}

function TeamRow({ team, demo, guest, picked, last, now, tz, games, doors, onPick }: RowProps) {
  const { words } = useSport();
  const row = rowSay(team, last, now, tz, games);
  const move = leadMove(team);
  const more = moreItems(team);
  const [record, odds] = seasonLines(team);
  const m = team.matchup;
  const cats = team.scoring_format === "categories";
  const tonight = team.tonight;
  const today = todayOf(team.week);
  const cells = weekCells(team.week);
  const lock = tonight?.next_lock_at ? Date.parse(tonight.next_lock_at) : null;
  const margin = m ? m.your_score - m.opponent_score : 0;
  const strip = () => weekEl(team.team_id);
  const chance = chanceText(m?.win_chance);
  // A points league's projected finals; none when the engine couldn't price the rosters
  const proj = !cats && m?.your_projected != null && m.opponent_projected != null
    ? `proj ${whole(m.your_projected)}–${whole(m.opponent_projected)}` : null;

  return (
    <div
      id={`home-row-${team.team_id}`}
      className={s.row}
      style={edgeStyle(team)}
      data-state={team.state}
      data-picked={picked}
      tabIndex={0}
      aria-current={picked ? "true" : undefined}
      aria-label={`${team.team_name}: ${STATE_WORD[team.state]}. ${row.say}${row.diff ? ` (${diffWords(row.diff)})` : ""}${chance ? ` ${chance}.` : ""}`}
      onClick={() => onPick(team, true)}
      onFocus={(e) => {
        if (e.target === e.currentTarget && !picked) onPick(team, false);
      }}
      onDoubleClick={() => doors.week(team, strip())}
    >
      <div className={s.col}>
        <div className={s.ln}>
          <span className={s.name}>{team.team_name}</span>
        </div>
        <div className={`${s.ln} ${s.m}`}>
          <span className={s.el}>{team.league_name ?? (team.provider === "yahoo" ? "Yahoo" : "ESPN")}</span>
        </div>
        <div className={`${s.ln} ${s.m}`}>
          <b>{record}</b>
        </div>
        <div className={`${s.ln} ${s.m}`}>
          <span className={s.el}>{odds}</span>
        </div>
      </div>

      <div className={s.col}>
        <div className={s.ln}>
          <Score team={team} />
          {m && !cats ? (
            <span className={s.margin} data-tone={Math.abs(margin) < 0.05 ? "even" : margin > 0 ? "up" : "down"}>
              {signed(margin)}
            </span>
          ) : m ? (
            <span className={`${s.m} ${s.t3}`}>categories</span>
          ) : null}
        </div>
        <div className={`${s.ln} ${s.m}`}>
          {m?.win_chance != null ? <WinBar chance={m.win_chance} width={48} /> : null}
          {m ? (
            <span className={s.el}>
              {m.win_chance != null ? (
                <>
                  <b>{Math.round(m.win_chance * 100)}%</b>
                  {cats ? " to win the week" : <span className={s.toWin}> to win</span>}
                  {proj ? " · " : null}
                </>
              ) : null}
              {proj}
            </span>
          ) : null}
        </div>
        {/* A matchup of one lineup day has no days to tell apart: its line stays empty, under the rest */}
        {cells.length !== 1 ? (
          <div className={s.ln}>
            <span id={`home-week-${team.team_id}`} className={s.wk}>
              {cells.map((c) => (
                <i key={c.date} data-tone={c.tone ?? undefined} data-kind={c.kind} title={c.title}>
                  {c.text}
                </i>
              ))}
            </span>
          </div>
        ) : null}
        <div className={`${s.ln} ${s.m}`}>
          <span className={s.el}>{m ? `vs ${m.opponent_name}` : ""}</span>
        </div>
        {cells.length === 1 ? <div className={s.ln} /> : null}
      </div>

      <div className={`${s.col} ${s.colStatus}`}>
        <div className={`${s.ln} ${s.m}`}>
          <StateChip team={team} />
          {/* the words give way first: the count of what else is open and Dime's check-in stay whole */}
          {row.when ? <span className={s.el}>{row.when}</span> : null}
          {more ? <span className={`${s.more} ${s.push}`}>+{more} more</span> : null}
          {last ? (
            <button
              type="button"
              className={`${s.door} ${more ? "" : s.push}`}
              onClick={(e) => {
                e.stopPropagation();
                doors.dime(team, rowEl(team.team_id), last.conversationId);
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              onMouseEnter={() => doors.hint(`Opens Dime's ${checkinWhen(last, now, tz)} check-in on ${team.team_name}`)}
              onMouseLeave={() => doors.hint(null)}
            >
              {checkinWhen(last, now, tz)} check-in <ChevronRight size={11} />
            </button>
          ) : null}
        </div>
        {row.diff ? (
          // The move as its players: who comes in, who goes out. Its sentence stays for a screen reader (the row's label)
          <>
            <div className={s.ln}>
              <MoveRows rows={row.diff.rows} date={team.nba_date} tz={tz} size="line" max={1} counted={false} hint={doors.hint} />
            </div>
            <div className={s.ln}>
              {row.diff.rows.length > 1 ? (
                <MoveRows rows={row.diff.rows} date={team.nba_date} tz={tz} size="line" start={1} max={ROW_LINES - 1} hint={doors.hint} />
              ) : row.diff.note ? (
                <span className={`${s.mvNote} ${s.mvNoteLine}`}>{row.diff.note}</span>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div className={s.ln}>
              <span className={s.say}>{row.say}</span>
            </div>
            <div className={s.ln}>
              <span className={s.det}>{row.detail}</span>
            </div>
          </>
        )}
        <div className={`${s.ln} ${s.m}`}>
          {move ? (
            <button
              type="button"
              className={s.door}
              onClick={(e) => {
                e.stopPropagation();
                doors.stage(team, move, strip());
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              onMouseEnter={() => doors.hint(stageHint(team))}
              onMouseLeave={() => doors.hint(null)}
              onFocus={() => doors.hint(stageHint(team))}
              onBlur={() => doors.hint(null)}
            >
              Stage in Week <ChevronRight size={11} />
            </button>
          ) : row.open ? (
            // A move that can't be staged as it stands (the roster is full): the Week desk is where it is sorted out
            <button
              type="button"
              className={s.door}
              onClick={(e) => {
                e.stopPropagation();
                doors.week(team, strip());
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              onMouseEnter={() => doors.hint(`Opens ${team.team_name} in the Week desk, where the move is made`)}
              onMouseLeave={() => doors.hint(null)}
            >
              Review in Week <ChevronRight size={11} />
            </button>
          ) : null}
          {team.state === "cant_read" && !demo && !guest ? (
            <Link
              href={`${ACCOUNT.href}?t=${team.team_id}`}
              className={s.door}
              onClick={(e) => e.stopPropagation()}
              onMouseEnter={() => doors.hint(`Opens ${team.team_name} in Account, where its connection is`)}
              onMouseLeave={() => doors.hint(null)}
            >
              Open in Account <ChevronRight size={11} />
            </Link>
          ) : null}
          {team.next ? (
            <span className={s.el}>
              next <b>{nextWord(team.next)}</b> {localWeekdayTime(Date.parse(team.next.at), { tz })}
              {team.next.kind === "pickup" || team.next.kind === "lane" ? ` · ${team.next.label}` : ""}
            </span>
          ) : null}
        </div>
      </div>

      <div className={`${s.col} ${s.colTonight}`}>
        {tonight ? (
          <>
            <div className={s.ln}>
              <span className={s.dots}>
                {tonight.seats.map((seat, i) => (
                  <i key={i} data-mark={seat.mark} />
                ))}
              </span>
            </div>
            <div className={`${s.ln} ${s.m}`}>
              <span className={s.el}>
                <Parts parts={seatParts(tonight.counts)} empty={`no games ${words.during}`} />
              </span>
            </div>
            <div className={`${s.ln} ${s.m}`}>
              {/* A matchup of one lineup day has no score of the day's own: the row has it already */}
              {cats || !today || cells.length === 1 || today.your_points == null || today.opponent_points == null ? (
                <span>
                  <b>{seatsPlaying(tonight.counts)}</b> of {seatsTotal(tonight.counts)} seats play
                </span>
              ) : (
                <span>
                  {words.day.toLowerCase()}{" "}
                  <b>
                    {today.your_points.toFixed(1)} – {today.opponent_points.toFixed(1)}
                  </b>{" "}
                  <span className={today.your_points >= today.opponent_points ? s.upText : s.downText}>{signed(today.your_points - today.opponent_points)}</span>
                </span>
              )}
            </div>
            <div className={`${s.ln} ${s.m}`}>
              <span className={s.el}>
                {lock != null && lock > now ? (
                  <>
                    next lock <b>{localClockAhead(lock, now, { tz })}</b>
                  </>
                ) : tipsAfterLock(tonight, now) ? (
                  `more starters ${words.start} later`
                ) : seatsPlaying(tonight.counts) ? (
                  `every game has ${words.started}`
                ) : (
                  ""
                )}
              </span>
            </div>
          </>
        ) : (
          <div className={`${s.ln} ${s.m}`}>
            <span className={s.el}>{words.during} could not be read</span>
          </div>
        )}
      </div>

      <span className={s.go}>
        <DoorMarks team={team} doors={doors} from={strip} dimeFrom={() => rowEl(team.team_id)} />
      </span>
    </div>
  );
}

// ---- a team's card on a phone: slide it right for its Week desk, left for Dime

const SLIDE_OPEN = 76;
const SLIDE_MAX = 112;

function TeamCard({ team, last, now, tz, games, doors, onPick }: Omit<RowProps, "picked" | "demo" | "guest">) {
  const { dime } = useSport().does;
  // Left is Dime's door, on a team it runs
  const reachOf = (x: number) => Math.max(dime ? -SLIDE_MAX : 0, Math.min(SLIDE_MAX, x));
  const row = rowSay(team, last, now, tz, games);
  const m = team.matchup;
  const cats = team.scoring_format === "categories";
  const card = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; id: number; sliding: boolean } | null>(null);
  const slid = useRef(false);
  const [dx, setDx] = useState(0);
  const [settling, setSettling] = useState(false);

  /** Ends the slide of the pointer that began it, measured where that pointer let go. */
  const end = (e: React.PointerEvent, commit: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.sliding) return;
    slid.current = true;
    setSettling(true);
    const reach = reachOf(e.clientX - d.x);
    setDx(0);
    if (!commit) return;
    if (reach >= SLIDE_OPEN) doors.week(team, card.current);
    else if (reach <= -SLIDE_OPEN) doors.dime(team, card.current, null);
  };

  return (
    <div className={s.slide}>
      <span className={s.under} data-side="week" aria-hidden style={{ opacity: dx > 0 ? 1 : 0 }}>
        <CalendarDays size={16} /> Week
      </span>
      <span className={s.under} data-side="dime" aria-hidden style={{ opacity: dx < 0 ? 1 : 0 }}>
        Dime <MessagesSquare size={16} />
      </span>
      <button
        ref={card}
        id={`home-card-${team.team_id}`}
        type="button"
        className={s.card}
        data-state={team.state}
        data-settling={settling}
        style={{ ...edgeStyle(team), transform: dx ? `translateX(${dx}px)` : undefined }}
        aria-label={`${team.team_name}: ${STATE_WORD[team.state]}. ${row.say}${row.diff ? ` (${diffWords(row.diff)})` : ""} Opens the team. Slide right for its Week desk${dime ? ", left for Dime" : ""}.`}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          // A second finger does not take over a slide under way
          if (drag.current?.sliding) return;
          drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, sliding: false };
          slid.current = false;
          setSettling(false);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const mx = e.clientX - d.x;
          const my = e.clientY - d.y;
          if (!d.sliding) {
            if (Math.abs(mx) < 10 || Math.abs(mx) < Math.abs(my) * 1.2) return;
            d.sliding = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setDx(reachOf(mx));
        }}
        onPointerUp={(e) => end(e, true)}
        onPointerCancel={(e) => end(e, false)}
        onTransitionEnd={() => setSettling(false)}
        onClick={(e) => {
          // The click that ends a slide is the slide's, not a tap
          if (slid.current) {
            slid.current = false;
            e.preventDefault();
            return;
          }
          onPick(team, true);
        }}
      >
        <div className={s.r1}>
          <span className={s.name}>{team.team_name}</span>
          <Score team={team} />
        </div>
        <div className={s.r2}>
          <StateChip team={team} />
          {row.whenText ? <span className={s.el}>{row.whenText}</span> : null}
          {m?.win_chance != null ? (
            <span className={s.push} style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <WinBar chance={m.win_chance} width={50} />
              <span>{Math.round(m.win_chance * 100)}%</span>
            </span>
          ) : cats ? (
            <span className={s.push}>categories</span>
          ) : null}
        </div>
        {row.diff ? (
          // The card is one control, so its players open nothing here: the team's page has their doors
          <div className={s.r3} data-rows="true">
            <MoveRows rows={row.diff.rows} date={team.nba_date} tz={tz} size="line" max={ROW_LINES} linked={false} />
            {/* A line left over takes what no row says (the add's open seat, the full roster), as the team's row does */}
            {row.diff.rows.length < ROW_LINES && row.diff.note ? <span className={`${s.mvNote} ${s.mvNoteLine}`}>{row.diff.note}</span> : null}
          </div>
        ) : (
          <div className={s.r3}>{row.say}</div>
        )}
      </button>
    </div>
  );
}

// ---- the board

interface BoardProps {
  data: TeamsOverviewData;
  /** The picked team's id. */
  picked: number | null;
  lasts: Map<number, LastCheckin>;
  now: number;
  tz: string;
  demo: boolean;
  guest: boolean;
  /** The night's games by NBA team. */
  games: Map<string, MoveGame> | null;
  doors: Doors;
  /** `open`: the pick came from a click or tap, which also opens the team's page where the page takes the screen. */
  onPick: (team: TeamOverview, open: boolean) => void;
}

/** The strip of what stands across the teams. Outside the body, above the rows and the picked team's page. */
export function HomeTape({ data, now, tz, ...severity }: { data: TeamsOverviewData; now: number; tz: string } & Omit<SeverityProps, "data" | "words" | "now" | "tz">) {
  return <TapeStrip data={data} tape={tapeOf(data, now)} now={now} tz={tz} severity={severity} />;
}

export function Board({ data, picked, lasts, now, tz, demo, guest, games, doors, onPick }: BoardProps) {
  const tape = tapeOf(data, now);
  const line: string[] = [];
  if (tape.ahead || tape.behind) line.push(`${tape.ahead} ahead`, `${tape.behind} behind`);
  if (tape.nextLockAt != null) line.push(`next lock ${localClockAhead(tape.nextLockAt, now, { tz })}`);
  const addHref = guest ? "/sign-up" : demo ? `${ACCOUNT.href}?demo` : `${ACCOUNT.href}?add`;
  return (
    <section className={s.board} aria-label="Your teams">
      <div className={s.head}>
        <span className={dk.label}>Team</span>
        <span className={dk.label}>This week</span>
        <span className={dk.label}>
          Status <span className={s.headNote}>most pressing first</span>
        </span>
        <span className={`${dk.label} ${s.headTonight}`}>{tape.words.now}</span>
      </div>
      {data.teams.map((team) => (
        <SportProvider key={team.team_id} sport={team.sport}>
          <TeamRow team={team} demo={demo} guest={guest} picked={team.team_id === picked} last={lasts.get(team.team_id)} now={now} tz={tz} games={games} doors={doors} onPick={onPick} />
        </SportProvider>
      ))}
      <div className={s.addRow}>
        <Link href={addHref}>
          <span className={dk.mono}>+</span> {guest ? "Make an account to add a team" : "Add a team"}
        </Link>
        <span className={s.legend}>
          {/* tonight's seat marks, where the rows show them */}
          <span className={s.keySeats}>
            {(
              [
                ["live", "live"],
                ["later", "to come"],
                ["questionable", "questionable"],
                ["out", "out"],
                ["idle", "no game"],
              ] as const
            ).map(([mark, word]) => (
              <span key={mark} className={s.key}>
                <span className={s.dots}>
                  <i data-mark={mark} />
                </span>
                {word}
              </span>
            ))}
          </span>
          <span className={s.key}>week: each day&apos;s margin, then your games v theirs</span>
          <span className={s.key}>
            <span className={s.edgeKey} aria-hidden />
            edge: chance to win the week
          </span>
        </span>
      </div>

      <div className={s.cards}>
        <div className={s.verdictCard}>
          <span className={dk.label}>Right now · {localWeekdayTime(now, { tz })}</span>
          <Severity data={data} words={tape.words} picked={picked} now={now} tz={tz} onJump={(t) => onPick(t, true)} hint={doors.hint} />
          {line.length ? (
            <div className={s.m} style={{ marginTop: 7 }}>
              {line.join(" · ")}
            </div>
          ) : null}
        </div>
        {data.teams.map((team) => (
          <SportProvider key={team.team_id} sport={team.sport}>
            <TeamCard team={team} last={lasts.get(team.team_id)} now={now} tz={tz} games={games} doors={doors} onPick={onPick} />
          </SportProvider>
        ))}
        <div className={s.quiet} style={{ padding: "12px 16px" }}>
          Tap a team for its page. Slide it right for its Week desk{data.teams.some((t) => sportOf(t.sport).does.dime) ? ", left for Dime" : ""}.
        </div>
        <Link href={addHref} className={s.cardAdd}>
          <span className={dk.mono}>+</span> {guest ? "Make an account to add a team" : "Add a team"}
        </Link>
      </div>
      <Credit sports={data.teams.map((t) => t.sport)} under />
    </section>
  );
}
