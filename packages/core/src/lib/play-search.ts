/**
 * Finding plays by what they say: every word typed has to be in the play, by
 * its line ("step-back three"), the players in it by their whole names, its
 * team and its quarter ("warriors q4").
 *
 * The terminal's `/` finds plays by the same rule, in the features repo
 * (`terminal/src/shell/find.rs`), with the same tests: change both.
 */
import type { GamePlay } from "@cv/core/types/games";
import { periodTitle } from "@cv/core/lib/game-plays";
import { fold, teamInfo } from "@cv/core/lib/scout";

/** A word, the apostrophe in it included, and an accent that is a character of its own. */
const WORD = /[\p{L}\p{N}][\p{L}\p{N}\u0300-\u036f'’]*/gu;

/** A word as it is matched: without case, accents or apostrophes. */
const plain = (word: string): string => fold(word).replace(/['’]/g, "");

/** The words of a text; what a hyphen joins is two ("step-back"). */
const wordsOf = (text: string): string[] => (text.match(WORD) ?? []).map(plain);

/** What was typed, as the words to find. */
export const searchWords = wordsOf;

/** How much of a word a typed one is: its start, or all of it when typed as more than one ("rebounds"). A number is only ever itself: 3 isn't 30. */
function covers(word: string, typed: string): number {
  if (/^\d+$/.test(typed)) return word === typed ? word.length : 0;
  if (word.startsWith(typed)) return typed.length;
  return word.length > 2 && typed === `${word}s` ? word.length : 0;
}

/**
 * All a play can be found by. `names` has its players' whole names, where the
 * box score knows them: those of the ones its line names, so nothing is found
 * by a player the reader can't see in it (who blocked a missed shot).
 */
function saidBy(p: GamePlay, names: ReadonlyMap<number, string>): string[] {
  const line = wordsOf([p.player, p.words, p.note].filter(Boolean).join(" "));
  const whole = p.players.map((id) => wordsOf(names.get(id) ?? "")).filter((name) => name.some((word) => word.length > 2 && line.includes(word)));
  const overtime = p.period > 4 ? `ot${p.period > 5 ? p.period - 4 : ""}` : "";
  const shot = p.made == null ? "" : p.made ? "made" : "missed";
  const about = wordsOf([p.team, teamInfo(p.team)?.name, `q${p.period}`, periodTitle(p.period), overtime, p.kind, shot].filter(Boolean).join(" "));
  return [...line, ...whole.flat(), ...about];
}

/** Whether a play has every one of the words. */
export function finds(p: GamePlay, words: readonly string[], names: ReadonlyMap<number, string>): boolean {
  if (words.length === 0) return true;
  const said = saidBy(p, names);
  return words.every((typed) => said.some((word) => covers(word, typed) > 0));
}

/** A text in pieces, those that were typed marked, to show why a play was found. Words side by side are one mark. */
export function marked(text: string, words: readonly string[]): { text: string; hit: boolean }[] {
  const hits: { from: number; to: number }[] = [];
  for (const m of text.matchAll(WORD)) {
    const word = plain(m[0]);
    const letters = Math.max(0, ...words.map((typed) => covers(word, typed)));
    if (letters === 0) continue;
    // With an apostrophe taken out of it, letters no longer line up: the whole word then.
    const to = m.index + (word.length === m[0].length ? letters : m[0].length);
    const last = hits[hits.length - 1];
    if (last && m.index - last.to === 1) last.to = to;
    else hits.push({ from: m.index, to });
  }
  const out: { text: string; hit: boolean }[] = [];
  let at = 0;
  for (const { from, to } of hits) {
    if (from > at) out.push({ text: text.slice(at, from), hit: false });
    out.push({ text: text.slice(from, to), hit: true });
    at = to;
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false });
  return out;
}
