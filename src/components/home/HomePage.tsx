"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { DeskBar, DeskStatus } from "@/components/desk/DeskBar";
import type { Reread } from "@/components/desk/RefreshButton";
import { ACCOUNT, AI_DESK, HOME_DESK, WEEK_DESK, deskHref } from "@cv/core/desks/desk/routes";
import { Credit } from "@/components/desk/Credit";
import { SportProvider } from "@cv/core/desks/desk/useSport";
import { useDeskTheme } from "@/components/desk/useDeskTheme";
import { SignedOut } from "@/components/guest/SignedOut";
import { useAiCheckinsQuery, useAiUsageQuery } from "@cv/core/hooks/useAi";
import { useGamesOnDateQuery } from "@cv/core/hooks/useGames";
import { useLastVisitHome } from "@/hooks/useLastVisit";
import { useLiveMatchupQuery } from "@cv/core/hooks/useMatchup";
import { useNow } from "@cv/core/hooks/useNow";
import { useTeamActivityQuery } from "@cv/core/hooks/useTeamActivity";
import { useTeamsOverviewQuery } from "@cv/core/hooks/useTeamsOverview";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { toApiError, userMessage } from "@cv/core/lib/api-error";
import { zoomTo } from "@/lib/desk-zoom";
import { duelOf, latestCheckins, leadMove, nextNeeding, type Duel, type LastCheckin } from "@cv/core/lib/home";
import { gamesOf, type MoveGame } from "@cv/core/lib/home-moves";
import { demoActivity } from "@cv/core/lib/home-activity-demo";
import { HOME_DEMO_CHECKINS, HOME_DEMO_NOW, HOME_DEMO_SLATE, demoLiveMatchup, homeDemo } from "@cv/core/lib/home-demo";
import { isOld } from "@/lib/last-visit";
import { localClockBack } from "@cv/core/lib/local-time";
import { DEMO_TEAMS } from "@cv/core/lib/demo-team";
import { sportOf, type SportKey } from "@cv/core/lib/sports";
import { useViewer } from "@cv/core/lib/viewer";
import { useDimeAsk } from "@cv/core/stores/useDimeAsk";
import { useUIStore } from "@cv/core/stores/useUIStore";
import { useWeekStage } from "@cv/core/stores/useWeekStage";
import type { TeamOverview, TeamsOverviewData } from "@cv/core/types/team-overview";
import { Board, HomeTape, rowEl, teamEl, weekEl } from "./Board";
import { useTerminalPage, type PageContext } from "@/components/desk/useTerminal";
import { LastVisitGuard } from "./LastVisit";
import { TeamSide, type ActivityRead, type Doors } from "./TeamSide";
import dk from "@/components/desk/desk.module.css";
import s from "./home.module.css";

/** Not on a team whose sport Dime doesn't do yet. */
const DIME_KEY: [string, string] = ["D", "ask Dime"];
const KEYS: Array<[string, string]> = [
  ["↑↓", "team"],
  ["⏎", "open its Week"],
  DIME_KEY,
  ["N", "next that needs you"],
  ["T", "theme"],
];
/** Where the team's page takes the rows' place, Space opens it (beside the rows it is always there). */
const KEYS_NARROW: Array<[string, string]> = [KEYS[0], ["Space", "its page"], ...KEYS.slice(1)];
/** Only while the picked team has a move to stage: it goes to the Week desk's tray, where it is sent. */
const STAGE_KEY: [string, string] = ["S", "stage its move in Week"];
const withStage = (keys: Array<[string, string]>): Array<[string, string]> => {
  const at = keys.findIndex(([k]) => k === "⏎") + 1;
  return [...keys.slice(0, at), STAGE_KEY, ...keys.slice(at)];
};

/** Below this the picked team's page takes the screen in the rows' place (home.module.css). */
const NARROW = "(max-width: 1179.98px)";

function useNarrow(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const mq = window.matchMedia(NARROW);
      mq.addEventListener("change", changed);
      return () => mq.removeEventListener("change", changed);
    },
    () => window.matchMedia(NARROW).matches,
    () => false
  );
}

const NO_TEAMS: TeamOverview[] = [];

// ---------------------------------------------------------------------------
// The desk's model: the live account, or the demo's sample teams
// ---------------------------------------------------------------------------

interface DuelRead {
  duel: Duel | null;
  /** The opponent's lineup is still being read. */
  loading: boolean;
}

interface HomeModel {
  /** The sport the sample teams were opened on; null for the account's own. */
  demo: SportKey | null;
  /** Looking without an account: one team, nothing on it runs by itself, and there is no Account desk to send them to. */
  guest: boolean;
  status: "signed-out" | "loading" | "error" | "ready";
  message: string | null;
  data: TeamsOverviewData | null;
  /** What is shown is the last visit's: this one's first read isn't in yet. */
  kept: boolean;
  /** A read is under way behind what is shown. */
  fetching: boolean;
  /** What is shown is old enough to say so while it is read again: the last visit's, or a tab's that was left alone. */
  syncing: boolean;
  /** The last read failed; what is shown is the one before it. */
  stale: boolean;
  refetch: Reread;
  now: number;
  /** Each team's last check-in by Dime. */
  lasts: Map<number, LastCheckin>;
  /** Dime answers on this account: the ask line asks it. */
  dime: boolean;
  /** The picked team's id: the team every desk is on. */
  picked: number | null;
  pick: (teamId: number) => void;
  /** Tonight's matchup for the picked team, seat against seat. */
  useDuel: (team: TeamOverview | null) => DuelRead;
  /** The picked team's own log; null where there is none to read. */
  useActivity: (team: TeamOverview | null) => ActivityRead | null;
  /** The night's games by NBA team, for a free agent a move picks up; null until the slate is read. */
  useGames: (date: string) => Map<string, MoveGame> | null;
}

/** The day's games are read by date: one the team's own lineup day names, in a sport that has them. */
const hasSlate = (team: TeamOverview): boolean => sportOf(team.sport).does.slate;

/** The picked team's opponent comes from the Week desk's live matchup read, the tips from the day's slate. */
function useLiveDuel(team: TeamOverview | null): DuelRead {
  const live = useLiveMatchupQuery(team?.tonight && team.matchup ? team.team_id : null);
  const slate = useGamesOnDateQuery(team && hasSlate(team) ? (team.nba_date ?? "") : "");
  const duel = useMemo(() => (team ? duelOf(team, live.data, slate.data) : null), [team, live.data, slate.data]);
  // Pending, not loading: with the last visit's teams on screen the read waits for Clerk before it starts
  return { duel, loading: live.isPending && !!team?.tonight && !!team.matchup };
}

/**
 * The picked team's log. An API that doesn't have the read yet (a page deployed ahead of it)
 * answers 404: the page then shows no log at all instead of a failure that isn't the team's.
 */
function useLiveActivity(team: TeamOverview | null): ActivityRead | null {
  const read = useTeamActivityQuery(team?.team_id ?? null);
  if (!read.data && read.error && toApiError(read.error).status === 404) return null;
  return { data: read.data ?? null, loading: read.isPending };
}

/** The same slate the picked team's matchup reads: one request between them. */
function useLiveGames(date: string): Map<string, MoveGame> | null {
  const slate = useGamesOnDateQuery(date);
  return useMemo(() => (slate.data ? gamesOf(slate.data) : null), [slate.data]);
}

function useLiveHome(): HomeModel {
  const { isLoaded, isSignedIn, guest } = useViewer();
  const overview = useTeamsOverviewQuery();
  const usage = useAiUsageQuery();
  const dime = usage.data?.access === true;
  const checkins = useAiCheckinsQuery(dime);
  const lasts = useMemo(() => latestCheckins(checkins.data?.checkins), [checkins.data]);
  const now = useNow(30_000);
  const selected = useUIStore((st) => st.selectedTeam);
  const pick = useUIStore((st) => st.setSelectedTeam);
  const { data: fresh, error, isFetching, refetch } = overview;
  const last = useLastVisitHome(fresh, now);
  const data = fresh ?? last?.data;
  const teams = data?.teams;
  const picked = teams?.length ? (teams.some((t) => t.team_id === selected) ? selected : teams[0].team_id) : null;
  return {
    demo: null,
    guest: guest || last?.guest === true,
    status: !isLoaded ? (data ? "ready" : "loading") : !isSignedIn ? "signed-out" : data ? "ready" : error ? "error" : "loading",
    message: error ? userMessage(error, "Your teams could not be read.") : null,
    data: data ?? null,
    kept: last != null,
    fetching: isFetching,
    syncing: last ? !error : !!data && isFetching && isOld(data, now),
    stale: !!error && !!data,
    refetch: () => refetch(),
    now,
    lasts,
    dime,
    picked,
    pick,
    useDuel: useLiveDuel,
    useActivity: useLiveActivity,
    useGames: useLiveGames,
  };
}

function useDemoDuel(team: TeamOverview | null): DuelRead {
  return useMemo(() => ({ duel: team ? duelOf(team, demoLiveMatchup(team.team_id), HOME_DEMO_SLATE) : null, loading: false }), [team]);
}

function useDemoActivity(team: TeamOverview | null): ActivityRead | null {
  return useMemo(() => ({ data: demoActivity(team?.team_id ?? null), loading: false }), [team?.team_id]);
}

const DEMO_GAMES = gamesOf(HOME_DEMO_SLATE);
const useDemoGames = () => DEMO_GAMES;

/** The demo's picked team, kept for the visit so coming back from a desk lands on the same row. */
let demoPicked: number | null = null;

function useDemoHome(sport: SportKey): HomeModel {
  const data = homeDemo(sport);
  const [kept, setPicked] = useState<number | null>(() => demoPicked);
  // The page opens on the sport it was asked for
  const opens = data.teams.find((t) => t.team_id === DEMO_TEAMS[sport].id) ?? data.teams[0];
  const picked = data.teams.some((t) => t.team_id === kept) ? kept : opens.team_id;
  const pick = useCallback((teamId: number) => {
    demoPicked = teamId;
    setPicked(teamId);
  }, []);
  return {
    demo: sport,
    guest: false,
    status: "ready",
    message: null,
    data,
    kept: false,
    fetching: false,
    syncing: false,
    stale: false,
    refetch: async () => ({ error: null }),
    now: HOME_DEMO_NOW,
    lasts: HOME_DEMO_CHECKINS,
    dime: true,
    picked,
    pick,
    useDuel: useDemoDuel,
    useActivity: useDemoActivity,
    useGames: useDemoGames,
  };
}

// ---------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------

/** `demo`: sample teams, with one of this sport among them, or null for the account's own. */
export function HomePage({ demo }: { demo: SportKey | null }) {
  return demo ? <DemoHome sport={demo} /> : <LiveHome />;
}

function LiveHome() {
  return (
    <LastVisitGuard>
      <LiveHomeDesk />
    </LastVisitGuard>
  );
}

function LiveHomeDesk() {
  return <HomeDesk model={useLiveHome()} />;
}

function DemoHome({ sport }: { sport: SportKey }) {
  return <HomeDesk model={useDemoHome(sport)} />;
}

function HomeDesk({ model }: { model: HomeModel }) {
  const router = useRouter();
  const tz = useViewerZone();
  const toggleTheme = useDeskTheme((st) => st.toggle);
  const narrow = useNarrow();
  const [pane, setPane] = useState<"board" | "team">("board");
  const [hint, setHint] = useState<string | null>(null);
  // The team the open ask line is about: the one picked when it opened, whichever is picked since
  const [askFor, setAskFor] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const askInput = useRef<HTMLInputElement>(null);
  const { guest, data, now, pick, picked, kept, syncing } = model;
  const demo = model.demo != null;
  const teams = data?.teams ?? NO_TEAMS;
  const team = teams.find((t) => t.team_id === picked) ?? null;
  const askTeam = askFor != null ? (teams.find((t) => t.team_id === askFor) ?? null) : null;
  // The terminal's page: where `nav /home` lands, and what `dime` hears of it.
  const terminalPage = useMemo<PageContext>(
    () => ({
      label: `Home · ${teams.length} team${teams.length === 1 ? "" : "s"}`,
      path: ["home"],
      demo,
      dime: `the Home desk: every one of your teams at a glance (${teams.length})${picked != null ? `, team ${picked} picked` : ""}`,
    }),
    [teams.length, picked, demo]
  );
  useTerminalPage(terminalPage);
  const { duel, loading: duelLoading } = model.useDuel(team);
  const activity = model.useActivity(team);
  // Every basketball team is on the same NBA date; the first that has one names it
  const games = model.useGames(teams.find((t) => t.nba_date && hasSlate(t))?.nba_date ?? "");

  // ---- the doors: a team's Week desk (as it is, or with a move in its tray) and its Dime. The team
  // picked here is the team every desk is on

  const doors = useMemo<Doors>(
    () => ({
      week: (t, from) => {
        pick(t.team_id);
        zoomTo(from, () => router.push(deskHref(WEEK_DESK, demo && t.sport)));
      },
      stage: kept
        ? null
        : (t, item, from) => {
            pick(t.team_id);
            // Handed to the Week desk, which stages its own row for it. Home itself sends nothing anywhere.
            useWeekStage.getState().put(demo ? null : t.team_id, { id: item.action.id, kind: item.action.kind, title: item.action.title });
            zoomTo(from, () => router.push(deskHref(WEEK_DESK, demo && t.sport)));
          },
      dime: (t, from, conversationId) => {
        pick(t.team_id);
        zoomTo(from, () => router.push(demo ? deskHref(AI_DESK, model.demo) : conversationId ? `${AI_DESK}?c=${conversationId}` : AI_DESK));
      },
      hint: setHint,
    }),
    [demo, kept, model.demo, pick, router]
  );

  // A door under the pointer when the current numbers come in no longer waits for them
  useEffect(() => setHint(null), [kept]);

  // ---- the team's page where it takes the screen: opening it is a step Back undoes

  useEffect(() => {
    const sync = () => setPane(window.history.state?.homePane === "team" ? "team" : "board");
    // On arrival too: Back from another desk lands on the entry the team's page was opened in
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  // Where the page takes the rows' place, focus goes with it, and comes back to the row after
  const paneWas = useRef(pane);
  const focusOwed = useRef(false);
  const hasTeam = team != null;
  useEffect(() => {
    if (paneWas.current !== pane) {
      paneWas.current = pane;
      focusOwed.current = true;
    }
    if (!focusOwed.current) return;
    if (!window.matchMedia(NARROW).matches || (pane === "board" && picked == null)) {
      focusOwed.current = false;
      return;
    }
    // The team as it is on screen: at phone width that is its card, not its row
    const to = pane === "team" ? document.getElementById("home-team-page") : teamEl(picked!);
    // Not there yet (a reload on the team's page, before the teams are read): owed until it is
    if (!to) return;
    focusOwed.current = false;
    to.focus({ preventScroll: true });
    // Only when the pane turns, or the page it turned to arrives: a pick made beside the open page moves no focus
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pane, hasTeam]);

  const back = useCallback(() => {
    if (window.history.state?.homePane === "team") window.history.back();
    else setPane("board");
  }, []);

  const onPick = useCallback(
    (t: TeamOverview, open: boolean) => {
      pick(t.team_id);
      // Beside the rows the page is already there; a click only picks
      if (!open || !window.matchMedia(NARROW).matches) return;
      setPane("team");
      if (window.history.state?.homePane !== "team") window.history.pushState({ ...window.history.state, homePane: "team" }, "");
    },
    [pick]
  );

  useEffect(() => {
    if (picked != null) rowEl(picked)?.scrollIntoView({ block: "nearest" });
  }, [picked]);

  // ---- the ask line: a question for Dime about the picked team, typed in the bar

  const closeAsk = useCallback(() => {
    setAskFor(null);
    setQuestion("");
  }, []);

  const ask = useCallback(() => {
    // A line already open keeps its team and its words: the key only goes back to it
    if (askTeam) {
      askInput.current?.focus();
      return;
    }
    if (!team || !sportOf(team.sport).does.dime) return;
    // Without Dime on the account there is nothing to ask: its desk says why
    if (model.dime) {
      setQuestion("");
      setAskFor(team.team_id);
    } else doors.dime(team, rowEl(team.team_id), null);
  }, [askTeam, team, model.dime, doors]);

  const onAsk = (e: React.FormEvent) => {
    e.preventDefault();
    const text = question.trim();
    if (!text || !askTeam) return;
    // The demo sends nothing anywhere
    if (!demo) useDimeAsk.getState().put(askTeam.team_id, text);
    closeAsk();
    doors.dime(askTeam, rowEl(askTeam.team_id), null);
  };

  // ---- keys

  const latest = useRef({ teams, picked, pane, ask, back, doors, onPick });
  // After the commit, not in the render: a render React drops must not leave its values here
  useLayoutEffect(() => {
    latest.current = { teams, picked, pane, ask, back, doors, onPick };
  });
  useEffect(() => {
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
    };
    const inDialog = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('[role="dialog"]');
    const control = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === "BUTTON" || el.tagName === "A");
    };
    const onKey = (e: KeyboardEvent) => {
      const L = latest.current;
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || inDialog(e.target)) return;
      const i = L.teams.findIndex((t) => t.team_id === L.picked);
      const move = (to: number) => {
        const next = L.teams[Math.max(0, Math.min(L.teams.length - 1, to))];
        if (next) pick(next.team_id);
      };
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        move(i + 1);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        move(i - 1);
      } else if (e.key === " ") {
        // The click's own key: where the team's page takes the rows' place, it opens it
        if (control(e.target)) return;
        const t = L.teams[i];
        if (!t) return;
        e.preventDefault();
        L.onPick(t, true);
      } else if (e.key === "Enter" || e.key === "ArrowRight") {
        if (e.key === "Enter" && control(e.target)) return;
        const t = L.teams[i];
        if (!t) return;
        e.preventDefault();
        L.doors.week(t, L.pane === "team" ? document.getElementById("home-team-page") : weekEl(t.team_id));
      } else if (e.key === "s" || e.key === "S") {
        const t = L.teams[i];
        const move = t ? leadMove(t) : null;
        if (!t || !move || !L.doors.stage) return;
        e.preventDefault();
        L.doors.stage(t, move, L.pane === "team" ? document.getElementById("home-team-page") : weekEl(t.team_id));
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        L.ask();
      } else if (e.key === "n" || e.key === "N") {
        const to = nextNeeding(L.teams, Math.max(0, i));
        if (to != null) pick(L.teams[to].team_id);
      } else if (e.key === "Escape") {
        if (L.pane === "team") L.back();
      } else if (e.key === "t" || e.key === "T") {
        toggleTheme();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pick, toggleTheme]);

  // ---- the body

  const read = data ? localClockBack(Date.parse(data.as_of), now, { tz }) : null;
  const asOf = syncing ? (
    <span className={s.asOf}>
      <RotateCw size={10} className={dk.spin} aria-hidden />
      <span>
        as of {read} · syncing<span className={s.syncWhat}> your {teams.length === 1 ? "league" : "leagues"}</span>…
      </span>
    </span>
  ) : (
    `as of ${read}`
  );

  let body: React.ReactNode;
  if (model.status === "signed-out") {
    body = (
      <SignedOut
        title="See your teams"
        sub="Every team you manage on one screen: which ones need you tonight, how each matchup stands, and what is already taken care of."
        desk={HOME_DESK}
      />
    );
  } else if (model.status === "error") {
    body = (
      <div className={s.hero}>
        <span className={s.heroTitle}>Your teams could not be read</span>
        <span className={s.heroSub}>{model.message}</span>
        <div className={s.heroRow}>
          <button type="button" className={dk.btn} onClick={model.refetch}>
            Try again
          </button>
        </div>
      </div>
    );
  } else if (model.status === "loading" || !data) {
    body = (
      <div aria-busy style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={s.skelRow}>
            <span className={dk.skel} style={{ width: `${34 - i * 4}%` }} />
            <span className={dk.skel} style={{ width: `${72 - i * 9}%` }} />
            <span className={dk.skel} style={{ width: `${55 - i * 6}%` }} />
          </div>
        ))}
      </div>
    );
  } else if (!teams.length) {
    body = (
      <div className={s.hero}>
        <span className={s.heroTitle}>No teams yet</span>
        <span className={s.heroSub}>Add an ESPN or Yahoo team and it shows here, with every other team you add after it.</span>
        <div className={s.heroRow}>
          <Link href={`${ACCOUNT.href}?add`} className={`${dk.btn} ${dk.btnPrimary}`}>
            Add a team
          </Link>
        </div>
      </div>
    );
  } else {
    body = (
      <>
        <HomeTape data={data} now={now} tz={tz} picked={picked} onJump={(t) => onPick(t, true)} hint={doors.hint} />
        <div className={s.body} data-pane={pane}>
          <Board data={data} picked={picked} lasts={model.lasts} now={now} tz={tz} demo={demo} guest={guest} games={games} doors={doors} asOf={asOf} onPick={onPick} />
          {team ? (
            <SportProvider key={team.team_id} sport={team.sport}>
              <TeamSide team={team} duel={duel} duelLoading={duelLoading} activity={activity} last={model.lasts.get(team.team_id)} now={now} tz={tz} guest={guest} games={games} doors={doors} onBack={back} />
            </SportProvider>
          ) : null}
        </div>
      </>
    );
  }

  const canStage = !kept && team != null && leadMove(team) != null;
  const canAsk = team == null || sportOf(team.sport).does.dime;
  const keys = useMemo(() => {
    const base = (narrow ? KEYS_NARROW : KEYS).filter((k) => canAsk || k !== DIME_KEY);
    return canStage ? withStage(base) : base;
  }, [narrow, canStage, canAsk]);
  // While the bar says that old numbers are being read again, this line has nothing to add
  const report = hint ?? (model.stale ? `couldn't be read again · showing ${read}` : syncing ? "" : model.fetching && data ? "reading again…" : read ? `as of ${read}` : "");

  return (
    <div className={dk.desk} data-kept={kept ? "" : undefined}>
      <DeskBar desk="home" demo={model.demo} onRefresh={demo || model.status !== "ready" || (kept && syncing) ? undefined : model.refetch}>
        {askTeam ? (
          <form className={s.ask} onSubmit={onAsk}>
            <span className={dk.sub} style={{ whiteSpace: "nowrap" }}>
              Ask <span className={dk.spectrumText}>Dime</span> about {askTeam.team_name}
            </span>
            <input
              ref={askInput}
              className={s.askInput}
              autoFocus
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  closeAsk();
                }
              }}
              onBlur={() => {
                if (!question.trim()) closeAsk();
              }}
              placeholder="Who should I start tonight?"
              aria-label={`Ask Dime about ${askTeam.team_name}`}
              maxLength={2000}
            />
            <span className={dk.sub} style={{ whiteSpace: "nowrap" }}>
              <span className={dk.kbd}>⏎</span> ask <span className={dk.kbd}>Esc</span> close
            </span>
          </form>
        ) : (
          <>
            <span className={s.barTitle} data-under={syncing && pane === "team" ? "" : undefined} style={{ fontWeight: 600 }}>
              Your teams
            </span>
            <span className={`${dk.sub} ${s.barTitle}`} data-under={syncing && pane === "team" ? "" : undefined}>
              {data ? `${teams.length} ${teams.length === 1 ? "team" : "teams"}` : ""}
            </span>
            <span className={`${dk.sub} ${s.barSync}`} data-pane={pane} role="status">
              {syncing ? asOf : null}
            </span>
          </>
        )}
      </DeskBar>

      {/* A phone has no status line, so a failed refresh says so here, while it holds. */}
      {model.stale ? (
        <div className={`${s.staleNote} ${dk.phoneOnly}`} role="status">
          <span className={dk.grow}>Your teams couldn&apos;t be read again · showing {read}</span>
          <button type="button" className={dk.link} onClick={model.refetch}>
            Try again
          </button>
        </div>
      ) : null}

      {body}

      <DeskStatus keys={keys}>
        <Credit sports={data?.teams.map((t) => t.sport) ?? []} />
        <span className={hint ? s.hint : undefined}>{report}</span>
      </DeskStatus>
    </div>
  );
}
