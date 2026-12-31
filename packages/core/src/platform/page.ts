import { deskOf } from "@cv/core/desks/desk/routes";

/** The desk on screen: the API counts who uses each in a day. */
export const currentDesk = () => (typeof window === "undefined" ? undefined : deskOf(window.location.pathname));

/** Calls back each time the page is shown again after it was hidden. Returns how to stop. */
export function onPageBack(back: () => void): () => void {
  const changed = () => {
    if (document.visibilityState === "visible") back();
  };
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}
