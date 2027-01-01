import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { saveQueue, type Save } from "@cv/core/desks/account/saves";
import { useDemoAccount, useTable, type AccountSource, type AccountTable } from "@cv/core/desks/account/useTable";

/** What came of each save, in order: sent, refused and told, over. */
function phone(still: () => boolean = () => true) {
  const log: string[] = [];
  const add = saveQueue<Save & { name: string }>();
  const save = (name: string, teamId: number | null, go: () => void | Promise<void> = () => {}) => ({
    name,
    teamId,
    save: async () => {
      log.push(`sent ${name}`);
      await go();
    },
  });
  const all = (saves: ReturnType<typeof save>[]) =>
    new Promise<string[]>((done) => {
      let left = saves.length;
      add(saves, {
        still: async () => still(),
        refused: ({ name }) => log.push(`refused ${name}`),
        over: () => {
          if (--left === 0) done(log);
        },
      });
    });
  return { save, all, log };
}
const no = () => {
  throw new Error("no");
};

describe("saves, one after another", () => {
  test("each waits for the one before", async () => {
    const { save, all } = phone();
    const slow = () => new Promise<void>((done) => setTimeout(done, 5));
    const [log] = await Promise.all([all([save("a", 1, slow), save("b", 2)]), all([save("c", 1)])]);
    expect(log).toEqual(["sent a", "sent b", "sent c"]);
  });

  test("one that is refused takes along what built on it, and nothing else", async () => {
    const one = phone();
    expect(await one.all([one.save("a", 1, no), one.save("b", 1), one.save("c", 2)])).toEqual(["sent a", "refused a", "sent c"]);
    // What is asked afterwards builds on what is stored again
    expect(await one.all([one.save("d", 1)])).toEqual(["sent a", "refused a", "sent c", "sent d"]);
    const every = phone();
    expect(await every.all([every.save("all", null, no), every.save("b", 1), every.save("c", 2)])).toEqual(["sent all", "refused all"]);
  });

  test("nothing more is sent or said once whoever asked has signed out", async () => {
    let here = true;
    const { save, all } = phone(() => here);
    expect(await all([save("a", 1, () => void (here = false)), save("b", null), save("c", 2)])).toEqual(["sent a"]);
    here = true;
    const cut = phone(() => here);
    const gone = () => {
      here = false;
      no();
    };
    expect(await cut.all([cut.save("a", 1, gone), cut.save("b", 2)])).toEqual(["sent a"]);
  });
});

describe("Account and a page under it, open at once", () => {
  interface Shown extends Pick<AccountSource, "patchPrefs" | "who"> {
    take: (table: AccountTable) => void;
  }
  const Screen = ({ take, ...over }: Shown) => {
    take(useTable({ ...useDemoAccount(), ...over }));
    return null;
  };
  /** What a screen of the sample account may do, its saves of the account's settings being `patchPrefs`. */
  function screen(patchPrefs: AccountSource["patchPrefs"], who = "demo") {
    const shown: AccountTable[] = [];
    renderToString(createElement(Screen, { patchPrefs, who, take: (table) => shown.push(table) }));
    return shown[0];
  }

  test("save one after another, whichever of them asked", async () => {
    const log: string[] = [];
    const slow = (name: string) => async () => {
      log.push(`${name} sent`);
      await new Promise((done) => setTimeout(done, 5));
      log.push(`${name} over`);
    };
    const done = new Promise<void>((over) => {
      screen(slow("early")).setEarly(null, 30);
      screen(slow("alert")).setEarly(null, 60);
      screen(async () => over()).setEarly(null, 90);
    });
    // Somebody else's don't wait for them
    await new Promise<void>((over) => screen(async () => over(), "another").setEarly(null, 30));
    expect(log).not.toContain("alert sent");
    await done;
    expect(log).toEqual(["early sent", "early over", "alert sent", "alert over"]);
  });
});
