import { offerOf } from "@cv/core/desks/dime/offer";
import { trayStops, type TrayStop } from "@cv/core/desks/week/stops";
import { sendableDays, trayTitle, type TrayDay } from "@cv/core/desks/week/tray";
import { CHECKING, changeLabel, startOf, type StagedChip } from "@cv/core/lib/ai-proposals";
import { shortDay } from "@cv/core/lib/ai-timeline";

/** Dime's moves in the tray, as the slide that sends them passes them. */
export interface StagedOffers {
  stops: TrayStop[];
  /** "Add D. Daniels, drop J. Hart". */
  title: string;
  /** "+37.5 to your week"; null when nothing is known of it. */
  brings: string | null;
  /** The days that can go as they stand. */
  ready: number[];
  /** The server is still looking at one of them again. */
  checking: boolean;
}

/** `slotName`: the sport's name of a lineup spot. */
export function stagedOffers(staged: readonly StagedChip[], columns: readonly TrayDay[], today: string, slotName: (id: number) => string): StagedOffers {
  // Being looked at again is no fault of the move: the slide waits for it
  const days = columns.map((d) => ({ ...d, problems: d.problems.filter((p) => p !== CHECKING) }));
  const points = staged.every((x) => x.chip.scoring !== "categories");
  const players = new Map(staged.flatMap(({ chip }) => offerOf(chip).lines.map((l) => [`${chip.day}:${l.espnId}`, l] as const)));
  const dates = new Map(staged.map(({ chip }) => [chip.day, chip.date]));
  const stops = trayStops(
    // What a stop brings is printed in points
    points ? days : days.map((d) => ({ ...d, delta: null })),
    {
      slotName,
      when: (d) => (dates.get(d.day) === today ? "Today" : shortDay(dates.get(d.day)!)),
      about: (id, day) => {
        const p = players.get(`${day}:${id}`);
        return p ? { nbaId: p.nbaId, say: p.say, points: null } : null;
      },
    }
  );
  const known = staged.filter((x) => x.chip.change != null && !startOf(x)?.bench);
  const sum = known.length ? changeLabel({ change: known.reduce((n, x) => n + x.chip.change!, 0), scoring: points ? "points" : "categories" }) : null;
  return { stops, title: trayTitle(days), brings: sum && `${sum} to your week`, ready: sendableDays(days), checking: staged.some((x) => x.checking) };
}
