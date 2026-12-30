import { useEffect } from "react";
import { wantLiveWire } from "@cv/core/lib/live-wire";

/**
 * Holds the tab's live wire open while `on` (a screen showing live stats while
 * the pipeline is writing them: `pipelineWriting`). One stream serves every
 * screen; it closes when none wants it. See packages/core/src/lib/live-wire.ts.
 */
export function useLiveWire(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    wantLiveWire(true);
    return () => wantLiveWire(false);
  }, [on]);
}
