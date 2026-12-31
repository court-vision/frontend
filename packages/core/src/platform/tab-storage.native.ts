import type { StateStorage } from "zustand/middleware";

const kept = new Map<string, string>();

/** Kept while the app runs. */
export const tabStorage = (): StateStorage => ({
  getItem: (name) => kept.get(name) ?? null,
  setItem: (name, value) => void kept.set(name, value),
  removeItem: (name) => void kept.delete(name),
});
