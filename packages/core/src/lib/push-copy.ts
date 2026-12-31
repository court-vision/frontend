/**
 * The words on the Account desk's This device card (push alerts). Pure, so they test without a browser.
 */
import { localDate, viewerZone } from "@cv/core/lib/local-time";
import { formatRelativeTime } from "@cv/core/lib/relative-time";
import type { PushDevice } from "@cv/core/types/notifications";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 18": the day an instant falls on in the viewer's zone. */
export function shortDay(iso: string, tz: string = viewerZone()): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const [, month, day] = localDate(ms, tz).split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}

/** A device's line: since when push is on, its last alert, and failures in a row when there are any. */
export function deviceSub(device: PushDevice, now: number, tz: string = viewerZone()): string {
  const since = shortDay(device.created_at, tz);
  const last = device.last_sent_at ? `last alert ${formatRelativeTime(Date.parse(device.last_sent_at), now)}` : "no alert yet";
  const failed = device.failures ? ` · the last ${device.failures === 1 ? "one" : device.failures} didn't get through` : "";
  return `${since ? `On since ${since} · ` : ""}${last}${failed}`;
}
