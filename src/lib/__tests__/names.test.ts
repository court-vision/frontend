import { describe, expect, it } from "bun:test";
import { initialOf, listNames, printedName } from "@cv/core/lib/names";

describe("a player's name in the app", () => {
  it("is his initial and surname, and has the surname by itself for little room", () => {
    expect(printedName("Victor Wembanyama")).toEqual({ short: "V. Wembanyama", last: "Wembanyama" });
    expect(printedName("Trey Murphy III")).toEqual({ short: "T. Murphy", last: "Murphy" });
    expect(initialOf(printedName("Victor Wembanyama"))).toBe("V.");
  });

  it("keeps two of one surname apart in both forms", () => {
    const [a, b, c] = listNames(["Amen Thompson", "Klay Thompson", "Derrick White"]);
    expect([a, b, c]).toEqual([{ short: "A. Thompson", last: "A. Thompson" }, { short: "K. Thompson", last: "K. Thompson" }, { short: "D. White", last: "White" }]);
    expect(initialOf(a!)).toBeNull();
    expect(listNames(["Jalen Williams", "Jaylin Williams"]).map((n) => n.short)).toEqual(["Jalen Williams", "Jaylin Williams"]);
  });

  it("takes a player who is in the list twice as one", () => {
    expect(listNames(["Derrick White", "Derrick White"])).toEqual([{ short: "D. White", last: "White" }, { short: "D. White", last: "White" }]);
  });

  it("leaves a name of one word and a team's defense as they are", () => {
    expect(printedName("Nene")).toEqual({ short: "Nene", last: "Nene" });
    expect(printedName("Bears D/ST")).toEqual({ short: "Bears D/ST", last: "Bears D/ST" });
    expect(initialOf(printedName("Nene"))).toBeNull();
  });
});
