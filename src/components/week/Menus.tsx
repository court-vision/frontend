"use client";

import { useEffect, useRef } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { BarChart3, ChevronLeft, PinOff, Radio, Repeat2, Shield, ShieldOff, Undo2, UserMinus, X } from "lucide-react";
import type { MarketRow, MoveTarget, SourcePlayer, WeekDay } from "@cv/core/types/week-desk";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import { Headshot } from "@/components/desk/Headshot";
import { useSport } from "@cv/core/desks/desk/useSport";
import { gainText, priceText } from "@cv/core/desks/week/categories";
import { monthDay, pts, shortName, signed } from "@cv/core/desks/week/format";
import { OPTION_SAY, type PlayerOptions } from "@cv/core/desks/week/options";
import dk from "@/components/desk/desk.module.css";
import { worthTitle } from "@cv/core/desks/week/market";
import { positionLabel } from "@cv/core/lib/market";
import { daySay, mayPlay, turnOf, turnsSay, unlikely } from "@cv/core/lib/turns";
import type { MarketFailed } from "@cv/core/desks/week/useWeekDesk";
import s from "./week.module.css";

interface Anchored {
  anchor: HTMLElement;
  container: HTMLElement | null;
  onClose: () => void;
  /**
   * Drawn in place, as a phone's drawer under the player's row, rather than
   * floated beside `anchor`: the grid around it places it and opens it.
   */
  inline?: boolean;
}

function Shell({ anchor, container, onClose, wide, inline, children }: Anchored & { wide?: boolean; children: React.ReactNode }) {
  if (inline) {
    return (
      <div
        className={s.drawerMenu}
        // A press keeps the focus where it is (the field aside): a browser that focuses the list it
        // lands in scrolls that list into view first, and the release then finds another item there.
        onMouseDown={(e) => {
          if (!(e.target as HTMLElement).closest("input")) e.preventDefault();
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }}
      >
        {children}
      </div>
    );
  }
  return (
    <Popover.Root open onOpenChange={(open) => !open && onClose()}>
      <Popover.Anchor virtualRef={{ current: anchor }} />
      <Popover.Portal container={container}>
        <Popover.Content
          className={`${dk.menu} ${wide ? dk.menuWide : ""}`}
          side="right"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The drawer's own way shut: a phone has no outside to tap. */
function DrawerClose({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className={`${dk.iconBtn} ${s.drawerClose}`} onClick={onClose} aria-label="Close">
      <X size={16} />
    </button>
  );
}

// ---------------------------------------------------------------------------
// Move
// ---------------------------------------------------------------------------

interface MoveMenuProps extends Anchored {
  /** A category league: his price is a value, not points. */
  byStats: boolean;
  player: SourcePlayer;
  currentSlot: string;
  /** What he can do that day. */
  options: PlayerOptions;
  days: readonly WeekDay[];
  /** Who swaps back, by name. */
  nameOf: (playerId: number) => string | null;
  /** Protecting or unprotecting him, or taking Dime's pin off: that request is out. */
  busy: { protect: boolean; pin: boolean };
  onPick: (target: MoveTarget) => void;
  onReplace: () => void;
  /** Stage the drop, or take it back. */
  onDrop: () => void;
  onStream: () => void;
  onProtect: () => void;
  onUnpin: () => void;
  /** Open his stats beside the grid. */
  onStats?: () => void;
}

export function MoveMenu({ byStats, player, currentSlot, options, days, nameOf, busy, onPick, onReplace, onDrop, onStream, onProtect, onUnpin, onStats, ...shell }: MoveMenuProps) {
  const { slotName, takesTurns } = useSport();
  const price = `${priceText(player.avg, byStats)}${takesTurns ? " a day" : ""}`;
  // Protected, he can't be replaced, dropped or streamed over: one line says so in place of the three.
  const { blocked, targets, shielded, replace, drop, stream, protect, pin } = options;
  const staged = !!drop?.staged;
  const short = shortName(player.name);
  const who = ({ with: other }: MoveTarget) => (other != null ? nameOf(other) : null);
  const ref = useRef<HTMLDivElement>(null);
  const { inline, onClose } = shell;
  // Typed letters reach the menu. Not a drawer's: a phone types nothing here, and cmdk, seeing its
  // own root focused, would move the focus to its list on each pick, scrolling the page under the finger.
  useEffect(() => {
    if (!inline) ref.current?.focus();
  }, [inline]);
  // The letters on the items work here too, as they do on the grid.
  const shortcuts: Record<string, (() => void) | undefined> = {
    r: replace && !shielded ? onReplace : undefined,
    x: drop && (staged || !drop.note) ? onDrop : undefined,
    s: stream && !stream.note && !shielded ? onStream : undefined,
    i: onStats,
    k: protect && !busy.protect ? onProtect : undefined,
  };
  return (
    <Shell {...shell}>
      <Command
        ref={ref}
        loop
        label={`Move ${player.name}`}
        // A finger has no hover to pick an item by: a drawer's item is picked by its tap alone.
        disablePointerSelection={inline}
        style={{ outline: "none" }}
        onKeyDown={(e) => {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          const run = shortcuts[e.key];
          if (!run) return;
          // Taken here, so the desk doesn't read the same key once the menu has closed.
          e.preventDefault();
          e.stopPropagation();
          run();
        }}
      >
        {inline ? (
          // His row is right above, face and name: the drawer says only where he sits.
          <div className={`${dk.menuHead} ${s.drawerHead}`}>
            <span className={dk.sub}>
              {currentSlot} · {player.team} · {price}
            </span>
            <DrawerClose onClose={onClose} />
          </div>
        ) : (
          <div className={dk.menuHead} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Headshot nbaId={player.nbaId} name={player.name} size={34} />
            <span className={s.who}>
              <span className={dk.menuTitle}>{player.name}</span>
              <span className={dk.sub}>
                {currentSlot} · {player.team} · {price}
              </span>
            </span>
          </div>
        )}
        <Command.List className={dk.menuList}>
          {staged ? (
            <Command.Group heading={<span className={`${dk.label} ${dk.menuGroupLabel}`}>{OPTION_SAY.staged}</span>}>
              <Command.Item value="undrop" className={dk.menuItem} onSelect={onDrop}>
                <Undo2 size={14} style={{ color: "var(--text-2)" }} />
                <span className={dk.grow}>Keep {short}</span>
                {inline ? null : <span className={dk.kbd}>X</span>}
              </Command.Item>
            </Command.Group>
          ) : null}
          {/* Staged to drop, he can still move on a day before he leaves (dropped after the first tip, today). */}
          {blocked || (staged && targets.length === 0) ? null : (
            <Command.Group heading={<span className={`${dk.label} ${dk.menuGroupLabel}`}>{OPTION_SAY.moveTo}</span>}>
              {targets.length === 0 ? <div className={dk.menuEmpty}>{OPTION_SAY.nowhere}</div> : null}
              {targets.map((t) => (
                <Command.Item
                  key={t.slot}
                  value={`slot-${t.slot}`}
                  className={dk.menuItem}
                  onSelect={() => onPick(t)}
                >
                  <span className={dk.mono} style={{ width: 30, color: "var(--text)" }}>
                    {slotName(t.slot)}
                  </span>
                  <span className={`${dk.grow} ${dk.sub}`}>{who(t) ? `swap with ${who(t)}` : "open"}</span>
                  <span className={`${dk.chip} ${t.gain > 0.05 ? dk.up : t.gain < -0.05 ? dk.down : dk.flat}`}>
                    {gainText(t.gain, byStats)}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          {shielded ? (
            <div className={dk.menuEmpty}>{OPTION_SAY.shielded}</div>
          ) : replace ? (
            <Command.Item value="replace" className={dk.menuItem} onSelect={onReplace}>
              <Repeat2 size={14} style={{ color: "var(--preview)" }} />
              <span className={dk.grow}>{OPTION_SAY.replace(replace, days)}…</span>
              {inline ? null : <span className={dk.kbd}>R</span>}
            </Command.Item>
          ) : null}
          {drop && !staged && !shielded ? (
            drop.note ? (
              <div className={dk.menuEmpty}>{drop.note}</div>
            ) : (
              <Command.Item value="drop" className={dk.menuItem} onSelect={onDrop}>
                <UserMinus size={14} style={{ color: "var(--down)" }} />
                <span className={dk.grow}>Drop {short}</span>
                <span className={`${dk.chip} ${drop.gain > 0.05 ? dk.up : drop.gain < -0.05 ? dk.down : dk.flat}`}>
                  {gainText(drop.gain, byStats)}
                </span>
                {inline ? null : <span className={dk.kbd}>X</span>}
              </Command.Item>
            )
          ) : null}
          {shielded || !stream ? null : !stream.note ? (
            <Command.Item value="stream" className={dk.menuItem} onSelect={onStream}>
              <Radio size={14} style={{ color: "var(--accent)" }} />
              <span className={dk.grow}>{OPTION_SAY.stream(days)}…</span>
              {inline ? null : <span className={dk.kbd}>S</span>}
            </Command.Item>
          ) : (
            <div className={dk.menuEmpty}>{stream.note}</div>
          )}
          {protect ? (
            <Command.Item value="protect" className={dk.menuItem} onSelect={onProtect} disabled={busy.protect}>
              {protect.on ? (
                <ShieldOff size={14} style={{ color: "var(--text-2)" }} />
              ) : (
                <Shield size={14} style={{ color: "var(--accent)" }} />
              )}
              <span className={dk.grow}>
                {OPTION_SAY.protect(protect)[0]}
                <span className={dk.sub}>{` · ${OPTION_SAY.protect(protect)[1]}`}</span>
              </span>
              {inline ? null : <span className={dk.kbd}>K</span>}
            </Command.Item>
          ) : null}
          {pin ? (
            <Command.Item value="unpin" className={dk.menuItem} onSelect={onUnpin} disabled={busy.pin}>
              <PinOff size={14} style={{ color: "var(--text-2)" }} />
              <span className={dk.grow}>
                {OPTION_SAY.unpin[0]}
                <span className={dk.sub}>{` · ${OPTION_SAY.unpin[1]}`}</span>
              </span>
            </Command.Item>
          ) : null}
          {onStats ? (
            <Command.Item value="stats" className={dk.menuItem} onSelect={onStats}>
              <BarChart3 size={14} style={{ color: "var(--text-2)" }} />
              <span className={dk.grow}>His stats</span>
              {inline ? null : <span className={dk.kbd}>I</span>}
            </Command.Item>
          ) : null}
        </Command.List>
        {blocked && !staged ? (
          <div className={dk.menuFoot}>{blocked}</div>
        ) : inline && !staged && targets.length > 0 ? (
          // A phone's drawer teaches the other way to move him.
          <div className={dk.menuFoot}>Or hold him for a moment and drag him to a spot.</div>
        ) : null}
      </Command>
    </Shell>
  );
}

// ---------------------------------------------------------------------------
// Replace
// ---------------------------------------------------------------------------

export interface ReplaceOption {
  fa: StreamerPlayer;
  /** Change to the projected week total if he replaced the player. */
  gain: number;
  /** Points a game over the games this pickup reaches: expected (`live`), or his recent average. */
  worth: MarketRow["worth"];
  /** How often he is expected to play on those days, where players take turns: `worth` is then one of his. */
  turns: MarketRow["turns"];
}

interface ReplaceMenuProps extends Anchored {
  /** A category league: prices and gains are value over its categories. */
  byStats: boolean;
  player: SourcePlayer;
  days: WeekDay[];
  options: ReplaceOption[];
  loading: boolean;
  failed: MarketFailed | null;
  highlighted: number | null;
  onHighlight: (id: number | null) => void;
  onPick: (fa: StreamerPlayer) => void;
  /** A pickup scheduled for this day (a day index) rather than made now. */
  from?: number | null;
  /** The first day an add made now counts (after today's first tip, tomorrow); null while today still counts. */
  addFrom?: number | null;
  /** In a drawer: back to the player's moves, which it was opened from. */
  onBack?: () => void;
}

export function ReplaceMenu({
  byStats,
  player,
  days,
  options,
  loading,
  failed,
  highlighted,
  onHighlight,
  onPick,
  from = null,
  addFrom = null,
  onBack,
  ...shell
}: ReplaceMenuProps) {
  const sport = useSport();
  const { inline, onClose } = shell;
  const upcoming = days.filter((d) => d.kind !== "past");
  const day = from != null ? days[from] : null;
  // The first day the pickup counts: his games before it are not his to play for you.
  const start = from ?? addFrom;
  const live = options.filter(({ worth }) => worth.live).length;
  const each = options.some(({ turns }) => turns) ? "a start or a game" : "a game";
  return (
    <Shell {...shell} wide>
      <Command
        loop
        label={`Replace ${player.name}`}
        disablePointerSelection={inline}
        value={highlighted != null ? `fa-${highlighted}` : ""}
        // A drawer previews nobody: with no hover, the first free agent would show in the grid as if
        // he were the pick. A tap stages the one tapped.
        onValueChange={(v) => !inline && onHighlight(v.startsWith("fa-") ? Number(v.slice(3)) : null)}
      >
        {inline ? (
          <div className={dk.menuHead} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {onBack ? (
              <button type="button" className={`${dk.iconBtn} ${s.drawerBack}`} onClick={onBack} aria-label={`Back to ${shortName(player.name)}'s moves`}>
                <ChevronLeft size={16} />
              </button>
            ) : null}
            <span className={s.who}>
              <span className={dk.menuTitle}>
                Replace {player.name}
                {day ? ` from ${day.dow} ${monthDay(day.date)}` : ""}
              </span>
              <span className={dk.sub}>
                {day
                  ? `A pickup made for you before ${day.dow}'s games: ${shortName(player.name)} plays until then`
                  : "Best for your week first · tap one to stage it in the tray"}
              </span>
            </span>
            <DrawerClose onClose={onClose} />
          </div>
        ) : (
          <div className={dk.menuHead}>
            <span className={dk.menuTitle}>
              Replace {player.name}
              {day ? ` from ${day.dow} ${monthDay(day.date)}` : ""}
            </span>
            <span className={dk.sub}>
              {day
                ? `A pickup made for you before ${day.dow}'s games: ${shortName(player.name)} plays until then · ⏎ to keep it`
                : "Highlight a free agent to preview his week in the grid · ⏎ to keep it"}
            </span>
          </div>
        )}
        {/* A phone's keyboard waits for a tap on the field: it would cover the list. */}
        <Command.Input autoFocus={!inline} className={dk.menuInput} placeholder="Search free agents" />
        <Command.List className={inline ? `${dk.menuList} ${s.drawerList}` : dk.menuList}>
          {loading ? <div className={dk.menuEmpty}>Loading free agents…</div> : null}
          {failed ? (
            <div className={dk.menuEmpty} role="alert">
              {failed.why}{" "}
              <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={failed.again} style={{ marginLeft: 6 }}>
                Try again
              </button>
            </div>
          ) : null}
          {loading || failed ? null : <Command.Empty className={dk.menuEmpty}>No free agent matches.</Command.Empty>}
          {options.map(({ fa, gain, worth, turns }) => {
            const playing = new Set(fa.game_days);
            const waivers = fa.acquisition_status === "waivers";
            return (
              <Command.Item
                key={fa.player_id}
                value={`fa-${fa.player_id}`}
                keywords={[fa.name, fa.team, ...fa.valid_positions]}
                className={dk.menuItem}
                onSelect={() => onPick(fa)}
              >
                <Headshot nbaId={fa.nba_player_id} name={fa.name} size={28} />
                <span className={s.who}>
                  <span className={s.name}>{fa.name}</span>
                  <span className={s.meta}>
                    {fa.team} · {positionLabel(fa, sport)}{turns ? ` · ${turnsSay(turns)}` : ""}
                    {waivers ? <span className={`${s.inj} ${s.injSoft}`}>WAIVERS</span> : null}
                    {fa.injury_status ? <span className={s.inj}>{fa.injury_status}</span> : null}
                  </span>
                </span>
                <span className={s.games} title={turns ? `${turnsSay(turns)} expected` : `${fa.games_remaining} games left`}>
                  {upcoming.map((d) => (
                    <span
                      key={d.index}
                      className={`${s.gameTick} ${playing.has(d.index) && mayPlay(turns, d.index) && (start == null || d.index >= start) ? s.gameTickOn : ""}`}
                      data-unlikely={unlikely(turns, d.index) || undefined}
                      title={daySay(turns, d.index, d.dow)}
                    />
                  ))}
                </span>
                <span
                  className={dk.mono}
                  style={{ width: 40, textAlign: "right", color: "var(--text-2)" }}
                  title={worthTitle(worth, `a ${turns ? turnOf(turns) : "game"} over the games this pickup reaches`, byStats)}
                >
                  {pts(worth.value)}
                </span>
                <span
                  className={`${dk.chip} ${gain > 0.05 ? dk.up : gain < -0.05 ? dk.down : dk.flat}`}
                  style={{ minWidth: 54, justifyContent: "flex-end" }}
                >
                  {signed(gain)}
                </span>
              </Command.Item>
            );
          })}
        </Command.List>
        <div className={dk.menuFoot}>
          Sorted by {byStats ? "the value each adds" : "projected change"} to your week · bars are his games left · column is{" "}
          {live === 0
            ? `his recent average${byStats ? " value" : ""}`
            : `his expected ${byStats ? "value" : "points"} ${each}${live === options.length ? "" : ", or his recent average where he has no price"}`}
        </div>
      </Command>
    </Shell>
  );
}
