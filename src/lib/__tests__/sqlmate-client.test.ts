import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { getSchema, getTables, runVisualQuery, savedTables, saveTable } from "../sqlmateClient";
import { SQLMATE_API, SQLMATE_INTERNAL_API } from "@/endpoints";
import type { QueryRequest } from "typestry/sqlmate";

type Call = { url: string; init: RequestInit };
const realFetch = globalThis.fetch;
let calls: Call[] = [];

beforeEach(() => {
  calls = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response("[]", { headers: { "content-type": "application/json" } });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("SQLMate API routing", () => {
  test("schema and queries use the public backend proxy without requiring a token", async () => {
    await getSchema(null);
    await runVisualQuery(null, { query_params: [] } as QueryRequest);

    expect(calls.map((call) => call.url)).toEqual([
      `${SQLMATE_API}/schema`,
      `${SQLMATE_API}/query`,
    ]);
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect((calls[1].init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  test("saved-table operations use the authenticated internal backend proxy", async () => {
    await getTables("clerk-token");

    expect(calls[0].url).toBe(`${SQLMATE_INTERNAL_API}/users/get_tables`);
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(
      "Bearer clerk-token"
    );
  });

  test("a result is saved by the query that made it", async () => {
    const query: QueryRequest = {
      query_params: [{ table: "nba.players", attributes: [{ attribute: "name", alias: "" }] }],
      options: { limit: 5 },
    };
    await saveTable("clerk-token", { table_name: "wemby", ...query });

    expect(calls[0].url).toBe(`${SQLMATE_INTERNAL_API}/users/save_table`);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ table_name: "wemby", ...query });
  });
});

describe("the saved tables in an answer", () => {
  test("an answer that says they could not be read is an error, never an empty list", () => {
    expect(() => savedTables({ details: { status: "error", message: "Failed to get tables", code: null }, tables: null })).toThrow("Failed to get tables");
  });

  test("an account with none has none", () => {
    expect(savedTables({ details: { status: "warning", message: "No tables found", code: null }, tables: null })).toEqual([]);
  });

  test("SQLMate's times are UTC with no zone on them", () => {
    const details = { status: "success" as const, message: null, code: null };
    const at = (created_at: string) => savedTables({ details, tables: [{ table_name: "wemby_blocks", created_at, table: "u_me_wemby_blocks", columns: [] }] })[0].created_at;
    expect(at("2026-12-20T03:15:00")).toBe("2026-12-20T03:15:00Z");
    expect(at("2026-12-20T03:15:00Z")).toBe("2026-12-20T03:15:00Z");
    expect(at("2026-12-19T21:15:00-06:00")).toBe("2026-12-19T21:15:00-06:00");
  });
});
