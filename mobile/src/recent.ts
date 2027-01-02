import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Who was opened from the search: a player by our own id, or an NBA team by its letters. */
export type Opened = { kind: "player"; id: number; name: string } | { kind: "team"; team: string };
export const openedKey = (o: Opened) => (o.kind === "player" ? `p${o.id}` : o.team);

const MOST = 10;

/** The last ones, the newest first, kept on the phone until its person signs out. */
export const useRecent = create<{ of: Opened[] }>()(persist((): { of: Opened[] } => ({ of: [] }), { name: "cv.app.recent", storage: createJSONStorage(() => localStorage) }));

export const remember = (o: Opened) => useRecent.setState(({ of }) => ({ of: [o, ...of.filter((x) => openedKey(x) !== openedKey(o))].slice(0, MOST) }));
export const forgetRecent = () => useRecent.setState({ of: [] });
