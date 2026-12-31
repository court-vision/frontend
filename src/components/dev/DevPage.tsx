"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { LayoutList, Search, SquareTerminal } from "lucide-react";
import { DeskBar, DeskStatus } from "@/components/desk/DeskBar";
import { SegRail } from "@/components/desk/SegRail";
import { useDeskTheme } from "@/components/desk/useDeskTheme";
import { useDeskCommands, type PaletteCommand } from "@/components/desk/usePalette";
import { API_BASE } from "@cv/core/endpoints";
import { getTodayDate } from "@cv/core/hooks/useGames";
import { useOpenApiQuery, useRawHealthQuery } from "@cv/core/hooks/useDev";
import { userMessage } from "@cv/core/lib/api-error";
import { publicOps, type ApiOp } from "@cv/core/lib/openapi";
import { GUIDES } from "./Guides";
import { KeysSheet } from "./Keys";
import { Overview } from "./Overview";
import { PlaygroundLedger, PlaygroundSheet } from "./Playground";
import { QueryLedger, QuerySheet, useCanvas } from "./Query";
import { GuideSheet, OpFinder, OpSheet, ReferenceLedger, type RefSelection } from "./Reference";
import { Skeleton } from "./blocks";
import { useDemoKeys, useDemoQuery, useLiveKeys, useLiveQuery, type KeysModel, type QueryModel } from "./useDevModels";
import { useDevStore, useSessionKey, type HistoryEntry } from "./useDevStore";
import { CLI_START, cliParam, VIEWS, devInitial, nextView, type CliSelection, type DevInitial, type DevView } from "./views";
import dk from "@/components/desk/desk.module.css";
import s from "./dev.module.css";

/** The CLI docs with their recorded output: a chunk of their own, loaded when the view is opened. */
const CliLedger = dynamic(() => import("./cli/CliView").then((m) => m.CliLedger));
const CliSheet = dynamic(() => import("./cli/CliView").then((m) => m.CliSheet), { loading: () => <Skeleton rows={8} /> });

const KEYS: Array<[string, string]> = [
  ["[ ]", "view"],
  ["/", "route"],
  ["⌘⏎", "send / run"],
  ["T", "theme"],
];

const CLI_KEYS: Array<[string, string]> = [
  ["[ ]", "view"],
  ["/", "command"],
  ["T", "theme"],
];

/** Which side a phone or a narrow window shows first: the sheet where one is asked for, else the list. */
function firstPane(at: DevInitial): "list" | "sheet" {
  if (at.view === "reference" || at.view === "playground") return at.op || at.guide ? "sheet" : "list";
  return at.view === "query" ? "list" : "sheet";
}

export function DevPage({ demo, initial }: { demo: boolean; initial: DevInitial }) {
  return demo ? <DemoDev initial={initial} /> : <LiveDev initial={initial} />;
}

function LiveDev({ initial }: { initial: DevInitial }) {
  return <DevDesk demo={false} initial={initial} keys={useLiveKeys()} query={useLiveQuery()} />;
}

function DemoDev({ initial }: { initial: DevInitial }) {
  return <DevDesk demo initial={initial} keys={useDemoKeys()} query={useDemoQuery()} />;
}

function DevDesk({ demo, initial, keys, query }: { demo: boolean; initial: DevInitial; keys: KeysModel; query: QueryModel }) {
  const pathname = usePathname();
  const [view, setViewState] = useState<DevView>(initial.view);
  const [opId, setOpId] = useState<string | null>(initial.op);
  const [guideId, setGuideId] = useState<string | null>(initial.guide);
  const [cli, setCli] = useState<CliSelection>(initial.cli ?? CLI_START);
  const cliFilter = useRef<HTMLInputElement>(null);
  const [replayed, setReplayed] = useState<HistoryEntry | null>(null);
  const [finderOpen, setFinderOpen] = useState(false);
  const [pane, setPane] = useState<"list" | "sheet">(firstPane(initial));
  const [today] = useState(() => getTodayDate());
  const sheet = useRef<HTMLElement>(null);
  const toggleTheme = useDeskTheme((st) => st.toggle);
  const loadKey = useSessionKey((st) => st.load);
  useEffect(() => {
    void useDevStore.persist?.rehydrate();
    loadKey();
  }, [loadKey]);

  const spec = useOpenApiQuery();
  const ops = useMemo(() => (spec.data ? publicOps(spec.data) : []), [spec.data]);
  const health = useRawHealthQuery();
  const { canvas, setCanvas, addToCanvas } = useCanvas(query.saved);

  // ---- URL

  const sync = useCallback(
    (next: { view: DevView; op: string | null; guide: string | null; cli: CliSelection }, mode: "push" | "replace") => {
      const q = new URLSearchParams();
      if (next.view !== "overview") q.set("view", next.view);
      if (next.op && (next.view === "reference" || next.view === "playground")) q.set("op", next.op);
      if (next.guide && next.view === "reference") q.set("g", next.guide);
      const page = next.view === "cli" ? cliParam(next.cli) : null;
      if (page) q.set(...page);
      if (demo) q.set("demo", "");
      const qs = q.toString().replace(/=(&|$)/g, "$1");
      const url = `${pathname}${qs ? `?${qs}` : ""}`;
      if (`${window.location.pathname}${window.location.search}` === url) return;
      if (mode === "push") window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    },
    [pathname, demo]
  );

  const go = useCallback(
    (next: DevView, extra?: { op?: string | null; guide?: string | null; cli?: CliSelection }) => {
      const op = extra?.op === undefined ? opId : extra.op;
      const guide = extra?.guide === undefined ? guideId : extra.guide;
      const page = extra?.cli ?? cli;
      setViewState(next);
      if (extra?.op !== undefined) setOpId(extra.op);
      if (extra?.guide !== undefined) setGuideId(extra.guide);
      if (extra?.cli) setCli(extra.cli);
      sync({ view: next, op, guide, cli: page }, "push");
    },
    [opId, guideId, cli, sync]
  );

  const readUrl = useCallback(() => {
    const at = devInitial(Object.fromEntries(new URLSearchParams(window.location.search)));
    setViewState(at.view);
    setOpId(at.op);
    setGuideId(at.guide);
    if (at.view === "cli") setCli(at.cli ?? CLI_START);
    setPane(firstPane(at));
  }, []);
  useEffect(() => {
    window.addEventListener("popstate", readUrl);
    return () => window.removeEventListener("popstate", readUrl);
  }, [readUrl]);

  // A link followed to this page while it is up (the terminal's `help fa` ends with one, `nav dev`
  // is another) brings a new `initial`: the address by then is what was asked for.
  const shown = useRef(initial);
  useEffect(() => {
    if (shown.current === initial) return;
    shown.current = initial;
    readUrl();
  }, [initial, readUrl]);

  useEffect(() => {
    sheet.current?.scrollTo({ top: 0 });
  }, [view, opId, guideId, cli]);

  // ---- keys

  /** `/` and the toolbar's button: a route from any view, a command in the CLI docs (its list's own filter). */
  const find = useCallback(() => {
    if (latest.current.view !== "cli") return setFinderOpen(true);
    setPane("list");
    // After the list is on screen, where the window shows one side at a time.
    requestAnimationFrame(() => {
      cliFilter.current?.focus();
      cliFilter.current?.select();
    });
  }, []);
  const latest = useRef({ view, finderOpen });
  latest.current = { view, finderOpen };
  useEffect(() => {
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
    };
    const onKey = (e: KeyboardEvent) => {
      const L = latest.current;
      // ⌘K is the command palette's, on every desk; / finds a route here, as it finds on Scout and in a draft room.
      if (L.finderOpen || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (e.key === "/") {
        e.preventDefault();
        find();
      } else if (e.key === "[") go(nextView(L.view, -1));
      else if (e.key === "]") go(nextView(L.view, 1));
      else if (e.key === "t" || e.key === "T") toggleTheme();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, find, toggleTheme]);

  // The route finder from the command palette too, listed first while this desk is up.
  useDeskCommands(
    useMemo<PaletteCommand[]>(
      () => [
        {
          id: "developer-route",
          label: "Find a route…",
          note: "Every public route, by path, words or tag",
          icon: <Search size={14} />,
          keys: "/",
          group: "Developer",
          keywords: ["route", "api", "endpoint", "reference", "find", "search", "openapi"],
          run: () => setFinderOpen(true),
        },
        {
          id: "developer-cli",
          label: "CLI docs",
          note: "The terminal and cv: every command, with examples",
          icon: <SquareTerminal size={14} />,
          group: "Developer",
          keywords: ["cli", "cv", "terminal", "command", "commands", "help", "docs", "install"],
          run: () => go("cli"),
        },
      ],
      [go]
    )
  );

  // ---- selections

  const op = useMemo(() => ops.find((o) => o.id === opId) ?? null, [ops, opId]);
  const selection: RefSelection | null = guideId ? { kind: "guide", id: guideId } : opId ? { kind: "op", id: opId } : null;
  const selectRef = (sel: RefSelection) => {
    setPane("sheet");
    if (sel.kind === "guide") go("reference", { guide: sel.id, op: null });
    else go("reference", { op: sel.id, guide: null });
  };
  const selectCli = (sel: CliSelection) => {
    setPane("sheet");
    go("cli", { cli: sel });
  };
  const pickOp = (o: ApiOp) => {
    setReplayed(null);
    setPane("sheet");
    go(view === "reference" ? "reference" : "playground", { op: o.id, guide: null });
  };
  const tryIt = (o: ApiOp) => {
    setReplayed(null);
    setPane("sheet");
    go("playground", { op: o.id, guide: null });
  };
  const replay = (h: HistoryEntry) => {
    setReplayed(h);
    setPane("sheet");
    if (h.opId) go("playground", { op: h.opId, guide: null });
  };

  const context =
    view === "overview" ? "Overview" : view === "reference" ? (selection?.kind === "guide" ? GUIDES.find((g) => g.id === selection.id)?.title ?? "Reference" : op ? `${op.method} ${op.path}` : "Reference") : view === "playground" ? (op ? `${op.method} ${op.path}` : "Playground") : view === "keys" ? "Keys" : view === "cli" ? (cli.kind === "command" ? `CLI · ${cli.id}` : "CLI") : "Query";
  const hasLedger = view === "reference" || view === "playground" || view === "query" || view === "cli";
  const healthState = health.isError ? "down" : !health.data ? "unknown" : health.data.status === "ok" ? "ok" : "degraded";

  return (
    <>
      <DeskBar
        desk="developer"
        demo={demo}
        right={
          <span className={s.baseChip} title={`${API_BASE} · ${healthState}`}>
            <span className={s.dot} data-state={healthState} />
            {API_BASE.replace(/^https?:\/\//, "")}
          </span>
        }
      >
        <span className={dk.label} style={{ color: "var(--text-2)", maxWidth: 360, overflow: "hidden", textOverflow: "ellipsis" }}>
          Developer · {context}
        </span>
      </DeskBar>

      <div className={s.toolbar}>
        <button type="button" className={`${dk.btn} ${dk.btnSmall} ${s.listToggle}`} onClick={() => setPane((p) => (p === "list" ? "sheet" : "list"))} disabled={!hasLedger}>
          <LayoutList size={13} />
          {pane === "list" ? "Sheet" : "List"}
        </button>
        <SegRail label="View" active={view} className={s.viewRail}>
          {VIEWS.map((v) => {
            const on = view === v.id;
            return (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={on}
                className={`${dk.seg} ${on ? dk.segOn : ""}`}
                onClick={() => {
                  setPane(firstPane({ view: v.id, op: opId, guide: guideId, cli }));
                  go(v.id);
                }}
                title={v.title}
              >
                <span className={dk.segLabel}>{v.label}</span>
              </button>
            );
          })}
        </SegRail>
        <span className={`${dk.kbd} ${dk.wideOnly}`}>[ ]</span>
        <span className={`${dk.divider} ${dk.wideOnly}`} />
        <button type="button" className={`${dk.btn} ${s.finderBtn}`} onClick={find} disabled={view !== "cli" && ops.length === 0} title={view === "cli" ? "Find a command (/)" : "Find a route (/)"}>
          <Search size={13} />
          {view === "cli" ? "Find a command" : "Find a route"}
          <span className={`${dk.kbd} ${dk.wideOnly}`}>/</span>
        </button>
        <span className={dk.spacer} />
        {spec.isError && view !== "cli" ? (
          <>
            <span className={dk.error}>Couldn&apos;t read the API&apos;s OpenAPI document: {userMessage(spec.error, "unreachable")}</span>
            <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={() => void spec.refetch()}>
              Try again
            </button>
          </>
        ) : null}
      </div>

      <div className={`${s.body} ${hasLedger ? "" : s.bodyWide} ${dk.desk}`} data-pane={hasLedger ? pane : "sheet"}>
        {hasLedger ? (
          <aside className={s.ledger}>
            {view === "reference" ? (
              <ReferenceLedger ops={ops} selected={selection} select={selectRef} loading={spec.isLoading} />
            ) : view === "playground" ? (
              <PlaygroundLedger ops={ops} opId={opId} pick={pickOp} replay={replay} />
            ) : view === "cli" ? (
              <CliLedger selected={cli} select={selectCli} filterRef={cliFilter} />
            ) : (
              <QueryLedger model={query} canvas={canvas} add={(t) => { addToCanvas(t); setPane("sheet"); }} />
            )}
          </aside>
        ) : null}
        <main ref={sheet} className={s.sheet} tabIndex={-1}>
          {view === "overview" ? (
            <Overview health={health.data} healthError={health.isError} opCount={ops.length || null} keyCount={keys.signedIn ? keys.keys.length : null} signedIn={keys.signedIn} demo={demo} go={(v) => go(v)} />
          ) : view === "reference" ? (
            selection?.kind === "guide" ? (
              <GuideSheet guide={GUIDES.find((g) => g.id === selection.id) ?? GUIDES[0]} openGuide={(id) => selectRef({ kind: "guide", id })} />
            ) : op && spec.data ? (
              <OpSheet doc={spec.data} op={op} base={API_BASE} today={today} tryIt={tryIt} />
            ) : spec.isLoading ? (
              <Skeleton rows={8} />
            ) : (
              <GuideSheet guide={GUIDES[0]} openGuide={(id) => selectRef({ kind: "guide", id })} />
            )
          ) : view === "playground" ? (
            spec.data ? (
              <PlaygroundSheet doc={spec.data} op={op} base={API_BASE} today={today} replayed={replayed} />
            ) : (
              <Skeleton rows={8} />
            )
          ) : view === "keys" ? (
            <KeysSheet model={keys} openPlayground={() => go("playground")} />
          ) : view === "cli" ? (
            <CliSheet selected={cli} select={selectCli} />
          ) : (
            <QuerySheet model={query} canvas={canvas} setCanvas={setCanvas} />
          )}
        </main>
      </div>

      <DeskStatus keys={view === "cli" ? CLI_KEYS : KEYS}>
        {spec.data?.info ? (
          <span>
            {spec.data.info.title ?? "API"} {spec.data.info.version ?? ""} · {ops.length} public routes
          </span>
        ) : null}
        {health.data?.version ? <span>backend {health.data.version}</span> : null}
      </DeskStatus>

      <OpFinder open={finderOpen} onOpenChange={setFinderOpen} ops={ops} onPick={pickOp} />
    </>
  );
}
