import { useEffect, useMemo, useState } from "react";
import { Easing, cancelAnimation, useAnimatedReaction, useDerivedValue, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";

/** All the way open or shut, at one speed: from where a finger leaves it, what is left of that. */
const WHOLE = 210;
/** How high it is taken to be until it was measured. */
export const HIGH = 125;

/** One of your rows with his options under it. Two can be: one opens as the other shuts. */
export interface Fold {
  /** The row's key, and who was in it when it was opened. */
  row: string;
  player: number;
  /** How far it is in, from 0 to 1. */
  at: SharedValue<number>;
  /** How high what is in it is. */
  high: SharedValue<number>;
  /** What the rows under it have gone down by. */
  gap: SharedValue<number>;
  /** It only keeps its room: somebody from under it is in hand, and nothing may move under the finger. */
  aside: boolean;
}
/** A fold where it stands in the table. */
export interface Placed extends Fold {
  index: number;
}

const rise = (at: SharedValue<number>) => {
  at.value = withTiming(1, { duration: WHOLE * (1 - at.value), easing: Easing.linear });
};

interface Who {
  row: string;
  player: number;
  leaf: 0 | 1;
  aside?: boolean;
}
interface State {
  open: Who | null;
  shutting: Who | null;
  /** A finger has it: it goes by that, and not by itself. And which one was open before, to go back to. */
  held: { before: Who | null } | null;
}
const NONE: State = { open: null, shutting: null, held: null };

/** How much lower a row stands for what is open above it. */
export const loweredBy = (folds: readonly Pick<Placed, "index" | "gap">[], row: number) => {
  "worklet";
  let by = 0;
  for (const f of folds) if (f.index < row) by += f.gap.value;
  return by;
};

export interface Opened {
  open: Fold | null;
  /** On its way out. */
  shutting: Fold | null;
  /** Whether a finger still has the one that opens. */
  held: boolean;
  /** How far the finger has brought it in. */
  pull: SharedValue<number>;
  /** His row opens, and whichever was open shuts. `held`: with the finger (`pull`), until `leave`. */
  show: (row: string, player: number, held?: boolean) => void;
  /** The finger let go: it opens the rest of the way, or goes back out. */
  leave: (open: boolean) => void;
  /** All the way open again, after a finger had it. */
  stay: () => void;
  close: () => void;
  /** It steps back and keeps its room, until it is closed. */
  rest: () => void;
  /** Gone at once: what it was about isn't on the screen any more. */
  clear: () => void;
}

/** Which of your rows is open. `away`: how far the other side is in, before which it makes way. */
export function useOpened(away: SharedValue<number>): Opened {
  const [{ open, shutting, held }, set] = useState(NONE);
  const pull = useSharedValue(0);
  const [at0, at1, high0, high1] = [useSharedValue(0), useSharedValue(0), useSharedValue(HIGH), useSharedValue(HIGH)];
  const gap0 = useDerivedValue(() => at0.value * high0.value * Math.max(0, 1 - away.value * 8));
  const gap1 = useDerivedValue(() => at1.value * high1.value * Math.max(0, 1 - away.value * 8));
  const leaves = useMemo(() => [{ at: at0, high: high0, gap: gap0 }, { at: at1, high: high1, gap: gap1 }] as const, [at0, high0, gap0, at1, high1, gap1]);

  const show = useLatestCallback((row: string, player: number, byHand = false) => {
    if (open?.player === player) return;
    // Opened again before it was shut, or somebody else is in that row by now: one row has one fold
    if (shutting && (shutting.player === player || shutting.row === row)) {
      cancelAnimation(leaves[shutting.leaf].at);
      return set({ open: { row, player, leaf: shutting.leaf }, shutting: open, held: byHand ? { before: open } : null });
    }
    const leaf = open ? ((1 - open.leaf) as 0 | 1) : shutting ? ((1 - shutting.leaf) as 0 | 1) : 0;
    cancelAnimation(leaves[leaf].at);
    leaves[leaf].at.value = 0;
    leaves[leaf].high.value = HIGH;
    set({ open: { row, player, leaf }, shutting: open ?? shutting, held: byHand ? { before: open } : null });
  });
  const leave = useLatestCallback((opens: boolean) => set((s) => (!s.held ? s : opens || !s.open ? { ...s, held: null } : { open: s.held.before, shutting: s.open, held: null })));
  const close = useLatestCallback(() => set((s) => (s.open ? { open: null, shutting: s.open, held: null } : s)));
  const rest = useLatestCallback(() => set((s) => (s.open ? { ...s, open: { ...s.open, aside: true }, held: null } : s)));
  const stay = useLatestCallback(() => {
    if (open) rise(leaves[open.leaf].at);
  });
  const clear = useLatestCallback(() => set(NONE));
  const gone = useLatestCallback((leaf: number) => set((s) => (s.shutting?.leaf === leaf ? { ...s, shutting: null } : s)));

  // With the finger: as the one comes in, the one that was open goes out
  const [inn, out] = [held ? open?.leaf : undefined, held ? shutting?.leaf : undefined];
  useAnimatedReaction(
    () => pull.value,
    (by) => {
      if (inn == null) return;
      leaves[inn].at.value = by;
      if (out != null) leaves[out].at.value = Math.min(leaves[out].at.value, 1 - by);
    },
    [inn, out, leaves]
  );
  const [up, down] = [held ? undefined : open?.leaf, held ? undefined : shutting?.leaf];
  useEffect(() => {
    if (up == null) return;
    rise(leaves[up].at);
  }, [up, open?.player, leaves]);
  useEffect(() => {
    if (down == null) return;
    const { at } = leaves[down];
    at.value = withTiming(0, { duration: WHOLE * at.value, easing: Easing.linear }, (through) => {
      if (through) scheduleOnRN(gone, down);
    });
  }, [down, shutting?.player, leaves, gone]);

  return useMemo(() => {
    const fold = (who: Who | null): Fold | null => who && { row: who.row, player: who.player, aside: !!who.aside, ...leaves[who.leaf] };
    return { open: fold(open), shutting: fold(shutting), held: held != null, pull, show, leave, stay, close, rest, clear };
  }, [open, shutting, held, pull, leaves, show, leave, stay, close, rest, clear]);
}
