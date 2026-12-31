/**
 * Records what the CLI docs' examples print (src/components/dev/cli/examples.json): each example's
 * line, run in the terminal's own shell (the Wasm module the pane loads) on the demo's sample team,
 * and the screen it leaves, read out of a headless terminal emulator. So a page shows what the
 * command prints, not what someone remembers it printing.
 *
 *   bun scripts/cli-examples.ts                  every example, on the public API
 *   bun scripts/cli-examples.ts fa paint-beasts  only those pages' (the rest stay as they are)
 *   bun scripts/cli-examples.ts --print "ls ~"   one line, printed here; nothing is written
 *
 * Run it again when a command's words or layout change (after features/terminal/build-web.sh) and
 * look at the diff. It reads the API; a write is planned on the sample and stops at its question.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { QueryClient } from "@tanstack/react-query";
import { Terminal } from "@xterm/headless";
import { answer, type HostDeps } from "@/components/desk/terminal-host";
import { exampleKey, type Example, type Line, type Recorded, type Span } from "@/components/dev/cli/examples";
import { GUIDES, guideExamples } from "@/components/dev/cli/guides";
import { PAGES } from "@/components/dev/cli/pages";
import { PLACES, placeExamples } from "@/components/dev/cli/places";
import { TEAM } from "@/components/dev/cli/tree";
import { useDemoWeek } from "@cv/core/desks/week/useDemoWeek";
import { initSync, WebShell } from "@/lib/cv-terminal/cv_terminal";
import { CV_TERMINAL_WASM } from "@/lib/cv-terminal/wasm";
import { DEMO_TEAM } from "@cv/core/lib/demo-team";

const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "src/components/dev/cli/examples.json");
const COLS = 84;
const ROWS = 80;
/** A view draws the screen it is given: this many rows of it. */
const VIEW_ROWS = 30;
/** How long a screen that has nothing more to come stays as it is. */
const SETTLED_MS = 700;
const LONGEST_MS = 45_000;

/** The shell's palette colors by the theme token the pane gives each (terminal-screen's `themeOf`). */
const TONES: Record<number, Span["c"]> = { 1: "down", 2: "up", 3: "warn", 4: "blue", 5: "live", 6: "accent", 7: "soft", 8: "muted", 9: "down", 10: "up", 11: "warn", 12: "blue", 13: "live", 14: "accent" };

const world = {
  teams: [{ id: DEMO_TEAM.id, name: DEMO_TEAM.name, note: DEMO_TEAM.tag }],
  demo: true,
  page: { label: "Developer · CLI", path: ["dev"], team: null, day: null, pending: false, dime: null },
  signedIn: false,
  user: null,
};

const pageDeps = {
  push: () => {},
  pathname: "/developer",
  demo: true,
  page: { label: "Developer · CLI", path: ["dev"] },
  getToken: async () => null,
  userId: null,
  queryClient: new QueryClient(),
  setSelectedTeam: () => {},
  blur: () => {},
};

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** An example that sends something on the demo: its week is put back before and after, and nothing runs beside it. */
const sends = (e: Example) => e.keys != null || (e.before ?? []).some((l) => / -y\b/.test(l));
const fresh = useDemoWeek.getState();

/** Runs an example's lines in a new shell and reads the last one's screen. */
async function record(ex: Example): Promise<Recorded> {
  const cols = ex.cols ?? COLS;
  const rows = ex.view ? VIEW_ROWS : ROWS;
  const term = new Terminal({ cols, rows, scrollback: 2000, allowProposedApi: true });
  let calls = 0;
  let changed = Date.now();
  const touch = () => (changed = Date.now());
  const shell: WebShell = new WebShell(
    JSON.stringify({ cols, rows, origin: "https://www.courtvision.dev", history: [], cwd: [TEAM], dimeLast: {}, home: "pane", tzOffset: -new Date().getTimezoneOffset(), tzName: "Central" }),
    {
      write: (codes: string) => {
        touch();
        term.write(codes);
      },
      call: async (kind: string, args: string) => {
        const a = JSON.parse(args) as Record<string, unknown>;
        // What is pushed: the stream comes up, and nothing more comes while the example is read.
        if (kind === "live" || kind === "plays") {
          setTimeout(() => shell.event(a.stream as number, JSON.stringify({ event: "_up" })), 50);
          return new Promise<string>(() => {});
        }
        calls += 1;
        try {
          const deps: HostDeps = { ...pageDeps, event: (stream, e) => shell.event(stream, JSON.stringify(e)) };
          return await answer(kind, a, deps);
        } finally {
          calls -= 1;
          touch();
        }
      },
    }
  );
  const settled = async () => {
    const from = Date.now();
    await pause(150);
    while (calls > 0 || Date.now() - changed < SETTLED_MS) {
      if (Date.now() - from > LONGEST_MS) throw new Error(`"${ex.line}" never settled`);
      await pause(50);
    }
    await new Promise<void>((done) => term.write("", done));
  };
  shell.setWorld(JSON.stringify(world));
  await settled();
  for (const line of ex.before ?? []) {
    shell.run(line);
    await settled();
  }
  shell.input("\x0c"); // a clean screen: only the example's own lines are read
  await settled();
  shell.run(ex.line);
  await settled();
  for (const keys of ex.keys ?? []) {
    shell.input(keys);
    await settled();
  }
  const screen = read(term, ex.view === true);
  return { screen: ex.view ? screen : trimmed(screen, ex.keys != null) };
}

/** The emulator's screen as rows of spans, each in one color. */
function read(term: Terminal, view: boolean): Line[] {
  const buffer = view ? term.buffer.active : term.buffer.normal;
  const lines: Line[] = [];
  for (let y = 0; y < buffer.length; y++) {
    const row = buffer.getLine(y);
    if (!row) break;
    const spans: Span[] = [];
    for (let x = 0; x < term.cols; x++) {
      const cell = row.getCell(x);
      if (!cell || cell.getWidth() === 0) continue;
      const t = cell.getChars() || " ";
      const fg = cell.isInverse() ? undefined : cell.isFgPalette() ? TONES[cell.getFgColor()] : undefined;
      const style = { ...(fg ? { c: fg } : {}), ...(cell.isBold() ? { b: 1 as const } : {}), ...(cell.isInverse() || cell.isBgPalette() ? { i: 1 as const } : {}) };
      const last = spans[spans.length - 1];
      if (last && last.c === style.c && last.b === style.b && last.i === style.i) last.t += t;
      else spans.push({ t, ...style });
    }
    const end = spans[spans.length - 1];
    if (end && !end.i) end.t = end.t.trimEnd();
    if (end && !end.t) spans.pop();
    lines.push(spans);
  }
  return lines;
}

const text = (line: Line) => line.map((s) => s.t).join("");

/** What the command printed: without the prompt's line above it, the prompt it leaves, and the empty rows around. */
function trimmed(screen: Line[], keyed: boolean): Line[] {
  const at = screen.findIndex((l) => text(l).includes("❯"));
  let lines = screen.slice(keyed ? at : at + 1);
  while (lines.length && !text(lines[lines.length - 1]).trim()) lines = lines.slice(0, -1);
  if (!keyed && lines.length && /❯$/.test(text(lines[lines.length - 1]).trimEnd())) lines = lines.slice(0, -1);
  while (lines.length && !text(lines[lines.length - 1]).trim()) lines = lines.slice(0, -1);
  while (lines.length && !text(lines[0]).trim()) lines = lines.slice(1);
  return lines;
}

async function main() {
  initSync({ module: readFileSync(join(ROOT, "public", CV_TERMINAL_WASM)) });
  const args = process.argv.slice(2);
  if (args[0] === "--print") {
    for (const line of args.slice(1)) {
      const { screen } = await record({ line, view: /^(view|less) /.test(line) });
      console.log(`❯ ${line}\n${screen.map(text).join("\n")}\n`);
    }
    return;
  }
  const asked = (id: string) => args.length === 0 || args.includes(id);
  const all = [
    ...PAGES.filter((p) => asked(p.id)).flatMap((p) => p.examples ?? []),
    ...PLACES.filter((p) => asked(p.path)).flatMap(placeExamples),
    ...GUIDES.filter((g) => asked(g.id)).flatMap(guideExamples),
  ];
  const wanted = all.filter((e) => e.out !== false);
  const kept = args.length ? (JSON.parse(readFileSync(OUT, "utf8")) as { screens: Record<string, Recorded> }).screens : {};
  const screens: Record<string, Recorded> = { ...kept };
  // The reads a few at a time; what sends, after them and alone.
  const each = [...new Map(wanted.map((e) => [exampleKey(e), e])).entries()];
  let failed = 0;
  const run = async (queue: typeof each) => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [key, ex] = next;
      try {
        screens[key] = await record(ex);
        console.log(`✓ ${key} (${screens[key].screen.length} rows)`);
      } catch (e) {
        failed += 1;
        console.error(`✗ ${key}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  };
  const reads = each.filter(([, e]) => !sends(e));
  await Promise.all(Array.from({ length: 4 }, () => run(reads)));
  for (const one of each.filter(([, e]) => sends(e))) {
    useDemoWeek.setState(fresh, true);
    await run([one]);
  }
  // The docs keep the last whole recording rather than a part of this one.
  if (failed) {
    console.error(`Nothing written: ${failed} of ${each.length} failed.`);
    process.exitCode = 1;
    return;
  }
  const sorted = Object.fromEntries(Object.entries(screens).sort(([a], [b]) => (a < b ? -1 : 1)));
  const rows = Object.entries(sorted).map(([key, r]) => `    ${JSON.stringify(key)}: ${JSON.stringify(r)}`);
  writeFileSync(OUT, `{\n  "screens": {\n${rows.join(",\n")}\n  }\n}\n`);
}

await main();
process.exit();
