"use client";

/**
 * The Week desk's staging: what is in the tray, each thing in it with its way back, and sending it. The website's
 * terminal and the app's bar both stage and send through this, so a send that fails halfway leaves the same tray.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { userMessage } from "@cv/core/lib/api-error";
import { addOf, type Pick as AddPick } from "@cv/core/lib/week-desk";
import { nothingStaged, type WeekDeskLink } from "@cv/core/lib/week-desk-link";
import { toast } from "@cv/core/platform/toast";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import type { WeekDeals } from "@cv/core/desks/week/deals";
import { NOW_DAY, madeKey, pickupClaim, trayColumns, type TrayDay, type TrayLeft } from "@cv/core/desks/week/tray";
import { sendTray } from "@cv/core/desks/week/tray-send";
import type { LineupWrites, RosterWrites } from "@cv/core/desks/week/useTeamWrites";
import type { WeekDesk } from "@cv/core/desks/week/useWeekDesk";
import type { WeekAct, WeekDeskData } from "@cv/core/types/week-desk";

const NOTHING_MADE: ReadonlySet<string> = new Set();
const NONE_GOING: readonly number[] = [];

/** How the last send ended: whether it made every write it set out to, and left the tray empty. `n` counts them. */
export interface SentTray {
  n: number;
  clean: boolean;
  empty: boolean;
}

interface Kept extends Omit<TrayLeft, "scheduleError"> {
  link: WeekDeskLink;
  sendingDays: readonly number[];
  sent: SentTray;
  /** The player whose box to claim him is ticked. */
  claiming: number | null;
}
const fresh = (link: WeekDeskLink): Kept => ({ link, sendingDays: NONE_GOING, made: NOTHING_MADE, dayErrors: {}, dropErrors: {}, addError: null, sent: { n: 0, clean: false, empty: false }, claiming: null });

const without = <V>(of: Readonly<Record<number, V>>, ids: readonly number[]) => Object.fromEntries(Object.entries(of).filter(([id]) => !ids.includes(Number(id)))) as Record<number, V>;

export interface WeekTray {
  /** The server stages it and answers with the week after it. One it couldn't make says so, and is null. */
  press: (act: WeekAct) => Promise<WeekDeskData | null>;
  /** What is staged, a column a day. */
  days: TrayDay[];
  /** The columns going out now: one for a drop or an add, all of the lineups' together. */
  sendingDays: readonly number[];
  sent: SentTray;
  /** Sends these columns, in day order. It resolves when they are done, or stopped at a refusal. */
  send: (days: number[]) => Promise<void>;
  /** Stages the best lineup of each of these days. `all`: what is so when there is nothing to change. */
  autoslot: (days: number[], all: string) => Promise<void>;
  /** An add, with the drop it is for; null lets go of the one staged. */
  pick: (add: AddPick | null) => Promise<WeekDeskData | null>;
  /** The staged add is made on this day instead (null: now). */
  retime: (day: number | null) => void;
  /** The box of a scheduled add: on a full lineup he starts over a starter with no game, or joins the bench. */
  startScheduled: (start: boolean) => void;
  /** The box of an add on waivers: a claim is put in for him, so the add moves to the day his waivers end. */
  claimScheduled: (on: boolean) => void;
  /** Stages his drop, or takes it back. One that can't be made says why. */
  toggleDrop: (player: number) => void;
  undrop: (player: number) => Promise<WeekDeskData | null>;
  /** Protects him, or no longer. Once he is, a drop staged for him is taken back. */
  protect: (player: number, on: boolean) => Promise<void>;
  /** The last press taken back. */
  back: () => Promise<WeekDeskData | null>;
  clearDay: (day: number) => void;
  clearAll: () => void;
  /** He was dropped from somewhere else: what was staged on him goes. */
  gone: (player: number) => void;
}

export function useTray({ desk, lineup, roster, demo }: { desk: WeekDesk; lineup: LineupWrites; roster: RosterWrites & Pick<WeekDeals, "setProtected">; demo: boolean }): WeekTray {
  const { link, choices, agents, data, refetch } = desk;
  const { drops, add } = choices;
  const { scheduleError, clearScheduleError } = roster;

  // Another week's link has a tray of its own: how the last one's send went isn't about it
  const [kept, setKept] = useState(() => fresh(link));
  if (kept.link !== link) setKept(fresh(link));
  const { sendingDays, made, dayErrors, dropErrors, addError, sent, claiming } = kept;
  const keep = useCallback((next: (was: Kept) => Partial<Kept>) => setKept((was) => (was.link === link ? { ...was, ...next(was) } : was)), [link]);

  const tell = useCallback(async (asked: Promise<WeekDeskData | null>) => {
    try {
      return await asked;
    } catch (err) {
      toast.error(userMessage(err, "Couldn't reach the server"));
      return null;
    }
  }, []);
  const press = useCallback((act: WeekAct) => tell(link.press(act)), [tell, link]);
  const back = useCallback(() => tell(link.back()), [tell, link]);
  const pick = useCallback((next: AddPick | null) => press({ do: "add", pick: next ? addOf(next) : null }), [press]);

  const autoslot = useCallback(
    async (days: number[], all: string) => {
      const after = await press({ do: "autoslot", days });
      if (after?.plan_error) toast.error(after.plan_error);
      else if (after && after.desk.changed.length === 0) toast("Nothing to change", { description: all });
    },
    [press]
  );

  const undrop = useCallback(
    (player: number) => {
      keep((was) => ({ dropErrors: without(was.dropErrors, [player]) }));
      return press({ do: "undrop", player });
    },
    [keep, press]
  );
  const facts = data?.desk.roster;
  const toggleDrop = useCallback(
    (player: number) => {
      if (drops.includes(player)) return void undrop(player);
      const why = facts?.find((m) => m.id === player)?.dropRefusal;
      if (why) toast(why);
      else void press({ do: "drop", player });
    },
    [drops, undrop, facts, press]
  );
  const { setProtected } = roster;
  const protect = useCallback(
    async (player: number, on: boolean) => {
      if ((await setProtected(player, on)) === "ok" && on && drops.includes(player)) void undrop(player);
    },
    [setProtected, drops, undrop]
  );

  // A different add starts without the last one's error.
  const addKey = add ? `${add.player}:${add.drop}:${add.from}` : null;
  useEffect(() => {
    clearScheduleError();
    keep(() => ({ addError: null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addKey]);

  const claim = useMemo(() => (data && add ? pickupClaim(data, agents.get(add.player), add.from, claiming) : null), [data, add, agents, claiming]);

  // The tick is for the add it was made on, and for the day the claim brings him. One let go of, put back or moved to another
  // day takes it along: the next add, his too, asks again.
  useEffect(() => {
    if (!claim?.on) keep(() => ({ claiming: null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [add?.player, add?.from]);

  // The column drops made now sit in: today's, or one of their own when today isn't on the week.
  const nowColumn = data?.today_day ?? NOW_DAY;
  const send = useCallback(
    async (chosen: number[]) => {
      // What the send before made stays out of the tray until the week has let go of it
      keep((was) => ({ sendingDays: chosen.length > 0 ? chosen : [nowColumn], dayErrors: without(was.dayErrors, chosen), made: link.owes ? was.made : NOTHING_MADE }));
      let clean = false;
      let empty = false;
      try {
        const week = await link.ready();
        if (!week) return;
        keep(() => ({ made: NOTHING_MADE }));
        link.hold();
        const out = await sendTray(week, chosen, {
          lineup,
          roster,
          freeAgent: (id) => agents.get(id),
          claiming: claim?.on ?? false,
          onSending: (days) => keep(() => ({ sendingDays: days })),
          onMade: (part) => keep((was) => ({ made: new Set([...was.made, madeKey(part)]) })),
        });
        ({ clean } = out);
        keep((was) => ({ dayErrors: { ...was.dayErrors, ...out.dayErrors }, dropErrors: out.dropErrors, addError: out.addError }));
        const days = out.lineups.join(", ");
        if (days) {
          if (out.refused) toast.success(`Lineup updated for ${days}; ${out.refused} was refused`);
          else toast.success(demo ? `Lineup updated (demo): ${days}` : `Lineup updated on ESPN for ${days}`);
        }
        let after = await link.sent(out, week.desk.choices);
        if (out.staleAdd) after = await link.press({ do: "add", pick: null });
        empty = !after || nothingStaged(after.desk.choices);
      } catch (err) {
        // Only the week couldn't be read: what was sent, now or the time before, is on ESPN. It is read
        // again, and lets go of that.
        toast.error(userMessage(err, "Couldn't read the week again"));
        link.release();
        void refetch();
      } finally {
        link.release();
        keep((was) => ({ sendingDays: NONE_GOING, sent: { n: was.sent.n + 1, clean, empty } }));
      }
    },
    [link, keep, nowColumn, lineup, roster, agents, claim, demo, refetch]
  );

  const days = useMemo(() => {
    if (!data) return [];
    // They stay out of the tray after the send too, until the week on screen has let go of them
    const out = sendingDays.length > 0 || link.owes ? made : NOTHING_MADE;
    return trayColumns(data.desk, agents, { made: out, dayErrors, dropErrors, addError, scheduleError }, claim);
  }, [data, agents, link, sendingDays, made, dayErrors, dropErrors, addError, scheduleError, claim]);

  return {
    press,
    days,
    sendingDays,
    sent,
    send,
    autoslot,
    pick,
    retime: (day) => add && void pick({ ...add, drop: add.drop ?? add.took, from: day }),
    startScheduled: (start) => add && void pick({ ...add, drop: add.drop ?? add.took, bench: !start }),
    claimScheduled: (on) => {
      if (!add || !claim) return;
      keep(() => ({ claiming: on ? add.player : null }));
      if (!on || add.from === claim.day) return;
      void pick({ ...add, drop: add.drop ?? add.took, from: claim.day }).then((week) => week ?? keep(() => ({ claiming: null })));
    },
    toggleDrop,
    undrop,
    protect,
    back,
    clearDay: (day) => {
      const adding = add != null && (add.from ?? nowColumn) === day;
      if (day === nowColumn) {
        // Today's column holds the drops: they go with it, and so does an add made now.
        keep(() => ({ dropErrors: {} }));
        void press({ do: "sent", days: day === NOW_DAY ? [] : [day], drops, add: adding });
        return;
      }
      if (adding) void pick(null);
      void press({ do: "clear", day });
    },
    clearAll: () => {
      keep(() => ({ dropErrors: {} }));
      void press({ do: "reset" });
    },
    gone: useLatestCallback((player: number) => {
      keep((was) => ({ dropErrors: without(was.dropErrors, [player]) }));
      if (add?.drop === player) void press({ do: "add", pick: null });
      if (add?.took === player || drops.includes(player)) void press({ do: "sent", days: [], drops: [player], add: false });
    }),
  };
}
