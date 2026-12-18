/**
 * The words on the Account desk's This device card (push alerts). Pure, so they test without a browser.
 */
import { localDate, viewerZone } from "./local-time";
import { formatRelativeTime } from "./relative-time";
import type { Delivery, PushDevice } from "@/types/notifications";

export const DELIVERY_CHOICES: ReadonlyArray<{ value: Delivery; label: string }> = [
  { value: "email", label: "Email" },
  { value: "push", label: "Push" },
  { value: "both", label: "Both" },
];

/** What the account's choice does, given how many devices have push on. */
export function deliveryHelp(delivery: Delivery, devices: number): string {
  if (delivery === "email") {
    return devices
      ? "Email only: devices with push on get nothing until you pick Push or Both."
      : "Email only. Turning push on in a device makes it Both, unless you tap Email here first.";
  }
  if (delivery === "push") {
    return devices
      ? "Push only, to every device with push on. With none left, alerts email again."
      : "Push only, but no device has push on, so alerts come by email.";
  }
  return devices ? "Email, and push to every device with push on." : "Email, and push once a device turns it on.";
}

/** The line after a pick: the choice saved, and what it means while no device has push on. */
export function deliveryToast(delivery: Delivery, devices: number): string {
  if (delivery === "email") return devices ? "Saved: alerts come by email only" : "Saved: email only, even once a device turns push on";
  if (delivery === "push") return devices ? "Saved: alerts come by push" : "Saved: Push. Alerts email until a device turns push on";
  return devices ? "Saved: alerts come by email and push" : "Saved: Both. Alerts email, and push once a device turns it on";
}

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
