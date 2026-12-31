"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, MessagesSquare } from "lucide-react";
import dk from "@/components/desk/desk.module.css";
import { pts, shortName, signed } from "@cv/core/desks/week/format";
import { ordinal } from "@cv/core/lib/draft-recap";
import { COVER_WORD, STATE_WORD, benchPlaying, nextWord, stageable, untilText, type CountPart, type Duel, type DuelCell, type LastCheckin } from "@cv/core/lib/home";
import { ACTIVITY_DAYS_OPEN, activityDays, linesIn } from "@cv/core/lib/home-activity";
import { diffWords, moveDiff, type MoveGame } from "@cv/core/lib/home-moves";
import { localClock, localClockAhead, localDate, localizeProseClocks, localWeekdayTime } from "@cv/core/lib/local-time";
import type { TeamActivityData } from "@cv/core/types/team-activity";
import type { AutomationLevel, OverviewItem, TeamOverview } from "@cv/core/types/team-overview";
import { Credit } from "@/components/desk/Credit";
import { PlayerLink } from "@/components/desk/PlayerLink";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { MoveRows } from "./MoveRows";
import s from "./home.module.css";

/** A team's doors: its Week desk, the Week desk with one of its moves in the tray, and Dime. `from` is what grows into the desk. */
export interface Doors {
  week: (team: TeamOverview, from: HTMLElement | null) => void;
  /**
   * Opens the Week desk with this move staged in its tray. Nothing is sent from here. Null while the numbers
   * on screen are the last visit's: a move may be gone since, so it waits for the current ones.
   */
  stage: ((team: TeamOverview, item: OverviewItem, from: HTMLElement | null) => void) | null;
  dime: (team: TeamOverview, from: HTMLElement | null, conversationId?: number | null) => void;
  /** What the mark under the pointer opens, for the status line; null when the pointer leaves. */
  hint: (text: string | null) => void;
}

const LEVEL_WORD: Record<AutomationLevel, string> = { off: "Off", notify: "Notify", act: "Act", ai: "AI" };

/** The Week and Dime marks (Dime's on a team whose sport it does): at a row's end, and in the header of a team's page on a phone. */
export function DoorMarks({
  team,
  doors,
  from,
  dimeFrom = from,
  large = false,
}: {
  team: TeamOverview;
  doors: Doors;
  /** What grows into the Week desk. */
  from: () => HTMLElement | null;
  /** What grows into Dime, when it is not the same thing. */
  dimeFrom?: () => HTMLElement | null;
  large?: boolean;
}) {
  const mark = (label: string, open: () => void, icon: React.ReactNode) => (
    <button
      type="button"
      className={s.goBtn}
      data-size={large ? "lg" : undefined}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        open();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onMouseEnter={() => doors.hint(label)}
      onMouseLeave={() => doors.hint(null)}
      onFocus={() => doors.hint(label)}
      onBlur={() => doors.hint(null)}
    >
      {icon}
    </button>
  );
  const size = large ? 16 : 13;
  const { dime } = useSport().does;
  return (
    <>
      {mark(`Opens ${team.team_name} in the Week desk`, () => doors.week(team, from()), <CalendarDays size={size} />)}
      {dime ? mark(`Opens Dime on ${team.team_name}`, () => doors.dime(team, dimeFrom()), <MessagesSquare size={size} />) : null}
    </>
  );
}

export function Parts({ parts, empty }: { parts: CountPart[]; empty: string }) {
  if (!parts.length) return <span>{empty}</span>;
  return (
    <span>
      {parts.map((p, i) => (
        <span key={p.word}>
          {i ? " · " : ""}
          <span className={p.tone === "down" ? s.downText : p.tone === "warn" ? s.warnText : undefined}>
            <b>{p.n}</b> {p.word}
          </span>
        </span>
      ))}
    </span>
  );
}

function cellValue(c: DuelCell | null, date: string | null, gameTime: ReturnType<typeof useGameTime>): string {
  if (!c) return "";
  if (c.mark === "live" || c.mark === "final") return c.points != null ? c.points.toFixed(1) : c.mark;
  if (c.mark === "out") return "OUT";
  if (c.mark === "later" || c.mark === "questionable") return c.tipEt ? gameTime(c.tipEt, c.tipDate ?? date) : "plays";
  return "–";
}

function DuelView({ team, duel, loading, hint }: { team: TeamOverview; duel: Duel; loading: boolean; hint: (text: string | null) => void }) {
  const sport = useSport();
  const { during } = sport.words;
  const gameTime = useGameTime();
  const points = team.scoring_format !== "categories";
  const opp = duel.opp;
  const d = opp ? duel.you.points - opp.points : 0;
  const playing = benchPlaying(duel.bench.you);
  const first = playing[0];
  const oppPlaying = benchPlaying(duel.bench.opp).length;
  return (
    <>
      <div className={s.dh}>
        <div className={s.dside}>
          <span className={s.dname}>{team.team_name}</span>
          {points ? <span className={s.dbig}>{duel.you.points.toFixed(1)}</span> : null}
        </div>
        {points && opp ? (
          <span className={s.margin} data-tone={Math.abs(d) < 0.05 ? "even" : d > 0 ? "up" : "down"}>
            {signed(d)}
          </span>
        ) : (
          <span />
        )}
        <div className={s.dside} data-mirror="true">
          <span className={s.dname}>{team.matchup?.opponent_name ?? "Opponent"}</span>
          {points ? <span className={s.dbig}>{opp ? opp.points.toFixed(1) : "—"}</span> : null}
        </div>
      </div>
      <div className={`${s.dparts} ${s.m}`}>
        <Parts parts={duel.you.parts} empty={`no games ${during}`} />
        <span>{opp ? <Parts parts={opp.parts} empty={`no games ${during}`} /> : loading ? "reading their lineup…" : "their lineup could not be read"}</span>
      </div>
      {duel.rows.map((r) => (
        <div key={r.key} className={s.du} data-weekly={sport.weekly ? "true" : undefined}>
          {r.you && r.you.mark !== "empty" ? (
            <PlayerLink nbaId={r.you.nbaId} className={s.dn} data-mark={r.you.mark} name={r.you.name} hint={hint}>
              {shortName(r.you.name)}
            </PlayerLink>
          ) : (
            <span className={s.dn} data-mark={r.you?.mark}>
              {r.you ? shortName(r.you.name) : ""}
            </span>
          )}
          <span className={s.dv} data-mark={r.you?.mark}>
            {cellValue(r.you, team.nba_date, gameTime)}
          </span>
          <span className={s.dsp}>
            <span className={s.slot}>{r.slot}</span>
          </span>
          <span className={s.dv} data-mirror="true" data-mark={r.opp?.mark}>
            {cellValue(r.opp, team.nba_date, gameTime)}
          </span>
          {r.opp ? (
            <PlayerLink nbaId={r.opp.nbaId} className={s.dn} data-mirror="true" data-mark={r.opp.mark} name={r.opp.name} hint={hint}>
              {shortName(r.opp.name)}
            </PlayerLink>
          ) : (
            <span className={s.dn} data-mirror="true" />
          )}
        </div>
      ))}
      <div className={s.dbe}>
        <span>Bench</span>
        <b>{duel.bench.you.length}</b>
        {first ? (
          <span className={s.accentText}>
            · {shortName(first.name).replace(/^.\. /, "")} {first.mark === "live" || first.mark === "final" ? first.mark : `plays ${first.tipEt ? gameTime(first.tipEt, first.tipDate ?? team.nba_date) : during}`}
            {playing.length > 1 ? `, +${playing.length - 1}` : ""}
          </span>
        ) : duel.bench.you.length ? (
          <span>· none play</span>
        ) : null}
        <span className={s.push}>
          {opp ? (
            <>
              <b>{duel.bench.opp.length}</b> · {oppPlaying} play
            </>
          ) : null}
        </span>
      </div>
    </>
  );
}

/** Stages one of the team's moves in its Week desk. Shut, and in its place, while the numbers are the last visit's. */
export function StageDoor({ team, item, doors, from, className = "" }: { team: TeamOverview; item: OverviewItem; doors: Doors; from: () => HTMLElement | null; className?: string }) {
  const { stage } = doors;
  const say = stage
    ? `Opens ${team.team_name} in the Week desk with this move in the tray. Nothing is sent until you send it there.`
    : "This move waits for the current numbers.";
  return (
    <button
      type="button"
      className={`${s.door} ${className}`}
      // Not `disabled`: it keeps its place in the tab order for the second or two this lasts, and can say why
      aria-disabled={!stage}
      onClick={(e) => {
        e.stopPropagation();
        stage?.(team, item, from());
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onMouseEnter={() => doors.hint(say)}
      onMouseLeave={() => doors.hint(null)}
      onFocus={() => doors.hint(say)}
      onBlur={() => doors.hint(null)}
    >
      Stage in Week <ChevronRight size={11} />
    </button>
  );
}

/**
 * One of today's moves as a diff of its players: who comes in, who goes out, and in grey who only
 * changes slot. Over it, only what a glance needs: its deadline when it has one, or what is set to
 * make it. The move's own sentence stays for a screen reader.
 */
function ItemRow({ team, item, now, tz, games, doors, from }: { team: TeamOverview; item: OverviewItem; now: number; tz: string; games: Map<string, MoveGame> | null; doors: Doors; from: () => HTMLElement | null }) {
  const deadline = item.deadline_at ? Date.parse(item.deadline_at) : null;
  const until = deadline != null ? untilText(deadline - now) : null;
  const diff = useMemo(() => moveDiff(item.action, team, games), [item.action, team, games]);
  const covered = item.standing === "covered";
  const standing = item.standing === "covered" ? "Covered" : STATE_WORD[item.standing];
  return (
    <div className={s.item} role="group" aria-label={`${standing}: ${item.action.title}${diff.rows.length ? ` (${diffWords(diff)})` : ""}`}>
      {covered && item.covered_by ? (
        <div className={`${s.itemTop} ${s.m}`}>{COVER_WORD[item.covered_by]} is set to make it</div>
      ) : deadline != null ? (
        <div className={`${s.itemTop} ${s.m}`} data-standing={item.standing}>
          <b>before {localClockAhead(deadline, now, { tz })}</b>
          {` · ${until ?? "passed"}`}
        </div>
      ) : null}
      {diff.rows.length ? (
        <div className={s.mvList}>
          <MoveRows rows={diff.rows} date={team.nba_date} tz={tz} size="full" hint={doors.hint} />
          {diff.note ? <span className={s.mvNote}>{diff.note}</span> : null}
        </div>
      ) : (
        // A move with no player to show: its sentence is all there is
        <span className={s.itemSay}>{item.action.title}</span>
      )}
      {stageable(team, item) ? <StageDoor team={team} item={item} doors={doors} from={from} className={s.itemDoor} /> : null}
    </div>
  );
}

/** A team's activity log as the page has it: the read, or why there is none to show. */
export interface ActivityRead {
  data: TeamActivityData | null;
  /** The first read is still out. */
  loading: boolean;
}

/**
 * What was done on the team, and by what: its own log, by the viewer's day. The two newest days
 * with anything in them are open; the rest of the week waits behind one press.
 */
function Activity({ team, activity, now, tz, doors, from }: { team: TeamOverview; activity: ActivityRead; now: number; tz: string; doors: Doors; from: () => HTMLElement | null }) {
  const [all, setAll] = useState(false);
  // The bands only move when the viewer's day does
  const today = localDate(now, tz);
  const entries = activity.data?.entries;
  const days = useMemo(() => activityDays(entries, today, tz), [entries, today, tz]);
  const shown = all ? days : days.slice(0, ACTIVITY_DAYS_OPEN);
  const hidden = linesIn(days) - linesIn(shown);
  return (
    <div className={s.sec}>
      <div className={s.secHead}>
        <span className={dk.label}>Activity</span>
        <span className={dk.sub}>what was done on this team, and by what</span>
      </div>
      {!activity.data ? (
        <span className={s.quiet}>{activity.loading ? "Reading the log…" : "This team's log could not be read."}</span>
      ) : !days.length ? (
        <span className={s.quiet}>Nothing was done on this team in the last week.</span>
      ) : (
        <>
          {shown.map((day) => (
            <div key={day.date} className={s.actDay} role="group" aria-label={day.label}>
              <div className={s.actBand}>{day.label}</div>
              {day.lines.map((line) => (
                <div key={line.id} className={s.act} data-tone={line.tone}>
                  <span className={s.actAt}>{localClock(line.at, { tz })}</span>
                  <div className={s.actBody}>
                    <div className={s.actWho}>
                      <i className={s.actDot} aria-hidden="true" />
                      {line.by === "dime" ? <span className={dk.spectrumText}>{line.who}</span> : <span>{line.who}</span>}
                      {line.conversationId != null ? (
                        <button type="button" className={`${s.door} ${s.push}`} onClick={() => doors.dime(team, from(), line.conversationId)}>
                          check-in <ChevronRight size={11} />
                        </button>
                      ) : null}
                    </div>
                    <span className={s.actSay}>{line.say}</span>
                    {line.why ? <span className={s.actWhy}>{line.why}</span> : null}
                  </div>
                </div>
              ))}
            </div>
          ))}
          {hidden ? (
            <button type="button" className={`${s.door} ${s.actMore}`} onClick={() => setAll(true)}>
              {hidden} earlier this week <ChevronDown size={11} />
            </button>
          ) : null}
          {activity.data.more && !hidden ? <span className={`${s.quiet} ${s.actMore}`}>The week held more than this. The oldest entries are not shown.</span> : null}
        </>
      )}
      {/* The log is Court Vision's own rows either way; only ESPN's side is missing */}
      {activity.data?.espn_read === false ? (
        <span className={`${s.quiet} ${s.actMore}`}>ESPN couldn&apos;t be read just now, so a move made on ESPN itself may be missing here.</span>
      ) : null}
    </div>
  );
}

interface TeamSideProps {
  team: TeamOverview;
  duel: Duel | null;
  duelLoading: boolean;
  /** The team's log; null where there is none to read (the read isn't there yet). */
  activity: ActivityRead | null;
  last: LastCheckin | undefined;
  now: number;
  tz: string;
  guest: boolean;
  /** The night's games by NBA team: where a free agent a move picks up plays. */
  games: Map<string, MoveGame> | null;
  doors: Doors;
  onBack: () => void;
}

/** The picked team's own page: tonight's matchup roster against roster, its automations, and today's moves. */
export function TeamSide({ team, duel, duelLoading, activity, last, now, tz, guest, games, doors, onBack }: TeamSideProps) {
  const { words, does } = useSport();
  // What an account's team starts out with would show here, but nothing runs for a guest, nor in a sport with no automations yet
  const a = guest || !does.automation ? null : team.automation;
  const m = team.matchup;
  const cats = team.scoring_format === "categories";
  const margin = m ? m.your_score - m.opponent_score : 0;
  const levels: Array<[string, AutomationLevel]> = a
    ? [
        ["Lineup", a.lineup],
        ["Late scratches", a.late_scratch],
        ["Lanes", a.lanes],
        ["Daily actions", a.daily_actions],
      ]
    : [];
  const self = () => document.getElementById("home-team-page");
  return (
    <aside id="home-team-page" className={s.side} aria-label={team.team_name} tabIndex={-1}>
      <div className={s.sideHead}>
        <button type="button" className={s.back} onClick={onBack} aria-label="Back to every team">
          <ChevronLeft size={14} /> Home
        </button>
        <b>{team.team_name}</b>
        <span className={dk.sub}>{team.season?.standing ? `${ordinal(team.season.standing)} of ${team.season.teams}` : (team.league_name ?? "")}</span>
        <span className={s.sideDoors}>
          <DoorMarks team={team} doors={doors} from={self} large />
        </span>
      </div>

      {m ? (
        <div className={s.tscore}>
          <div className={s.tbig}>
            {cats
              ? `${m.categories?.wins ?? 0} – ${m.categories?.losses ?? 0}${m.categories?.ties ? ` – ${m.categories.ties}` : ""}`
              : `${pts(m.your_score)} – ${pts(m.opponent_score)}`}
            {!cats ? (
              <span className={s.margin} data-tone={Math.abs(margin) < 0.05 ? "even" : margin > 0 ? "up" : "down"}>
                {signed(margin)}
              </span>
            ) : null}
          </div>
          <div className={s.m} style={{ marginTop: 6 }}>
            {m.win_chance != null ? `${Math.round(m.win_chance * 100)}% · ` : ""}
            {cats
              ? "categories · "
              : m.your_projected != null && m.opponent_projected != null
                ? `proj ${Math.round(m.your_projected).toLocaleString("en-US")}–${Math.round(m.opponent_projected).toLocaleString("en-US")} · `
                : ""}
            vs {m.opponent_name}
          </div>
        </div>
      ) : null}

      <div className={s.sec}>
        <div className={s.secHead}>
          <span className={dk.label}>Matchup · {words.during}</span>
          {team.tonight?.next_lock_at && Date.parse(team.tonight.next_lock_at) > now ? (
            <span className={dk.sub}>next lock {localClockAhead(Date.parse(team.tonight.next_lock_at), now, { tz })}</span>
          ) : null}
        </div>
        {duel ? <DuelView team={team} duel={duel} loading={duelLoading} hint={doors.hint} /> : <span className={s.quiet}>{team.error?.message ?? `${words.now}'s lineup could not be read.`}</span>}
        {levels.length ? (
          <div className={s.chips}>
            {a?.autopilot ? (
              <span className={s.chipOl}>
                <span className={dk.spectrumText}>Autopilot</span>
              </span>
            ) : null}
            {levels
              .filter(([, level]) => level !== "off")
              .map(([name, level]) => (
                <span key={name} className={s.chipOl}>
                  {name} · <span className={level === "notify" ? s.warnText : undefined}>{LEVEL_WORD[level]}</span>
                </span>
              ))}
            {levels.every(([, level]) => level === "off") ? <span className={s.chipOl}>No automation on this team</span> : null}
          </div>
        ) : null}
      </div>

      <div className={s.sec}>
        <div className={s.secHead}>
          <span className={dk.label}>{words.day}</span>
          <span className={dk.sub}>what stands on this team</span>
        </div>
        {team.items.length ? (
          team.items.map((item) => <ItemRow key={item.action.id} team={team} item={item} now={now} tz={tz} games={games} doors={doors} from={self} />)
        ) : (
          <span className={s.quiet}>{team.state === "cant_read" ? "Nothing can be planned until the team reads again." : "Nothing to do."}</span>
        )}
        {last ? (
          <div className={s.item}>
            <div className={s.itemTop}>
              <span className={s.st} data-state="autopilot">
                <span className={dk.spectrumText}>Dime</span>
              </span>
              <span className={s.m}>checked in {localWeekdayTime(Date.parse(last.at), { tz })}</span>
              <button type="button" className={`${s.door} ${s.push}`} onClick={() => doors.dime(team, self(), last.conversationId)}>
                check-in <ChevronRight size={11} />
              </button>
            </div>
            <span className={s.itemDet}>{localizeProseClocks(last.title, team.nba_date, { tz })}</span>
          </div>
        ) : null}
        {team.next ? (
          <div className={s.m} style={{ marginTop: 10 }}>
            next <b>{nextWord(team.next)}</b> {localWeekdayTime(Date.parse(team.next.at), { tz })} · {team.next.label}
          </div>
        ) : null}
      </div>

      {activity ? <Activity team={team} activity={activity} now={now} tz={tz} doors={doors} from={self} /> : null}
      <Credit under />
    </aside>
  );
}
