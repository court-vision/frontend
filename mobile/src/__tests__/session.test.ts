import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import { QueryClient } from "@tanstack/react-query";
import { forgiving } from "../settings-file";

// ---- the phone: its Keychain, its random bytes and its sign-in sheet

const keychain = new Map<string, string>();
type Sheet = (url: string, back: string, options?: { preferUniversalLinks?: boolean }) => Promise<{ type: string; url?: string; error?: string }>;
let sheet: Sheet;
mock.module("react-native", () => ({ Linking: { openURL: async () => {} } }));
mock.module("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "sha256" },
  CryptoEncoding: { BASE64: "base64" },
  getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)),
  digestStringAsync: async (_: string, text: string) => createHash("sha256").update(text).digest("base64"),
}));
/** The phone has this iOS from now on. */
const ios = (osVersion: string) => mock.module("expo-device", () => ({ modelName: "iPhone 17 Pro", osVersion }));
ios("26.1");
mock.module("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: async (k: string) => keychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void keychain.set(k, v),
  deleteItemAsync: async (k: string) => void keychain.delete(k),
}));
mock.module("expo-web-browser", () => ({ openAuthSessionAsync: (...asked: Parameters<Sheet>) => sheet(...asked) }));
const settings = new Map<string, string>();
globalThis.localStorage = forgiving({ getItem: (k: string) => settings.get(k) ?? null, setItem: (k: string, v: string) => void settings.set(k, v), removeItem: (k: string) => void settings.delete(k) } as Storage);
const auth = await import("../../../packages/core/src/platform/auth.native");
mock.module("@cv/core/platform/auth", () => auth);
const { canSignInToMove, openSession, sessionEnded, signIn, signInAgain, signOut, useKeyEnded } = await import("../session");
const mayMove = () => auth.currentSession().mayMove;

// ---- the server: a code is good once, and only with the secret its challenge came from

const LINK = "https://www.courtvision.dev/app/signed-in";
const SCHEME = "visionapp://signed-in";
/** A code's challenge, and whether it went to the link. */
const codes = new Map<string, { challenge: string; link: boolean }>();
/** Each key, and whether it moves. */
const keys = new Map<string, boolean>();
let given = 0;
let person = 11;
let down = "";
const answer = (data: unknown, status = 200, error_code: string | null = null) =>
  Response.json({ status: status < 400 ? "success" : "error", message: "said", data, error_code }, { status });
const fetched = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const { pathname } = new URL(String(input));
  if (down && pathname.endsWith(down)) throw new TypeError("Network request failed");
  if (pathname === "/v1/app/key") {
    const { code, secret } = JSON.parse(String(init?.body));
    const sent = codes.get(code);
    codes.delete(code);
    if (secret.length < 43 || createHash("sha256").update(secret).digest("base64url") !== sent?.challenge) return answer(null, 401, "APP_SIGN_IN_EXPIRED");
    const key = `cva_${(given += 1)}`;
    keys.set(key, sent.link);
    return answer({ key });
  }
  const key = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? "";
  if (!keys.has(key)) return answer(null, 401, "APP_KEY_INVALID");
  if (init?.method === "DELETE") return keys.delete(key), answer(null);
  return answer({ user_id: person, email: "fan@example.com", name: "iPhone 17 Pro", signed_in_at: "2026-12-29T00:00:00Z", may_move: keys.get(key) });
};
/** The website's page, whose person says yes, and iOS around it, which closes the sheet on the address it was told. */
const says =
  (yes: boolean): Sheet =>
  async (url, back, options) => {
    const asked = new URL(url);
    expect(asked.pathname).toBe("/app/sign-in");
    expect(asked.searchParams.get("name")).toBe("iPhone 17 Pro");
    expect(asked.searchParams.get("challenge")).toMatch(/^[\w-]{43}$/);
    const link = asked.searchParams.get("door") === "link";
    expect([back, options?.preferUniversalLinks === true]).toEqual(link ? [LINK, true] : [SCHEME, false]);
    if (!yes) return { type: "cancel", error: "The operation couldn’t be completed. (com.apple.AuthenticationServices.WebAuthenticationSession error 1.)" };
    codes.set("cvc_1", { challenge: asked.searchParams.get("challenge")!, link });
    return { type: "success", url: `${back}?code=cvc_1` };
  };
/** What iOS says, in place of a sheet, on a phone that didn't learn which app the website is of. */
const NOT_OURS = "The operation couldn’t be completed. Application with identifier H84ZW2M29A.dev.jlkendrick.vision is not associated with domain www.courtvision.dev. Using HTTPS callbacks requires Associated Domains using the `webcredentials` service type for www.courtvision.dev.";

const realFetch = globalThis.fetch;
beforeEach(() => {
  globalThis.fetch = fetched as typeof fetch;
  keychain.clear();
  keys.clear();
  codes.clear();
  given = 0;
  person = 11;
  down = "";
  ios("26.1");
  sheet = says(true);
  auth.setSession({ key: null, userId: null });
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("signing in", () => {
  test("trades the page's code for a key, and the next start finds it", async () => {
    expect(await signIn()).toBe(true);
    expect(auth.currentKey()).toBe("cva_1");
    auth.setSession({ key: null, userId: null });
    await openSession();
    expect(auth.currentKey()).toBe("cva_1");
    expect([...keychain.values()].map((v) => JSON.parse(v))).toEqual([{ key: "cva_1", userId: "11", mayMove: true }]);
  });

  test("a sheet that was closed signs nobody in, and is no failure", async () => {
    sheet = says(false);
    expect(await signIn()).toBe(false);
    expect(auth.currentKey()).toBeNull();
  });

  test("what was still on its way for one person never goes with the key of another", async () => {
    await signIn();
    const theirs = auth.keyOf("11");
    expect(await theirs()).toBe("cva_1");
    auth.setSession({ key: null, userId: null });
    expect(await theirs()).toBeNull();
    person = 12;
    await signIn();
    expect([auth.currentKey(), await theirs(), await auth.keyOf("12")()]).toEqual(["cva_2", null, "cva_2"]);
    person = 11;
    await signIn();
    expect(await theirs()).toBe("cva_3");
  });

  test("a code that isn't this phone's is refused", async () => {
    sheet = async (_, back) => {
      codes.set("cvc_2", { challenge: "somebody-else", link: true });
      return { type: "success", url: `${back}?code=cvc_2` };
    };
    await expect(signIn()).rejects.toThrow();
    expect(keychain.size).toBe(0);
  });

  test("a key that couldn't be used is ended, not left behind on the account", async () => {
    const real = keychain.set.bind(keychain);
    keychain.set = () => {
      throw new Error("The Keychain is locked");
    };
    await expect(signIn()).rejects.toThrow("The Keychain is locked");
    keychain.set = real;
    expect(keys.size).toBe(0);
    expect(auth.currentKey()).toBeNull();
  });

  test("what the Keychain holds that isn't a session is nobody", async () => {
    for (const held of ["", "{", "null", '{"key":""}', '{"key":"cva_1"}']) {
      keychain.set("cv.app.session", held);
      await openSession();
      expect(auth.currentKey()).toBeNull();
    }
  });
});

describe("a key that makes moves", () => {
  test("comes of a sign-in by the link, and the next start remembers it", async () => {
    await signIn();
    expect(mayMove()).toBe(true);
    auth.setSession({ key: null, userId: null });
    expect(mayMove()).toBe(false);
    down = "/app/me";
    await openSession();
    expect([auth.currentKey(), mayMove()]).toEqual(["cva_1", true]);
  });

  test("takes iOS 17.4: before it the scheme signs in, to a key that only reads", async () => {
    for (const [version, link] of [["16.7.10", false], ["17", false], ["17.3.1", false], ["17.4", true], ["17.10", true], ["18.0", true]] as const) {
      ios(version);
      expect(canSignInToMove()).toBe(link);
      expect(await signIn()).toBe(true);
      expect(mayMove()).toBe(link);
    }
  });

  test("a phone that doesn't know the website is ours signs in by the scheme, at once", async () => {
    const opened: string[] = [];
    for (const refused of [async () => ({ type: "cancel", error: NOT_OURS }), async () => Promise.reject(new Error("The session failed to start"))]) {
      sheet = (url, back, options) => (opened.push(back), back === LINK ? refused() : says(true)(url, back, options));
      expect(await signIn()).toBe(true);
      expect(mayMove()).toBe(false);
    }
    expect(opened).toEqual([LINK, SCHEME, LINK, SCHEME]);
  });

  test("a sheet that its person closed isn't opened a second time", async () => {
    let opened = 0;
    sheet = (...asked) => ((opened += 1), says(false)(...asked));
    expect(await signIn()).toBe(false);
    expect(opened).toBe(1);
  });

  test("a session kept by a build from before only reads, whatever the server says of others", async () => {
    keys.set("cva_old", false);
    keychain.set("cv.app.session", '{"key":"cva_old","userId":"11"}');
    await openSession();
    expect([auth.currentKey(), mayMove()]).toEqual(["cva_old", false]);
  });

  test("the server's word is asked for at every start, and kept", async () => {
    await signIn();
    keys.set("cva_1", false);
    await openSession();
    expect(mayMove()).toBe(true);
    await Bun.sleep(5);
    expect(mayMove()).toBe(false);
    expect(JSON.parse(keychain.get("cv.app.session")!)).toEqual({ key: "cva_1", userId: "11", mayMove: false });
  });

  test("the server's word on a key that was signed out in between is nobody's", async () => {
    await signIn();
    keys.set("cva_1", false);
    await openSession();
    auth.setSession({ key: null, userId: null });
    await Bun.sleep(5);
    expect([auth.currentKey(), JSON.parse(keychain.get("cv.app.session")!).mayMove]).toEqual([null, true]);
  });
});

describe("signing in again on the screen that is open", () => {
  const reading = async () => {
    ios("17.3");
    await signIn();
    ios("26.1");
    const client = new QueryClient();
    client.setQueryData(["teams"], ["mine"]);
    return client;
  };

  test("trades the key that only reads for one that moves, and ends the old one", async () => {
    const client = await reading();
    expect([auth.currentKey(), mayMove()]).toEqual(["cva_1", false]);
    expect(await signInAgain(client)).toBe(true);
    await Bun.sleep(5);
    expect([auth.currentKey(), mayMove(), [...keys.keys()]]).toEqual(["cva_2", true, ["cva_2"]]);
    expect(client.getQueryData<string[]>(["teams"])).toEqual(["mine"]);
  });

  test("a closed sheet leaves everything as it was", async () => {
    const client = await reading();
    sheet = says(false);
    expect(await signInAgain(client)).toBe(false);
    expect([auth.currentKey(), mayMove(), keys.size]).toEqual(["cva_1", false, 1]);
  });

  test("a failed one does too", async () => {
    const client = await reading();
    down = "/app/key";
    await expect(signInAgain(client)).rejects.toThrow();
    expect([auth.currentKey(), keys.size]).toEqual(["cva_1", 1]);
  });

  test("a read that was out with the old key isn't taken for a sign-out", async () => {
    const client = await reading();
    const failed: unknown[] = [];
    client.getQueryCache().config.onError = (error) => void failed.push(error);
    let refuse = (_: Error) => {};
    const out = client.fetchQuery({ queryKey: ["slow"], queryFn: () => new Promise((_, reject) => (refuse = reject)) }).catch(() => {});
    await signInAgain(client);
    refuse(new Error("APP_KEY_INVALID"));
    await out;
    expect(failed).toEqual([]);
  });

  test("another account's sign-in drops the teams of the one before", async () => {
    const client = await reading();
    person = 12;
    expect(await signInAgain(client)).toBe(true);
    expect([auth.currentSession().userId, client.getQueryData<string[]>(["teams"]) ?? null]).toEqual(["12", null]);
  });
});

describe("signing out", () => {
  test("ends the key at the server and forgets what was read", async () => {
    await signIn();
    const client = new QueryClient();
    client.setQueryData(["teams"], ["mine"]);
    expect(await signOut(client)).toBe(true);
    expect([keys.size, keychain.size, auth.currentKey(), client.getQueryData(["teams"])]).toEqual([0, 0, null, undefined]);
  });

  test("what a late answer still wrote is gone before the next person is in", async () => {
    const client = new QueryClient();
    await signIn(client);
    await signOut(client);
    client.setQueryData(["settings"], "the one before's");
    let then: string | null | undefined;
    client.getQueryCache().subscribe(({ type }) => {
      if (type === "removed") then = auth.currentKey();
    });
    await signIn(client);
    expect([client.getQueryData(["settings"]), then, auth.currentKey()]).toEqual([undefined, null, "cva_2"]);
  });

  test("works without the server, and says that it couldn't be told", async () => {
    await signIn();
    down = "/app/me";
    expect(await signOut(new QueryClient())).toBe(false);
    expect([keys.size, keychain.size, auth.currentKey()]).toEqual([1, 0, null]);
  });

  test("a key the account already ended is signed out all the same", async () => {
    await signIn();
    keys.clear();
    expect(await signOut(new QueryClient())).toBe(true);
  });

  test("a key ended somewhere else is said until the next sign-in, and signing out here never is", async () => {
    await signIn();
    await signOut(new QueryClient());
    expect(useKeyEnded.getState().ended).toBe(false);
    await signIn();
    await sessionEnded(new QueryClient());
    expect([keychain.size, auth.currentKey(), useKeyEnded.getState().ended]).toEqual([0, null, true]);
    // The app is closed and opened again: it starts from what the phone kept
    const kept = new Map(settings);
    useKeyEnded.setState({ ended: false });
    for (const [k, v] of kept) settings.set(k, v);
    await useKeyEnded.persist.rehydrate();
    expect(useKeyEnded.getState().ended).toBe(true);
    await signIn();
    await useKeyEnded.persist.rehydrate();
    expect(useKeyEnded.getState().ended).toBe(false);
  });

  test("a key the Keychain doesn't let go of is nobody's at the next start, until somebody signs in", async () => {
    await signIn();
    const real = keychain.delete.bind(keychain);
    keychain.delete = () => {
      throw new Error("The Keychain is locked");
    };
    down = "/app/me";
    expect(await signOut(new QueryClient())).toBe(false);
    await openSession();
    expect([keychain.size, auth.currentKey()]).toEqual([1, null]);
    // Let go of at the start after
    keychain.delete = real;
    await openSession();
    expect([keychain.size, auth.currentKey()]).toEqual([0, null]);
    down = "";
    await signIn();
    await openSession();
    expect(auth.currentKey()).toBe("cva_2");
  });

  test("a phone whose notes can't be read opens all the same, with its person signed in", async () => {
    await signIn();
    auth.setSession({ key: null, userId: null });
    const real = settings.get.bind(settings);
    settings.get = () => {
      throw new Error("The database is damaged");
    };
    await openSession();
    expect(auth.currentKey()).toBe("cva_1");
    settings.get = real;
  });

  test("a phone too full to keep the note signs in and out all the same", async () => {
    const real = settings.set.bind(settings);
    settings.set = () => {
      throw new Error("The disk is full");
    };
    expect(await signIn()).toBe(true);
    expect([keys.size, auth.currentKey()]).toEqual([1, "cva_1"]);
    await sessionEnded(new QueryClient());
    expect([keychain.size, auth.currentKey(), useKeyEnded.getState().ended]).toEqual([0, null, true]);
    settings.set = real;
  });
});
