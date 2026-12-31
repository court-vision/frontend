import { describe, expect, test } from "bun:test";
import { APP_ID, APP_LINK, APP_SIGNED_IN_PAGE, appSignInAsked, appSignInPath } from "@cv/core/lib/app-sign-in";
import app from "../../../mobile/app.json";
import { GET } from "@/app/.well-known/apple-app-site-association/route";
import SignedIn from "@/app/app/signed-in/page";

const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

describe("what the app asked", () => {
  test("its challenge, and its phone's name as one plain line", () => {
    expect(appSignInAsked({ challenge, name: "iPhone" })).toEqual({ challenge, name: "iPhone", door: "scheme" });
    expect(appSignInAsked({ challenge, name: " Wemby's\n\u202eiPhone " })?.name).toBe("Wemby's iPhone");
    expect(appSignInAsked({ challenge, name: "x".repeat(90) })?.name).toBe("x".repeat(60));
    expect(appSignInAsked({ challenge, name: `${"x".repeat(59)}🏀🏀` })?.name).toBe(`${"x".repeat(59)}🏀`);
    for (const name of [undefined, "", "\u202e", ["a", "b"]]) expect(appSignInAsked({ challenge, name })?.name).toBe("iPhone");
  });

  test("which of the two ways its code goes, and never an address to send it to", () => {
    expect(appSignInAsked({ challenge, door: "link" })?.door).toBe("link");
    const others = [undefined, "", "scheme", "Link", "link ", ["link"], ["link", "link"], "https://evil.example/signed-in", "visionapp://signed-in"];
    for (const door of others) expect(appSignInAsked({ challenge, door })?.door).toBe("scheme");
  });

  test("an address the app didn't write asks nothing", () => {
    const wrong = [undefined, "", challenge.slice(1), `${challenge}A`, `${challenge.slice(1)}=`, `${challenge}\n`, [challenge, challenge]];
    for (const c of wrong) expect(appSignInAsked({ challenge: c, name: "iPhone" })).toBeNull();
  });

  test("a sign-in in between comes back to the same ask", () => {
    for (const door of ["link", "scheme"] as const) {
      const asked = { challenge, name: "Wemby's iPhone & more", door };
      const back = new URL(appSignInPath(asked), "https://www.courtvision.dev");
      expect(back.pathname).toBe("/app/sign-in");
      expect(appSignInAsked(Object.fromEntries(back.searchParams))).toEqual(asked);
    }
  });
});

describe("the address that iOS gives to our app alone", () => {
  test("the website names the app, and the app names the website", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.json()).toEqual({ webcredentials: { apps: [APP_ID] } });
    expect(APP_ID).toMatch(new RegExp(`^[A-Z0-9]{10}\\.${app.expo.ios.bundleIdentifier}$`));
    expect(app.expo.ios.associatedDomains).toEqual([`webcredentials:${new URL(APP_LINK).host}`]);
  });

  test("a browser that lands there loses the code from its address before it sees a page", async () => {
    const at = (searchParams: Record<string, string>) => SignedIn({ searchParams: Promise.resolve(searchParams) });
    const sent = await at({ code: "cvc_one-time" }).then(() => null, (error: { digest?: string }) => error.digest);
    expect(sent).toContain(APP_SIGNED_IN_PAGE);
    expect(sent).not.toContain("cvc_");
    expect(await at({})).toBeTruthy();
  });
});
