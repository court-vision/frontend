import { create } from "zustand";

/** Looking around on sample teams, without an account. Not kept: the next start asks to sign in again. */
export const useDemo = create<{ on: boolean }>()(() => ({ on: false }));
export const setDemo = (on: boolean) => useDemo.setState({ on });
