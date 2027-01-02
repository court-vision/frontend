import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { draftKeys, readAfterUndo, renewRecap } from "@cv/core/hooks/useDrafts";
import type { DraftRecapResult, DraftSession } from "@cv/core/types/draft";

// The recap is read as a draft ends, before anybody opens it. One that is still on its way when the room changes again
// must not be shown for the new one's.

const realFetch = globalThis.fetch;
let answers: ((message: string) => void)[] = [];
beforeEach(() => {
  answers = [];
  globalThis.fetch = (() =>
    new Promise<Response>((done) => answers.push((message) => done(Response.json({ status: "success", message, data: [], seats: [], standings: [], meta: null }))))) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const getToken = async () => "a token";
const room = (status: string) => ({ id: 7, status }) as DraftSession;
const settle = () => new Promise((done) => setTimeout(done, 5));
const shown = (queryClient: QueryClient) => queryClient.getQueryData<DraftRecapResult>(draftKeys.recap(7))?.message;

describe("the recap read as a draft ends", () => {
  test("is asked for by what was saved, and only once the draft is over", async () => {
    const queryClient = new QueryClient();
    renewRecap(queryClient, getToken, room("active"));
    await settle();
    expect(answers).toHaveLength(0);
    renewRecap(queryClient, getToken, room("completed"));
    await settle();
    expect(answers).toHaveLength(1);
  });

  test("is asked for again when your seat changes before it is there", async () => {
    const queryClient = new QueryClient();
    renewRecap(queryClient, getToken, room("completed"));
    await settle();
    renewRecap(queryClient, getToken, room("completed"));
    await settle();
    expect(answers).toHaveLength(2);
    answers[1]!("seat 2");
    answers[0]!("seat 1");
    await settle();
    expect(shown(queryClient)).toBe("seat 2");
  });

  test("is dropped when the last pick is undone", async () => {
    const queryClient = new QueryClient();
    renewRecap(queryClient, getToken, room("completed"));
    await settle();
    await readAfterUndo(queryClient, 7);
    answers[0]!("the undone pick");
    await settle();
    expect(shown(queryClient)).toBeUndefined();
  });
});
