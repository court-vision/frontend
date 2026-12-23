export type DevView = "overview" | "reference" | "playground" | "keys" | "query" | "cli";

export const VIEWS: ReadonlyArray<{ id: DevView; label: string; title: string }> = [
  { id: "overview", label: "OVERVIEW", title: "Status, where things are, the first call" },
  { id: "reference", label: "REFERENCE", title: "Every public route, from the live OpenAPI document" },
  { id: "playground", label: "PLAYGROUND", title: "Fill a route in and send it" },
  { id: "keys", label: "KEYS", title: "Your API keys" },
  { id: "query", label: "QUERY", title: "SQLMate, the visual query builder" },
  { id: "cli", label: "CLI", title: "The terminal and cv: every command, with examples" },
];

export function isView(v: unknown): v is DevView {
  return typeof v === "string" && VIEWS.some((x) => x.id === v);
}

export function nextView(view: DevView, step: 1 | -1): DevView {
  const i = VIEWS.findIndex((v) => v.id === view);
  return VIEWS[(i + step + VIEWS.length) % VIEWS.length].id;
}

/** What is open in the CLI docs: a command's page, a guide, or a place in the terminal's folders by its path (`paint-beasts/week`). */
export interface CliSelection {
  kind: "command" | "guide" | "place";
  id: string;
}

/** Where the CLI docs open. */
export const CLI_START: CliSelection = { kind: "guide", id: "start" };

/** Its part of the URL, as `devInitial` reads it back; none for where the docs open. A command and a guide may share a name (`start`). */
export function cliParam({ kind, id }: CliSelection): [name: "c" | "g" | "p", value: string] | null {
  if (kind === CLI_START.kind && id === CLI_START.id) return null;
  return [kind === "guide" ? "g" : kind === "place" ? "p" : "c", id];
}

export interface DevInitial {
  view: DevView;
  op: string | null;
  guide: string | null;
  cli: CliSelection | null;
}

/** What the URL asks the desk to open: `?view=`, `?op=<method:path>`, `?g=<guide>`; in the CLI docs `?c=<command>`, `?g=<guide>` or `?p=<path>`. */
export function devInitial(params: Record<string, string | string[] | undefined>): DevInitial {
  const view = isView(params.view) ? params.view : "overview";
  const said = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : null);
  const guide = said(params.g);
  if (view === "cli") {
    const command = said(params.c);
    const place = said(params.p);
    return { view, op: null, guide: null, cli: command ? { kind: "command", id: command } : guide ? { kind: "guide", id: guide } : place ? { kind: "place", id: place } : null };
  }
  return { view, op: said(params.op), guide, cli: null };
}
