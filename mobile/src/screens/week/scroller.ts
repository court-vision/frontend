import { useMemo } from "react";
import { useWindowDimensions, type LayoutChangeEvent } from "react-native";
import Animated, { scrollTo, useAnimatedRef, useDerivedValue, useFrameCallback, useScrollOffset, useSharedValue, type AnimatedRef, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

/** A page that something held on it can scroll. */
export interface Scroller {
  ref: AnimatedRef<Animated.ScrollView>;
  offset: SharedValue<number>;
  /** How far down it goes. */
  most: SharedValue<number>;
  /** For the scroll view: they say how far that is. */
  measures: { onLayout: (e: LayoutChangeEvent) => void; onContentSizeChange: (w: number, h: number) => void };
}

export function useScroller(): Scroller {
  const ref = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(ref);
  const under = useSafeAreaInsets().bottom;
  const [view, content] = [useSharedValue(0), useSharedValue(0)];
  const most = useDerivedValue(() => Math.max(0, content.value + under - view.value));
  return useMemo(
    () => ({
      ref,
      offset,
      most,
      measures: {
        onLayout: (e) => {
          view.value = e.nativeEvent.layout.height;
        },
        onContentSizeChange: (_, h) => {
          content.value = h;
        },
      },
    }),
    [ref, offset, most, view, content]
  );
}

/** So near the top or the bottom of the screen the page begins to move, and at most so far a frame: once the finger has gone that way a little. */
const [NEAR, FAST, MEANT] = [130, 9, 10];

/**
 * A finger that holds something on the page: where it is on what it was taken from, whatever scrolls. Near an edge it takes
 * the page along. `pinned`: how high what stays at the top of the page is, right over the thing until that goes under it.
 */
export function useDragScroll({ ref, offset, most }: Scroller, pinned = 0) {
  const high = useWindowDimensions().height;
  const { top, bottom } = useSafeAreaInsets();
  const on = useSharedValue(false);
  const at = useSharedValue(0);
  // What of the page's height was over the thing when it was taken
  const over = useSharedValue(0);
  // The highest and the lowest it has been: what is picked up near the bottom to go up doesn't send the page down
  const been = useSharedValue({ min: 0, max: 0 });
  const y = useDerivedValue(() => at.value + offset.value - over.value);
  // How far down the thing what is pinned hides it
  const edge = useDerivedValue(() => Math.max(0, top + pinned + offset.value - over.value));
  const frame = useFrameCallback(() => {
    if (!on.value) return;
    const [up, down] = [top + NEAR - at.value, at.value - (high - bottom - NEAR)];
    const [rose, fell] = [been.value.max - at.value > MEANT, at.value - been.value.min > MEANT];
    const by = up > 0 && rose ? -Math.min(1, up / NEAR) : down > 0 && fell ? Math.min(1, down / NEAR) : 0;
    const to = Math.min(most.value, Math.max(0, offset.value + by * FAST));
    if (by && Math.abs(to - offset.value) > 0.2) scrollTo(ref, 0, to, false);
  }, false);
  const run = (go: boolean) => frame.setActive(go);
  return {
    on,
    y,
    edge,
    take: (absolute: number, inside: number) => {
      "worklet";
      at.value = absolute;
      been.value = { min: absolute, max: absolute };
      over.value = absolute + offset.value - inside;
      on.value = true;
      scheduleOnRN(run, true);
    },
    move: (absolute: number) => {
      "worklet";
      at.value = absolute;
      been.value = { min: Math.min(been.value.min, absolute), max: Math.max(been.value.max, absolute) };
    },
    drop: () => {
      "worklet";
      on.value = false;
      scheduleOnRN(run, false);
    },
  };
}
