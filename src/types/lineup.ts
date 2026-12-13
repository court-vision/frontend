/**
 * Schedule types — generated from the backend's OpenAPI schema. Shim over
 * `src/types/generated/api.ts`; regenerate with `bun run generate:api`.
 * (The saved-lineup types that lived here went with the backend's
 * `/lineups` routes.)
 */
import type { components } from "./generated/api";

type S = components["schemas"];

export type ScheduleWeek = S["ScheduleWeek"];

/** The active season as the server calendar sees it (`GET /schedule/weeks` → `season`). */
export type SeasonInfo = S["SeasonInfo"];

export type ScheduleWeeksData = S["ScheduleWeeksData"];

// Backend API Response Types
export type ScheduleWeeksResponse = S["ScheduleWeeksResp"];
