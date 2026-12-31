import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import { QueryClient } from "@tanstack/react-query";
import { forgiving } from "../settings-file";

// ---- the phone: its Keychain, its random bytes and its sign-in sheet

const keychain = new Map<string, string>();
let sheet: (url: string, back: string) => Promise<{ type: string; url?: string }>;
mock.module("react-native", () => ({ Linking: { openURL: async () => {} } }));
mock.module("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "sha256" },
  CryptoEncoding: { BASE64: "base64" },
  getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)),
  digestStringAsync: async (_: string, text: string) => createHash("sha256").update(text).digest("base64"),
}));
mock.module("expo-device", () => ({ modelName: "iPhone 17 Pro" }));
mock.module("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: async (k: string) => keychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void keychain.set(k, v),
  deleteItemAsync: async (k: string) => void keychain.delete(k),
}));
mock.module("expo-web-browser", () => ({ openAuthSessionAsync: (url: string, back: string) => sheet(url, back) }));
const settings = new Map<string, string>();
globalThis.localStorage = forgiving({ getItem: (k: string) => settings.get(k) ?? null, setItem: (k: string, v: string) => void settings.set(k, v), removeItem: (k: string) => void settings.delete(k) } as Storage);
const auth = await import("../../../packages/core/src/platform/auth.native");
mock.module("@cv/core/platform/auth", () => auth);
const { openSession, sessionEnded, signIn, signOut, useKeyEnded } = await import("../session");

// ---- the server: a code is good once, and only with the secret its challenge came from

const codes = new Map<string, string>();
const keys = new Set<string>();
let down = "";
const answer = (data: unknown, status = 200, error_code: string | null = null) =>
  Response.json({ status: status < 400 ? "success" : "error", message: "said", data, error_code }, { status });
const fetched = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const { pathname } = new URL(String(input));
  if (down && pathname.endsWith(down)) throw new TypeError("Network request failed");
  if (pathname === "/v1/app/key") {
    const { code, secret } = JSON.parse(String(init?.body));
    const challenge = codes.get(code);
    codes.delete(code);
    if (secret.length < 43 || createHash("sha256").update(secret).digest("base64url") !== challenge) return answer(null, 401, "APP_SIGN_IN_EXPIRED");
    const key = `cva_${keys.size + 1}`;
    keys.add(key);
    return answer({ key });
  }
  const key = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? "";
  if (!keys.has(key)) return answer(null, 401, "APP_KEY_INVALID");
  if (init?.method === "DELETE") return keys.delete(key), answer(null);
  return answer({ user_id: 11, email: "fan@example.com", name: "iPhone 17 Pro", signed_in_at: "2026-12-29T00:00:00Z" });
};
/** The website's page, whose person says yes. */
const says =
  (yes: boolean) =>
  async (url: string, back: string) => {
    const asked = new URL(url);
    expect(asked.pathname).toBe("/app/sign-in");
    expect(asked.searchParams.get("name")).toBe("iPhone 17 Pro");
    expect(asked.searchParams.get("challenge")).toMatch(/^[\w-]{43}$/);
    if (!yes) return { type: "cancel" };
    codes.set("cvc_1", asked.searchParams.get("challenge")!);
    return { type: "success", url: `${back}?code=cvc_1` };
  };

const realFetch = globalThis.fetch;
beforeEach(() => {
  globalThis.fetch = fetched as typeof fetch;
  keychain.clear();
  keys.clear();
  codes.clear();
  down = "";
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
    expect([...keychain.values()].map((v) => JSON.parse(v))).toEqual([{ key: "cva_1", userId: "11" }]);
  });

  test("a sheet that was closed signs nobody in, and is no failure", async () => {
    sheet = says(false);
    expect(await signIn()).toBe(false);
    expect(auth.currentKey()).toBeNull();
  });

  test("a code that isn't this phone's is refused", async () => {
    sheet = async (_, back) => {
      codes.set("cvc_2", "somebody-else");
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

describe("signing out", () => {
  test("ends the key at the server and forgets what was read", async () => {
    await signIn();
    const client = new QueryClient();
    client.setQueryData(["teams"], ["mine"]);
    expect(await signOut(client)).toBe(true);
    expect([keys.size, keychain.size, auth.currentKey(), client.getQueryData(["teams"])]).toEqual([0, 0, null, undefined]);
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
