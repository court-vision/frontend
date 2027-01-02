import { beforeEach, describe, expect, mock, test } from "bun:test";

// ---- the phone: what Expo says of a channel, and what was asked of the library in turn

type Said = { isAvailable: boolean; isRollBackToEmbedded: boolean; reason?: string };
const YES: Said = { isAvailable: true, isRollBackToEmbedded: false };
const no = (reason?: string): Said => ({ isAvailable: false, isRollBackToEmbedded: false, reason });
let check: () => Said;
let isNew: boolean;
let reload: () => void;
const did: string[] = [];
mock.module("react-native", () => ({ AppState: {}, Linking: { openURL: async () => {} } }));
mock.module("expo-updates", () => ({
  channel: "pr-7",
  UpdateCheckResultNotAvailableReason: { UPDATE_REJECTED_BY_SELECTION_POLICY: "older", UPDATE_PREVIOUSLY_FAILED: "broke" },
  setUpdateRequestHeadersOverride: (h: Record<string, string> | null) => void did.push(h?.["expo-channel-name"] ?? "main"),
  checkForUpdateAsync: async () => check(),
  fetchUpdateAsync: async () => (did.push("fetch"), { isNew, isRollBackToEmbedded: false }),
  reloadAsync: async () => (did.push("reload"), reload()),
}));
const { openVersion, pullOf } = await import("../version");
const fails = () => {
  throw new Error("offline");
};

beforeEach(() => {
  did.length = 0;
  check = () => YES;
  isNew = true;
  reload = () => {};
});

test("a channel says its pull request", () => {
  expect([pullOf("pr-42"), pullOf("main"), pullOf(null), pullOf("pr-4x")]).toEqual([42, null, null, null]);
});

describe("opening a pull request's version, on a phone that goes by that of 7", () => {
  test("it is read and started", async () => {
    expect(await openVersion(42)).toBe("");
    expect(did).toEqual(["pr-42", "fetch", "reload"]);
  });
  test("one that the phone can't take says why, and the phone stays with 7", async () => {
    for (const [reason, words] of [["older", "older"], ["broke", "closed the app"], [undefined, "TestFlight"]] as const) {
      did.length = 0;
      check = () => no(reason);
      expect(await openVersion(42)).toContain(words);
      expect(did).toEqual(["pr-42", "pr-7"]);
    }
  });
  test("one that is gone as it is read, can't be asked for or can't be started leaves the phone with 7", async () => {
    isNew = false;
    await expect(openVersion(42)).rejects.toThrow();
    expect(did).toEqual(["pr-42", "fetch", "pr-7"]);
    isNew = true;
    did.length = 0;
    check = fails;
    await expect(openVersion(42)).rejects.toThrow("offline");
    expect(did).toEqual(["pr-42", "pr-7"]);
    did.length = 0;
    check = () => YES;
    reload = fails;
    await expect(openVersion(42)).rejects.toThrow("offline");
    expect(did).toEqual(["pr-42", "fetch", "reload", "pr-7"]);
  });
});

describe("going back to what is merged", () => {
  test("with a newer one, with none, and without a network", async () => {
    for (const [said, way] of [[() => YES, ["main", "fetch", "reload"]], [() => no(), ["main", "reload"]], [fails, ["main", "reload"]]] as const) {
      did.length = 0;
      check = said;
      expect(await openVersion(null)).toBe("");
      expect(did).toEqual([...way]);
    }
  });
});
