import { SPORT_NAMES } from "@/lib/sports";

/** What a pasted ESPN link says: which league, and which team when the link was a team's page. `account`: with one, it can be opened. */
export type EspnLink = { ok: true; leagueId: number; teamId: number | null } | { ok: false; why: string; account?: boolean };

const WHICH = "The link needs your league's number: copy it from your league or team page on ESPN.";
/** Postgres keeps a league's number in an integer; ESPN's have nine or ten digits. */
const MAX_ID = 2 ** 31 - 1;

function idIn(text: string, param: "leagueId" | "teamId"): number | null {
  const found = new RegExp(`[?&#]${param}=(\\d+)(?!\\d)`, "i").exec(text);
  const id = found ? Number(found[1]) : NaN;
  return Number.isSafeInteger(id) && id <= MAX_ID ? id : null;
}

/** Reads a link to an ESPN league or team, or the league's number on its own. */
export function readEspnLink(pasted: string): EspnLink {
  const text = pasted.trim();
  if (/^\d+$/.test(text)) {
    const id = Number(text);
    return id > 0 && id <= MAX_ID ? { ok: true, leagueId: id, teamId: null } : { ok: false, why: WHICH };
  }
  if (/yahoo\./i.test(text)) return { ok: false, why: "Yahoo shows a league only to its members, so a Yahoo team needs an account.", account: true };
  if (/espn\.[a-z.]+\/(?:fantasy\/)?football\b/i.test(text)) return { ok: false, why: "A football team needs an account for now.", account: true };
  const sport = /espn\.[a-z.]+\/(?:fantasy\/)?(baseball|hockey|womens-basketball|wfba)\b/i.exec(text);
  if (sport) return { ok: false, why: `Court Vision plays ${SPORT_NAMES}, and that league is neither.` };
  const leagueId = idIn(text, "leagueId");
  if (!leagueId) return { ok: false, why: WHICH };
  return { ok: true, leagueId, teamId: idIn(text, "teamId") };
}
