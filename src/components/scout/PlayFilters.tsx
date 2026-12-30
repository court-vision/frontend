"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { Headshot } from "@/components/desk/Headshot";
import { TeamLogo } from "@/components/desk/TeamLogo";
import { kindCounts, PLAY_KINDS, playersIn, type PlayKind, type PlaysFilter } from "@cv/core/lib/game-plays";
import type { GamePlay } from "@cv/core/types/games";
import s from "./scout.module.css";
import p from "./plays.module.css";

interface PlayFiltersProps {
  plays: readonly GamePlay[];
  /** Those of them the search finds: what the kinds count. */
  found: readonly GamePlay[];
  sides: readonly [away: string, home: string];
  filter: PlaysFilter;
  onChange: (patch: Partial<PlaysFilter>) => void;
  typed: string;
  onType: (typed: string) => void;
}

/**
 * Which of a game's plays to show: any of the kinds, the ones with the words
 * typed, and one side or some players. Each kind says how many there are of
 * whoever is picked, so with one player picked the kinds read as his line. The
 * players open in place under the row, both sides at once.
 */
export function PlayFilters({ plays, found, sides, filter, onChange, typed, onType }: PlayFiltersProps) {
  const [naming, setNaming] = useState(false);
  const { kinds, who } = filter;
  const counts = useMemo(() => kindCounts(found, who), [found, who]);
  const rosters = useMemo(() => playersIn(plays), [plays]);
  const side = who && "team" in who ? who.team : null;
  const picked = who && "players" in who ? who.players : [];

  const toggleKind = (kind: PlayKind) => onChange({ kinds: kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind] });
  const togglePlayer = (id: number) => {
    const next = picked.includes(id) ? picked.filter((q) => q !== id) : [...picked, id];
    onChange({ who: next.length > 0 ? { players: next } : null });
  };
  const named = picked.length === 1 ? [...rosters.values()].flat().find((q) => q.id === picked[0])?.name : undefined;

  return (
    <div className={p.filters} role="group" aria-label="Which plays">
      <div className={p.kinds}>
        {PLAY_KINDS.map(({ v, label, title }) => (
          <button key={v} type="button" className={p.pick} aria-pressed={kinds.includes(v)} data-none={counts[v] === 0 || undefined} title={title} onClick={() => toggleKind(v)}>
            {label}
            <span className={p.count}>{counts[v]}</span>
          </button>
        ))}
      </div>
      <div className={p.whose}>
        <label className={p.search}>
          <Search size={12} className={p.searchIcon} aria-hidden />
          <input
            value={typed}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              if (typed) onType("");
              else e.currentTarget.blur();
            }}
            placeholder="Search plays"
            aria-label="Search this game's plays"
            title="Every word has to be in the play: step-back three, flagg dunk, warriors q4"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
          />
        </label>
        {sides.map((team) => (
          <button key={team} type="button" className={`${p.pick} ${p.side}`} aria-pressed={side === team} title={`Only ${team}'s plays`} onClick={() => onChange({ who: side === team ? null : { team } })}>
            <TeamLogo abbrev={team} size={16} />
            <span className={s.srOnly}>{team}</span>
          </button>
        ))}
        <button type="button" className={p.pick} aria-expanded={naming} data-on={picked.length > 0 || undefined} title="Only some players' plays" onClick={() => setNaming(!naming)}>
          {picked.length === 0 ? "Players" : (named ?? `${picked.length} players`)}
          <ChevronDown size={12} className={p.chevron} aria-hidden />
        </button>
      </div>
      {naming ? (
        <div className={p.rosters}>
          {sides.map((team) => (
            <div key={team} className={p.roster} role="group" aria-label={`${team}'s players`}>
              <TeamLogo abbrev={team} size={16} className={p.rosterLogo} />
              {(rosters.get(team) ?? []).map((q) => (
                <button key={q.id} type="button" className={`${p.pick} ${p.person}`} aria-pressed={picked.includes(q.id)} onClick={() => togglePlayer(q.id)}>
                  <Headshot nbaId={q.id} name={q.name} size={18} />
                  {q.name}
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
