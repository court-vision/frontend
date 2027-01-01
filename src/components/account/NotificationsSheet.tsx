"use client";

import type { AccountModel } from "@cv/core/desks/account/model";
import { AccountAlerts, TeamAlerts } from "./AlertTable";
import { ThisDevice } from "./ThisDevice";
import s from "./account.module.css";

/**
 * Notifications: push alerts on this device, then the table of every alert Court Vision
 * sends, each Off, Email, Push or Both, set once for the account; any team can take its own.
 */
export function NotificationsSheet({ model }: { model: AccountModel }) {
  return (
    <div className={s.sheetInner}>
      <header className={s.head}>
        <div className={s.headBody}>
          <span className={s.headTitle}>Notifications</span>
          <span className={s.headSub}>
            Every alert Court Vision sends, and how each one reaches you: by email, as a push notification on the devices where you turn push on, both, or not at all. Off only stops the message; what runs by itself still runs. Set it once for the account; any team can have its own. Which automations run is in AI and automation.
          </span>
        </div>
      </header>

      <ThisDevice model={model} />
      <AccountAlerts model={model} />
      <TeamAlerts model={model} />
    </div>
  );
}
