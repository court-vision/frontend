"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DeskBar, DeskStatus } from "@/components/desk/DeskBar";
import { ACCOUNT_DESK, TEAM_DESK } from "@cv/core/desks/desk/routes";
import { useDemoTeam, useLiveTeam, type PartnerPickState, type TeamModel } from "@cv/core/desks/team/model";
import { SegRail } from "@/components/desk/SegRail";
import { TeamSwitch } from "@/components/desk/TeamSwitch";
import { useDeskTheme } from "@/components/desk/useDeskTheme";
import { SignedOut } from "@/components/guest/SignedOut";
import { isEmptyResult, userMessage } from "@cv/core/lib/api-error";
import {
  WINDOWS,
  dayRange,
  matchupSpan,
  ordinal,
  tierRows,
  trackRows,
  tradePartners,
  weekBars,
  windowDef,
  windowFromParam,
} from "@cv/core/lib/team-desk";
import type { SportKey } from "@cv/core/lib/sports";
import type { ValueWindowKey } from "@cv/core/types/team-desk";
import { Pane, PaneError, PaneSkeleton, PartnerPick, StreamLine, Tape, Tiers, Trades, Tracks } from "./Panels";
import { WeekChart } from "./WeekChart";
import dk from "@/components/desk/desk.module.css";
import s from "./team.module.css";

const KEYS: Array<[string, string]> = [
  ["1–5", "window"],
  ["T", "theme"],
];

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
