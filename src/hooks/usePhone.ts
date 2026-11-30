import { useSyncExternalStore } from "react";

/** The desks' phone width: the frame's own phone rules (desk.module.css) switch at the same point. */
export const PHONE_QUERY = "(max-width: 767.98px)";

function subscribe(changed: () => void): () => void {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", changed);
  return () => mq.removeEventListener("change", changed);
}

/** Whether the window is phone width. The server, and the first render after it, say no. */
export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false
  );
}
