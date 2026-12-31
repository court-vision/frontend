"use client";

import { sportOf } from "@cv/core/lib/sports";
import dk from "./desk.module.css";
import { useSport } from "@cv/core/desks/desk/useSport";

/**
 * Whose data a sport's numbers are, where its licence asks for it: in the status line, and on a phone,
 * which has none, `under` what is on screen. `sports`: those of the teams shown, where there are several.
 */
export function Credit({ sports, under = false }: { sports?: Iterable<string | null | undefined>; under?: boolean }) {
  const here = useSport();
  const owed = new Set((sports ? [...sports].map(sportOf) : [here]).filter((s) => s.credit));
  return [...owed].map(({ key, league, credit }) => (
    <span key={key} className={under ? dk.creditUnder : dk.credit}>
      {league} stats:{" "}
      <a href={credit!.href} target="_blank" rel="noreferrer">
        {credit!.name}
      </a>
      ,{" "}
      <a href={credit!.licenceHref} target="_blank" rel="noreferrer">
        {credit!.licence}
      </a>
    </span>
  ));
}
