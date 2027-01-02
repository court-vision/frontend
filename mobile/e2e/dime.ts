/**
 * What the app's Dime talks to in a test: the website's sample of it, moved to now, for the first team. A move of its waits
 * for the user, one it offers in an answer, which comes in as the real one does, a word at a time.
 */
import { QueryClient } from "@tanstack/react-query";
import { MOCK_LINEUP_STATE, lineupPlayer } from "../../packages/core/src/__fixtures__/lineupState";
import { aiKeys } from "../../packages/core/src/hooks/useAi";
import { AI_DEMO_CONVERSATION, AI_DEMO_DATE, AI_DEMO_TEAM, seedAiDemo } from "../../packages/core/src/lib/ai-demo";
import type { AiStreamEvent } from "../../packages/core/src/lib/ai-stream";
import type { AiAsk, AiConversation, AiConversationSummary, AiNote, AiPart, AiProposalChip, AiTimeline, MoveOutcome } from "../../packages/core/src/types/ai";
import type { SendLineupsData } from "../../packages/core/src/types/lineup-editor";

type Player = readonly [espn: number, nba: number, name: string, team: string];
const P = {
  wemby: [5104157, 1641705, "Victor Wembanyama", "SAS"],
  daniels: [4869342, 1630700, "Dyson Daniels", "ATL"],
  hart: [3062679, 1628404, "Josh Hart", "NYK"],
  irving: [6442, 202681, "Kyrie Irving", "DAL"],
  clingan: [4873201, 1642270, "Donovan Clingan", "POR"],
  duren: [4433621, 1631105, "Jalen Duren", "DET"],
  sengun: [4871144, 1630578, "Alperen Şengün", "HOU"],
  reid: [4396971, 1629675, "Naz Reid", "MIN"],
  thompson: [4684742, 1641709, "Ausar Thompson", "DET"],
  coulibaly: [5104156, 1641731, "Bilal Coulibaly", "WAS"],
} as const satisfies Record<string, Player>;
const who = ([espn_id, nba_player_id, name, team]: Player) => ({ espn_id, nba_player_id, name, team });

interface Words {
  /** The sample's own times, as of now. */
  moved: (x: unknown) => unknown;
  json: (data: unknown, status?: number, code?: string | null, message?: string) => Response;
  say: (line: string) => void;
}

export function dime(team: number, { moved, json, say }: Words) {
  const client = new QueryClient();
  seedAiDemo(client);
  const kept = <X>(key: readonly unknown[]) => client.getQueryData(key) as X;
  /** The sample's team is this one's. */
  const mine = <X>(x: X): X => JSON.parse(JSON.stringify(moved(x)).replaceAll(`"team_id":${AI_DEMO_TEAM}`, `"team_id":${team}`)) as X;
  const today = moved(AI_DEMO_DATE) as string;
  const back = (days: number) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);
  const hence = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

  const chip = (over: Partial<AiProposalChip>): AiProposalChip => ({
    proposal_id: 0, state: "proposed", kind: "lineup", team_id: team, day: 3, date: today, dow: "Thu", scoring_period_id: 30, add: null, drop: null, moves: [],
    start: null, summary: "", reason: "", change: null, scoring: "points", expires_at: hence(3), sent_at: null, steer: null, lane: null, pickup: null, ...over,
  });
  const chips = new Map(
    [
      chip({
        proposal_id: 51,
        change: 29,
        summary: "Start Clingan at UT for Irving",
        reason: "Irving is out tonight. Clingan is the best you have for his spot, and he plays at 10:00.",
        moves: [
          { ...who(P.clingan), from_slot: "BE", from_slot_id: 12, to_slot: "UT", to_slot_id: 11, role: "start", note: "vs LAC 10:00 PM ET" },
          { ...who(P.irving), from_slot: "UT", from_slot_id: 11, to_slot: "BE", to_slot_id: 12, role: "bench", note: "OUT" },
        ],
      }),
      chip({
        proposal_id: 52,
        kind: "scheduled",
        day: 4,
        date: back(-1),
        dow: "Fri",
        scoring_period_id: 31,
        add: who(P.daniels),
        drop: who(P.hart),
        change: 37.5,
        summary: "Add Dyson Daniels, drop Josh Hart",
        reason: "Daniels plays Friday and Sunday and fits your open SF spot. Hart plays only on Sunday.",
        expires_at: hence(26),
      }),
    ].map((c) => [c.proposal_id, c])
  );
  let slots = { clingan: 12, irving: 11 };
  const board = () => ({
    ...MOCK_LINEUP_STATE,
    scoring_period_id: 30,
    current_scoring_period_id: 30,
    roster_version: `v${slots.clingan}`,
    players: [
      lineupPlayer({ player_id: P.clingan[0], name: P.clingan[2], lineup_slot_id: slots.clingan, eligible_slot_ids: [11, 12] }),
      lineupPlayer({ player_id: P.irving[0], name: P.irving[2], lineup_slot_id: slots.irving, eligible_slot_ids: [11, 12] }),
    ],
  });
  const sent = (id: number) => chips.set(id, { ...chips.get(id)!, state: "sent", sent_at: new Date().toISOString() });

  // ---- what the user asked it to do later: one move, which it may send once they let it
  let lets = false;
  const ask = (): AiAsk => ({
    ask_id: 1, team_id: team, what: "Look whether Ausar Thompson is out. If he isn't, add him for Josh Hart.", state: "pending", reason: null, due_at: hence(1.2), created_at: hence(-2), asked_in: AI_DEMO_CONVERSATION, checkin_id: null, conversation_id: null,
    move: { summary: "Add Ausar Thompson, drop Josh Hart, for tonight", date: today, approved: lets, automatic: false },
  });

  // ---- its day, with a call that is left to the user
  const day = (): AiTimeline => {
    const d = mine(kept<AiTimeline>(aiKeys.timeline(null, AI_DEMO_TEAM, null)));
    const last = d.checkins[d.checkins.length - 1]!;
    last.calls.unshift({ ...last.calls[0]!, decision_id: 799, proposal_id: 51, call: "change", summary: chips.get(51)!.summary, reason: chips.get(51)!.reason, action: null });
    d.upcoming = [{ kind: "pre_lock", date: today, due_at: hence(1) }, { kind: "night", date: today, due_at: hence(5) }];
    d.asks = [ask()];
    return d;
  };

  // ---- how its moves went
  const side = (games: number, points: number) => ({ games, points });
  const went: MoveOutcome[] = (
    [
      [0, P.wemby, null, null, null],
      [1, P.reid, P.hart, side(1, 19), side(1, 25)],
      [2, P.duren, P.irving, side(1, 28.5), side(1, 17)],
      [3, P.sengun, P.coulibaly, side(2, 41), side(2, 20)],
      [5, P.clingan, P.coulibaly, side(1, 14), side(1, 22)],
      [6, P.thompson, P.hart, side(2, 37.5), side(1, 25)],
    ] as const
  ).map(([ago, add, drop, came, left], i) => ({
    move_id: 100 - i, date: back(ago), add: { player_id: add[1], name: add[2] }, drop: drop && { player_id: drop[1], name: drop[2] }, forecast: null, mine: true, paired: drop != null, reason: null, source: "dime", team_name: "Paint Beasts",
    windows: { day: null, matchup: came ? { add: came, drop: left, net: came.points - (left?.points ?? 0), edge: null } : null, two_weeks: null, held_through: today },
  })) as unknown as MoveOutcome[];

  // ---- its chats and what it keeps
  const chats = new Map(kept<AiConversationSummary[]>(aiKeys.conversations(null)).map((c) => [c.id, mine(kept<AiConversation>(aiKeys.conversation(null, c.id)))]));
  const askedIn = chats.get(AI_DEMO_CONVERSATION)!;
  askedIn.history.push({ ...askedIn.history[0]!, id: 6999, message: "In an hour, add Thompson for Hart, but only if he isn't out", parts: [{ kind: "text", text: "Saved. Let me send it, or it waits here for you." }, { kind: "block", block: { type: "ask", id: "a1", ...ask() } }] as AiPart[] });
  let notes = mine(kept<AiNote[]>([...aiKeys.notes(null), false]));
  notes.push({ ...notes[0]!, note_id: 610, kind: "preference", team_id: null, author: "user", text: "Never drop Wembanyama.", written_on: back(9), recheck_on: null });

  const ANSWER: AiPart[] = [
    { kind: "text", text: "**Dyson Daniels.** He plays Friday and Sunday and fits your open SF spot. Hart plays only on Sunday." },
    { kind: "block", block: { type: "table", id: "b1", title: "Free agents, through Sunday", tools: ["get_free_agents"], result_ids: ["r1"], total_rows: 3, columns: [{ key: "player", label: "Player" }, { key: "team", label: "Team" }, { key: "games", label: "Games" }, { key: "proj", label: "Proj" }], rows: [["Dyson Daniels", "ATL", 2, 62], ["Ausar Thompson", "DET", 2, 57.5], ["Bilal Coulibaly", "WAS", 1, 29]] } },
    { kind: "block", block: { type: "proposal", id: "b2", ...chips.get(52)! } },
  ] as AiPart[];

  function answer(id: number, message: string): Response {
    const c = chats.get(id)!;
    const events = ANSWER.flatMap((p): AiStreamEvent[] => (p.kind === "text" ? p.text.split(/(?<= )/).map((delta) => ({ event: "text", data: { delta } })) : [{ event: "block", data: p.block }]));
    const to = new TextEncoder();
    const body = new ReadableStream({
      async start(out) {
        const send = ({ event, data }: AiStreamEvent) => out.enqueue(to.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        send({ event: "status", data: { kind: "tool", text: "Looking at free agents", tool: "get_free_agents" } });
        // Long enough to be seen: only a stream that is read as it comes shows it
        await Bun.sleep(12_000);
        for (const event of events) {
          send(event);
          await Bun.sleep(60);
        }
        const at = new Date().toISOString();
        const turn_id = 7000 + c.history.length + id;
        c.history.push({ id: turn_id, message, created_at: at, parts: ANSWER, outcome: "ok", cost_usd: 0.05, feedback: null, comment: null });
        Object.assign(c, { title: c.title || message, updated_at: at, turns: c.history.length });
        send({ event: "done", data: { cost_usd: 0.05, duration_ms: 2_000, model_calls: 1, outcome: "ok", spend: null, turn_id } });
        say(`dime answered in ${id}`);
        out.close();
      },
    });
    return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", "access-control-allow-origin": "*" } });
  }

  /** `at`: the route, without what every one of them starts with. Null: not one of Dime's. */
  return async function route(req: Request, at: string, asked: URLSearchParams): Promise<Response | null> {
    const how = `${req.method} ${at.replace(/\d+/g, "#")}`;
    // A move that Dime offered says so; any other is Week's
    if (req.method === "POST" && at.startsWith("/teams/") && !(await req.clone().json().catch(() => null))?.proposal_id) return null;
    const [id = 0] = (at.match(/\d+/g) ?? []).slice(-1).map(Number);
    switch (how) {
      case "GET /ai/conversations":
        return json([...chats.values()].map(({ history: _, ...c }) => c).sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1)));
      case "POST /ai/conversations": {
        const now = new Date().toISOString();
        const c: AiConversation = { id: 9300 + chats.size, kind: "chat", team_id: team, title: "", created_at: now, updated_at: now, full: false, checkin: null, pending: null, turns: 0, history: [] };
        chats.set(c.id, c);
        return json(c);
      }
      case "GET /ai/conversations/#":
        return chats.has(id) ? json(chats.get(id)) : json(null, 404, "NOT_FOUND", "No such chat");
      case "POST /ai/conversations/#/turns":
        return answer(id, ((await req.json()) as { message: string }).message);
      case "GET /ai/timeline": {
        const date = asked.get("date");
        const first = Number(asked.get("team_id")) === team;
        return json(!date || date === today ? (first ? day() : { ...day(), checkins: [] }) : { ...day(), date, checkins: [], upcoming: [], asks: [] });
      }
      case "GET /ai/asks":
        return json({ team_id: team, waiting: [ask()], recent: [] });
      case "PUT /ai/asks/#/approval":
        lets = ((await req.json()) as { approved: boolean }).approved;
        say(`dime may send the ask's move: ${lets}`);
        return json(ask());
      case "GET /ai/notes":
        return json(notes);
      case "POST /ai/notes": {
        const { text } = (await req.json()) as { text: string };
        const made: AiNote = { ...notes[notes.length - 1]!, note_id: 700 + notes.length, text, written_on: today };
        notes = [...notes, made];
        return json(made);
      }
      case "PATCH /ai/notes/#": {
        const { text } = (await req.json()) as { text: string };
        notes = notes.map((n) => (n.note_id === id ? { ...n, text, author: "user" } : n));
        return json(notes.find((n) => n.note_id === id));
      }
      case "DELETE /ai/notes/#":
        notes = notes.filter((n) => n.note_id !== id);
        return json(null);
      case "GET /ai/proposals/#":
        return chips.has(id) ? json({ chip: chips.get(id), problems: [] }) : json(null, 404, "NOT_FOUND", "No such move");
      case "POST /ai/proposals/#/dismiss":
        chips.set(id, { ...chips.get(id)!, state: "dismissed" });
        return json(chips.get(id));
      case "GET /teams/#/move-outcomes":
        return json({ team_id: team, format: "points", scope: "team", moves: went, summary: [], total: went.length });
      case "GET /teams/#/lineup":
        return json(board());
      case "POST /teams/#/lineups": {
        await Bun.sleep(900);
        slots = { clingan: 11, irving: 12 };
        sent(51);
        say("lineup sent");
        const lineup = board();
        return json({ days: [{ scoring_period_id: lineup.scoring_period_id, outcome: "sent", lineup, verified: true, ir_counts_from: null, refusal: null }] } satisfies SendLineupsData);
      }
      case "POST /teams/#/pickups":
        await Bun.sleep(900);
        sent(52);
        say("pickup scheduled");
        return json({ pickup_id: 1, status: "pending" }, 200, null, "Dyson Daniels is picked up before Friday's games");
    }
    return null;
  };
}
