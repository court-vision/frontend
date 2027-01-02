/**
 * Calls to the Court Vision API. Each route is a function, generated from the backend's code
 * (lib/generated/calls.ts, with what each one does) and called where its answer is used:
 *
 *   listHolds({ getToken, signal, path: { team_id } }, NO_HOLDS)
 *
 * What goes in the path, the query and the body, whether the caller signs in, and what comes back are the
 * route's own (`routes` in types/generated/api.ts). So a misspelled parameter or a forgotten sign-in fails
 * the type check. How a call is made is here, once: the generated functions are all `caller`'s.
 */
import { API_BASE } from "@cv/core/endpoints";
import type { routes } from "@cv/core/types/generated/api";
import { fetchJson, nullOn404, unwrap, type Envelope, type FetchJsonOptions, type GetTokenFn, type HttpMethod } from "@cv/core/lib/http";

export type Route = keyof routes;

type DataOf<R extends Route> = routes[R]["answers"] extends { data: infer D } ? NonNullable<D> : never;

/** `Of` under `Name`: refused where the route has none, and optional where all of it is. */
type Part<Name extends string, Of> = [Of] extends [undefined] ? { [N in Name]?: undefined }
  : {} extends Of ? { [N in Name]?: Of }
  : { [N in Name]: Of };

/** What may be left out may be null too: it isn't sent. */
type Query<Of> = { [N in keyof Of]: undefined extends Of[N] ? Of[N] | null : Of[N] };

type Ask<R extends Route> = Pick<FetchJsonOptions, "signal" | "raw"> &
  Part<"path", routes[R]["path"]> &
  Part<"query", Query<routes[R]["query"]>> &
  (routes[R] extends { takes: infer Body } ? Part<"body", Body> : { body?: routes[R]["takes"] }) &
  (routes[R]["security"] extends undefined ? { getToken?: undefined } : { getToken: GetTokenFn });

/** A write to ESPN, which reads the team again before it answers. */
const ESPN_WRITE_MS = 45_000;
/** A read of a whole league or week from ESPN. */
const LEAGUE_READ_MS = 40_000;
/**
 * What the backend hands to the durable flows: settings, and stopping what was planned. With no answer from them it
 * waits 15 s, then does it itself, so a page that gave up by then would show an error for what is stored.
 */
const FLOW_MS = 30_000;
/** The routes that take longer than most (`DEFAULT_TIMEOUT_MS`), and how long each is given. */
const SLOW: { [R in Route]?: number } = {
  // Up to a week of days, one after another.
  "POST /v1/internal/teams/{team_id}/lineups": 2 * ESPN_WRITE_MS,
  "POST /v1/internal/teams/{team_id}/roster/transactions": ESPN_WRITE_MS,
  "POST /v1/internal/teams/{team_id}/pickups": ESPN_WRITE_MS,
  "POST /v1/internal/teams/{team_id}/stream-lanes/plan": ESPN_WRITE_MS,
  "POST /v1/internal/teams/{team_id}/stream-lanes": ESPN_WRITE_MS,
  "PATCH /v1/internal/teams/{team_id}/stream-lanes/{lane_id}": ESPN_WRITE_MS,
  "PUT /v1/internal/notifications/preferences": FLOW_MS,
  "PUT /v1/internal/notifications/team-preferences/{team_id}": FLOW_MS,
  "DELETE /v1/internal/notifications/team-preferences/{team_id}": FLOW_MS,
  "PUT /v1/internal/ai/autopilot/{team_id}": FLOW_MS,
  "DELETE /v1/internal/ai/asks/{ask_id}": FLOW_MS,
  "DELETE /v1/internal/teams/{team_id}/pickups/{pickup_id}": FLOW_MS,
  "DELETE /v1/internal/teams/{team_id}/stream-lanes/{lane_id}": FLOW_MS,
  // Protecting a player stops the lanes and the pickups that would drop him.
  "PUT /v1/internal/teams/{team_id}/protections/{player_id}": ESPN_WRITE_MS,
  // It plans the write again on a fresh read of the team, then makes it as the desk would.
  "POST /v1/internal/terminal/{team_id}/plans/{plan_id}/send": ESPN_WRITE_MS + 15_000,
  "GET /v1/internal/teams/{team_id}/league/projections": LEAGUE_READ_MS,
  "GET /v1/internal/teams/{team_id}/league/values": LEAGUE_READ_MS,
  "GET /v1/internal/teams/{team_id}/league/streaming-line": LEAGUE_READ_MS,
  "GET /v1/internal/teams/{team_id}/league/trades": LEAGUE_READ_MS,
  "POST /v1/internal/teams/{team_id}/desk": LEAGUE_READ_MS,
  "POST /v1/internal/teams/{team_id}/desk/market": LEAGUE_READ_MS,
  "GET /v1/internal/terminal/{team_id}/week": LEAGUE_READ_MS,
  "GET /v1/internal/terminal/{team_id}/macros/{name}": LEAGUE_READ_MS,
  "POST /v1/internal/terminal/{team_id}/plans": LEAGUE_READ_MS,
  // Connecting or checking an ESPN account reads ESPN up to four times.
  "POST /v1/internal/connections/espn": 30_000,
  "POST /v1/internal/connections/{connection_id}/verify": 30_000,
  // Dime's pick is asked for with `wait`: the answer comes once it has chosen (a few seconds; the server gives it two minutes).
  "POST /v1/internal/drafts/{session_id}/dime/notes": 200_000,
  // A whole draft, read or written in one go.
  "GET /v1/internal/drafts/{session_id}/recap": 30_000,
  "POST /v1/internal/drafts/{session_id}/import": 30_000,
  "POST /v1/internal/drafts/{session_id}/sync/init": 30_000,
  "POST /v1/internal/drafts/{session_id}/mock/advance": 30_000,
};

/** An address: its path filled in, and the query without what is null or undefined (a list is one parameter each). */
function urlOf(at: string, path: object | undefined, query?: object): string {
  const filled = at.replace(/\{(\w+)\}/g, (_, name) => encodeURIComponent((path as Record<string, string>)[name]));
  const q = new URLSearchParams();
  for (const [name, value] of Object.entries(query ?? {})) for (const one of [value].flat()) if (one != null) q.append(name, String(one));
  return `${API_BASE}${filled}${q.size ? `?${q}` : ""}`;
}

/** A route's function, and the other ways to ask it. */
export interface Caller<R extends Route> {
  /** The answer's `data`. Any failure is an `ApiError`, and so is an answer without data, unless `empty` says what stands in for it. */
  (what: Ask<R>): Promise<DataOf<R>>;
  <Empty>(what: Ask<R>, empty: Empty): Promise<DataOf<R> | Empty>;
  /** Its `data`, with null for a thing that doesn't exist (a 404) or has nothing to show. */
  orNull(what: Ask<R>): Promise<DataOf<R> | null>;
  /** The whole answer, for one that is read with its `message` or more beside `data`. */
  whole(what: Ask<R>): Promise<routes[R]["answers"]>;
  /** Its address, for a call that is made elsewhere. */
  url(path: routes[R]["path"], query?: Query<routes[R]["query"]>): string;
}

export function caller<R extends Route>(route: R): Caller<R> {
  const [method, at] = route.split(" ") as [HttpMethod, string];
  const url: Caller<R>["url"] = (path, query) => urlOf(at, path, query);
  const whole: Caller<R>["whole"] = ({ path, query, ...options }: Ask<R>) => fetchJson(urlOf(at, path, query), { ...options, method, timeoutMs: SLOW[route] });
  const data = async (what: Ask<R>, empty?: unknown) => unwrap((await whole(what)) as Envelope, empty);
  const orNull = (what: Ask<R>) => nullOn404(data(what, null));
  return Object.assign(data, { orNull, whole, url }) as Caller<R>;
}
