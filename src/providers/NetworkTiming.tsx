"use client";

import { useEffect } from "react";
import { startNetworkTiming } from "@/lib/network-timing";

/** Sends the browser's timing of each api call back to the api (src/lib/network-timing.ts). */
export function NetworkTiming() {
  useEffect(() => startNetworkTiming(), []);
  return null;
}
