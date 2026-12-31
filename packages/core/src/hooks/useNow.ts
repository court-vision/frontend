import { useEffect, useState } from "react";
import { onPageBack } from "@cv/core/platform/page";

/** The clock, ticking every few seconds, for "checked 3 min ago" lines, and at once when the tab comes back: a hidden one hardly ticks. */
export function useNow(intervalMs = 15000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t = setInterval(tick, intervalMs);
    const unwatch = onPageBack(tick);
    return () => {
      clearInterval(t);
      unwatch();
    };
  }, [intervalMs]);
  return now;
}
