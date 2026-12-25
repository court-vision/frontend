import { describe, expect, test } from "bun:test";
import {
  EMPTY_CANVAS,
  addConstraint,
  addOrder,
  addTable,
  cellText,
  describe as describeCanvas,
  groupSchema,
  keepSaved,
  matchTables,
  moveOrder,
  removeTable,
  setAggregate,
  setAlias,
  setLimit,
  toRequest,
  toggleColumn,
  toggleGroupBy,
  updateConstraint,
  validate,
  valuePlaceholder,
} from "@/lib/sqlmate-query";
import { DEMO_SCHEMA, demoRows, demoSavedTable, runDemoQuery } from "@/lib/dev-demo";

const players = DEMO_SCHEMA[0];
const season = DEMO_SCHEMA[2];

describe("canvas", () => {
  test("tables are added once and removed with their filters and ordering", () => {
    let c = addTable(addTable(EMPTY_CANVAS, players), players);
    expect(c.tables.length).toBe(1);
    c = addConstraint(c, "nba.players", "position");
    c = addOrder(c, "nba.players", "name");
    c = removeTable(c, "nba.players");
    expect(c.tables).toEqual([]);
    expect(c.constraints).toEqual([]);
    expect(c.order).toEqual([]);
  });

  test("validation says what is missing, in order", () => {
    let c = EMPTY_CANVAS;
    expect(validate(c)).toBe("Add a table from the schema.");
    c = addTable(c, players);
    expect(validate(c)).toBe("Pick at least one column.");
    c = toggleColumn(c, "nba.players", "name");
    expect(validate(c)).toBeNull();
    c = addConstraint(c, "nba.players", "position");
    expect(validate(c)).toContain("Give the filter");
    c = updateConstraint(c, c.constraints[0].id, { value: "C" });
    expect(validate(c)).toBeNull();
    c = toggleColumn(c, "nba.players", "id");
    c = setAggregate(c, "nba.players", "id", "COUNT");
    expect(validate(c)).toContain("needs Group: players.name");
    c = toggleGroupBy(c, "nba.players", "name");
    expect(validate(c)).toBeNull();
  });

  test("the request carries selected columns, filters per table, group by, aggregates and ordering", () => {
    let c = addTable(addTable(EMPTY_CANVAS, players), season);
    c = toggleColumn(c, "nba.players", "name");
    c = setAlias(c, "nba.players", "name", "player name");
    c = toggleColumn(c, "nba.player_season_stats", "fpts");
    c = addConstraint(c, "nba.player_season_stats", "gp", ">=");
    c = updateConstraint(c, c.constraints[0].id, { value: "60" });
    c = addOrder(c, "nba.player_season_stats", "fpts");
    c = setLimit(c, 25);
    expect(toRequest(c)).toEqual({
      query_params: [
        { table: "nba.players", attributes: [{ attribute: "name", alias: "player_name" }], constraints: [], group_by: [], aggregations: [] },
        { table: "nba.player_season_stats", attributes: [{ attribute: "fpts", alias: "" }], constraints: [{ attribute: "gp", operator: ">=", value: "60" }], group_by: [], aggregations: [] },
      ],
      options: { limit: 25, order_by: [{ table_name: "nba.player_season_stats", attribute: "fpts", sort: "DESC" }] },
    });
    expect(describeCanvas(c)).toBe("players × player_season_stats · 2 columns · 1 filter · by fpts desc · top 25");
  });

  test("limits clamp to the server's ceiling; ordering can be reprioritised", () => {
    expect(setLimit(EMPTY_CANVAS, 50_000).limit).toBe(10_000);
    expect(setLimit(EMPTY_CANVAS, 0).limit).toBe(1);
    expect(setLimit(EMPTY_CANVAS, NaN).limit).toBe(100);
    let c = addTable(EMPTY_CANVAS, players);
    c = addOrder(c, "nba.players", "name");
    c = addOrder(c, "nba.players", "id");
    const [a, b] = c.order.map((o) => o.id);
    c = moveOrder(c, b, -1);
    expect(c.order.map((o) => o.id)).toEqual([b, a]);
    expect(moveOrder(c, b, -1).order.map((o) => o.id)).toEqual([b, a]);
  });

  test("helpers", () => {
    expect(groupSchema(DEMO_SCHEMA).map((g) => g.schema)).toEqual(["nba"]);
    expect(matchTables("inj", DEMO_SCHEMA).map((t) => t.table)).toEqual(["nba.player_injuries"]);
    expect(matchTables("rost_pct", DEMO_SCHEMA).length).toBe(2);
    expect(valuePlaceholder("STR", "PREFIX")).toBe("text");
    expect(valuePlaceholder("INT", ">=")).toBe("0");
    expect(valuePlaceholder("DATE", "=")).toBe("2026-10-20");
    expect(cellText(null)).toBe("—");
    expect(cellText(12.3456)).toBe("12.35");
    expect(cellText("2026-10-20T00:00:00")).toBe("2026-10-20");
  });
});

describe("demo evaluator", () => {
  test("filters, orders and limits a single table", () => {
    const res = runDemoQuery({
      query_params: [{ table: "nba.players", attributes: [{ attribute: "name", alias: "" }, { attribute: "position", alias: "" }], constraints: [{ attribute: "position", operator: "SUBSTRING", value: "G" }] }],
      options: { limit: 3, order_by: [{ table_name: "nba.players", attribute: "name", sort: "ASC" }] },
    });
    expect(res.status.status).toBe("success");
    expect(res.table?.columns).toEqual(["name", "position"]);
    expect(res.table?.rows.length).toBe(3);
    expect(res.table?.rows[0][0]).toBe("Amen Thompson");
    expect(res.table?.query).toContain("WHERE nba.players.position SUBSTRING 'G'");
  });

  test("joins players to their season line and aggregates by team", () => {
    const res = runDemoQuery({
      query_params: [
        { table: "nba.players", attributes: [{ attribute: "name", alias: "" }], constraints: [] },
        { table: "nba.player_season_stats", attributes: [{ attribute: "fpts", alias: "" }], constraints: [{ attribute: "gp", operator: ">=", value: "70" }] },
      ],
      options: { limit: 100, order_by: [{ table_name: "nba.player_season_stats", attribute: "fpts", sort: "DESC" }] },
    });
    expect(res.table?.columns).toEqual(["players_name", "player_season_stats_fpts"]);
    // seven players with 70+ games; Maxey's 52.2 × 70 is the biggest season total among them
    expect(res.table?.rows.length).toBe(7);
    expect(res.table?.rows[0][0]).toBe("Tyrese Maxey");

    const agg = runDemoQuery({
      query_params: [
        { table: "nba.player_season_stats", attributes: [{ attribute: "team_id", alias: "" }, { attribute: "fpts", alias: "total" }], constraints: [], group_by: ["team_id"], aggregations: [{ attribute: "fpts", type: "SUM" }] },
      ],
      options: { limit: 100, order_by: [{ table_name: "nba.player_season_stats", attribute: "fpts", sort: "DESC" }] },
    });
    expect(agg.table?.columns).toEqual(["team_id", "total"]);
    const den = agg.table?.rows.find((r) => r[0] === "DEN");
    expect(den?.[1]).toBe(Math.round(66.3 * 65) + Math.round(46.6 * 75));
    expect(agg.table?.rows[0][0]).toBe("DEN");
  });

  test("grouping without an aggregate gives each group once", () => {
    const res = runDemoQuery({
      query_params: [{ table: "nba.player_season_stats", attributes: [{ attribute: "team_id", alias: "" }], group_by: ["team_id"] }],
    });
    const teams = res.table!.rows.map((r) => r[0]);
    expect(teams).toContain("DEN");
    expect(new Set(teams).size).toBe(teams.length);
  });

  test("an unknown table is refused like the service refuses it", () => {
    expect(runDemoQuery({ query_params: [{ table: "usr.teams", attributes: [] }] }).status.status).toBe("error");
    expect(runDemoQuery({ query_params: [] }).status.status).toBe("error");
  });
});

describe("csv and chained joins", () => {
  test("csv reads array rows by position and quotes what needs it", async () => {
    const { tableToCsv } = await import("@/lib/sqlmate-query");
    const csv = tableToCsv({ query: "", columns: ["name", "pts"], rows: [["Nikola Jokić", 27.7], ['Say "hi", Luka', null]] });
    expect(csv).toBe('name,pts\nNikola Jokić,27.7\n"Say ""hi"", Luka",');
    expect(tableToCsv({ query: "", columns: ["a"], rows: [{ a: 1 }] })).toBe("a\n1");
  });

  test("a third table joins through the second; an unrelated one is refused", () => {
    const res = runDemoQuery({
      query_params: [
        { table: "nba.players", attributes: [{ attribute: "name", alias: "" }], constraints: [{ attribute: "name", operator: "PREFIX", value: "Nikola" }] },
        { table: "nba.player_season_stats", attributes: [{ attribute: "fpts", alias: "" }], constraints: [] },
        { table: "nba.teams", attributes: [{ attribute: "name", alias: "" }], constraints: [] },
      ],
      options: { limit: 10 },
    });
    expect(res.status.status).toBe("success");
    expect(res.table?.rows).toEqual([["Nikola Jokić", Math.round(66.3 * 65), "Denver Nuggets"]]);
    const bad = runDemoQuery({
      query_params: [
        { table: "nba.games", attributes: [{ attribute: "game_id", alias: "" }], constraints: [] },
        { table: "nba.player_injuries", attributes: [{ attribute: "status", alias: "" }], constraints: [] },
      ],
    });
    expect(bad.status.status).toBe("error");
    expect(bad.status.message).toContain("No join path");
  });
});

describe("a saved table", () => {
  const wemby = {
    table_name: "wemby",
    created_at: "2026-12-25T09:19:00Z",
    table: "u_user_1_wemby",
    columns: [{ name: "nba_players_name", type: "VARCHAR(255)" }, { name: "nba_player_game_stats_fpts", type: "INT" }],
  };

  test("is asked for by the service's name and shown by yours", () => {
    let c = toggleColumn(addTable(EMPTY_CANVAS, wemby), wemby.table, "nba_player_game_stats_fpts");
    c = addConstraint(c, wemby.table, "nba_players_name");
    expect(validate(c)).toBe("Give the filter on wemby.nba_players_name a value.");
    c = updateConstraint(c, c.constraints[0].id, { value: "Victor Wembanyama" });
    expect(validate(c)).toBeNull();
    expect(describeCanvas(c)).toBe("wemby · 1 column · 1 filter · top 100");
    expect(toRequest(c).query_params[0].table).toBe("u_user_1_wemby");
  });

  test("is queried on its own", () => {
    const c = toggleColumn(addTable(addTable(EMPTY_CANVAS, players), wemby), "nba.players", "name");
    expect(validate(c)).toContain("wemby is a saved table");
    expect(validate(removeTable(c, wemby.table))).toBeNull();
  });

  test("stays on the canvas while My tables lists it with the same columns", () => {
    let c = toggleColumn(addTable(addTable(EMPTY_CANVAS, players), wemby), wemby.table, "nba_player_game_stats_fpts");
    c = addOrder(addConstraint(c, wemby.table, "nba_players_name"), "nba.players", "name");
    expect(keepSaved(c, [{ ...wemby, created_at: "2026-12-26T09:19:00Z" }])).toBe(c);

    const without = removeTable(c, wemby.table);
    expect(without.tables.map((t) => t.table)).toEqual(["nba.players"]);
    // Deleted, or another account's: not listed. Saved again as something else: other columns.
    expect(keepSaved(c, [])).toEqual(without);
    expect(keepSaved(c, [{ ...wemby, columns: wemby.columns.slice(1) }])).toEqual(without);
  });

  test("needs a name of its own for each column in the demo", () => {
    const x = runDemoQuery({ query_params: [{ table: "nba.players", attributes: [{ attribute: "id", alias: "x" }, { attribute: "name", alias: "X" }] }] });
    expect(() => demoSavedTable("twice", x.table!)).toThrow("Two columns are named X.");
  });

  test("can be saved and queried again in the demo", () => {
    const first = runDemoQuery({ query_params: [{ table: "nba.players", attributes: [{ attribute: "name", alias: "" }, { attribute: "id", alias: "" }] }] });
    const saved = demoSavedTable("everyone", first.table!);
    expect(saved.columns.map((c) => c.type)).toEqual(["VARCHAR(255)", "DECIMAL(10,2)"]);
    const again = runDemoQuery(
      { query_params: [{ table: saved.table, attributes: [{ attribute: "name", alias: "" }], constraints: [{ attribute: "name", operator: "PREFIX", value: "Victor" }] }] },
      { [saved.table]: demoRows(first.table!) },
    );
    expect(again.table?.rows).toEqual([["Victor Wembanyama"]]);
  });
});
