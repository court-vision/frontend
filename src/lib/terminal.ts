/**
 * The terminal pane's shell, with no React in it: the paths, how a line splits into words, and
 * what Tab offers for the word being typed.
 *
 * The paths read like the app's addresses (James, 2026-12-21): `/week` is your teams, a team's
 * folder under it its week (`/week/lvl-3-goblins`), a day under that one day of the week, and the
 * other desks are folders beside `/week` (`/scout`, `/home`). `~` is `/week`. The terminal stands
 * on its own: `cd` moves only the prompt, and `nav` moves the page.
 */

/** The folder of your teams, and where `~` and a bare `cd` lead. */
export const WEEK_DIR = "week";
export const HOME_PATH: readonly string[] = [WEEK_DIR];

/** The desks that are folders beside `/week`: `nav` opens each. */
export const DESK_DIRS: ReadonlyArray<{ name: string; href: string; note: string }> = [
  { name: "home", href: "/home", note: "every team at a glance" },
  { name: "scout", href: "/scout", note: "one player, NBA team or night" },
  { name: "draft", href: "/draft", note: "draft rooms" },
  { name: "team", href: "/team", note: "your team against the league" },
  { name: "ai", href: "/ai", note: "Dime" },
  { name: "account", href: "/account", note: "your teams and alerts" },
  { name: "dev", href: "/developer", note: "the API and the query builder" },
];

export interface ShellTeam {
  id: number;
  name: string;
  /** The team's folder name: its name in lower case, words joined by hyphens. */
  slug: string;
  /** A line about it for `ls /week` (its league, its tag). */
  note?: string | null;
}

export interface ShellDay {
  /** The folder name: "tue", or "tue-11-10" when the week has two Tuesdays. */
  key: string;
  /** "Tue 11/10" */
  label: string;
  index: number;
  today: boolean;
}

/** A player the shell can name: one on a desk's screen (your roster, the other side, the market). */
export interface ShellPlayer {
  name: string;
  team: string | null;
  /** "PG/SG" */
  pos: string | null;
  nbaId: number | null;
  espnId: number | null;
  /** Where the desk has him: on your roster, the other side's, or the market's. */
  where: "roster" | "opp" | "fa";
}

// ---------------------------------------------------------------------------
// Macros
// ---------------------------------------------------------------------------

/** A word that names players for you: `@out` is your players ruled out for the day. */
export interface MacroDef {
  name: string;
  /** `@fa:N` takes a count. */
  counted?: boolean;
  about: string;
  example: string;
}

export const MACROS: readonly MacroDef[] = [
  { name: "fa", counted: true, about: "the top N free agents, by what each adds to your week", example: "add @fa:5" },
  { name: "worst", about: "the engine's drop: lowest rest-of-season value, not protected", example: "drop @worst" },
  { name: "out", about: "your players ruled out for the day", example: "bench @out" },
  { name: "idle", about: "your starters with no game that day", example: "swap @idle @bench" },
  { name: "bench", about: "your bench players with a game that day", example: "start @bench" },
  { name: "opp", about: "the other side's roster", example: "stats @opp" },
];

/** `@fa` alone lists this many; `@fa:N` no more than the cap. */
export const FA_DEFAULT = 10;
export const FA_MAX = 25;

export interface Macro {
  name: string;
  /** `@fa:5` is 5; null for a macro that takes no count. */
  n: number | null;
  /** As typed. */
  word: string;
}

/** The macro a word is, or null: `@fa:5`, `@worst`. An unknown `@word` is null too. */
export function parseMacro(word: string): Macro | null {
  const m = /^@([a-z]+)(?::(\d+))?$/i.exec(word.trim());
  if (!m) return null;
  const def = MACROS.find((d) => d.name === m[1].toLowerCase());
  if (!def) return null;
  if (m[2] != null && !def.counted) return null;
  const n = def.counted ? Math.min(FA_MAX, Math.max(1, m[2] != null ? Number(m[2]) : FA_DEFAULT)) : null;
  return { name: def.name, n, word: word.trim() };
}

/** Lower case with the accents gone, so "jok" finds Jokić and "sengun" Şengün. */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .toLowerCase();
}

/** A name as a folder: "Lvl. 3 Goblins" is `lvl-3-goblins`. */
export function slugify(name: string): string {
  const s = fold(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "team";
}

/**
 * Each team's folder name under `/week`. Two teams that would share one add their id
 * ("paint-beasts-25"), so every folder names one team.
 */
export function shellTeams(teams: ReadonlyArray<{ id: number; name: string; note?: string | null }>): ShellTeam[] {
  const taken = new Set<string>();
  const tally = (names: string[]) => names.reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map<string, number>());
  const bases = teams.map((t) => slugify(t.name));
  const baseCounts = tally(bases);
  const preferred = teams.map((t, i) => (taken.has(bases[i]) || (baseCounts.get(bases[i]) ?? 0) > 1 ? `${bases[i]}-${t.id}` : bases[i]));
  // An id added can meet another team's own name ("Scout" 30 and "Scout 30"): such a pair both add
  // their id again, and anything still taken keeps adding it, until each folder is one team's.
  const prefCounts = tally(preferred);
  const used = new Set(taken);
  return teams.map((t, i) => {
    let slug = preferred[i];
    if ((prefCounts.get(slug) ?? 0) > 1) slug = `${slug}-${t.id}`;
    while (used.has(slug)) slug = `${slug}-${t.id}`;
    used.add(slug);
    return { id: t.id, name: t.name, slug, note: t.note ?? null };
  });
}

/** A week's days as folders: the weekday, with the date added where the week has the weekday twice. */
export function shellDays(days: ReadonlyArray<{ dow: string; date: string; kind?: string }>): ShellDay[] {
  const counts = new Map<string, number>();
  for (const d of days) counts.set(d.dow.toLowerCase(), (counts.get(d.dow.toLowerCase()) ?? 0) + 1);
  return days.map((d, index) => {
    const dow = d.dow.toLowerCase();
    const [, m, day] = d.date.split("-").map(Number);
    const key = (counts.get(dow) ?? 0) > 1 ? `${dow}-${m}-${day}` : dow;
    return { key, label: `${d.dow} ${m}/${day}`, index, today: d.kind === "today" };
  });
}

/** A path for the prompt: `/`, `/week/paint-beasts/tue`. */
export function pathText(segs: readonly string[]): string {
  return `/${segs.join("/")}`;
}

/**
 * Where `arg` leads from `cwd`, as folder names from the top: `/` starts from the top, `~` from
 * `/week`, `..` goes up one (never past `/`), `.` stays. An empty argument is `~`, as a shell's
 * bare `cd` goes home.
 */
export function resolvePath(cwd: readonly string[], arg: string): string[] {
  const a = arg.trim();
  if (!a || a === "~") return [...HOME_PATH];
  const out = a.startsWith("/") ? [] : a.startsWith("~") ? [...HOME_PATH] : [...cwd];
  const rest = a.replace(/^~/, "");
  for (const seg of rest.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return out;
}

/** What a path names. */
export type Place =
  | { kind: "root" }
  | { kind: "teams" }
  | { kind: "team"; team: ShellTeam }
  | { kind: "day"; team: ShellTeam; day: ShellDay | null; key: string }
  | { kind: "desk"; name: string; href: string };

/** What the shell knows to resolve a path: your teams, and the days it can see. */
export interface ShellWorld {
  teams: readonly ShellTeam[];
  /** A team's days, once the terminal has read its week; null until then. */
  daysOf: (teamId: number) => readonly ShellDay[] | null;
}

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function findTeam(world: ShellWorld, seg: string): ShellTeam | null {
  const s = fold(seg);
  return world.teams.find((t) => t.slug === s) ?? null;
}

/** A day folder under a team: one of its days, or `today`. */
function findDay(days: readonly ShellDay[], seg: string): ShellDay | null {
  const s = fold(seg);
  if (s === "today") return days.find((d) => d.today) ?? null;
  return days.find((d) => d.key === s) ?? null;
}

/** The place a path names, or why it names none. */
export function placeOf(world: ShellWorld, segs: readonly string[]): Place | { error: string } {
  if (segs.length === 0) return { kind: "root" };
  const [first, second, third, ...more] = segs;
  const desk = DESK_DIRS.find((d) => d.name === fold(first));
  if (desk) {
    if (second != null) return { error: `/${desk.name} has no folders under it` };
    return { kind: "desk", name: desk.name, href: desk.href };
  }
  if (fold(first) !== WEEK_DIR) {
    // A team's name typed from the top: say where its folder is.
    const team = findTeam(world, first);
    if (team) return { error: `no such place: /${first} (your teams are in /week: cd ~/${team.slug})` };
    return { error: `no such place: /${first}` };
  }
  if (second == null) return { kind: "teams" };
  const team = findTeam(world, second);
  if (!team) return { error: world.teams.length ? `no team ${second} in /week` : `no team ${second}: you have no teams yet` };
  if (third == null) return { kind: "team", team };
  // From inside a day, `cd fri` names a folder under it: say where the sibling is.
  if (more.length) return { error: `${third} is a day, with no folders under it (cd ../${more[more.length - 1]}?)` };
  const days = world.daysOf(team.id);
  if (days) {
    const day = findDay(days, third);
    if (!day) return { error: `${team.slug} has no day ${third} this week` };
    return { kind: "day", team, day, key: day.key };
  }
  // The week isn't read yet: a weekday (or today) is taken on trust, and found once it is.
  const s = fold(third);
  if (s === "today" || WEEKDAYS.includes(s)) return { kind: "day", team, day: null, key: s };
  return { error: `no day ${third}: a day is mon to sun, or today` };
}

/** The path a place stands for. */
export function placePath(place: Place): string[] {
  switch (place.kind) {
    case "root":
      return [];
    case "teams":
      return [WEEK_DIR];
    case "team":
      return [WEEK_DIR, place.team.slug];
    case "day":
      return [WEEK_DIR, place.team.slug, place.day?.key ?? place.key];
    case "desk":
      return [place.name];
  }
}

/** The team a place is in (its folder, or a day of it); null elsewhere. */
export function placeTeam(place: Place | { error: string }): ShellTeam | null {
  return !("error" in place) && (place.kind === "team" || place.kind === "day") ? place.team : null;
}

/** What a folder holds, for Tab: its folders, each with a note. */
export function childrenOf(world: ShellWorld, place: Place): Array<{ name: string; note: string }> {
  switch (place.kind) {
    case "root":
      return [{ name: WEEK_DIR, note: "your teams" }, ...DESK_DIRS.map((d) => ({ name: d.name, note: d.note }))];
    case "teams":
      return world.teams.map((t) => ({ name: t.slug, note: t.name }));
    case "team":
      return (world.daysOf(place.team.id) ?? []).map((d) => ({ name: d.key, note: d.today ? `${d.label} · today` : d.label }));
    default:
      return [];
  }
}

/**
 * A line's words: spaces split them, and "double" or 'single' quotes keep one together. A quote
 * opens only where a word starts; inside a word it is a letter, so De'Aaron Fox and what's stay
 * as typed.
 */
export function tokenize(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let any = false;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if ((ch === '"' || ch === "'") && !cur) {
      quote = ch;
      any = true;
    } else if (/\s/.test(ch)) {
      if (cur || any) out.push(cur);
      cur = "";
      any = false;
    } else {
      cur += ch;
      any = true;
    }
  }
  if (cur || any) out.push(cur);
  return out;
}

/**
 * The players a name names, best first: the same name, then names that start with it, then names
 * with a word that starts with it ("ja" finds Jalen and Jaren; "jackson" finds Jaren Jackson Jr.).
 * A player on your roster comes before the other side's, and theirs before the market's.
 */
export function matchPlayers(players: readonly ShellPlayer[], query: string): ShellPlayer[] {
  const q = fold(query.trim()).replace(/\s+/g, " ");
  if (!q) return [];
  const order = { roster: 0, opp: 1, fa: 2 } as const;
  const scored: Array<{ p: ShellPlayer; rank: number; i: number }> = [];
  const seen = new Set<string>();
  players.forEach((p, i) => {
    const key = p.nbaId != null ? `n${p.nbaId}` : `e${p.espnId}:${p.name}`;
    if (seen.has(key)) return;
    const name = fold(p.name);
    const words = name.split(/[\s.'-]+/).filter(Boolean);
    let rank: number;
    if (name === q) rank = 0;
    else if (name.startsWith(q)) rank = 1;
    else if (words.some((w) => w.startsWith(q))) rank = 2;
    else if (q.includes(" ") && name.includes(q)) rank = 3;
    else return;
    seen.add(key);
    scored.push({ p, rank, i });
  });
  scored.sort((a, b) => a.rank - b.rank || order[a.p.where] - order[b.p.where] || a.i - b.i);
  return scored.map((s) => s.p);
}

/** One thing Tab can put on the line: `value` replaces the word from `start`, `label` and `note` list it. */
export interface Candidate {
  value: string;
  label: string;
  note?: string;
}

export interface Completion {
  /** Where the word Tab replaces starts in the line. */
  start: number;
  candidates: Candidate[];
  /** A macro's players: numbered, so listed one under another. */
  column?: boolean;
}

/**
 * What each command takes, for Tab: a path, one player (any the desk shows), your players (one or
 * two, with macros and flags), an add (a free agent, then `drop` and one of yours), a command.
 */
export type ArgKind = "path" | "player" | "roster" | "add" | "command" | "none";

export interface CompleteInput {
  line: string;
  commands: ReadonlyArray<{ name: string; arg: ArgKind; note: string }>;
  world: ShellWorld;
  cwd: readonly string[];
  players: readonly ShellPlayer[];
  /** The players a whole macro names, to walk with Tab ("@fa:5" its five); null where it names none. */
  macroPicks?: (word: string) => Candidate[] | null;
}

/** The write commands' flags, for Tab. */
export const WRITE_FLAGS: ReadonlyArray<{ flag: string; note: string }> = [
  { flag: "-y", note: "send without asking" },
  { flag: "--yes", note: "send without asking" },
  { flag: "--dry", note: "say what it would do, send nothing" },
];

/** Macro names that start with `word` ("@f" offers @fa), or a whole macro's players. */
function macroCompletion(word: string, start: number, picks?: CompleteInput["macroPicks"]): Completion | null {
  if (parseMacro(word)) {
    const list = picks?.(word) ?? null;
    if (list?.length) return { start, candidates: list, column: true };
  }
  const q = word.toLowerCase();
  const candidates = MACROS.filter((m) => `@${m.name}`.startsWith(q) && `@${m.name}` !== q).map((m) => ({
    value: `@${m.name}`,
    label: m.counted ? `@${m.name}:N` : `@${m.name}`,
    note: m.about,
  }));
  return candidates.length ? { start, candidates } : null;
}

/**
 * The name being typed at the end of a line that may already hold whole names: the words after the
 * last whole name, flag, macro or `drop`, or the fewest last words that still name someone, so
 * "maxey wh" completes "wh". Null when nothing names anyone.
 */
function nameCompletion(line: string, from: number, pool: readonly ShellPlayer[]): Completion | null {
  const tokens = [...line.slice(from).matchAll(/\S+/g)].map((m) => ({ text: m[0], at: from + (m.index ?? 0) }));
  if (!tokens.length || /\s$/.test(line)) return null;
  const names = new Set(pool.map((p) => fold(p.name)));
  let i = 0;
  // Whole names typed (or put there by Tab) before the one being typed.
  while (i < tokens.length - 1) {
    let j = 0;
    for (let k = tokens.length - 1; k > i; k--) {
      if (names.has(fold(tokens.slice(i, k).map((x) => x.text).join(" ")))) {
        j = k;
        break;
      }
    }
    if (!j) break;
    i = j;
  }
  for (let s = i; s < tokens.length; s++) {
    const hits = matchPlayers(pool, tokens.slice(s).map((x) => x.text).join(" "));
    if (hits.length) return { start: tokens[s].at, candidates: hits.slice(0, 12).map((p) => ({ value: `${p.name} `, label: p.name, note: playerNote(p) })) };
  }
  return null;
}

/** What Tab offers for the end of the line, or null for nothing. */
export function complete({ line, commands, world, cwd, players, macroPicks }: CompleteInput): Completion | null {
  const lead = line.length - line.trimStart().length;
  const body = line.slice(lead);
  const space = body.search(/\s/);
  // The first word: a command.
  if (space < 0) {
    const q = fold(body);
    const candidates = commands.filter((c) => c.name.startsWith(q)).map((c) => ({ value: `${c.name} `, label: c.name, note: c.note }));
    return candidates.length ? { start: lead, candidates } : null;
  }
  const cmd = commands.find((c) => c.name === fold(body.slice(0, space)));
  if (!cmd || cmd.arg === "none") return null;
  const argStart = lead + space + (body.slice(space).length - body.slice(space).trimStart().length);
  const arg = line.slice(argStart);

  if (cmd.arg === "command") {
    if (/\s/.test(arg)) return null;
    const q = fold(arg);
    const candidates = commands.filter((c) => c.name.startsWith(q)).map((c) => ({ value: c.name, label: c.name, note: c.note }));
    return candidates.length ? { start: argStart, candidates } : null;
  }

  if (cmd.arg === "roster" || cmd.arg === "add") {
    const wordStart = argStart + Math.max(0, arg.lastIndexOf(" ") + 1);
    const word = line.slice(wordStart);
    if (word.startsWith("-")) {
      const candidates = WRITE_FLAGS.filter((f) => f.flag.startsWith(word) && f.flag !== word).map((f) => ({ value: `${f.flag} `, label: f.flag, note: f.note }));
      return candidates.length ? { start: wordStart, candidates } : null;
    }
    if (word.startsWith("@")) return macroCompletion(word, wordStart, macroPicks);
    // The names start after the last flag, macro or (for an add) `drop`.
    let from = argStart;
    let afterDrop = false;
    for (const m of arg.matchAll(/\S+/g)) {
      const end = argStart + (m.index ?? 0) + m[0].length;
      if (end >= line.length) break;
      const w = m[0];
      if (w.startsWith("-") || w.startsWith("@")) from = end;
      else if (cmd.arg === "add" && fold(w) === "drop") {
        from = end;
        afterDrop = true;
      }
    }
    const pool = players.filter((p) => (cmd.arg === "add" && !afterDrop ? p.where === "fa" : p.where === "roster"));
    return nameCompletion(line, from, pool);
  }

  if (cmd.arg === "player") {
    if (arg.startsWith("@")) return macroCompletion(arg, argStart, macroPicks);
    const candidates = matchPlayers(players, arg)
      .slice(0, 12)
      .map((p) => ({ value: p.name, label: p.name, note: playerNote(p) }));
    return candidates.length ? { start: argStart, candidates } : null;
  }

  // A path: the last word, completed within the folder its part before the last "/" names.
  const wordStart = argStart + Math.max(0, arg.lastIndexOf(" ") + 1);
  const word = line.slice(wordStart);
  // `ls @out` lists a macro: Tab names the macros (its players are for the commands that take one).
  if (cmd.name === "ls" && word.startsWith("@")) return macroCompletion(word, wordStart);
  const slash = word.lastIndexOf("/");
  const dirPart = slash >= 0 ? word.slice(0, slash + 1) : "";
  const namePart = fold(slash >= 0 ? word.slice(slash + 1) : word);
  const dir = placeOf(world, dirPart ? resolvePath(cwd, dirPart) : cwd);
  if ("error" in dir) return null;
  const kids = childrenOf(world, dir);
  const up = dirPart === "" && cwd.length > 0 && "..".startsWith(namePart) && namePart.startsWith(".") ? [{ name: "..", note: "up one" }] : [];
  const candidates = [...up, ...kids]
    .filter((k) => k.name.startsWith(namePart))
    .map((k) => ({ value: `${dirPart}${k.name}/`, label: `${k.name}/`, note: k.note }));
  return candidates.length ? { start: wordStart, candidates } : null;
}

/** "SG · OKC · roster" */
export function playerNote(p: ShellPlayer): string {
  const where = p.where === "roster" ? "yours" : p.where === "opp" ? "theirs" : "free agent";
  return [p.pos, p.team, where].filter(Boolean).join(" · ");
}

/**
 * The longest start every value shares, ignoring case (each value's own letters come from the
 * first). Tab adds it when it is longer than what is typed, before it lists the choices.
 */
export function sharedStart(values: readonly string[]): string {
  if (!values.length) return "";
  let n = values[0].length;
  for (const v of values.slice(1)) {
    let i = 0;
    while (i < n && i < v.length && fold(v[i]) === fold(values[0][i])) i++;
    n = i;
  }
  return values[0].slice(0, n);
}
