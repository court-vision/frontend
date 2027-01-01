import { afterEach, describe, expect, test } from "bun:test";
import { ESPN_SIGN_IN, WATCH_SIGN_IN, goesTo, signedIn } from "../screens/account/add/espn-page";

const SWID = "%7B3F2A9C1E-1B2C-4D5E-8F90-A1B2C3D4E5F6%7D";
const PAIR = `espn_s2=AEB%2Bx; SWID=${SWID}`;

describe("the script in ESPN's page", () => {
  /** Runs it in a page of these cookies. `tick` is its clock. */
  function page(origin: string, top = true) {
    const said: string[] = [];
    const ticks: (() => void)[] = [];
    const document = { cookie: "" };
    const window: Record<string, unknown> = { ReactNativeWebView: { postMessage: (m: string) => said.push(m) } };
    window.top = top ? window : {};
    new Function("window", "document", "location", "setInterval", WATCH_SIGN_IN)(window, document, { origin }, (f: () => void) => ticks.push(f));
    return { said, document, tick: () => ticks.forEach((f) => f()), watches: ticks.length > 0 };
  }

  test("says nothing of a visitor, and then the two cookies alone, once", () => {
    const at = page("https://www.espn.com");
    at.document.cookie = "SWID=3F2A; country=us; typed=secret";
    at.tick();
    expect(at.said).toEqual([]);
    at.document.cookie = `country=us; ${PAIR}; device=x`;
    at.tick();
    at.tick();
    expect(at.said).toEqual([PAIR]);
  });

  test("speaks again when the second cookie comes after the first", () => {
    const at = page("https://www.espn.com");
    at.document.cookie = "espn_s2=AEB%2Bx; SWID=3F2A";
    at.tick();
    at.document.cookie = PAIR;
    at.tick();
    expect(at.said).toHaveLength(2);
    expect(at.said.map((data) => signedIn({ url: ESPN_SIGN_IN, data })?.s2)).toEqual([undefined, "AEB+x"]);
  });

  test("does nothing in a frame or on another site", () => {
    expect(page("https://www.espn.com", false).watches).toBe(false);
    expect(page("https://www.espn.com.evil.test").watches).toBe(false);
    expect(page("http://www.espn.com").watches).toBe(false);
  });
});

describe("what the page says", () => {
  test("counts only from ESPN's sign-in", () => {
    expect(signedIn({ url: ESPN_SIGN_IN, data: PAIR })).toEqual({ s2: "AEB+x", swid: "{3F2A9C1E-1B2C-4D5E-8F90-A1B2C3D4E5F6}" });
    for (const url of ["https://cdn.registerdisney.go.com/v4/bundle", "https://www.espn.com.evil.test/login", "https://www.espn.com@evil.test/login", "http://www.espn.com/login", "https://www.espn.com/nba", "https://fantasy.espn.com/login", "", "about:blank"]) {
      expect([url, signedIn({ url, data: PAIR })]).toEqual([url, null]);
    }
  });
});

describe("where the page goes", () => {
  const all = (to: string, ...urls: string[]) => urls.forEach((url) => expect([url, goesTo(url)]).toEqual([url, to as never]));

  test("stays on the sign-in", () => all("stays", ESPN_SIGN_IN, `${ESPN_SIGN_IN}/`, `${ESPN_SIGN_IN}?returnURL=https://x.test`, "about:blank"));
  test("the rest of ESPN is how it ends", () => all("leaves", "https://www.espn.com/", "http://www.espn.com", "https://fantasy.espn.com/basketball", "https://www.espn.com/loginx"));
  test("somebody else's page is for the browser", () => all("out", "https://disneytermsofuse.com/", "https://www.espn.com.evil.test/login", "https://www.espn.com@evil.test/login"));
  test("nothing else opens", () => all("nowhere", "http://evil.test/", "javascript:alert(1)", "file:///etc/hosts", "tel:911", "itms-apps://x", "", "data:text/html,x"));
});
