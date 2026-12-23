"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronRight, FileText, Folder, FolderOpen, SquareTerminal } from "lucide-react";
import { useTerminal } from "@/components/desk/useTerminal";
import { Block, CopyBtn } from "../blocks";
import { renderGuide } from "../Reference";
import { CLI_START, devInitial, type CliSelection } from "../views";
import { commandPage, linked, needsTeam } from "./docs";
import { recordedOf, type Example, type Line } from "./examples";
import { GUIDES, type CliGuide, type GuidePart } from "./guides";
import { placePage, type PlacePage } from "./places";
import { CLI, commandNamed, otherNames, type Command } from "./reference";
import { commandGroups, DAY, filtered, firstFound, namesakes, trailTo, type TreeNode } from "./tree";
import dk from "@/components/desk/desk.module.css";
import s from "../dev.module.css";
import c from "./cli.module.css";

type Select = (sel: CliSelection) => void;

// ---------------------------------------------------------------------------
// Ledger: the terminal's folders, as a tree
// ---------------------------------------------------------------------------

/** Closed until asked for: a day has a team's files again, and `bin/` is long. */
const FOLDED = new Set([DAY, "bin"]);

type Folds = Record<string, boolean>;

/** The folds with every folder on the way to a page open. */
function openTo(trail: TreeNode[], folds: Folds): Folds {
  const shut = trail.filter((n) => n.children && !(folds[n.path] ?? !FOLDED.has(n.path)));
  return shut.length ? { ...folds, ...Object.fromEntries(shut.map((n) => [n.path, true])) } : folds;
}

const holds = (n: TreeNode) => (n.children ?? []).reduce((sum, g) => sum + g.nodes.length, 0);

export function CliLedger({ selected, select, filterRef }: { selected: CliSelection; select: Select; filterRef: React.RefObject<HTMLInputElement | null> }) {
  const [q, setQ] = useState("");
  const nodes = useMemo(() => filtered(q), [q]);
  const trail = useMemo(() => trailTo(selected), [selected]);
  // The folders opened and closed so far; any other is open unless it starts folded.
  const [folds, setFolds] = useState(() => openTo(trail, {}));
  const at = trail[trail.length - 1]?.path;
  const row = useRef<HTMLDivElement>(null);
  // A page opened from a link is seen in the tree: the folders on the way to it open, and so does its own.
  useEffect(() => {
    setFolds((prev) => openTo(trail, prev));
    const frame = requestAnimationFrame(() => row.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [trail]);
  // What the filter found is all in view.
  const isOpen = (n: TreeNode) => (q.trim() ? true : folds[n.path] ?? !FOLDED.has(n.path));
  const fold = (n: TreeNode, open: boolean) => setFolds((prev) => ({ ...prev, [n.path]: open }));

  const branch = (nodes: TreeNode[]) =>
    nodes.map((n) => {
      const open = n.children != null && isOpen(n);
      const on = n.path === at;
      const press = () => {
        // A folder opens with its page; pressed again, it closes.
        if (n.children) fold(n, n.sel && !on ? true : !open);
        if (n.sel) select(n.sel);
      };
      return (
        <li key={n.path}>
          <div ref={on ? row : undefined} className={`${c.node} ${on ? c.nodeOn : ""}`}>
            {n.children ? (
              <button type="button" className={c.chevron} aria-expanded={open} aria-label={`What is in ${n.name}`} onClick={() => fold(n, !open)}>
                <ChevronRight size={13} data-open={open || undefined} />
              </button>
            ) : (
              <span className={c.chevron} />
            )}
            <button type="button" className={c.nodeName} aria-current={on || undefined} onClick={press} title={n.about}>
              <NodeIcon node={n} open={open} />
              <span className={c.name}>{n.name}</span>
              {/* A folder says how much is in it; what the filter found, what it is. */}
              {q.trim() ? <span className={c.about}>{n.about}</span> : holds(n) > 1 ? <span className={c.count}>{holds(n)}</span> : null}
            </button>
          </div>
          {open ? (
            <ul className={c.inside}>
              {n.children!.map((g, i) => (
                <Fragment key={g.title ?? i}>
                  {g.title ? <li className={c.groupName}>{g.title}</li> : null}
                  {branch(g.nodes)}
                </Fragment>
              ))}
            </ul>
          ) : null}
        </li>
      );
    });

  return (
    <>
      <div className={s.ledgerHead}>
        <input
          ref={filterRef}
          className={s.filter}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            const first = e.key === "Enter" && q.trim() ? firstFound(q) : null;
            if (first) select(first);
            else if (e.key === "Escape") e.currentTarget.blur();
          }}
          placeholder="Filter: lineup, drop, git"
          aria-label="Filter the CLI docs"
        />
      </div>
      <nav className={c.tree} aria-label="CLI docs">
        <ul>{branch(nodes)}</ul>
        {nodes.length === 0 ? <div className={s.ledgerEmpty}>Nothing matches “{q}”.</div> : null}
      </nav>
      <dl className={c.foot}>
        <div>
          <dt>in the app</dt>
          <dd>
            <span className={dk.kbd}>`</span> opens it
          </dd>
        </div>
        <div>
          <dt>on your computer</dt>
          <dd>
            <button type="button" className={c.footLink} onClick={() => select({ kind: "guide", id: "cv" })}>
              cv
            </button>
          </dd>
        </div>
      </dl>
    </>
  );
}

function NodeIcon({ node, open }: { node: TreeNode; open?: boolean }) {
  const Icon = node.kind === "folder" ? (open ? FolderOpen : Folder) : node.kind === "command" ? SquareTerminal : node.kind === "guide" ? BookOpen : FileText;
  return <Icon size={13} className={c.icon} aria-hidden />;
}

// ---------------------------------------------------------------------------
// Sheet
// ---------------------------------------------------------------------------

export function CliSheet({ selected, select }: { selected: CliSelection; select: Select }) {
  // An address that names nothing opens where the docs start.
  const found = trailTo(selected);
  const trail = found.length ? found : trailTo(CLI_START);
  const node = trail[trail.length - 1];
  const sel = node.sel!;
  return (
    <>
      <Crumbs trail={trail} select={select} />
      <div key={node.path} className={`${s.sheetInner} ${c.page}`}>
        {sel.kind === "command" ? (
          <CommandSheet command={commandNamed(sel.id)!} node={node} select={select} />
        ) : sel.kind === "place" ? (
          <PlaceSheet page={placePage(sel.id)!} node={node} select={select} />
        ) : (
          <CliGuideSheet guide={GUIDES.find((g) => g.id === sel.id)!} select={select} />
        )}
      </div>
    </>
  );
}

/** Where the page is, as a path: each folder on the way opens. */
function Crumbs({ trail, select }: { trail: TreeNode[]; select: Select }) {
  return (
    <nav className={c.crumbs} aria-label="Where this page is">
      <ol className={c.path}>
        <Folder size={12} className={c.icon} aria-hidden />
        {trail.map((n, i) => {
          const last = i === trail.length - 1;
          const name = n.name.replace(/\/$/, "");
          return (
            <li key={n.path}>
              {i ? <ChevronRight size={11} className={c.sep} aria-hidden /> : null}
              {last || !n.sel ? <span aria-current={last ? "page" : undefined}>{name}</span> : <button type="button" onClick={() => select(n.sel!)}>{name}</button>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** What kind of thing a page is about, over its name. */
function Eyebrow({ children }: { children: React.ReactNode }) {
  return <span className={c.eyebrow}>{children}</span>;
}

/** The folder a file is in, in words. */
function inWords(node: TreeNode): string {
  const depth = node.path.split("/").length;
  return depth === 1 ? "at the top" : depth === 2 ? "in a team's folder" : "in a day's folder";
}

function PlaceSheet({ page, node, select }: { page: PlacePage; node: TreeNode; select: Select }) {
  return (
    <>
      <header className={s.head}>
        <div className={s.headBody}>
          <Eyebrow>{node.kind === "folder" ? "folder" : `file ${inWords(node)}`}</Eyebrow>
          <h1 className={`${s.headPath} ${c.usage}`}>
            <b>{node.name}</b>
          </h1>
          <span className={s.headSub}>{page.summary}</span>
        </div>
      </header>
      <section className={`${s.block} ${c.guide}`}>
        {page.parts.map((part, i) => (
          <Part key={i} part={part} select={select} />
        ))}
      </section>
      <SeeAlso see={page.see} select={select} />
    </>
  );
}

/** Two spellings of one flag (-y, --yes) share a row. */
function flagRows(flags: Array<[string, string]>): Array<[string, string]> {
  const rows: Array<[string, string]> = [];
  for (const [flag, about] of flags) {
    const same = rows.find((row) => row[1] === about);
    if (same) same[0] += `, ${flag}`;
    else rows.push([flag, about]);
  }
  return rows;
}

function CommandSheet({ command, node, select }: { command: Command; node: TreeNode; select: Select }) {
  const page = commandPage(command.name);
  const elsewhere = namesakes(node);
  const also = otherNames(command.name);
  const text = (body: string) => renderGuide(body, (href) => door(href, select));
  const rows = [...(page.takes ?? []), ...flagRows(command.flags)];
  const takesPlays = command.name === "plays" || command.name === "tail";
  return (
    <>
      <header className={s.head}>
        <div className={s.headBody}>
          <Eyebrow>{node.kind === "file" ? `file ${inWords(node)}` : "command"}</Eyebrow>
          <h1 className={`${s.headPath} ${c.usage}`}>
            <b>{command.name}</b>
            {command.usage ? <em>{command.usage}</em> : null}
          </h1>
          <span className={s.headSub}>{sentence(command.about)}</span>
          <span className={s.headChips}>
            {command.writes ? <span className={`${dk.chip} ${dk.pv}`}>asks before it sends</span> : null}
            {page.team && node.kind === "command" ? <span className={`${dk.chip} ${dk.flat}`}>in a team&apos;s folder</span> : null}
            {command.home === "cli" ? <span className={`${dk.chip} ${dk.flat}`}>only in cv</span> : null}
            {also.length ? <span className={`${dk.chip} ${dk.flat}`}>also {also.join(", ")}</span> : null}
          </span>
        </div>
      </header>

      {page.body || command.stands.length || node.kind === "file" ? (
        <section className={s.block}>
          {command.stands.length ? (
            <div className={`${s.linkRow} ${c.stands}`}>
              <span className={s.muted}>Another name for</span>
              {command.stands.map((name) => (
                <SeeButton key={name} to={name} select={select} />
              ))}
              <span className={s.muted}>and takes what {command.stands.length > 1 ? "they take" : "it takes"}.</span>
            </div>
          ) : null}
          {page.body ? <div className={s.prose}>{text(page.body)}</div> : null}
          {node.kind === "file" ? (
            <div className={`${s.linkRow} ${c.alsoIn}`}>
              <span className={s.muted}>
                {/* `cat plays` prints the ones so far: `plays` itself goes on. */}
                <code>cat {command.name}</code> {node.line === command.name ? "prints it, and so does its name alone." : <>is <code>{node.line}</code>.</>}
                {elsewhere.length ? " Also in" : ""}
              </span>
              {elsewhere.map((n) => (
                <SeeButton key={n.path} to={`place:${n.path}`} select={select} />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {rows.length ? (
        <Block title="What it takes">
          <Rows rows={rows} />
        </Block>
      ) : null}
      {takesPlays ? (
        <Block title="Kinds of play" note="name one or several; any of its words will do">
          <Rows rows={CLI.plays.map((k) => [k.words.join("  "), k.about])} />
        </Block>
      ) : null}

      {page.examples?.length ? (
        <Block title={page.examples.length > 1 ? "Examples" : "Example"} note={page.examples.some((e) => recordedOf(e)) ? "as the terminal prints it, on the demo's sample team" : undefined}>
          {page.examples.map((e) => (
            <ExampleView key={`${e.line}${e.before ?? ""}`} example={e} />
          ))}
        </Block>
      ) : null}

      <SeeAlso see={page.see} select={select} />
    </>
  );
}

function SeeAlso({ see, select }: { see?: string[]; select: Select }) {
  if (!see?.length) return null;
  return (
    <Block title="See also">
      <div className={s.linkRow}>
        {see.map((to) => (
          <SeeButton key={to} to={to} select={select} />
        ))}
      </div>
    </Block>
  );
}

function CliGuideSheet({ guide, select }: { guide: CliGuide; select: Select }) {
  const next = GUIDES[GUIDES.findIndex((g) => g.id === guide.id) + 1];
  return (
    <>
      <header className={s.head}>
        <div className={s.headBody}>
          <Eyebrow>guide</Eyebrow>
          <h1 className={`${s.headTitle} ${c.title}`}>{guide.title}</h1>
          <span className={s.headSub}>{guide.summary}</span>
        </div>
      </header>
      <section className={`${s.block} ${c.guide}`}>
        {guide.parts.map((part, i) => (
          <Part key={i} part={part} select={select} />
        ))}
        {next ? (
          <div className={c.next}>
            <button type="button" className={dk.btn} onClick={() => select({ kind: "guide", id: next.id })}>
              Next: {next.title} →
            </button>
          </div>
        ) : null}
      </section>
    </>
  );
}

function Part({ part, select }: { part: GuidePart; select: Select }) {
  if (typeof part === "string") return <div className={s.prose}>{renderGuide(part, (href) => door(href, select))}</div>;
  if ("example" in part) return <ExampleView example={part.example} />;
  if ("rows" in part) return <Rows rows={part.rows} head={part.head} />;
  switch (part.list) {
    case "places":
      return <Rows rows={CLI.places.map((p) => [`/${p.name}`, p.about])} />;
    case "commands":
      return (
        <div className={c.commands}>
          {commandGroups().map((g) => (
            <section key={g.title}>
              <h2 className={dk.label}>{g.title}</h2>
              <dl>
                {g.commands.map((cmd) => (
                  <div key={cmd.name}>
                    <dt>
                      <button type="button" onClick={() => select({ kind: "command", id: cmd.name })}>
                        {cmd.name}
                      </button>
                    </dt>
                    <dd>{cmd.about}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      );
    case "filters":
      return <Rows rows={CLI.filters.map((f) => [`${f.name} ${f.usage}`, f.about])} />;
    case "macros":
      return <Rows rows={CLI.macros.map((m) => [`@${m.name}${m.counted ? ":5" : ""}`, m.about])} />;
    case "called":
      return (
        <dl className={c.called}>
          {CLI.called.map(([nick, name]) => (
            <div key={nick}>
              <dt>{nick}</dt>
              <dd>{name}</dd>
            </div>
          ))}
        </dl>
      );
  }
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/** What to type, and what it means. */
function Rows({ rows, head }: { rows: Array<[string, string]>; head?: [string, string] }) {
  return (
    <table className={`${s.table} ${c.rows}`}>
      {head ? (
        <thead>
          <tr>
            <th>{head[0]}</th>
            <th>{head[1]}</th>
          </tr>
        </thead>
      ) : null}
      <tbody>
        {rows.map(([word, about]) => (
          <tr key={word}>
            <td className={s.mono}>{word}</td>
            <td className={s.desc}>{about}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SeeButton({ to, select }: { to: string; select: Select }) {
  const sel = linked(to);
  const node = trailTo(sel).at(-1);
  if (!node) return null;
  const guide = node.kind === "guide";
  // A folder, and a file in more than one, are named with the way there.
  const path = sel.kind === "place" && node.path !== "~" ? `~/${node.path}` : node.name;
  return (
    <button type="button" className={`${dk.btn} ${dk.btnSmall} ${guide ? "" : c.mono}`} onClick={() => select(sel)}>
      <NodeIcon node={node} />
      {guide ? node.about : path}
    </button>
  );
}

/**
 * An example: the line, a way to take it (copied, or typed on the terminal's prompt, where you read
 * it and press ⏎ yourself), and what it printed when it was recorded.
 */
function ExampleView({ example }: { example: Example }) {
  const recorded = recordedOf(example);
  const type = useTerminal((st) => st.typeLine);
  return (
    <figure className={c.example}>
      {example.says ? <figcaption className={c.says}>{example.says}</figcaption> : null}
      <div className={c.shell}>
        <div className={c.line} data-alone={recorded ? undefined : ""}>
          <code className={c.typed}>
            <span className={c.prompt} aria-hidden>
              ❯
            </span>
            {example.line}
          </code>
          <span className={c.tools}>
            <button type="button" className={`${dk.btn} ${dk.btnSmall} ${c.tryIt}`} onClick={() => type(example.line, needsTeam(example))} title="Type it on the terminal's prompt; it runs when you press ⏎">
              <SquareTerminal size={12} /> Try it
            </button>
            <CopyBtn text={example.line} />
          </span>
        </div>
        {recorded ? (
          <pre className={c.screen} tabIndex={0} aria-label={`What ${example.line} prints`} data-view={example.view ? "" : undefined}>
            {recorded.screen.map((line, i) => (
              <ScreenLine key={i} line={line} />
            ))}
          </pre>
        ) : null}
      </div>
    </figure>
  );
}

function ScreenLine({ line }: { line: Line }) {
  return (
    <span className={c.screenLine}>
      {line.map((span, i) =>
        span.c || span.b || span.i ? (
          <span key={i} data-c={span.c} data-b={span.b} data-i={span.i}>
            {celled(span.t)}
          </span>
        ) : (
          <Fragment key={i}>{celled(span.t)}</Fragment>
        )
      )}
      {"\n"}
    </span>
  );
}

/** What the page's mono font may lack (arrows, boxes, blocks, braille): its stand-in's width is another font's. */
const DRAWN = /([\u2190-\u28ff])/;

/** A terminal gives every character a cell of one width; here a drawn one gets a cell of its own to stay in. */
function celled(text: string): React.ReactNode {
  if (!DRAWN.test(text)) return text;
  return text.split(DRAWN).map((part, i) =>
    i % 2 ? (
      <span key={i} className={c.cell}>
        {part}
      </span>
    ) : (
      part
    )
  );
}

/** A link of a page's text into these docs opens here; any other is the page's own. */
function door(href: string, select: Select): (() => void) | null {
  const url = new URL(href, "https://cv.invalid");
  if (url.pathname !== "/developer" || url.searchParams.get("view") !== "cli") return null;
  const { cli } = devInitial(Object.fromEntries(url.searchParams));
  return () => select(cli ?? CLI_START);
}

/** The table's line as a sentence: "What is here: your teams, a week, a day." */
function sentence(about: string): string {
  // A command named first keeps its own letters ("-w: nothing drops him").
  const said = /^[a-z]/.test(about) && !/^\w+:/.test(about) ? about[0].toUpperCase() + about.slice(1) : about;
  return /[.!?]$/.test(said) ? said : `${said}.`;
}
