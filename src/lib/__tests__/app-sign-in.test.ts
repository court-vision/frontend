import { describe, expect, test } from "bun:test";
import { appSignInAsked, appSignInPath } from "@cv/core/lib/app-sign-in";

const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

describe("what the app asked", () => {
  test("its challenge, and its phone's name as one plain line", () => {
    expect(appSignInAsked({ challenge, name: "iPhone" })).toEqual({ challenge, name: "iPhone" });
    expect(appSignInAsked({ challenge, name: " Wemby's\n\u202eiPhone " })?.name).toBe("Wemby's iPhone");
    expect(appSignInAsked({ challenge, name: "x".repeat(90) })?.name).toBe("x".repeat(60));
    expect(appSignInAsked({ challenge, name: `${"x".repeat(59)}🏀🏀` })?.name).toBe(`${"x".repeat(59)}🏀`);
    for (const name of [undefined, "", "\u202e", ["a", "b"]]) expect(appSignInAsked({ challenge, name })?.name).toBe("iPhone");
  });

  test("an address the app didn't write asks nothing", () => {
    const wrong = [undefined, "", challenge.slice(1), `${challenge}A`, `${challenge.slice(1)}=`, `${challenge}\n`, [challenge, challenge]];
    for (const c of wrong) expect(appSignInAsked({ challenge: c, name: "iPhone" })).toBeNull();
  });

  test("a sign-in in between comes back to the same ask", () => {
    const asked = { challenge, name: "Wemby's iPhone & more" };
    const back = new URL(appSignInPath(asked), "https://www.courtvision.dev");
    expect(back.pathname).toBe("/app/sign-in");
    expect(appSignInAsked(Object.fromEntries(back.searchParams))).toEqual(asked);
  });
});
