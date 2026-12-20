/**
 * The terminal pane's shell, with no React in it: the paths (`~` is your teams, a team's folder its
 * week, a day under it one day of that week, and the other desks as folders beside the teams), how
 * a line splits into words, and what Tab offers for the word being typed.
 */

/** The desks that are folders under `~`. A team's week is the team's own folder, and Home is `~` itself. */
export const DESK_DIRS: ReadonlyArray<{ name: string; href: string; note: string }> = [
  { name: "scout", href: "/scout", note: "one player, NBA team or night" },
  { name: "draft", href: "/draft", note: "draft rooms" },
  { name: "team", href: "/team", note: "your team against the league" },
  { name: "ai", href: "/ai", note: "Dime" },
  { name: "account", href: "/account", note: "your teams and alerts" },
  { name: "dev", href: "/developer", note: "the API and the query builder" },
];

/** `week` is a folder too: the week of the team the desks have picked. */
export const WEEK_ALIAS = "week";

export interface ShellTeam {
  id: number;
  name: string;
  /** The team's folder name: its name in lower case, words joined by hyphens. */
  slug: string;
  /** A line about it for `ls ~` (its league, its tag). */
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
 * Each team's folder name. Two teams that would share one, or a team that would take a desk's
 * name, add their id ("paint-beasts-25"), so every folder names one thing.
 */
export function shellTeams(teams: ReadonlyArray<{ id: number; name: string; note?: string | null }>): ShellTeam[] {
  const taken = new Set<string>([...DESK_DIRS.map((d) => d.name), WEEK_ALIAS]);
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

/** A path for the prompt: `~`, `~/paint-beasts/tue`. */
export function pathText(segs: readonly string[]): string {
  return segs.length ? `~/${segs.join("/")}` : "~";
}

/**
 * Where `arg` leads from `cwd`, as folder names: `~` and `/` start from the top, `..` goes up one
 * (never past `~`), `.` stays. An empty argument is `~`, as a shell's bare `cd` goes home.
 */
export function resolvePath(cwd: readonly string[], arg: string): string[] {
  const a = arg.trim();
  if (!a || a === "~") return [];
  const absolute = a.startsWith("~") || a.startsWith("/");
  const out = absolute ? [] : [...cwd];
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
  | { kind: "home" }
  | { kind: "team"; team: ShellTeam }
  | { kind: "day"; team: ShellTeam; day: ShellDay | null; key: string }
  | { kind: "desk"; name: string; href: string };

/** What the shell knows to resolve a path: your teams, the team the desks have picked, and the days it can see. */
export interface ShellWorld {
  teams: readonly ShellTeam[];
  /** The team the desks have picked (what `week` means). */
  selected: ShellTeam | null;
  /** A team's days, where a desk on screen has its week; null where none has. */
  daysOf: (teamId: number) => readonly ShellDay[] | null;
}

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function findTeam(world: ShellWorld, seg: string): ShellTeam | null {
  const s = fold(seg);
  if (s === WEEK_ALIAS) return world.selected;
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
  if (segs.length === 0) return { kind: "home" };
  const [first, second, ...more] = segs;
  const desk = DESK_DIRS.find((d) => d.name === fold(first));
  if (desk) {
    if (second != null) return { error: `${desk.name}/ has no folders under it` };
    return { kind: "desk", name: desk.name, href: desk.href };
  }
  const team = findTeam(world, first);
  if (!team) {
    if (fold(first) === WEEK_ALIAS) return { error: "no team picked yet: cd into one of yours" };
    return { error: `no such team or desk: ${first}` };
  }
  if (second == null) return { kind: "team", team };
  // From inside a day, `cd fri` names a folder under it: say where the sibling is.
  if (more.length) return { error: `${second} is a day, with no folders under it (cd ../${more[more.length - 1]}?)` };
  const days = world.daysOf(team.id);
  if (days) {
    const day = findDay(days, second);
    if (!day) return { error: `${team.slug} has no day ${second} this week` };
    return { kind: "day", team, day, key: day.key };
  }
  // The week isn't on screen yet: a weekday (or today) is taken on trust, and the desk finds it when it opens.
  const s = fold(second);
  if (s === "today" || WEEKDAYS.includes(s)) return { kind: "day", team, day: null, key: s };
  return { error: `no day ${second}: a day is mon to sun, or today` };
}

/** What a folder holds, for Tab: its folders, each with a note. */
export function childrenOf(world: ShellWorld, place: Place): Array<{ name: string; note: string }> {
  switch (place.kind) {
    case "home":
      return [
        ...world.teams.map((t) => ({ name: t.slug, note: t.name })),
        ...DESK_DIRS.map((d) => ({ name: d.name, note: d.note })),
      ];
    case "team":
      return (world.daysOf(place.team.id) ?? []).map((d) => ({ name: d.key, note: d.today ? `${d.label} · today` : d.label }));
    default:
      return [];
  }
}

/** A line's words: spaces split them, and "double" or 'single' quotes keep one together. */
export function tokenize(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let any = false;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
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
}

/** What each command takes, for Tab. */
export type ArgKind = "path" | "player" | "command" | "none";

export interface CompleteInput {
  line: string;
  commands: ReadonlyArray<{ name: string; arg: ArgKind; note: string }>;
  world: ShellWorld;
  cwd: readonly string[];
  players: readonly ShellPlayer[];
}

/** What Tab offers for the end of the line, or null for nothing. */
export function complete({ line, commands, world, cwd, players }: CompleteInput): Completion | null {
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

  if (cmd.arg === "player") {
    const candidates = matchPlayers(players, arg)
      .slice(0, 12)
      .map((p) => ({ value: p.name, label: p.name, note: playerNote(p) }));
    return candidates.length ? { start: argStart, candidates } : null;
  }

  // A path: the last word, completed within the folder its part before the last "/" names.
  const wordStart = argStart + Math.max(0, arg.lastIndexOf(" ") + 1);
  const word = line.slice(wordStart);
  const slash = word.lastIndexOf("/");
  const dirPart = slash >= 0 ? word.slice(0, slash + 1) : "";
  const namePart = fold(slash >= 0 ? word.slice(slash + 1) : word);
  const dir = placeOf(world, resolvePath(cwd, dirPart || "."));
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
