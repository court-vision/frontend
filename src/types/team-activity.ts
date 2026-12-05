/**
 * One team's activity log (`GET /teams/{id}/activity`): shims over the generated OpenAPI
 * schemas (`bun run generate:api`). What was done on a team and by what, newest first: the
 * Home desk's team page words it (`lib/home-activity.ts`).
 */
import type { components } from "./generated/api";

type S = components["schemas"];

export type TeamActivityData = S["TeamActivityData"];
export type TeamActivityResponse = S["TeamActivityResp"];
export type ActivityEntry = S["ActivityEntry"];
export type ActivityBy = ActivityEntry["by"];
export type ActivityKind = ActivityEntry["kind"];
export type ActivityWrite = S["ActivityWrite"];
export type ActivityMove = S["ActivityMove"];
export type ActivityCheckin = S["ActivityCheckin"];
export type ActivityEmail = S["ActivityEmail"];
export type ActivityEspn = S["ActivityEspn"];
