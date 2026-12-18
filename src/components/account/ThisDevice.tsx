"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { userMessage } from "@/lib/api-error";
import { deliveryHelp, deliveryToast, DELIVERY_CHOICES, deviceSub } from "@/lib/push-copy";
import type { Delivery, PushDevice } from "@/types/notifications";
import type { AccountModel } from "./model";
import { Block, Skeleton, Toggle, useNow } from "./blocks";
import dk from "@/components/desk/desk.module.css";
import s from "./account.module.css";

/**
 * Push alerts on the Notifications sheet: turn them on in this browser (or the app on a Home Screen),
 * send a test, pick how alerts reach the account (Email, Push or Both), and turn other devices off. On
 * an iPhone or iPad in Safari it says how to add the app to the Home Screen, where push works.
 */
export function ThisDevice({ model }: { model: AccountModel }) {
  const push = model.usePush();
  const browser = model.useThisBrowser();
  const now = useNow(30_000);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const state = push.data;
  const here = browser.data;
  const mine = state && here?.endpoint ? (state.devices.find((d) => d.endpoint === here.endpoint) ?? null) : null;
  const others = state ? state.devices.filter((d) => d !== mine) : [];

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(userMessage(e, "That didn't go through"));
    } finally {
      setBusy(null);
    }
  };

  const turnOn = () =>
    run("here", async () => {
      if (!state?.public_key || !here) return;
      const after = await model.turnOnPush(state.public_key, here.label);
      if (after.delivery === "email") toast.info("Push is on here, but alerts still go by email: pick Push or Both below");
      else toast.success("Push alerts are on for this device");
    });

  const turnOff = (device: PushDevice, isHere: boolean) =>
    run(isHere ? "here" : `off-${device.id}`, async () => {
      await model.turnOffPush(device.endpoint, isHere);
      toast.success(isHere ? "Push alerts are off for this device" : `Push alerts are off for ${device.label ?? "that device"}`);
    });

  const test = (device: PushDevice) =>
    run("test", async () => {
      const { result, message } = await model.testPush(device.endpoint);
      if (result.sent) toast.success(model.demo ? message : "Test sent: it should show here in a few seconds");
      else toast.error(message);
    });

  const pick = (delivery: Delivery) =>
    run("delivery", async () => {
      await model.setDelivery(delivery);
      toast.success(deliveryToast(delivery, state?.devices.length ?? 0));
    });

  return (
    <Block title="This device" note={here && here.support !== "unsupported" ? here.label : undefined}>
      {push.loading || browser.loading ? (
        <Skeleton rows={2} />
      ) : push.error || !state ? (
        <div className={s.formError}>{push.error ?? "Push alerts could not be read"}</div>
      ) : !state.enabled ? (
        <div className={s.blockEmpty}>Push alerts aren&apos;t switched on for Court Vision yet, so every alert comes by email.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {error ? <div className={s.formError} style={{ marginBottom: 6 }}>{error}</div> : null}

          {!here || here.support === "unsupported" ? (
            <div className={s.toggleRow}>
              <div className={s.toggleBody}>
                <span className={s.toggleLabel}>Push alerts on this device</span>
                <span className={s.toggleHelp}>
                  This browser can&apos;t get push alerts. Turn them on in Chrome, Edge, Firefox or Safari, or in the app on your phone&apos;s Home Screen.
                </span>
              </div>
            </div>
          ) : here.support === "add-to-home-screen" ? (
            <HomeScreenHint device={here.label.split(" · ")[0]} />
          ) : (
            <>
              <Toggle
                label="Push alerts on this device"
                help={
                  mine
                    ? deviceSub(mine, now)
                    : here.permission === "denied"
                      ? "Notifications are blocked for Court Vision in this browser. Allow them in its site settings (on an iPhone: Settings, then Notifications, then Court Vision), then turn alerts on here."
                      : "Alerts that email you can also arrive here as notifications. Tapping one opens the desk it is about."
                }
                checked={mine != null}
                disabled={busy != null || (mine == null && here.permission === "denied")}
                onChange={(on) => void (on ? turnOn() : mine ? turnOff(mine, true) : undefined)}
              />
              {mine ? (
                <div className={s.toggleRow}>
                  <div className={s.toggleBody}>
                    <span className={s.toggleLabel}>Test</span>
                    <span className={s.toggleHelp}>A notification to this device now, to see that alerts get through.</span>
                  </div>
                  <button type="button" className={`${dk.btn} ${dk.btnSmall}`} disabled={busy != null} onClick={() => void test(mine)}>
                    {busy === "test" ? <Loader2 size={12} className={dk.spin} /> : null} Send a test
                  </button>
                </div>
              ) : null}
            </>
          )}

          <div className={s.toggleRow}>
            <div className={s.toggleBody}>
              <span className={s.toggleLabel}>How alerts reach you</span>
              <span className={s.toggleHelp}>{deliveryHelp(state.delivery, state.devices.length)}</span>
            </div>
            <div className={dk.rail} role="radiogroup" aria-label="How alerts reach you">
              {DELIVERY_CHOICES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={state.delivery === c.value}
                  className={`${dk.seg} ${state.delivery === c.value ? dk.segOn : ""}`}
                  disabled={busy != null}
                  // Email stays clickable while it shows: an account that never picked reads as Email,
                  // and tapping it records the pick, so a first device turning push on keeps it.
                  onClick={() => (state.delivery !== c.value || c.value === "email") && void pick(c.value)}
                >
                  {state.delivery === c.value ? <span className={dk.segPill} /> : null}
                  <span className={dk.segLabel}>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          {others.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 8 }}>
              <span className={s.toggleLabel}>{mine || here?.support === "ok" ? "Other devices" : "Devices with push on"}</span>
              <div className={s.list}>
                {others.map((d) => (
                  <div key={d.id} className={s.item}>
                    <span className={s.itemBody}>
                      <span className={s.itemName}>{d.label ?? "A device"}</span>
                      <span className={s.itemSub}>{deviceSub(d, now)}</span>
                    </span>
                    <span className={s.itemRight}>
                      <button type="button" className={`${dk.btn} ${dk.btnSmall}`} disabled={busy != null} onClick={() => void turnOff(d, false)}>
                        {busy === `off-${d.id}` ? <Loader2 size={12} className={dk.spin} /> : null} Turn off
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </Block>
  );
}

/** An iPhone or iPad in Safari: push comes only to the app on the Home Screen, so say how to add it. */
function HomeScreenHint({ device }: { device: string }) {
  return (
    <div className={s.toggleRow} style={{ alignItems: "flex-start" }}>
      <div className={s.toggleBody} style={{ gap: 8 }}>
        <span className={s.toggleLabel}>Push alerts on this {device === "iPad" ? "iPad" : "iPhone"}</span>
        <span className={s.toggleHelp}>They come to the Court Vision app on your Home Screen (iOS 16.4 or later), not to Safari:</span>
        <ol className={s.steps}>
          <li>
            <span>In Safari, tap Share.</span>
          </li>
          <li>
            <span>Tap Add to Home Screen, then Add.</span>
          </li>
          <li>
            <span>Open Court Vision from the new icon, come back here and turn alerts on.</span>
          </li>
        </ol>
      </div>
    </div>
  );
}
