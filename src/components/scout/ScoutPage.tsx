"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { LayoutList } from "lucide-react";
import { DeskBar, DeskStatus } from "@/components/desk/DeskBar";
import { SegRail } from "@/components/desk/SegRail";
import { useDeskTheme } from "@/components/desk/useDeskTheme";
import { getTodayDate } from "@cv/core/hooks/useGames";
import { playerStatsQuery } from "@cv/core/hooks/usePlayer";
import { useLeagueRankingsQuery, useRankingsListQuery } from "@cv/core/hooks/useRankings";
import { useLiveLeadersQuery } from "@cv/core/hooks/useScout";
import { useSeason } from "@cv/core/hooks/useSeason";
import { useTeamsQuery } from "@cv/core/hooks/useTeams";
import { useUIStore } from "@cv/core/stores/useUIStore";
import { userMessage } from "@cv/core/lib/api-error";
import { DEFAULT_9CAT } from "@cv/core/lib/category-format";
import { LENSES, dayName, flipNeighbours, flipTarget, focusFromSearch, focusKey, focusToSearch, leagueChoiceFor, leagueChoices, lensInfo, lensOf, nextLens, nextWindow, poolScore, sameFocus, scoredBy, teamInfo, windowLabel, type Focus, type Window } from "@cv/core/lib/scout";
import { notYet, sportOf } from "@cv/core/lib/sports";
import type { RankingsParams } from "@cv/core/types/rankings";
import { Bench } from "./Bench";
import { BoardSheet } from "./BoardSheet";
import { CompareSheet } from "./CompareSheet";
import { Ledger, type PoolState } from "./Ledger";
import { LivePoolOverview } from "./LiveRankings";
import { MarketOverview, MarketSheet, PoolOverview, TeamsOverview } from "./Overviews";
import { PlayerSheet } from "./PlayerSheet";
import { SearchBox, fallbackName, type SearchPick } from "./SearchBox";
import { GameSheet, SlateOverview, type LiveCtx } from "./Slate";
import { TeamSheet } from "./TeamSheet";
import { useScoutStore } from "./useScoutStore";
import dk from "@/components/desk/desk.module.css";
import s from "./scout.module.css";

const KEYS: Array<[string, string]> = [
  ["/", "find"],
  ["[ ]", "lens"],
  ["↑↓", "move"],
  ["⏎", "open"],
  ["← →", "flip"],
  ["W", "window"],
  ["P", "pin"],
  ["C", "compare"],
  ["G", "team"],
  ["T", "theme"],
  ["esc", "board"],
];

interface Identity {
  id: number;
  name: string;
  team: string | null;
}

/**
 * The Scout desk. The focus (what the sheet shows) lives in the URL, so a
 * link opens what it names and the browser's back button retraces the trail;
 * the lens, the window, the pool's controls and the bench live in the store.
 * Each lens has an overview as the first row of its sidebar; switching
 * lenses leaves the sheet alone and parks the cursor on that row.
 */
export function ScoutPage({ initialFocus }: { initialFocus: Focus | null }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [focus, setFocusState] = useState<Focus | null>(initialFocus);
  // Whether the focus came by an arrow-key flip: only then does a player sheet wait to rest before its extras.
  const [flipped, setFlipped] = useState(false);
  const [compare, setCompare] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [pane, setPane] = useState<"list" | "sheet">(initialFocus ? "sheet" : "list");
  const [identities, setIdentities] = useState<Record<number, Identity>>({});
  const [today] = useState(() => getTodayDate());
  const [slateDay, setSlateDay] = useState(() => (initialFocus?.kind === "game" ? initialFocus.date : today));
  const rows = useRef<Focus[]>([]);
  const sheet = useRef<HTMLElement>(null);
  const searchInput = useRef<HTMLInputElement | null>(null);
  const initialRef = useRef(initialFocus);
  initialRef.current = initialFocus;

  const lens = useScoutStore((st) => st.lens);
  const setLensStore = useScoutStore((st) => st.setLens);
  const window_ = useScoutStore((st) => st.window);
  const setWindow = useScoutStore((st) => st.setWindow);
  const poolConfig = useScoutStore((st) => st.pool);
  const setPoolConfig = useScoutStore((st) => st.setPool);
  const pinned = useScoutStore((st) => st.pinned);
  const togglePin = useScoutStore((st) => st.togglePin);
  const unpin = useScoutStore((st) => st.unpin);
  const clearPins = useScoutStore((st) => st.clearPins);
  const recent = useScoutStore((st) => st.recent);
  const remember = useScoutStore((st) => st.remember);
  const toggleTheme = useDeskTheme((st) => st.toggle);
  useEffect(() => {
    void useScoutStore.persist?.rehydrate();
    // A link into the desk shows its own lens's sidebar.
    const f = initialRef.current;
    if (f) useScoutStore.getState().setLens(lensOf(f));
  }, []);

  // Switching lenses leaves the sheet alone and parks the cursor on the overview row.
  const setLens = useCallback(
    (l: typeof lens) => {
      setLensStore(l);
      setCursor(0);
      setPane("list");
    },
    [setLensStore]
  );

  // The league the pool can be scored by: the selected team's (shared with
  // the Week desk), else the first team's. Signed out, there is none.
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const teamsQuery = useTeamsQuery();
  const selectedTeam = useUIStore((st) => st.selectedTeam);
  const setSelectedTeam = useUIStore((st) => st.setSelectedTeam);
  // A guest's team is read on Home, Week and Team; scoring the whole pool by its league takes an account.
  const teams = useMemo(() => (isSignedIn ? teamsQuery.data ?? [] : []), [isSignedIn, teamsQuery.data]);
  const choices = useMemo(() => leagueChoices(teams, selectedTeam), [teams, selectedTeam]);
  const leagueChoice = useMemo(() => leagueChoiceFor(teams, selectedTeam), [teams, selectedTeam]);
  // A league score chosen earlier waits for sign-in and the teams instead of flashing the platform's.
  const leagueWaiting = poolConfig.scope === "league" && (!authLoaded || (isSignedIn === true && teamsQuery.isLoading));
  const scope = poolConfig.scope === "league" && (leagueChoice || leagueWaiting) ? "league" : "global";
  const leagueNote = !authLoaded || leagueChoice
    ? null
    : !isSignedIn
      ? "Sign in to score the pool by your league."
      : teamsQuery.error
        ? "Couldn't load your teams."
        : teams.length
          ? notYet("Scout", sportOf(teams[0].league_info?.sport))
          : "Add a team to score the pool by its league.";

  // The pool: every ranked player, scored the way the rankings board says.
  // A league decides its own format, so the format stays out of its params (and its cache key).
  const params = useMemo<RankingsParams>(
    () => ({ scope, format: scope === "league" ? "points" : poolConfig.format, window: poolConfig.span, categories: null, minGames: null }),
    [scope, poolConfig.format, poolConfig.span]
  );
  const globalPool = useRankingsListQuery(params);
  const leaguePool = useLeagueRankingsQuery(leagueChoice?.teamId ?? null, params);
  const pool = scope === "league" ? leaguePool : globalPool;
  const poolRows = useMemo(() => pool.data?.players ?? [], [pool.data]);
  const poolById = useMemo(() => new Map(poolRows.map((r) => [r.id, r])), [poolRows]);
  const categories = pool.data?.meta?.categories?.length ? pool.data.meta.categories : DEFAULT_9CAT;
  const poolScoredBy = scoredBy(pool.data?.meta?.scoring, scope === "league" && !!leagueChoice?.roto);
  const poolState: PoolState = {
    rows: poolRows,
    loading: pool.isLoading || (leagueWaiting && !pool.data),
    error: pool.error ? userMessage(pool.error, "Couldn't load the pool") : null,
    retry: () => void pool.refetch(),
    message: pool.data?.message ?? "",
  };

  const leaders = useLiveLeadersQuery(true);
  const liveGames = useMemo(() => new Set((leaders.data?.players ?? []).filter((p) => p.game_status === 2).map((p) => p.game_id)).size, [leaders.data]);
  const season = useSeason();
  const seasonNote = season.isUpcoming ? `The ${season.label} season opens ${season.regularSeasonStart.slice(5).replace("-", "/")}; until then the numbers are ${season.prevLabel}'s.` : null;
  const liveLeaders = leaders.data?.gameDate === today ? leaders.data.players : undefined;
  const live: LiveCtx = { leaders: liveLeaders, leadersLoading: leaders.isLoading, poolById };

  // ---- focus ↔ URL

  const open = useCallback(
    (f: Focus | null, mode: "push" | "replace" = "push", how: "jump" | "flip" = "jump") => {
      setFocusState(f);
      setFlipped(how === "flip");
      setCompare(false);
      if (f) {
        remember(f);
        setPane("sheet");
        if (f.kind === "game") setSlateDay(f.date);
      } else {
        setPane("list");
      }
      const url = `${pathname}${focusToSearch(f)}`;
      if (`${window.location.pathname}${window.location.search}` !== url) {
        if (mode === "push") window.history.pushState(null, "", url);
        else window.history.replaceState(null, "", url);
      }
    },
    [pathname, remember]
  );

  // The rest-of-season board, from anywhere on the desk: the Rankings overview with its board switched.
  const openLiveBoard = useCallback(() => {
    setPoolConfig({ board: "live" });
    open({ kind: "overview", lens: "pool" });
  }, [open, setPoolConfig]);

  const onSearchPick = useCallback(
    (pick: SearchPick) => {
      if (pick.kind === "night") {
        setLensStore("slate");
        setSlateDay(pick.date);
        setCursor(0);
        open({ kind: "overview", lens: "slate" });
        setPane("list");
        return;
      }
      open(pick);
    },
    [open, setLensStore]
  );

  useEffect(() => {
    const onPop = () => {
      const f = focusFromSearch(new URLSearchParams(window.location.search));
      setFocusState(f);
      setFlipped(false);
      setCompare(false);
      setPane(f ? "sheet" : "list");
      if (f?.kind === "game") setSlateDay(f.date);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // A server re-render with a different URL (a link into the desk) wins over local state.
  const initialKey = initialFocus ? focusKey(initialFocus) : "";
  useEffect(() => {
    setFocusState(initialRef.current);
    setFlipped(false);
  }, [initialKey]);

  useEffect(() => {
    sheet.current?.scrollTo({ top: 0 });
  }, [focus, compare]);

  // ---- names

  const onIdentity = useCallback((i: Identity) => {
    setIdentities((prev) => (prev[i.id]?.name === i.name && prev[i.id]?.team === i.team ? prev : { ...prev, [i.id]: i }));
  }, []);
  const nameOf = useCallback(
    (f: Focus): string => {
      if (f.kind === "player") return identities[f.id]?.name ?? poolById.get(f.id)?.player_name ?? fallbackName(f, today);
      if (f.kind === "team") return teamInfo(f.abbrev)?.name ?? f.abbrev;
      return fallbackName(f, today);
    },
    [identities, poolById, today]
  );
  const teamOf = (f: Focus | null): string | null => (f?.kind === "player" ? identities[f.id]?.team ?? poolById.get(f.id)?.team ?? null : f?.kind === "team" ? f.abbrev : null);

  // ---- the bench

  const pinnedPlayers = useMemo(() => pinned.filter((p): p is Extract<Focus, { kind: "player" }> => p.kind === "player").map((p) => p.id), [pinned]);
  const canCompare = pinnedPlayers.length >= 2;
  const isPinned = focus != null && pinned.some((p) => sameFocus(p, focus));

  // ---- the ledger's rows and cursor

  const onRows = useCallback((list: Focus[]) => {
    rows.current = list;
    setCursor((c) => Math.min(c, Math.max(0, list.length - 1)));
  }, []);

  // ---- keys

  const teamOfRef = useRef(teamOf);
  teamOfRef.current = teamOf;
  const latest = useRef({ lens, window: window_, focus, compare, searchOpen, canCompare, cursor });
  latest.current = { lens, window: window_, focus, compare, searchOpen, canCompare, cursor };
  useEffect(() => {
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
    };
    const onKey = (e: KeyboardEvent) => {
      const L = latest.current;
      // ⌘K is the command palette's, on every desk; / is the box here.
      if (L.searchOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      if (typing(e.target)) return;
      // Enter or space on a focused button or link is that control's, not the ledger's.
      if ((e.key === "Enter" || e.key === " ") && e.target instanceof HTMLElement && (e.target.closest("button, a, [role='button'], [role='radio']"))) return;
      switch (e.key) {
        case "/":
          e.preventDefault();
          searchInput.current?.focus();
          return;
        case "[":
          setLens(nextLens(L.lens, -1));
          return;
        case "]":
          setLens(nextLens(L.lens, 1));
          return;
        case "w":
          setWindow(nextWindow(L.window, 1));
          return;
        case "W":
          setWindow(nextWindow(L.window, -1));
          return;
        case "p":
        case "P":
          if (L.focus) togglePin(L.focus);
          return;
        case "c":
        case "C":
          if (L.canCompare) setCompare((v) => !v);
          return;
        case "t":
        case "T":
          toggleTheme();
          return;
        case "g":
        case "G": {
          const team = teamOfRef.current(L.focus);
          if (team && L.focus?.kind === "player") open({ kind: "team", abbrev: team });
          return;
        }
        case "Escape":
          if (L.compare) setCompare(false);
          else open(null);
          return;
        case "ArrowDown":
        case "j":
          e.preventDefault();
          setCursor((c) => Math.min(rows.current.length - 1, c + 1));
          return;
        case "ArrowUp":
        case "k":
          e.preventDefault();
          setCursor((c) => Math.max(0, c - 1));
          return;
        case "Enter": {
          const f = rows.current[L.cursor];
          if (f) open(f);
          return;
        }
        case "ArrowRight":
        case "ArrowLeft": {
          const list = rows.current;
          const flip = flipTarget(list, L.focus, L.cursor, e.key === "ArrowRight" ? 1 : -1);
          if (!flip) return;
          e.preventDefault();
          const next = flip.row;
          setCursor(next);
          // At either end the flip lands on the sheet already open. Reopening it
          // would only mark it flipped and hold its extras back for another rest.
          if (!flip.opens) return;
          open(list[next], "push", "flip");
          // Ask for the next flip's stats now, so the sheet it opens has its numbers waiting.
          for (const id of flipNeighbours(list, next)) {
            for (const w of new Set<Window>(["season", L.window])) {
              void queryClient.prefetchQuery({ ...playerStatsQuery(id, "nba", w), meta: { toast: false } });
            }
          }
          return;
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, queryClient, setLens, setWindow, togglePin, toggleTheme]);

  // ---- render

  const showCompare = compare && canCompare;
  const context = showCompare
    ? `Compare · ${pinnedPlayers.length}`
    : focus
      ? focus.kind === "player"
        ? `${nameOf(focus)}${teamOf(focus) ? ` · ${teamOf(focus)}` : ""}`
        : focus.kind === "overview"
          ? lensInfo(focus.lens).overview
          : nameOf(focus)
      : "Board";
  const focusLive = focus?.kind === "player" ? liveLeaders?.find((p) => p.player_id === focus.id && p.game_status >= 2) : undefined;

  let sheetBody: React.ReactNode;
  if (showCompare) {
    sheetBody = <CompareSheet ids={pinnedPlayers} window={window_} poolById={poolById} open={(f) => open(f)} unpin={unpin} close={() => setCompare(false)} />;
  } else if (!focus) {
    sheetBody = (
      <BoardSheet
        today={today}
        open={(f) => open(f)}
        openSearch={() => searchInput.current?.focus()}
        leaders={liveLeaders}
        leadersLoading={leaders.isLoading}
        recent={recent}
        nameOf={nameOf}
        pool={poolRows}
        poolById={poolById}
        seasonNote={seasonNote}
        liveBoard={poolConfig.format}
        openLiveBoard={openLiveBoard}
      />
    );
  } else if (focus.kind === "player") {
    sheetBody = (
      <PlayerSheet
        key={focus.id}
        id={focus.id}
        window={window_}
        setWindow={setWindow}
        poolRow={poolById.get(focus.id)}
        categories={categories}
        today={today}
        open={(f) => open(f)}
        pinned={isPinned}
        togglePin={() => togglePin(focus)}
        canCompare={canCompare}
        onCompare={() => setCompare(true)}
        live={focusLive}
        flip={flipped}
        known={identities[focus.id]}
        onIdentity={onIdentity}
        liveBoard={poolConfig.format}
      />
    );
  } else if (focus.kind === "team") {
    sheetBody = <TeamSheet key={focus.abbrev} abbrev={focus.abbrev} today={today} open={(f) => open(f)} pinned={isPinned} togglePin={() => togglePin(focus)} />;
  } else if (focus.kind === "game") {
    sheetBody = <GameSheet key={`${focus.date}:${focus.gameId}`} date={focus.date} gameId={focus.gameId} today={today} open={(f) => open(f)} live={live} />;
  } else if (focus.kind === "market") {
    sheetBody = <MarketSheet key={focus.section} section={focus.section} open={(f) => open(f)} focus={focus} />;
  } else if (focus.lens === "pool" && poolConfig.board === "live") {
    sheetBody = <LivePoolOverview config={poolConfig} setConfig={setPoolConfig} focus={focus} open={(f) => open(f)} />;
  } else if (focus.lens === "pool") {
    sheetBody = (
      <PoolOverview
        rows={poolRows}
        loading={poolState.loading}
        error={poolState.error}
        message={poolState.message}
        meta={pool.data?.meta ?? null}
        config={poolConfig}
        score={poolScore(scope, poolConfig.format)}
        setConfig={setPoolConfig}
        league={{ choice: leagueChoice, choices, note: leagueNote, pick: setSelectedTeam }}
        categories={categories}
        focus={focus}
        open={(f) => open(f)}
      />
    );
  } else if (focus.lens === "teams") {
    sheetBody = <TeamsOverview focus={focus} open={(f) => open(f)} />;
  } else if (focus.lens === "slate") {
    sheetBody = <SlateOverview today={today} open={(f) => open(f)} live={live} />;
  } else {
    sheetBody = <MarketOverview open={(f) => open(f)} focus={focus} />;
  }

  return (
    <>
      <DeskBar
        desk="scout"
        right={
          liveGames > 0 ? (
            <span className={dk.badge}>
              <span className={dk.liveDot} />
              {liveGames} live
            </span>
          ) : null
        }
      >
        <span className={dk.label} style={{ color: "var(--text-2)", maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis" }}>
          {context}
        </span>
      </DeskBar>

      <div className={s.toolbar} data-search={searchOpen}>
        <div className={s.toolLeft}>
          <button type="button" className={`${dk.btn} ${dk.btnSmall} ${s.listToggle}`} onClick={() => setPane((p) => (p === "list" ? "sheet" : "list"))} aria-pressed={pane === "list"}>
            <LayoutList size={13} />
            {pane === "list" ? "Sheet" : "List"}
          </button>
          <SegRail label="Lens" active={lens} className={s.lensRail}>
            {LENSES.map((l) => {
              const on = lens === l.id;
              return (
                <button key={l.id} type="button" role="radio" aria-checked={on} className={`${dk.seg} ${on ? dk.segOn : ""}`} onClick={() => setLens(l.id)} title={l.title}>
                  <span className={dk.segLabel}>{l.label}</span>
                </button>
              );
            })}
          </SegRail>
          <span className={`${dk.kbd} ${dk.wideOnly}`}>[ ]</span>
        </div>
        <div className={s.toolCenter}>
          <SearchBox pool={poolRows} recent={recent} today={today} onPick={onSearchPick} nameOf={nameOf} inputRef={searchInput} onOpenChange={setSearchOpen} />
        </div>
        <div className={s.toolRight}>
          <span className={`${dk.label} ${dk.wideOnly}`}>Window</span>
          <SegRail label="Stat window" active={window_} className={s.windowRail}>
            {(["season", "l5", "l10", "l15", "l30"] as const).map((w: Window) => {
              const on = window_ === w;
              return (
                <button key={w} type="button" role="radio" aria-checked={on} className={`${dk.seg} ${on ? dk.segOn : ""}`} onClick={() => setWindow(w)} title="Per-game averages over the season or the last N games">
                  <span className={dk.segLabel}>{windowLabel(w)}</span>
                </button>
              );
            })}
          </SegRail>
          <span className={`${dk.kbd} ${dk.wideOnly}`}>W</span>
        </div>
      </div>

      <Bench pinned={pinned} focus={focus} compare={showCompare} nameOf={nameOf} open={(f) => open(f)} unpin={unpin} clear={clearPins} toggleCompare={() => setCompare((v) => !v)} />

      <div className={`${s.body} ${dk.desk}`} data-pane={pane}>
        <aside className={s.ledger}>
          <Ledger lens={lens} focus={focus} open={(f) => open(f)} cursor={cursor} setCursor={setCursor} onRows={onRows} pool={poolState} today={today} slateDay={slateDay} setSlateDay={setSlateDay} />
        </aside>
        <main ref={sheet} className={s.sheet} tabIndex={-1} aria-live="polite">
          {sheetBody}
        </main>
      </div>

      <DeskStatus keys={KEYS}>
        {pool.data?.meta ? (
          <span>
            Pool · {pool.data.meta.season ?? season.label} · {pool.data.meta.pool_size} players
            {poolScoredBy ? ` · scored by ${poolScoredBy}` : ""}
            {pool.data.meta.as_of ? ` · as of ${pool.data.meta.as_of}` : ""}
          </span>
        ) : null}
        {focus?.kind === "game" ? <span>{dayName(focus.date, today)}</span> : null}
      </DeskStatus>
    </>
  );
}
