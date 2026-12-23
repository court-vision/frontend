"use client";

import { Fragment, useMemo, useState } from "react";
import { BookOpen, SquareTerminal } from "lucide-react";
import { useTerminal } from "@/components/desk/useTerminal";
import { Block, CopyBtn } from "../blocks";
import { renderGuide } from "../Reference";
import type { CliSelection } from "../views";
import { commandPage, commandSearch, guideSearch, linked, needsTeam } from "./docs";
import { recordedOf, type Example, type Line } from "./examples";
import { GUIDES, type CliGuide, type GuidePart } from "./guides";
import { GROUPS } from "./pages";
import { CLI, commandNamed, otherNames, type Command } from "./reference";
import dk from "@/components/desk/desk.module.css";
import s from "../dev.module.css";
import c from "./cli.module.css";

type Select = (sel: CliSelection) => void;

// ---------------------------------------------------------------------------
// Ledger: the guides, then every command by what it is for
// ---------------------------------------------------------------------------

export function CliLedger({ selected, select, filterRef }: { selected: CliSelection; select: Select; filterRef: React.RefObject<HTMLInputElement | null> }) {
  const [q, setQ] = useState("");
  const guides = useMemo(() => GUIDES.filter((g) => guideSearch(g, q)), [q]);
  const groups = useMemo(
    () =>
      GROUPS.map((g) => ({ title: g.title, commands: g.commands.flatMap((name) => commandNamed(name) ?? []).filter((cmd) => commandSearch(cmd, q)) })).filter((g) => g.commands.length > 0),
    [q]
  );
  // Enter takes the command typed whole, else the first in the list.
  const enter = () => {
    const named = commandNamed(q.trim().toLowerCase());
    const first = named ?? groups[0]?.commands[0];
    if (first) select({ kind: "command", id: first.name });
    else if (guides[0]) select({ kind: "guide", id: guides[0].id });
  };
  const on = (kind: CliSelection["kind"], id: string) => selected.kind === kind && selected.id === id;
  return (
    <>
      <div className={s.ledgerHead}>
        <input
          ref={filterRef}
          className={s.filter}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && q.trim()) enter();
            else if (e.key === "Escape") e.currentTarget.blur();
          }}
          placeholder="Filter commands: lineup, drop, git"
          aria-label="Filter the CLI docs"
        />
        <span className={s.ledgerNote}>{CLI.commands.length} commands, the same in the app&apos;s terminal and in cv.</span>
      </div>
      <div className={s.rows} role="list">
        {guides.length ? (
          <div>
            <div className={s.group}>
              <span className={dk.label}>Guides</span>
            </div>
            {guides.map((g) => (
              <button key={g.id} type="button" className={`${s.row} ${s.rowPlain} ${on("guide", g.id) ? s.rowOn : ""}`} aria-current={on("guide", g.id) || undefined} onClick={() => select({ kind: "guide", id: g.id })}>
                <span>
                  <span style={{ fontWeight: 500 }}>{g.title}</span>
                  <span className={s.rowSub}>{g.summary}</span>
                </span>
                <BookOpen size={12} className={dk.chev} />
              </button>
            ))}
          </div>
        ) : null}
        {groups.map((g) => (
          <div key={g.title}>
            <div className={s.group}>
              <span className={dk.label}>{g.title}</span>
              <span className={dk.sub}>{g.commands.length}</span>
            </div>
            {g.commands.map((cmd) => (
              <button key={cmd.name} type="button" className={`${s.row} ${c.row} ${on("command", cmd.name) ? s.rowOn : ""}`} aria-current={on("command", cmd.name) || undefined} onClick={() => select({ kind: "command", id: cmd.name })} title={cmd.about}>
                <span className={c.rowName}>{cmd.name}</span>
                <span className={c.rowAbout}>{cmd.about}</span>
              </button>
            ))}
          </div>
        ))}
        {guides.length + groups.length === 0 ? <div className={s.ledgerEmpty}>Nothing matches “{q}”.</div> : null}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Sheet
// ---------------------------------------------------------------------------

export function CliSheet({ selected, select }: { selected: CliSelection; select: Select }) {
  const command = selected.kind === "command" ? commandNamed(selected.id) : null;
  if (command) return <CommandSheet key={command.name} command={command} select={select} />;
  return <CliGuideSheet guide={GUIDES.find((g) => g.id === selected.id) ?? GUIDES[0]} select={select} />;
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

function CommandSheet({ command, select }: { command: Command; select: Select }) {
  const page = commandPage(command.name);
  const also = otherNames(command.name);
  const text = (body: string) => renderGuide(body, (href) => door(href, select));
  const rows = [...(page.takes ?? []), ...flagRows(command.flags)];
  const takesPlays = command.name === "plays" || command.name === "tail";
  return (
    <div className={s.sheetInner}>
      <header className={s.head}>
        <div className={s.headBody}>
          <h1 className={`${s.headPath} ${c.usage}`}>
            <b>{command.name}</b>
            {command.usage ? <em>{command.usage}</em> : null}
          </h1>
          <span className={s.headSub}>{sentence(command.about)}</span>
          <span className={s.headChips}>
            {command.writes ? <span className={`${dk.chip} ${dk.pv}`}>asks before it sends</span> : null}
            {page.team ? <span className={`${dk.chip} ${dk.flat}`}>in a team&apos;s folder</span> : null}
            {command.home === "cli" ? <span className={`${dk.chip} ${dk.flat}`}>only in cv</span> : null}
            {also.length ? <span className={`${dk.chip} ${dk.flat}`}>also {also.join(", ")}</span> : null}
          </span>
        </div>
      </header>

      {page.body || command.stands.length ? (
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

      {page.see?.length ? (
        <Block title="See also">
          <div className={s.linkRow}>
            {page.see.map((to) => (
              <SeeButton key={to} to={to} select={select} />
            ))}
          </div>
        </Block>
      ) : null}
    </div>
  );
}

function CliGuideSheet({ guide, select }: { guide: CliGuide; select: Select }) {
  const next = GUIDES[GUIDES.findIndex((g) => g.id === guide.id) + 1];
  return (
    <div className={s.sheetInner}>
      <header className={s.head}>
        <div className={s.headBody}>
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
    </div>
  );
}

function Part({ part, select }: { part: GuidePart; select: Select }) {
  if (typeof part === "string") return <div className={s.prose}>{renderGuide(part, (href) => door(href, select))}</div>;
  if ("example" in part) return <ExampleView example={part.example} />;
  if ("rows" in part) return <Rows rows={part.rows} head={part.head} />;
  switch (part.list) {
    case "places":
      return <Rows rows={CLI.places.map((p) => [`/${p.name}`, p.about])} />;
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
  const guide = sel.kind === "guide" ? GUIDES.find((g) => g.id === sel.id) : null;
  return (
    <button type="button" className={`${dk.btn} ${dk.btnSmall} ${guide ? "" : c.mono}`} onClick={() => select(sel)}>
      {guide ? <BookOpen size={12} /> : null}
      {guide?.title ?? sel.id}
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
  const command = url.searchParams.get("c");
  const guide = url.searchParams.get("g");
  return () => select(command ? { kind: "command", id: command } : { kind: "guide", id: guide ?? GUIDES[0].id });
}

/** The table's line as a sentence: "What is here: your teams, a week, a day." */
function sentence(about: string): string {
  // A command named first keeps its own letters ("-w: nothing drops him").
  const said = /^[a-z]/.test(about) && !/^\w+:/.test(about) ? about[0].toUpperCase() + about.slice(1) : about;
  return /[.!?]$/.test(said) ? said : `${said}.`;
}
