"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DeskBar, DeskStatus } from "@/components/desk/DeskBar";
import type { Reread } from "@/components/desk/RefreshButton";
import { ACCOUNT_DESK, TEAM_DESK } from "@cv/core/desks/desk/routes";
import { SegRail } from "@/components/desk/SegRail";
import { TeamSwitch, type DeskTeam } from "@/components/desk/TeamSwitch";
import { useDeskTheme } from "@/components/desk/useDeskTheme";
import { SignedOut } from "@/components/guest/SignedOut";
import { useSelectedTeam } from "@cv/core/hooks/useSelectedTeam";
import { useLeagueProjectionsQuery, useLeagueTradesQuery, useLeagueValuesQuery, useStreamingLineQuery } from "@cv/core/hooks/useTeamDesk";
import { teamName, teamTag } from "@cv/core/lib/account";
import { isEmptyResult, toApiError, userMessage } from "@cv/core/lib/api-error";
import {
  WINDOWS,
  dayRange,
  lineWindow,
  matchupSpan,
  ordinal,
  tierRows,
  trackRows,
  tradePartners,
  weekBars,
  windowDef,
  windowFromParam,
} from "@cv/core/lib/team-desk";
import { DEMO_TEAMS } from "@cv/core/lib/demo-team";
import { notYet, sportOf, type SportKey } from "@cv/core/lib/sports";
import type { TeamDemo } from "@cv/core/lib/team-desk-demo";
import { useViewer } from "@cv/core/lib/viewer";
import { useUIStore } from "@cv/core/stores/useUIStore";
import { toScoringFormat } from "@cv/core/types/scoring";
import type { LeagueProjectionData, LeagueTradesData, LeagueValuesData, StreamingLineData, ValueWindowKey } from "@cv/core/types/team-desk";
import { Pane, PaneError, PaneSkeleton, PartnerPick, StreamLine, Tape, Tiers, Trades, Tracks } from "./Panels";
import { WeekChart } from "./WeekChart";
import dk from "@/components/desk/desk.module.css";
import s from "./team.module.css";

const KEYS: Array<[string, string]> = [
  ["1–5", "window"],
  ["T", "theme"],
];

/** The league reads refuse any league but an ESPN points league with these. */
const UNSUPPORTED = new Set(["LEAGUE_PROJECTION_ESPN_ONLY", "LEAGUE_PROJECTION_POINTS_ONLY"]);

// ---------------------------------------------------------------------------
// The desk's model: the signed-in account's reads, or the demo's
// ---------------------------------------------------------------------------

interface Read<T> {
  data: T | undefined;
  error: unknown;
  /** A read is under way behind what is shown (a window change keeps the last one up). */
  fetching: boolean;
  refetch: Reread;
}

interface TeamModel {
  /** The sport whose sample team is shown; null for the account's own. */
  demo: SportKey | null;
  status: "signed-out" | "loading" | "error" | "no-team" | "ready";
  message: string | null;
  teams: DeskTeam[];
  teamId: number | null;
  onTeam: (id: number) => void;
  /** Why this team's league can't be read here, when it can't. */
  unsupported: string | null;
  projections: Read<LeagueProjectionData>;
  values: Read<LeagueValuesData>;
  line: Read<StreamingLineData>;
  /** The window the line was asked for (the desk's, or the next four when the desk's is longer). */
  lineKey: ValueWindowKey;
  trades: Read<LeagueTradesData>;
  /** The team the trade finder searches alone (a league team id), when one is picked. */
  partner: number | null;
}

/** A partner picked on the desk, for the team it was picked on: a league team id means nothing in another league. */
export interface PartnerPickState {
  teamId: number | null;
  id: number;
}

const NOTHING = () => {};

function idle<T>(data?: T): Read<T> {
  return { data, error: null, fetching: false, refetch: async () => ({ error: null }) };
}

function readOf<T>(q: { data: T | undefined; error: unknown; isFetching: boolean; refetch: Reread }): Read<T> {
  return { data: q.data, error: q.error, fetching: q.isFetching, refetch: () => q.refetch() };
}

/** The partner picked for this team, when it is still one of its league's other teams (unknown until the league is read). */
function pickedPartner(pick: PartnerPickState | null, teamId: number | null, p: LeagueProjectionData | undefined): number | null {
  if (!pick || pick.teamId !== teamId || !p) return null;
  return p.teams.some((t) => !t.mine && t.league_team_id === pick.id) ? pick.id : null;
}

function useLiveTeam(window: ValueWindowKey, pick: PartnerPickState | null): TeamModel {
  const { isLoaded, isSignedIn } = useViewer();
  const selected = useSelectedTeam();
  const setSelectedTeam = useUIStore((st) => st.setSelectedTeam);
  const teams = useMemo<DeskTeam[]>(() => selected.teams.map((t) => ({ id: t.team_id, name: teamName(t), tag: teamTag(t) })), [selected.teams]);
  const teamId = selected.teamId != null && teams.some((t) => t.id === selected.teamId) ? selected.teamId : (teams[0]?.id ?? null);
  const team = selected.teams.find((t) => t.team_id === teamId) ?? null;

  // The desk is on the team every desk is on; with none picked yet, the first
  useEffect(() => {
    if (teamId != null && selected.teamId !== teamId) setSelectedTeam(teamId);
  }, [teamId, selected.teamId, setSelectedTeam]);

  const provider = team?.league_info?.provider ?? null;
  const sport = sportOf(team?.league_info?.sport);
  const known = !sport.does.team
    ? notYet("The Team desk", sport)
    : team && provider && provider !== "espn"
      ? "The Team desk reads ESPN leagues for now. Yahoo leagues come later."
      : team && toScoringFormat(team.league?.scoring_type, team.league?.settings_synced ?? false) === "categories"
        ? "The Team desk reads points leagues for now. Category leagues come later."
        : null;
  const on = !known;
  const projections = useLeagueProjectionsQuery(teamId, on);
  const refused = projections.error && UNSUPPORTED.has(toApiError(projections.error).code ?? "") ? userMessage(projections.error) : null;
  const unsupported = known ?? refused;
  const lineKey = lineWindow(window, projections.data?.playoff_matchups.length ?? null);
  const values = useLeagueValuesQuery(teamId, window, on && !refused);
  const line = useStreamingLineQuery(teamId, lineKey, on && !refused);
  const partner = pickedPartner(pick, teamId, projections.data);
  const trades = useLeagueTradesQuery(teamId, window, partner, on && !refused);

  const status: TeamModel["status"] = !isLoaded
    ? "loading"
    : !isSignedIn
      ? "signed-out"
      : selected.teamsError && !teams.length
        ? "error"
        : selected.isLoading
          ? "loading"
          : !teams.length
            ? "no-team"
            : "ready";
  return {
    demo: null,
    status,
    message: selected.teamsError ? userMessage(selected.teamsError, "Your teams could not be read.") : null,
    teams,
    teamId,
    onTeam: setSelectedTeam,
    unsupported,
    projections: readOf(projections),
    values: readOf(values),
    line: readOf(line),
    lineKey,
    trades: readOf(trades),
    partner,
  };
}

function useDemoTeam(asked: SportKey, window: ValueWindowKey, pick: PartnerPickState | null): TeamModel {
  const sport = sportOf(asked);
  const [sample, setDemo] = useState<TeamDemo | null>(null);
  // The sample league is basketball's
  const demo = sport.does.team ? sample : null;
  const [team, setTeam] = useState<DeskTeam | null>(null);
  useEffect(() => {
    let live = true;
    void import("@cv/core/lib/team-desk-demo").then((m) => {
      if (!live) return;
      setDemo(m.TEAM_DEMO);
      setTeam(m.TEAM_DEMO_TEAM);
    });
    return () => {
      live = false;
    };
  }, []);
  const lineKey = lineWindow(window, demo?.projections.playoff_matchups.length ?? null);
  const values = useMemo(() => demo?.values(window), [demo, window]);
  const line = useMemo(() => demo?.line(lineKey) ?? undefined, [demo, lineKey]);
  const partner = pickedPartner(pick, team?.id ?? null, demo?.projections);
  const trades = useMemo(() => demo?.trades(window, partner), [demo, window, partner]);
  const shown = sport.does.team ? team : DEMO_TEAMS[asked];
  return {
    demo: asked,
    status: sample ? "ready" : "loading",
    message: null,
    teams: shown ? [shown] : [],
    teamId: shown?.id ?? null,
    onTeam: NOTHING,
    unsupported: sport.does.team ? null : notYet("The Team desk", sport),
    projections: idle(demo?.projections),
    values: idle(values),
    line: idle(line),
    lineKey,
    trades: idle(trades),
    partner,
  };
}

// ---------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------

/** `demo`: the sport whose sample team is shown, or null for the account's own. */
export function TeamPage({ demo, initialWindow }: { demo: SportKey | null; initialWindow: string | null }) {
  const [window, setWindow] = useState<ValueWindowKey>(() => windowFromParam(initialWindow));
  const onWindow = useCallback((w: ValueWindowKey) => {
    setWindow(w);
    // The window is in the address, so a reload or a shared link opens on it
    const q = new URLSearchParams(globalThis.location?.search ?? "");
    q.set("w", w);
    const search = q.toString().replace(/(^|&)demo=(?=&|$)/, "$1demo");
    globalThis.history?.replaceState(globalThis.history.state, "", `${TEAM_DESK}?${search}`);
  }, []);
  const [pick, setPick] = useState<PartnerPickState | null>(null);
  const props = { window, onWindow, pick, onPick: setPick };
  return demo ? <DemoTeam sport={demo} {...props} /> : <LiveTeam {...props} />;
}

interface DeskProps {
  window: ValueWindowKey;
  onWindow: (w: ValueWindowKey) => void;
  pick: PartnerPickState | null;
  onPick: (pick: PartnerPickState | null) => void;
}

function LiveTeam(props: DeskProps) {
  return <TeamDesk model={useLiveTeam(props.window, props.pick)} {...props} />;
}

function DemoTeam({ sport, ...props }: DeskProps & { sport: SportKey }) {
  return <TeamDesk model={useDemoTeam(sport, props.window, props.pick)} {...props} />;
}

/** The reads' notes, each said once: two reads note the calendar's gap in their own words, so the first word of it stands. */
function distinctNotes(notes: string[]): string[] {
  const seen = new Set<string>();
  return notes.filter((n) => {
    const head = n.split(" ").slice(0, 8).join(" ");
    if (seen.has(head)) return false;
    seen.add(head);
    return true;
  });
}

function Hero({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className={s.hero}>
      <span className={s.heroTitle}>{title}</span>
      <span className={s.heroSub}>{sub}</span>
      {children ? <div className={s.heroRow}>{children}</div> : null}
    </div>
  );
}

function TeamDesk({ model, window, onWindow, onPick }: { model: TeamModel } & DeskProps) {
  const router = useRouter();
  const toggleTheme = useDeskTheme((st) => st.toggle);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const { projections, values, line, trades } = model;
  const demo = model.demo != null;
  const p = projections.data;
  const v = values.data;
  const def = windowDef(window);

  const bars = useMemo(() => (p ? weekBars(p) : []), [p]);
  const tiers = useMemo(() => (v ? tierRows(v) : null), [v]);
  const tracks = useMemo(() => (v ? trackRows(v) : null), [v]);
  const winRange = v ? { first: v.window.first_matchup, last: v.window.last_matchup } : null;
  const windowLabel = v ? `${matchupSpan(v.window.first_matchup, v.window.last_matchup)} · ${dayRange(v.window.start, v.window.end)}` : def.label;
  const partners = useMemo(() => tradePartners(p), [p]);
  const partner = partners.find((t) => t.id === model.partner) ?? null;
  // Injuries the league's values know, for the players a trade moves
  const injuries = useMemo(() => new Map((v?.players ?? []).filter((x) => x.espn_id != null).map((x) => [x.espn_id!, x.injury_status ?? null])), [v]);
  const t = trades.data;

  const refetch = useCallback(async () => {
    const reads = await Promise.all([projections, values, line, trades].map((read) => read.refetch()));
    // One with nothing to show yet is no failure, and must not stand in front of one.
    return { error: reads.map((read) => read.error).find((error) => error && !isEmptyResult(error)) ?? null };
  }, [projections, values, line, trades]);

  // ---- keys: 1 to 5 the window, T the theme

  const latest = useRef({ onWindow });
  useLayoutEffect(() => {
    latest.current = { onWindow };
  });
  useEffect(() => {
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || (e.target as HTMLElement | null)?.closest?.('[role="dialog"]')) return;
      const i = Number(e.key);
      if (Number.isInteger(i) && i >= 1 && i <= WINDOWS.length) {
        e.preventDefault();
        latest.current.onWindow(WINDOWS[i - 1].key);
      } else if (e.key === "t" || e.key === "T") {
        toggleTheme();
      }
    };
    globalThis.addEventListener("keydown", onKey);
    return () => globalThis.removeEventListener("keydown", onKey);
  }, [toggleTheme]);

  // ---- the body

  let body: React.ReactNode;
  if (model.status === "signed-out") {
    body = (
      <SignedOut
        title="Test your team"
        sub="Your team against every other roster in its league, projected the same way: your weeks, where your points come from, your roster by tier and the streaming line."
        desk={TEAM_DESK}
      />
    );
  } else if (model.status === "error") {
    body = <Hero title="Your teams could not be read" sub={model.message ?? "Try again in a moment."} />;
  } else if (model.status === "loading") {
    body = (
      <div className={s.main} aria-busy>
        <Tape p={undefined} v={undefined} windowLabel={def.label} />
        <div className={s.chartPane}>
          <PaneSkeleton rows={4} />
        </div>
      </div>
    );
  } else if (model.status === "no-team") {
    body = (
      <Hero title="No teams yet" sub="Add an ESPN team and the desk tests it against the rest of its league.">
        <Link href={`${ACCOUNT_DESK}?add`} className={`${dk.btn} ${dk.btnPrimary}`}>
          Add a team
        </Link>
      </Hero>
    );
  } else if (model.unsupported) {
    body = <Hero title="This team's league can't be read here yet" sub={model.unsupported} />;
  } else {
    const failed = projections.error && !p;
    body = (
      <div className={s.main}>
        {failed ? (
          <div className={s.tapeError}>
            <PaneError message={userMessage(projections.error, "The league's projections could not be read.")} onRetry={projections.refetch} />
          </div>
        ) : (
          <Tape p={p} v={v} windowLabel={def.label.toLowerCase()} />
        )}

        <section className={s.chartPane} aria-label="Your week against the league's">
          <header className={s.chartHead}>
            <span className={dk.label} style={{ color: "var(--text-2)" }}>
              Your week against the league&apos;s, matchup by matchup
            </span>
            <span className={s.legend}>
              <span>
                <i className={s.swYou} />
                you, against the median
              </span>
              <span>
                <i className={s.swBand} />
                league&apos;s middle half
              </span>
              <span>
                <i className={s.swLine} />
                playoff line{p ? ` (${ordinal(p.playoff_teams)})` : ""}
              </span>
              <span>
                <i className={s.swBest} />
                best
              </span>
              <span>
                <i className={s.swDot} />
                clears the line
              </span>
              <span>
                <i className={s.swWindow} />
                {def.label.toLowerCase()}
              </span>
            </span>
          </header>
          {p ? <WeekChart bars={bars} window={winRange} /> : failed ? null : <PaneSkeleton rows={4} />}
        </section>

        <div className={s.grid}>
          <Pane title="Where your points come from" sub={v ? `${def.label.toLowerCase()} · ${v.window.days} days` : def.label.toLowerCase()}>
            {tracks ? (
              <div className={values.fetching ? s.stale : undefined}>
                <Tracks tracks={tracks} />
              </div>
            ) : v ? (
              <PaneError message="Court Vision could not tell which team in this league is yours." />
            ) : values.error ? (
              <PaneError message={userMessage(values.error, "The league's players could not be priced.")} onRetry={values.refetch} />
            ) : (
              <PaneSkeleton rows={7} />
            )}
          </Pane>

          <Pane title="Your roster by tier" sub={`vs the league's average Nth best · ${def.label.toLowerCase()}`} className={s.paneTiers}>
            {v && tiers ? (
              <div className={values.fetching ? s.stale : undefined}>
                <Tiers rows={tiers} starters={v.starters} edge={v.edge ?? null} />
              </div>
            ) : values.error ? (
              <PaneError message={userMessage(values.error, "The league's players could not be priced.")} onRetry={values.refetch} />
            ) : (
              <PaneSkeleton rows={10} />
            )}
          </Pane>

          <Pane title="The streaming line" sub={line.data ? `matchups ${matchupSpan(line.data.first_matchup, line.data.last_matchup)}` : windowDef(model.lineKey).label.toLowerCase()} className={s.paneLine}>
            {line.data ? (
              <div className={line.fetching ? s.stale : undefined}>
                <StreamLine data={line.data} asked={window} readOver={model.lineKey} />
              </div>
            ) : line.error ? (
              <PaneError message={userMessage(line.error, "The streaming line could not be worked out.")} onRetry={line.refetch} />
            ) : (
              <PaneSkeleton rows={9} />
            )}
          </Pane>

          <Pane
            title="Trades both teams gain from"
            sub={t ? `${def.label.toLowerCase()} · ${dayRange(t.window.start, t.window.end)} · 1-for-1 and 2-for-1` : def.label.toLowerCase()}
            tools={<PartnerPick partners={partners} partner={model.partner} onPartner={(id) => onPick(id == null ? null : { teamId: model.teamId, id })} />}
            className={s.paneTrades}
          >
            {t ? (
              <div className={trades.fetching ? s.stale : undefined}>
                <Trades data={t} phrase={def.phrase} partner={partner} injuries={injuries} />
              </div>
            ) : trades.error ? (
              <PaneError message={userMessage(trades.error, "The trades could not be worked out.")} onRetry={trades.refetch} />
            ) : (
              <PaneSkeleton rows={6} />
            )}
          </Pane>
        </div>

        {p || v ? (
          <footer className={s.notes}>
            {distinctNotes([...(p?.notes ?? []), ...(v?.notes ?? [])]).map((n) => (
                <p key={n}>{n}</p>
              ))}
          </footer>
        ) : null}
      </div>
    );
  }

  const busy = projections.fetching || values.fetching || line.fetching || trades.fetching;
  const report = demo
    ? "Sample league · Nov 27, 2026"
    : busy && (p || v)
      ? "reading the league…"
      : p
        ? `projected ${p.projection_as_of ?? p.today} · ${p.simulations.toLocaleString("en-US")} seasons simulated`
        : "";

  return (
    <div ref={setRoot} className={dk.desk}>
      <DeskBar
        desk="team"
        demo={model.demo}
        onRefresh={demo || model.status !== "ready" || model.unsupported ? undefined : refetch}
        right={
          p ? (
            <span className={dk.sub} title="Every roster in the league projected the same way as yours">
              {p.playoff_teams} of {p.teams_count} make the playoffs
            </span>
          ) : null
        }
      >
        {model.status === "ready" || model.teams.length ? (
          <TeamSwitch teams={model.teams} teamId={model.teamId} onTeam={model.onTeam} onAdd={demo ? undefined : () => router.push(`${ACCOUNT_DESK}?add=1`)} demo={demo} container={root} />
        ) : null}
        {p?.league_name ? <span className={dk.sub}>{p.league_name}</span> : null}
      </DeskBar>

      {model.status === "ready" && !model.unsupported ? (
        <div className={s.toolbar}>
          <SegRail label="Window" active={window} className={s.windowRail}>
            {WINDOWS.map((w, i) => {
              const on = window === w.key;
              return (
                <button key={w.key} type="button" role="radio" aria-checked={on} className={`${dk.seg} ${on ? dk.segOn : ""}`} onClick={() => onWindow(w.key)} title={`${w.label} (${i + 1})`}>
                  <span className={dk.segLabel}>{w.label}</span>
                </button>
              );
            })}
          </SegRail>
          <span className={`${dk.kbd} ${dk.wideOnly}`}>1–5</span>
          <span className={`${s.windowSpan} ${dk.wideOnly}`}>{v && v.window.key === window ? `matchups ${windowLabel}` : ""}</span>
          <span className={s.benchmark}>
            <span className={dk.label}>Benchmark</span>
            <span>the league&apos;s {p?.teams_count ?? ""} rosters, projected the same way as yours</span>
          </span>
        </div>
      ) : null}

      {body}

      <DeskStatus keys={KEYS}>
        <span>{report}</span>
      </DeskStatus>
    </div>
  );
}
