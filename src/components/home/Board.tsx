"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, MessagesSquare } from "lucide-react";
import dk from "@/components/desk/desk.module.css";
import { ACCOUNT } from "@cv/core/desks/desk/routes";
import { Credit } from "@/components/desk/Credit";
import { SportProvider, useSport } from "@cv/core/desks/desk/useSport";
import { ROW_LINES, TIER_LABEL, checkinWhen, plural, rowSay, scoreParts, seasonLines, tierHint, tierSub, whole, type RowSay } from "@cv/core/desks/home/say";
import { signed } from "@cv/core/desks/week/format";
import {
  STATE_WORD,
  chanceText,
  edgeColor,
  edgeOf,
  leadMove,
  moreItems,
  nextWord,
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
} from "@cv/core/lib/home";
import { diffWords, type MoveGame } from "@cv/core/lib/home-moves";
import { localClockAhead, localWeekdayTime } from "@cv/core/lib/local-time";
import { sportOf, type SportWords } from "@cv/core/lib/sports";
import type { TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";
import { MoveRows } from "./MoveRows";
import { DoorMarks, Parts, stageHint, type Doors } from "./TeamSide";
import s from "./home.module.css";

/** A team's row, and the week strip in it: what grows into the desk the row opens. */
export const rowEl = (teamId: number) => document.getElementById(`home-row-${teamId}`);
export const weekEl = (teamId: number) => document.getElementById(`home-week-${teamId}`) ?? rowEl(teamId);
/** The team as it is on screen: its card where cards take the rows' place, else its row. */
export const teamEl = (teamId: number) => {
  const card = document.getElementById(`home-card-${teamId}`);
  return card && card.getClientRects().length ? card : rowEl(teamId);
};

/** When its move has to be made, "before 5:30 PM in 48 min", or the quiet words of a team that needs nothing. */
function When({ row }: { row: RowSay }) {
  if (row.before) {
    return (
      <span className={s.el}>
        <b className={s.t1}>{row.before}</b> <span>{row.until}</span>
      </span>
    );
  }
  return row.quiet ? <span className={s.el}>{row.quiet}</span> : null;
}

function StateChip({ team }: { team: TeamOverview }) {
  return (
    <span className={s.st} data-state={team.state}>
      {team.state === "autopilot" ? <span className={dk.spectrumText}>{STATE_WORD.autopilot}</span> : STATE_WORD[team.state]}
    </span>
  );
}

function Score({ team }: { team: TeamOverview }) {
  const score = scoreParts(team);
  if (!score) return <span className={s.t3}>no matchup</span>;
  const live = (team.tonight?.counts.live ?? 0) > 0;
  return (
    <span className={s.score}>
      {live ? <span className={dk.liveDot} /> : null}
      <b>{score.you}</b> <span className={s.t3}>–</span> {score.opp}
      {score.ties ? (
        <>
          {" "}
          <span className={s.t3}>–</span> {score.ties}
        </>
      ) : null}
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
          <When row={row} />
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
          {row.before ?? row.quiet ? <span className={s.el}>{row.before ?? row.quiet}</span> : null}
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
