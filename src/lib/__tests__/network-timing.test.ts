import { describe, expect, test } from "bun:test";
import { beaconUrl } from "../beacon";
import { timingOf, type TimingEntry } from "../network-timing";

const API = "https://api.courtvision.dev";
const KEY = "00f1a2b3c4d5e6f7";

/** A call on a reused connection: sent at 102, answered by 200, the api's own time 40. */
function entry(changes: Partial<TimingEntry> = {}): TimingEntry {
  return {
    name: `${API}/v1/internal/teams/30/lineup?day=2026-12-09`,
    initiatorType: "fetch",
    fetchStart: 100,
    domainLookupStart: 100,
    connectEnd: 100,
    requestStart: 102,
    responseEnd: 200,
    transferSize: 4200,
    nextHopProtocol: "h2",
    serverTiming: [
      { name: "cv", duration: 0, description: KEY },
      { name: "app", duration: 40, description: "" },
    ],
    ...changes,
  };
}

describe("timingOf", () => {
  test("the trip both ways is the call less the api's own time", () => {
    expect(timingOf(entry(), API)).toEqual({
      key: KEY,
      setup_ms: 0,
      transit_ms: 58,
      queued_ms: 2,
      protocol: "h2",
    });
  });

  test("the route goes back in the api's own words", () => {
    const route = "a1b2 GET /v1/internal/teams/{team_id}/lineup";
    const told = [...entry().serverTiming, { name: "route", duration: 0, description: route }];
    expect(timingOf(entry({ serverTiming: told }), API)?.route).toBe(route);
  });

  test("a new connection's DNS, TCP and TLS are its setup, not its queue", () => {
    const timing = timingOf(
      entry({ domainLookupStart: 101, connectEnd: 161.25, requestStart: 162, responseEnd: 260 }),
      API,
    );
    expect(timing?.setup_ms).toBe(60.3);
    expect(timing?.queued_ms).toBe(1.8);
    expect(timing?.transit_ms).toBe(58);
  });

  test("an api slower than the browser saw never makes a negative trip", () => {
    const slow = entry({
      serverTiming: [
        { name: "cv", duration: 0, description: KEY },
        { name: "app", duration: 500, description: "" },
      ],
    });
    expect(timingOf(slow, API)?.transit_ms).toBe(0);
  });

  test("calls elsewhere, the beacon itself, and pages and scripts are left out", () => {
    expect(timingOf(entry({ name: "https://clerk.courtvision.dev/v1/client" }), API)).toBeNull();
    expect(timingOf(entry({ name: beaconUrl("timings") }), API)).toBeNull();
    expect(timingOf(entry({ name: beaconUrl("pages") }), API)).toBeNull();
    expect(timingOf(entry({ initiatorType: "script" }), API)).toBeNull();
    expect(timingOf(entry({ name: "not a url" }), API)).toBeNull();
  });

  test("an answer without our key or time is left out", () => {
    expect(timingOf(entry({ serverTiming: [] }), API)).toBeNull();
    const badKey = entry({
      serverTiming: [
        { name: "cv", duration: 0, description: "abc" },
        { name: "app", duration: 1, description: "" },
      ],
    });
    expect(timingOf(badKey, API)).toBeNull();
    const noTime = entry({ serverTiming: [{ name: "cv", duration: 0, description: KEY }] });
    expect(timingOf(noTime, API)).toBeNull();
  });

  test("phases the page may not see, and the browser's own cached copy, are left out", () => {
    expect(timingOf(entry({ requestStart: 0, responseEnd: 0 }), API)).toBeNull();
    expect(timingOf(entry({ transferSize: 0 }), API)).toBeNull();
  });

  test("a tab put to sleep mid-call is not a trip", () => {
    expect(timingOf(entry({ responseEnd: 102 + 200_000 }), API)).toBeNull();
  });

  test("an empty protocol reads as unknown", () => {
    expect(timingOf(entry({ nextHopProtocol: "" }), API)?.protocol).toBeNull();
  });
});
