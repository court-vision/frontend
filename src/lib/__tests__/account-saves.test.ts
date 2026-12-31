import { describe, expect, test } from "bun:test";
import { saveQueue, type Save } from "@cv/core/desks/account/saves";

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
