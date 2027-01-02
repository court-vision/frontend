import { AppState } from "react-native";
import { deskOf } from "@cv/core/desks/desk/routes";

let path = "/";
/** The router says where it is each time it moves. */
export const setPath = (p: string) => void (path = p);
export const currentPath = () => path;
export const currentDesk = () => deskOf(path);

/** Calls back each time the app is in front again. Returns how to stop. */
export function onPageBack(back: () => void): () => void {
  const sub = AppState.addEventListener("change", (state) => state === "active" && back());
  return () => sub.remove();
}
