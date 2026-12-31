"use client";

import { useEffect, useRef } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { BarChart3, ChevronLeft, PinOff, Radio, Repeat2, Shield, ShieldOff, Undo2, UserMinus, X } from "lucide-react";
import type { MarketRow, SourcePlayer, WeekDay } from "@cv/core/types/week-desk";
import type { StreamerPlayer } from "@cv/core/types/streamer";
import { Headshot } from "@/components/desk/Headshot";
import { useSport } from "@cv/core/desks/desk/useSport";
import { priceText } from "@cv/core/desks/week/categories";
import { monthDay, pts, shortName, signed } from "@cv/core/desks/week/format";
import dk from "@/components/desk/desk.module.css";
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

export interface MoveTarget {
  slotId: number;
  /** Who swaps back, when the slot is full. */
  partner: string | null;
  /** Change to today's projected total. */
  delta: number;
}

interface MoveMenuProps extends Anchored {
  /** A category league: his price is a value, not points. */
  byStats: boolean;
  player: SourcePlayer;
  currentSlot: string;
  targets: MoveTarget[];
  /** Why the lineup can't be edited from here, if it can't. */
  blocked: string | null;
  onPick: (slotId: number) => void;
  /** Replace him with a free agent; omitted where the market isn't (a later week). */
  onReplace?: () => void;
  /** A later day's spot: replacing him schedules a pickup for that day (its name, "Thu"). */
  scheduleFor?: string | null;
  /** Stream his spot for the rest of the matchup (a stream lane); omitted when it can't be offered. */
  onStream?: () => void;
  /** The matchup's last day ("Sun"), for the item's label. */
  streamThrough?: string | null;
  /** Why the spot can't be streamed (another lane is open, ...); shown in place of the item. */
  streamNote?: string | null;
  /** Dropping him now: the item, or why it can't be offered; omitted where drops aren't. */
  drop?: MoveMenuDrop | null;
  /** Open his stats beside the grid. */
  onStats?: () => void;
  /** Protecting him (the roster lock); omitted where it can't be set (no ESPN team). */
  protect?: MoveMenuProtect | null;
  /** Dime's pin on him that day, to take off; omitted when he has none. */
  pin?: MoveMenuPin | null;
}

/** The move menu's unpin item: Dime pinned him that day, so auto-lineup leaves him in his slot. */
export interface MoveMenuPin {
  /** That request is out. */
  busy: boolean;
  onClear: () => void;
}

/** The move menu's protect item: a protected player is never dropped, or suggested as a drop. */
export interface MoveMenuProtect {
  /** He is protected now. */
  on: boolean;
  /** That request is out. */
  busy: boolean;
  onToggle: () => void;
}

/** The move menu's drop: made now, staged in the tray's today column. */
export interface MoveMenuDrop {
  /** "K. Murray" */
  name: string;
  /** Change to your week. */
  delta: number;
  /** Why he can't be dropped; shown in place of the item. */
  note: string | null;
  /** Already staged to drop: the menu offers to take it back instead of his moves. */
  staged: boolean;
  /** Stage the drop, or take it back. */
  onToggle: () => void;
}

export function MoveMenu({
  byStats,
  player,
  currentSlot,
  targets,
  blocked,
  onPick,
  onReplace,
  scheduleFor = null,
  onStream,
  streamThrough = null,
  streamNote = null,
  drop = null,
  onStats,
  protect = null,
  pin = null,
  ...shell
}: MoveMenuProps) {
  const { slotName } = useSport();
  const staged = !!drop?.staged;
  // Protected, he can't be replaced, dropped or streamed over: one line says so in place of the three.
  const shielded = !!protect?.on && !staged;
  const ref = useRef<HTMLDivElement>(null);
  const { inline, onClose } = shell;
  // Typed letters reach the menu. Not a drawer's: a phone types nothing here, and cmdk, seeing its
  // own root focused, would move the focus to its list on each pick, scrolling the page under the finger.
  useEffect(() => {
    if (!inline) ref.current?.focus();
  }, [inline]);
  // The letters on the items work here too, as they do on the grid.
  const shortcuts: Record<string, (() => void) | undefined> = {
    r: shielded ? undefined : onReplace,
    x: drop && (staged || !drop.note) ? drop.onToggle : undefined,
    s: shielded ? undefined : onStream,
    i: onStats,
    k: protect && !protect.busy ? protect.onToggle : undefined,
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
              {currentSlot} · {player.team} · {priceText(player.avg, byStats)}
            </span>
            <DrawerClose onClose={onClose} />
          </div>
        ) : (
          <div className={dk.menuHead} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Headshot nbaId={player.nbaId} name={player.name} size={34} />
            <span className={s.who}>
              <span className={dk.menuTitle}>{player.name}</span>
              <span className={dk.sub}>
                {currentSlot} · {player.team} · {priceText(player.avg, byStats)}
              </span>
            </span>
          </div>
        )}
        <Command.List className={dk.menuList}>
          {staged ? (
            <Command.Group heading={<span className={`${dk.label} ${dk.menuGroupLabel}`}>Staged to drop · leaves the roster when you send</span>}>
              <Command.Item value="undrop" className={dk.menuItem} onSelect={drop!.onToggle}>
                <Undo2 size={14} style={{ color: "var(--text-2)" }} />
                <span className={dk.grow}>Keep {drop!.name}</span>
                {inline ? null : <span className={dk.kbd}>X</span>}
              </Command.Item>
            </Command.Group>
          ) : null}
          {/* Staged to drop, he can still move on a day before he leaves (dropped after the first tip, today). */}
          {blocked || (staged && targets.length === 0) ? null : (
            <Command.Group heading={<span className={`${dk.label} ${dk.menuGroupLabel}`}>Move to · change to your week</span>}>
              {targets.length === 0 ? <div className={dk.menuEmpty}>No open or swappable slot fits him.</div> : null}
              {targets.map((t) => (
                <Command.Item
                  key={t.slotId}
                  value={`slot-${t.slotId}`}
                  className={dk.menuItem}
                  onSelect={() => onPick(t.slotId)}
                >
                  <span className={dk.mono} style={{ width: 30, color: "var(--text)" }}>
                    {slotName(t.slotId)}
                  </span>
                  <span className={`${dk.grow} ${dk.sub}`}>{t.partner ? `swap with ${t.partner}` : "open"}</span>
                  <span className={`${dk.chip} ${t.delta > 0.05 ? dk.up : t.delta < -0.05 ? dk.down : dk.flat}`}>
                    {signed(t.delta)}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          {shielded ? (
            <div className={dk.menuEmpty}>Protected: he can&apos;t be replaced, dropped or streamed over until you unprotect him.</div>
          ) : onReplace ? (
            <Command.Item value="replace" className={dk.menuItem} onSelect={onReplace}>
              <Repeat2 size={14} style={{ color: "var(--preview)" }} />
              <span className={dk.grow}>
                {scheduleFor ? `Replace him from ${scheduleFor} with a free agent…` : "Replace with a free agent…"}
              </span>
              {inline ? null : <span className={dk.kbd}>R</span>}
            </Command.Item>
          ) : null}
          {drop && !staged && !shielded ? (
            drop.note ? (
              <div className={dk.menuEmpty}>{drop.note}</div>
            ) : (
              <Command.Item value="drop" className={dk.menuItem} onSelect={drop.onToggle}>
                <UserMinus size={14} style={{ color: "var(--down)" }} />
                <span className={dk.grow}>Drop {drop.name}</span>
                <span className={`${dk.chip} ${drop.delta > 0.05 ? dk.up : drop.delta < -0.05 ? dk.down : dk.flat}`}>
                  {signed(drop.delta)}
                </span>
                {inline ? null : <span className={dk.kbd}>X</span>}
              </Command.Item>
            )
          ) : null}
          {shielded ? null : onStream ? (
            <Command.Item value="stream" className={dk.menuItem} onSelect={onStream}>
              <Radio size={14} style={{ color: "var(--accent)" }} />
              <span className={dk.grow}>Stream this spot{streamThrough ? ` through ${streamThrough}` : ""}…</span>
              {inline ? null : <span className={dk.kbd}>S</span>}
            </Command.Item>
          ) : streamNote ? (
            <div className={dk.menuEmpty}>{streamNote}</div>
          ) : null}
          {protect ? (
            <Command.Item value="protect" className={dk.menuItem} onSelect={protect.onToggle} disabled={protect.busy}>
              {protect.on ? (
                <ShieldOff size={14} style={{ color: "var(--text-2)" }} />
              ) : (
                <Shield size={14} style={{ color: "var(--accent)" }} />
              )}
              <span className={dk.grow}>
                {protect.on ? "Unprotect him" : "Protect him"}
                <span className={dk.sub}>{protect.on ? " · droppable again" : " · never dropped"}</span>
              </span>
              {inline ? null : <span className={dk.kbd}>K</span>}
            </Command.Item>
          ) : null}
          {pin ? (
            <Command.Item value="unpin" className={dk.menuItem} onSelect={pin.onClear} disabled={pin.busy}>
              <PinOff size={14} style={{ color: "var(--text-2)" }} />
              <span className={dk.grow}>
                Unpin him
                <span className={dk.sub}> · auto-lineup can move him again</span>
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
}

interface ReplaceMenuProps extends Anchored {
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
  const { inline, onClose } = shell;
  const upcoming = days.filter((d) => d.kind !== "past");
  const day = from != null ? days[from] : null;
  // The first day the pickup counts: his games before it are not his to play for you.
  const start = from ?? addFrom;
  const live = options.filter(({ worth }) => worth.live).length;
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
          {options.map(({ fa, gain, worth }) => {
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
                    {fa.team} · {fa.valid_positions.filter((p) => p.length <= 2 && p !== "UT").join("/")}
                    {waivers ? <span className={`${s.inj} ${s.injSoft}`}>WAIVERS</span> : null}
                    {fa.injury_status ? <span className={s.inj}>{fa.injury_status}</span> : null}
                  </span>
                </span>
                <span className={s.games} title={`${fa.games_remaining} games left`}>
                  {upcoming.map((d) => (
                    <span
                      key={d.index}
                      className={`${s.gameTick} ${playing.has(d.index) && (start == null || d.index >= start) ? s.gameTickOn : ""}`}
                    />
                  ))}
                </span>
                <span
                  className={dk.mono}
                  style={{ width: 40, textAlign: "right", color: "var(--text-2)" }}
                  title={worth.live ? "Expected points a game over the games this pickup reaches" : "Points a game: his recent average"}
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
          Sorted by projected change to your week · bars are his games left · column is{" "}
          {live === 0
            ? "his recent average"
            : live === options.length
              ? "his expected points a game"
              : "his expected points a game, or his recent average where he has no price"}
        </div>
      </Command>
    </Shell>
  );
}
