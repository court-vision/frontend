import { describe, expect, test } from "bun:test";
import type { GamePlay } from "@cv/core/types/games";
import { finds, marked, searchWords } from "@cv/core/lib/play-search";

const WEMBY = 1641705;
const FOX = 1628368;
const JOKIC = 203999;
const NAMES = new Map([
  [WEMBY, "Victor Wembanyama"],
  [FOX, "De'Aaron Fox"],
  [JOKIC, "Nikola Jokić"],
]);

let next = 0;
function play(over: Partial<GamePlay>): GamePlay {
  next += 1;
  return {
    play_id: next, position: next * 10, period: 1, clock: "PT10M00.00S", kind: "2pt", team: "SAS", player_id: WEMBY,
    player: "V. Wembanyama", words: "misses 10-ft hook shot", note: null, made: false, points: 0, home_score: 0, away_score: 0,
    players: [WEMBY], happened_at: null, ...over,
  };
}

const by = {
  tip: play({ kind: "period", team: null, player_id: null, player: null, players: [], made: null, words: "start of the 1st quarter" }),
  hook: play({}),
  dunk: play({ words: "makes alley-oop dunk", note: "12 pts, D. Fox assist", made: true, points: 2, players: [WEMBY, FOX] }),
  stepBack: play({ period: 4, kind: "3pt", words: "makes 26-ft step-back three", note: "30 pts", made: true, points: 3 }),
  missedThree: play({ period: 5, kind: "3pt", words: "misses 30-ft three", team: "DEN", player_id: JOKIC, player: "N. Jokić", players: [JOKIC] }),
  board: play({ period: 6, kind: "rebound", words: "defensive rebound", note: "3 reb", made: null, team: "DEN", player_id: JOKIC, player: "N. Jokić", players: [JOKIC] }),
};
const found = (typed: string) => Object.entries(by).filter(([, p]) => finds(p, searchWords(typed), NAMES)).map(([name]) => name);

describe("finding plays", () => {
  test("nothing typed is every play", () => {
    expect(found("")).toEqual(Object.keys(by));
    expect(found("  - ")).toEqual(Object.keys(by));
  });

  test("by what the line says, however far the word is typed", () => {
    expect(found("dun")).toEqual(["dunk"]);
    expect(found("Step-Back three")).toEqual(["stepBack"]);
    expect(found("stepback")).toEqual([]);
    expect(found("three")).toEqual(["stepBack", "missedThree"]);
    expect(found("unk")).toEqual([]);
  });

  test("every word has to be there, in any order", () => {
    expect(found("dunk fox")).toEqual(["dunk"]);
    expect(found("dunk jokic")).toEqual([]);
  });

  test("a word may be typed as more than one of it, and a shot as made or missed", () => {
    expect(found("rebounds")).toEqual(["board"]);
    expect(found("missed threes")).toEqual(["missedThree"]);
    expect(found("made")).toEqual(["dunk", "stepBack"]);
  });

  test("a number is only ever itself", () => {
    expect(found("3")).toEqual(["board"]);
    expect(found("30")).toEqual(["stepBack", "missedThree"]);
  });

  test("a player by his whole name, without its accents or apostrophe, in another's play too", () => {
    expect(found("victor")).toEqual(["hook", "dunk", "stepBack"]);
    expect(found("nikola jokic")).toEqual(["missedThree", "board"]);
    expect(found("deaaron")).toEqual(["dunk"]);
    expect(found("de'aaron")).toEqual(["dunk"]);
    // An accent typed as a character of its own is still inside its word.
    expect(found("vi\u0301ctor")).toEqual(["hook", "dunk", "stepBack"]);
  });

  test("not by a player its line doesn't name: who blocked a miss", () => {
    const blocked = play({ words: "misses dunk", team: "DEN", player_id: JOKIC, player: "N. Jokić", players: [JOKIC, WEMBY] });
    expect(finds(blocked, searchWords("jokic dunk"), NAMES)).toBe(true);
    expect(finds(blocked, searchWords("wembanyama dunk"), NAMES)).toBe(false);
  });

  test("by team and by quarter", () => {
    expect(found("spurs q4")).toEqual(["stepBack"]);
    expect(found("den")).toEqual(["missedThree", "board"]);
    expect(found("4th")).toEqual(["stepBack"]);
    expect(found("overtime")).toEqual(["missedThree", "board"]);
    expect(found("ot2")).toEqual(["board"]);
  });
});

describe("what is marked", () => {
  const hits = (text: string, typed: string) => marked(text, searchWords(typed)).map((m) => (m.hit ? `[${m.text}]` : m.text)).join("");

  test("the letters typed, wherever a word starts with them", () => {
    expect(hits("makes 26-ft step-back three", "thr step")).toBe("makes 26-ft [step]-back [thr]ee");
    expect(hits("makes 26-ft step-back three", "step-back thr")).toBe("makes 26-ft [step-back thr]ee");
    expect(hits("defensive rebound", "rebounds")).toBe("defensive [rebound]");
    expect(hits("N. Jokić", "jokic")).toBe("N. [Jokić]");
    expect(hits("12 pts, D. Fox assist", "dunk fox")).toBe("12 pts, D. [Fox] assist");
  });

  test("the whole word where an apostrophe was left out of it", () => {
    expect(hits("R. O'Neale steal", "onea")).toBe("R. [O'Neale] steal");
  });

  test("a text with none of them stays in one piece", () => {
    expect(marked("steal", ["dunk"])).toEqual([{ text: "steal", hit: false }]);
  });
});
