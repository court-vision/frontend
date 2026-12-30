import { useEffect, useState } from "react";

/** The clock, ticking every few seconds, for "checked 3 min ago" lines, and at once when the tab comes back: a hidden one hardly ticks. */
export function useNow(intervalMs = 15000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const onBack = () => {
      if (document.visibilityState === "visible") tick();
    };
    const t = setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", onBack);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onBack);
    };
  }, [intervalMs]);
  return now;
}
