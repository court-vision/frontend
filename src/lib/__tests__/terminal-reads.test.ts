import { afterEach, describe, expect, test } from "bun:test";
import { readTerminal, terminalAsk } from "../terminal-reads";

const ZONE = "America/Chicago";

describe("terminalAsk", () => {
  test("a team's read, with only what was given and the viewer's zone", () => {
    const query = { day: 3, pos: "C", n: null, status: null };
    expect(terminalAsk({ teamId: 7, what: "fa", query }, ZONE, false)).toEqual({
      from: "api",
      teamId: 7,
      what: "fa",
      query: { day: "3", pos: "C", tz: ZONE },
    });
  });

  test("games and news need no team; the rest do", () => {
    expect(terminalAsk({ teamId: null, what: "games", query: { when: "12/25" } }, ZONE, false)).toEqual({
      from: "api",
      teamId: null,
      what: "games",
      query: { when: "12/25", tz: ZONE },
    });
    expect(terminalAsk({ teamId: null, what: "roster", query: {} }, ZONE, false)).toEqual({ refused: "roster needs a team" });
  });

  test("the demo asks the sample week, its values as they are", () => {
    expect(terminalAsk({ teamId: 1, what: "roster", query: { them: true } }, ZONE, true)).toEqual({
      from: "sample",
      what: "roster",
      query: { them: true, tz: ZONE },
    });
    expect(terminalAsk({ teamId: null, what: "games", query: {} }, ZONE, true)).toMatchObject({ from: "sample" });
  });

  test("the demo's news is a real player's, never its made-up team's", () => {
    expect(terminalAsk({ teamId: null, what: "news", query: { player: 1641705 } }, ZONE, true)).toMatchObject({ from: "api", teamId: null });
    expect(terminalAsk({ teamId: 1, what: "news", query: {} }, ZONE, true)).toHaveProperty("refused");
  });

  test("the moves made and who has a player are a real team's alone", () => {
    expect(terminalAsk({ teamId: 7, what: "log", query: { n: 5 } }, ZONE, false)).toEqual({
      from: "api",
      teamId: 7,
      what: "log",
      query: { n: "5", tz: ZONE },
    });
    expect(terminalAsk({ teamId: 7, what: "whereis", query: { player: 1641705 } }, ZONE, false)).toMatchObject({ from: "api", what: "whereis" });
    expect(terminalAsk({ teamId: 1, what: "log", query: {} }, ZONE, true)).toHaveProperty("refused");
    expect(terminalAsk({ teamId: 1, what: "whereis", query: { player: 1641705 } }, ZONE, true)).toHaveProperty("refused");
  });

  test("a name the API has no route for goes nowhere", () => {
    expect(terminalAsk({ teamId: 7, what: "../teams/7", query: {} }, ZONE, false)).toHaveProperty("refused");
  });
});

describe("the routes", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  function answering(body: unknown) {
    const calls: { url: string; init: RequestInit }[] = [];
    globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    return calls;
  }

  const auth = (init: RequestInit): string | undefined => (init.headers as Record<string, string | undefined>).Authorization;

  test("a team's is signed in, anyone's isn't, the demo's posts what was sent", async () => {
    const calls = answering({ status: "success", message: "", data: { rows: [] } });
    const token = async () => "t0k";
    await readTerminal({ from: "api", teamId: 7, what: "fa", query: { day: "3" } }, token, []);
    await readTerminal({ from: "api", teamId: null, what: "games", query: { tz: ZONE } }, token, []);
    await readTerminal({ from: "sample", what: "roster", query: { them: true } }, token, []);
    expect(calls.map((c) => new URL(c.url).pathname + new URL(c.url).search)).toEqual([
      "/v1/internal/terminal/7/fa?day=3",
      "/v1/terminal/games?tz=America%2FChicago",
      "/v1/week/sample/terminal/roster",
    ]);
    expect(calls.map((c) => auth(c.init) ?? null)).toEqual(["Bearer t0k", null, null]);
    expect(JSON.parse(String(calls[2].init.body))).toEqual({ them: true, sent: [] });
  });

  test("a team with no matchup says so", async () => {
    answering({ status: "success", message: "No current matchup found", data: null });
    const matchup = readTerminal({ from: "api", teamId: 7, what: "matchup", query: {} }, async () => "t", []);
    await expect(matchup).rejects.toThrow("No current matchup found");
  });
});
