import { useCallback, useState } from "react";
import type { WeekTray } from "@cv/core/desks/week/useTray";
import { addOf, type Pick } from "@cv/core/lib/week-desk";
import type { WeekAct } from "@cv/core/types/week-desk";

/** It puts something in the tray, rather than taking it out. */
const stages = (act: WeekAct) => act.do === "move" || act.do === "drop" || (act.do === "add" && act.pick != null);

/**
 * The week's tray with what is on its way into it beside it (`coming`), the oldest first: on a phone the answer
 * is a good while away, and what was staged stands in the tray at once (`withComing`).
 */
export function useComing(tray: WeekTray): { tray: WeekTray; coming: readonly WeekAct[] } {
  const [coming, setComing] = useState<readonly WeekAct[]>([]);
  const { press: ask } = tray;
  const press = useCallback<WeekTray["press"]>(
    (act) => {
      if (!stages(act)) return ask(act);
      setComing((all) => [...all, act]);
      return ask(act).finally(() => setComing((all) => all.filter((a) => a !== act)));
    },
    [ask]
  );
  return { tray: { ...tray, press, pick: (next: Pick | null) => press({ do: "add", pick: next ? addOf(next) : null }) }, coming };
}
