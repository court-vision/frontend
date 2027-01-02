/**
 * What the app talks to in a test: the website's sign-in page and the API, on the website's own sample teams.
 * What is not made up here is passed on from the real API: its sample week, which takes the engine, and what anybody can read of
 * the NBA's players and teams.
 * It checks the sign-in as the real server does (the code is good once, and only with the secret the app
 * started from), and it says what was asked of it. bun e2e/server.ts <folder for the log> <folder with a version>
 */
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { DEMO_ACTING, DEMO_CONNECTIONS, DEMO_FEATURES, DEMO_PHONES, DEMO_PREFS, DEMO_PUSH_DEVICES, DEMO_TERMINALS, demoDime, demoDimeTeam, idleDemoDime } from "../../packages/core/src/lib/account-demo";
import { demoActivity } from "../../packages/core/src/lib/home-activity-demo";
import { dime } from "./dime";
import { drafts, forgetDrafts } from "./drafts";
import { league } from "./team";
import { versions } from "./versions";
import { HOME_DEMO, HOME_DEMO_CHECKINS, HOME_DEMO_DATE, HOME_DEMO_NOW, HOME_DEMO_SLATE, demoLiveMatchup } from "../../packages/core/src/lib/home-demo";
import type { GamePlay, GamePlaysData, TeamScheduleData } from "../../packages/core/src/types/games";
import type { SendLineupsData, SendLineupsRequest } from "../../packages/core/src/types/lineup-editor";
import type { TeamLinesData } from "../../packages/core/src/types/nba-team";

const OUT = process.argv[2] ?? "out";
mkdirSync(OUT, { recursive: true });
const PORT = 4123;
const version = versions(process.argv[3] ?? "version", `http://localhost:${PORT}`);
const DAY = 86_400_000;

/** The sample night is one in November: moved to now, days by whole days and instants by the minute. */
const late = Date.now() - HOME_DEMO_NOW;
const days = Math.round((Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format()) - Date.parse(HOME_DEMO_DATE)) / DAY);
const moved = (x: unknown): unknown => {
  if (typeof x === "string") {
    if (/^\d{4}-\d\d-\d\dT/.test(x)) return new Date(Date.parse(x) + late).toISOString();
    if (/^\d{4}-\d\d-\d\d$/.test(x)) return new Date(Date.parse(x) + days * DAY).toISOString().slice(0, 10);
    return x;
  }
  if (Array.isArray(x)) return x.map(moved);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, moved(v)]));
  return x;
};
const TEAMS = moved(HOME_DEMO) as typeof HOME_DEMO;
const NIGHT = moved(HOME_DEMO_DATE) as string;

const KEY = "cva_the-test-phone";
const codes = new Map<string, string>();
let phone: string | null = null;
let signedIn = false;
/** Points the live player has had pushed since the start: one more with each push. */
let pushed = 0;
/** When the server last ended a stream of scores, as the real wire does with each after ten minutes. */
let ended = 0;

const say = (line: string) => {
  console.log(line);
  appendFileSync(`${OUT}/server.log`, `${line}\n`);
};
const json = (data: unknown, status = 200, error_code: string | null = null, message = "ok", beside = {}) => Response.json({ status: status < 400 ? "success" : "error", message, data, error_code, ...beside }, { status, headers: { "access-control-allow-origin": "*" } });
const hash = (secret: string) => createHash("sha256").update(secret).digest("base64url");

/** A team's live matchup, with the pushed points on the first of its players whose game is on. */
function liveNow(teamId: number) {
  const data = structuredClone(moved(demoLiveMatchup(teamId))) as NonNullable<ReturnType<typeof demoLiveMatchup>> | null;
  if (!data) return null;
  const on = data.your_team.roster.find((p) => p.live?.game_status === 2);
  if (on?.live) on.live.live_fpts += pushed;
  data.live_age_ms = 1_000;
  return { data, on };
}

function stream(asked: Request): Response {
  let beat: ReturnType<typeof setInterval>;
  const body = new ReadableStream({
    start(to) {
      to.enqueue(new TextEncoder().encode("retry: 2000\n\n"));
      const send = (event: string) => {
        const on = liveNow(TEAMS.teams[0]!.team_id)?.on;
        const line = on?.live ? [{ player_id: on.nba_player_id, espn_id: on.player_id, player_name: on.name, game_id: "0022600001", game_date: NIGHT, game_status: 2, period: 3, game_clock: "PT04M12.00S", fpts: on.live.live_fpts, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, min: 20, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, last_updated: null }] : [];
        to.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify({ game_date: NIGHT, written_at: null, games: [], lines: line })}\n\n`));
      };
      send("snapshot");
      say(ended ? `stream back after ${Date.now() - ended} ms` : "stream opened");
      ended = 0;
      let left = 4;
      beat = setInterval(() => {
        pushed += 1;
        send("lines");
        say("score pushed");
        if ((left -= 1)) return;
        clearInterval(beat);
        ended = Date.now();
        to.close();
      }, 3_000);
      asked.signal.addEventListener("abort", () => clearInterval(beat));
    },
    cancel: () => clearInterval(beat),
  });
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", "access-control-allow-origin": "*" } });
}

/** The first team's league, which changes once: what the server knows of a trade or a pickup on ESPN. */
const LEAGUE = 70;
function leagues(): Response {
  let change: ReturnType<typeof setTimeout>;
  const body = new ReadableStream({
    start(to) {
      const send = (event: string, version: number) => to.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify({ league_id: LEAGUE, version })}\n\n`));
      send("league_held", 1);
      change = setTimeout(() => {
        say("league changed");
        send("league", 2);
      }, 5_000);
    },
    cancel: () => clearTimeout(change),
  });
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", "access-control-allow-origin": "*" } });
}

/** The website's sample week, from the real API, which answers a team's desk and the demo's in the same shape. */
const SAMPLE = "https://api.courtvision.dev/v1/week/sample";
const PROTECTED = 3112335;
/** What the first team has done on it, all of which reads of their own say: one player protected, one pickup to come. */
const SENT = [
  { do: "protect", player: PROTECTED },
  { do: "pickup", add: 4431785, drop: 4433136, day: 4 },
];
/** The same with what the phone has sent since it signed in. */
let sent: object[] = SENT;
const sample = (path: string, body?: object) => fetch(SAMPLE + path, body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const passOn = async (res: Response) => new Response(await res.text(), { status: res.status, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });
const data = async (res: Promise<Response>) => ((await (await res).json()) as { data: any }).data;

/** Home's teams. The first one's moves are the sample week's own, so that Week can stage the one Home hands it. */
let mine: Promise<typeof TEAMS.teams> | null = null;
const teams = () => (mine ??= withMoves().catch(() => ((mine = null), TEAMS.teams)));
async function withMoves(): Promise<typeof TEAMS.teams> {
  const { actions, lineup, scoring_period_id } = await data(sample("/actions", { sent: SENT }));
  const [first, ...others] = TEAMS.teams;
  const items = [["start", "needs_you"], ["add_drop", "your_call"]].map(([kind, standing]) => ({ action: actions.find((a: any) => a.kind === kind), standing, covered_by: null, deadline_at: null, deadline_et: null }));
  const named = new Set(items.map((i) => i.action.counterpart.player_id));
  const seats = lineup.players
    .filter((p: any) => named.has(p.player_id))
    .map((p: any) => ({ slot: p.lineup_slot, slot_id: p.lineup_slot_id, player_id: p.player_id, nba_player_id: p.nba_player_id, name: p.name, team: p.team, opponent: null, game_time_et: null, game_date: null, injury_status: p.injury_status, points: null, mark: "idle" }));
  return [{ ...first!, items: items as typeof first.items, scoring_period_id, tonight: { ...first!.tonight!, bench: [...first!.tonight!.bench, ...seats] } }, ...others];
}

/** What the Week screen reads of a signed-in team. */
async function week(req: Request, ask: string, query: string): Promise<Response | null> {
  if (ask === "desk" || ask === "desk/market") {
    const body = (await req.json()) as { period?: number };
    return passOn(await sample(`/${ask}`, { ...body, sent: body.period ? [] : sent }));
  }
  // The days' lineups, as ESPN would have them: the sample week keeps them from then on. A day that is set carries into
  // those after it, so each is looked at before its turn, and a seat that is right by then is left out
  if (ask === "lineups") {
    const { days } = (await req.json()) as SendLineupsRequest;
    const answer: SendLineupsData = { days: [] };
    for (const { scoring_period_id, slots } of days) {
      const { boards, periods } = await data(sample("/desk", { sent }));
      const day = periods.indexOf(scoring_period_id);
      const seats = new Map<number, number>(boards[day].players.map((p: any) => [p.player_id, p.lineup_slot_id]));
      const moves = slots.filter((s) => seats.get(s.player_id) !== s.to_slot_id).map((s) => [s.player_id, s.to_slot_id]);
      if (moves.length) sent = [...sent, { do: "lineup", day, moves }];
      const lineup = moves.length ? (await data(sample("/desk", { sent }))).boards[day] : boards[day];
      answer.days.push({ scoring_period_id, outcome: moves.length ? "sent" : "had_it", lineup, verified: true, ir_counts_from: null, refusal: null });
    }
    return json(answer);
  }
  if (ask === "roster/transactions") {
    const { add_player_id: add, drop_player_id: drop } = (await req.json()) as { add_player_id: number | null; drop_player_id: number | null };
    sent = [...sent, { do: "roster", add, drop }];
    const now = await data(sample("/desk", { sent }));
    return json({ added: null, dropped: null, audit_id: null, counts_from: null, lineup: now.boards[now.today], scoring_period_id: now.periods[now.today], verified: true });
  }
  if (ask === "player-lines") return passOn(await sample(`/player-lines${query}`));
  if (ask === "holds") return json({ enabled: false, holds: [] });
  if (ask === "stream-lanes") return json({ open: [], recent: [] });
  if (ask === "pickups") return json((await data(sample("/desk", { sent }))).pickups);
  if (ask === "protections") return json({ players: [{ espn_id: PROTECTED, name: "Nikola Jokić", nba_player_id: 203999, protected_at: new Date().toISOString(), team: "DEN" }], cancelled: [], not_cancelled: [] });
  return null;
}

/** The sample night, with ids as the league has them: nobody is asked for the plays of a game without one. */
const slate = () => moved({ ...HOME_DEMO_SLATE, games: HOME_DEMO_SLATE.games.map((g, i) => ({ ...g, game_id: `002260000${i}` })) }) as typeof HOME_DEMO_SLATE;

/** One game of the night from the inside: Boston at Orlando, which is on. */
function inside(id: string): Response {
  const game = slate().games.find((g) => g.game_id === id);
  if (!game) return json(null, 404, "NOT_FOUND", "No such game");
  const line = (player_id: number, player_name: string, team: string, fpts: number) => ({ player_id, player_name, team, fpts, pts: fpts - 6, reb: 2, ast: 1, stl: 0, blk: 0, tov: 1, min: 17, fgm: 5, fga: 9, fg3m: 1, fg3a: 3, ftm: 2, fta: 2 });
  const then = (period: number, game_clock: string, away_score: number, home_score: number, home_win_chance: number) => ({ game_status: 2, period, game_clock, away_score, home_score, home_win_chance, captured_at: new Date().toISOString() });
  const score_history = [then(1, "PT11M20.00S", 3, 0, 0.52), then(1, "PT06M10.00S", 11, 9, 0.5), then(1, "PT00M00.00S", 19, 22, 0.55), then(2, "PT06M45.00S", 35, 39, 0.58)];
  return json({ game, score_history, away_periods: [19], home_periods: [22], lines: [line(1628401, "Derrick White", "BOS", 21), line(1630532, "Franz Wagner", "ORL", 18)] });
}

/** Its plays: each side has made one. */
function plays(id: string): Response {
  const made = (position: number, team: string, player_id: number, player: string, words: string, points: number, away_score: number, home_score: number): GamePlay => ({ play_id: position, position, period: 2, clock: `PT06M${40 - position * 10}.00S`, kind: `${points}pt`, team, player_id, player, words, note: null, made: true, points, away_score, home_score, players: [player_id], happened_at: null });
  return json({ game_id: id, rev: 2, final: false, plays: [made(1, "BOS", 1628401, "D. White", "makes 25-ft three", 3, 38, 39), made(2, "ORL", 1630532, "F. Wagner", "makes dunk", 2, 38, 41)] } satisfies GamePlaysData);
}

/** What a team's players did in the games it has played: two of them, the same in each. */
async function linesOf(team: string): Promise<Response> {
  const { data } = (await (await fetch(`https://api.courtvision.dev/v1/teams/${team}/schedule?limit=82`)).json()) as { data: TeamScheduleData };
  const days = data.schedule.filter((g) => g.status === "final").map((g) => g.date);
  const line = { min: 34, pts: 26, reb: 4, ast: 7, stl: 1, blk: 0, tov: 3, fg3m: 3, fgm: 9, fga: 19, ftm: 5, fta: 6, fpts: 41 };
  const player = (nba_player_id: number, name: string, position: string, less: number) => ({ nba_player_id, name, position, games: days.map((date) => ({ ...line, date, pts: line.pts - less, fpts: line.fpts - less })) });
  return json({ team, season: "2026-27", players: [player(1626164, "Devin Booker", "G", 0), player(1628384, "OG Anunoby", "F", 9)] } satisfies TeamLinesData);
}

/** What Account reads: the first two teams are set as the website's sample ones are, the last one's ESPN sign-in has ended. */
const IDS = TEAMS.teams.map((t) => t.team_id);
const DIME = IDS.map((team_id, i) => demoDimeTeam({ ...(demoDime()[i] ?? idleDemoDime(team_id)), team_id }, DEMO_PREFS, undefined));
const SETTINGS: Record<string, unknown> = {
  "/notifications/preferences": DEMO_PREFS,
  "/notifications/team-preferences": [],
  "/notifications/push": { enabled: true, public_key: "k", delivery: DEMO_PREFS.delivery, devices: DEMO_PUSH_DEVICES },
  "/connections/": [{ ...DEMO_CONNECTIONS[0], id: 9, status: "expired", teams: [{ team_id: IDS.at(-1), team_name: "", league_name: null }] }],
  "/cv/terminals": DEMO_TERMINALS,
  "/app/phones": DEMO_PHONES,
};

async function answer(req: Request): Promise<Response> {
  const { pathname: at, searchParams, search } = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });

  const made = version(at, searchParams, req.headers);
  if (made) return made;

  // ---- the website: its sign-in page, whose person says yes with a touch, and anything else of it
  if (at === "/app/sign-in") {
    const challenge = searchParams.get("challenge") ?? "";
    phone = searchParams.get("name");
    const code = `cvc_${crypto.randomUUID()}`;
    codes.set(code, challenge);
    return new Response(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font:20px sans-serif;padding:40px 24px"><h1>Sign in on ${phone}?</h1><p><a id="yes" style="display:block;padding:18px;background:#111;color:#fff;text-align:center" href="visionapp://signed-in?code=${code}">Allow this phone</a>`, { headers: { "content-type": "text/html" } });
  }
  if (!at.startsWith("/v1/")) return new Response(`<!doctype html><meta name="viewport" content="width=device-width,viewport-fit=cover"><title>Site</title><body style="font:20px sans-serif;padding:40px 24px"><h1>The website's ${at}</h1><p id="theme"></p><script>theme.textContent=localStorage.getItem("cv.desk.theme")</script>`, { headers: { "content-type": "text/html" } });

  // ---- the API
  if (at === "/v1/live/stream") {
    const topics = searchParams.get("topics") ?? "";
    // No play is made while a game is looked at
    return topics.startsWith("plays:") ? new Response(new ReadableStream(), { headers: { "content-type": "text/event-stream", "access-control-allow-origin": "*" } }) : topics.startsWith("league:") ? leagues() : stream(req);
  }
  if (at === "/v1/app/key" && req.method === "POST") {
    const { code, secret } = (await req.json()) as { code: string; secret: string };
    const challenge = codes.get(code);
    codes.delete(code);
    if (!challenge || hash(secret) !== challenge || secret.length < 43) return json(null, 401, "APP_SIGN_IN_EXPIRED", "That sign-in is over. Start again in the app.");
    signedIn = true;
    sent = SENT;
    return json({ key: KEY });
  }
  if (at.startsWith("/v1/week/sample")) return passOn(await sample(at.slice("/v1/week/sample".length) + search, req.method === "POST" ? ((await req.json()) as object) : undefined));
  const of = at.match(/^\/v1\/teams\/([A-Z]{3})\/lines$/);
  if (of) return linesOf(of[1]!);
  if (/^\/v1\/(players|teams|rankings|ownership)\//.test(at)) return passOn(await fetch(`https://api.courtvision.dev${at}${search}`));
  const one = at.match(/^\/v1\/games\/[\d-]+\/([^/]+)$/);
  if (one) return inside(one[1]!);
  const played = at.match(/^\/v1\/games\/[\d-]+\/([^/]+)\/plays$/);
  if (played) return plays(played[1]!);
  if (/^\/v1\/games\/[\d-]+$/.test(at)) return json(at.endsWith(NIGHT) ? slate() : { ...HOME_DEMO_SLATE, games: [] });
  if (at.startsWith("/v1/internal/")) {
    if (req.headers.get("authorization") !== `Bearer ${KEY}` || !signedIn) return json(null, 401, "APP_KEY_INVALID", "This phone is signed out. Sign in again.");
    if (at.endsWith("/app/me")) {
      if (req.method === "DELETE") signedIn = false;
      return json(req.method === "DELETE" ? null : { user_id: 1, email: "fan@example.com", name: phone, signed_in_at: new Date().toISOString(), may_move: true });
    }
    const setting = SETTINGS[at.slice("/v1/internal".length)];
    if (setting && req.method === "GET") return json(setting);
    if (at.endsWith("/teams/")) return json(TEAMS.teams.map((t, i) => ({ team_id: t.team_id, league_info: { provider: "espn", team_name: t.team_name }, league: i ? null : { id: LEAGUE, provider: "espn" } })));
    if (at.endsWith("/teams/overview")) return json({ ...TEAMS, teams: await teams(), as_of: new Date().toISOString() });
    if (at.endsWith("/ai/usage")) return json({ access: true, cap_usd: 5, month_usd: 1, model: "m", effort: "low" });
    if (at.endsWith("/ai/checkins"))
      return json({ teams: DIME, acting: DEMO_ACTING, features: DEMO_FEATURES, checkins: [...HOME_DEMO_CHECKINS].map(([team_id, c]) => ({ team_id, title: c.title, conversation_id: 7, state: "done", started_at: moved(c.at), finished_at: moved(c.at) })) });
    const chatted = await chat(req, at.slice("/v1/internal".length), searchParams);
    if (chatted) return chatted;
    // A new draft starts on the picked team's league: ten seats, as the sample rooms have
    if (/\/teams\/\d+\/league$/.test(at)) return json({ draft_settings: { pick_order: Array.from({ length: 10 }, (_, i) => i + 1) }, roster_slots: null });
    const draft = await drafts(req, at, TEAMS.teams[0]!.team_id);
    if (draft) return json(draft.data, draft.status, draft.code, draft.message, draft.beside);
    const asked = at.match(/\/teams\/\d+\/(.+)$/);
    const weekly = asked && (await week(req, asked[1]!, search));
    if (weekly) return weekly;
    const season = asked && (await league(req, asked[1]!, searchParams));
    if (season) return json(season);
    if (at.includes("/past-weeks/")) return json({ team_id: 0, weeks: (await data(sample(""))).past_weeks });
    if (at.includes("/upcoming-weeks/")) return json({ team_id: 0, weeks: [] });
    const team = at.match(/\/teams\/(\d+)\/activity$/) ?? at.match(/\/matchups\/live\/(\d+)$/);
    if (team) return json(at.includes("matchups") ? (liveNow(Number(team[1]))?.data ?? null) : moved(demoActivity(Number(team[1]))));
  }
  return json(null, 404, "NOT_FOUND", `No ${at} here`);
}

/** What the Dime tab asks for, as it was at first for each who signs in. */
const talk = () => dime(TEAMS.teams[0]!.team_id, { moved, json, say });
let chat = talk();

/** Ends the phone's key from outside, as the Account desk does. */
Bun.serve({
  port: PORT,
  idleTimeout: 0,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/end-the-key") return (signedIn = false), (pushed = 0), forgetDrafts(), (chat = talk()), new Response("ended");
    const res = await answer(req);
    say(`${res.status} ${req.method} ${pathname}`);
    return res;
  },
});
say(`listening on ${PORT}`);
