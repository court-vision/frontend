import type { StateStorage } from "zustand/middleware";

/** Kept while this tab is open. A native app has its own file beside this one. */
export const tabStorage = (): StateStorage => sessionStorage;
