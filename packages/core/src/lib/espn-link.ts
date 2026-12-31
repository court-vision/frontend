import { OPEN_SPORTS, type Sport } from "@cv/core/lib/sports";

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

/** Reads a link to an ESPN league or team, or the league's number on its own. `open`: the sports a team can be of. */
export function readEspnLink(pasted: string, open: readonly Sport[] = OPEN_SPORTS): EspnLink {
  const text = pasted.trim();
  if (/^\d+$/.test(text)) {
    const id = Number(text);
    return id > 0 && id <= MAX_ID ? { ok: true, leagueId: id, teamId: null } : { ok: false, why: WHICH };
  }
  if (/yahoo\./i.test(text)) return { ok: false, why: "Yahoo shows a league only to its members, so a Yahoo team needs an account.", account: true };
  const named = /espn\.[a-z.]+\/(?:fantasy\/)?(football|baseball|hockey|womens-basketball|wfba)\b/i.exec(text)?.[1].toLowerCase();
  if (named) {
    if (open.some((s) => s.name.toLowerCase() === named)) return { ok: false, why: `A ${named} team needs an account for now.`, account: true };
    const played = open.map((s) => `${s.league} ${s.name.toLowerCase()}`).join(" or ");
    return { ok: false, why: `That league isn't ${played}, the only game${open.length > 1 ? "s" : ""} Court Vision plays.` };
  }
  const leagueId = idIn(text, "leagueId");
  if (!leagueId) return { ok: false, why: WHICH };
  return { ok: true, leagueId, teamId: idIn(text, "teamId") };
}
