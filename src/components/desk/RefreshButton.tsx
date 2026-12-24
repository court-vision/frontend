"use client";

import { useState } from "react";
import { RotateCw } from "lucide-react";
import { toast } from "sonner";
import { isEmptyResult, toApiError, userMessage } from "@/lib/api-error";
import dk from "./desk.module.css";

/** Reads what a desk shows again. Resolves once the answer is in, or with why there is none. */
export type Reread = () => Promise<{ error: unknown }>;

/**
 * The top bar's refresh, for the desks where a press reads the provider again. The arrow turns
 * until the new answer is in and stops at the end of a turn, so even a quick read is seen. A read
 * that fails says so: the desk behind it still shows the answer before.
 */
export function RefreshButton({ onRefresh }: { onRefresh: Reread }) {
  const [state, setState] = useState<"idle" | "reading" | "read">("idle");

  const press = async () => {
    if (state !== "idle") return;
    setState("reading");
    const { error } = await onRefresh();
    if (error && !isEmptyResult(toApiError(error))) toast.error(userMessage(error, "Couldn't read this again"), { id: "refresh" });
    setState("read");
  };

  return (
    <button type="button" className={dk.iconBtn} onClick={() => void press()} aria-busy={state === "reading"} aria-label="Refresh" title="Refresh">
      <RotateCw
        size={14}
        className={state === "idle" ? undefined : dk.spin}
        onAnimationIteration={() => {
          if (state === "read") setState("idle");
        }}
      />
    </button>
  );
}
