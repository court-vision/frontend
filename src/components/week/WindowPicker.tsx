"use client";

import { useEffect, useRef, useState } from "react";
import { typedWindow, windowGames, windowLabel } from "@/lib/statWindow";
import type { StatWindow } from "@/types/terminal";
import dk from "@/components/desk/desk.module.css";
import s from "./week.module.css";
import { useStatWindow } from "./useStatWindow";

const PRESETS: readonly StatWindow[] = ["season", "l5", "l10", "l15"];
/** A number still being typed waits this long, so "12" doesn't stop at 1 on its way. */
const TYPING_MS = 400;

/** The games the stats cover: the season, his last 5, 10 or 15, or any number typed. */
export function WindowPicker() {
  const window = useStatWindow((st) => st.window);
  const setWindow = useStatWindow((st) => st.setWindow);
  const own = PRESETS.includes(window) ? null : windowGames(window);
  // What is in the box while it is being typed in; null when it shows the window as it is.
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const pick = (text: string) => {
    stop();
    const next = typedWindow(text);
    if (next) setWindow(next);
  };
  const type = (text: string) => {
    stop();
    setDraft(text);
    timer.current = setTimeout(() => pick(text), TYPING_MS);
  };

  return (
    <div className={`${dk.rail} ${s.windowRail}`} role="group" aria-label="Games the stats cover">
      {PRESETS.map((w) => (
        <button
          key={w}
          type="button"
          aria-pressed={w === window}
          className={`${dk.seg} ${w === window ? dk.segOn : ""}`}
          title={w === "season" ? "This season's games" : `Each player's last ${windowGames(w)} games`}
          onClick={() => {
            stop();
            setDraft(null);
            setWindow(w);
          }}
        >
          {w === window ? <span className={dk.segPill} /> : null}
          <span className={dk.segLabel}>{w === "season" ? "SEASON" : windowLabel(w)}</span>
        </button>
      ))}
      <label className={`${dk.seg} ${s.windowOwn} ${own != null ? dk.segOn : ""}`} title="Each player's last N games: type any number">
        {own != null ? <span className={dk.segPill} /> : null}
        <span className={dk.segLabel}>
          L
          <input
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            placeholder="N"
            aria-label="Last N games"
            value={draft ?? own ?? ""}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => type(e.target.value.replace(/\D/g, ""))}
            onBlur={() => {
              if (draft != null) pick(draft);
              setDraft(null);
            }}
            onKeyDown={(e) => {
              // The keys that count here are the desk's elsewhere: up and down walk the market's list.
              if (e.key === "Enter") {
                e.stopPropagation();
                pick(e.currentTarget.value);
              } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                e.stopPropagation();
                const from = Number(draft ?? windowGames(window) ?? 0);
                type(String(Math.min(82, Math.max(1, from + (e.key === "ArrowUp" ? 1 : -1)))));
              }
            }}
          />
        </span>
      </label>
    </div>
  );
}
