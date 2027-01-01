import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Keyboard, Platform, Pressable, TextInput, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { loadDraft, saveDraft } from "@cv/core/lib/ai-drafts";
import { Icon } from "~/ui/bits";
import { FACE, useGrounds, useTheme } from "~/ui/theme";

/** The longest question the server takes. */
const MOST = 4000;
/** The keyboard's own way up. */
const RISE = Easing.bezier(0.17, 0.59, 0.4, 0.77);

/** As high as the keyboard, or as `rest` where that is more. */
function useKeyboard(rest: number) {
  const high = useSharedValue(rest);
  useEffect(() => {
    high.value = rest;
    const [up, down] = Platform.OS === "ios" ? (["keyboardWillShow", "keyboardWillHide"] as const) : (["keyboardDidShow", "keyboardDidHide"] as const);
    const to = (px: number, ms: number) => {
      high.value = withTiming(Math.max(px, rest), { duration: ms || 200, easing: RISE });
    };
    const on = [Keyboard.addListener(up, (e) => to(e.endCoordinates.height, e.duration)), Keyboard.addListener(down, (e) => to(0, e?.duration ?? 0))];
    return () => on.forEach((s) => s.remove());
  }, [rest, high]);
  return high;
}

/** What stands under the field: the tab bar with whatever is `over` it, or the keyboard over both. */
function UnderField({ over = 0 }: { over?: number }) {
  const high = useKeyboard(useSafeAreaInsets().bottom + over);
  return <Animated.View style={useAnimatedStyle(() => ({ height: high.value + 8 }))} />;
}

/** At the end of a sheet with something to write in: it lifts what is over it clear of the keyboard. */
export function KeyboardRoom() {
  const high = useKeyboard(0);
  return <Animated.View style={useAnimatedStyle(() => ({ height: high.value }))} />;
}

/**
 * Whether what was written was taken. What wasn't goes back to where it was written, or to the draft of the chat that it
 * is for by then: a first question makes its chat before it is refused.
 */
export type Taken = true | { draft: string | null };
/** Not taken, and back to where it was written. */
export const KEPT: Taken = { draft: null };

interface FieldProps {
  /** What it stands under: a chat, or a page. Each has words of its own. */
  at: string;
  /** What it is for, in it while it is empty. */
  words: string;
  onSend: (text: string) => Promise<Taken>;
  busy?: boolean;
  disabled?: boolean;
  /** Where unsent words are kept (lib/ai-drafts.ts). */
  draft?: string | null;
  most?: number;
  /** How high the tray of moves stands under it. */
  over?: number;
}

/** The one line to write in, over the tab bar. It grows with what is typed. */
export function Field({ at, words, onSend, busy = false, disabled = false, draft = null, most = MOST, over }: FieldProps) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const [text, setText] = useState(() => loadDraft(draft));
  const [of, setOf] = useState(at);
  if (of !== at) {
    setOf(at);
    setText(loadDraft(draft));
  }
  const here = useRef({ at, draft });
  useLayoutEffect(() => {
    here.current = { at, draft };
  }, [at, draft]);
  const change = (to: string) => {
    setText(to);
    saveDraft(draft, to);
  };
  const clean = text.trim();
  const ready = clean !== "" && !busy && !disabled;
  const send = async () => {
    if (!ready) return;
    change("");
    const taken = await onSend(clean);
    if (taken === true) return;
    const to = taken.draft ?? draft;
    // Written over meanwhile: the newer words stay
    if (loadDraft(to).trim()) return;
    saveDraft(to, clean);
    if (taken.draft ? here.current.draft === to : here.current.at === at) setText((now) => (now.trim() ? now : clean));
  };
  return (
    <View style={{ backgroundColor: c.bg, paddingTop: 8, paddingHorizontal: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", minHeight: 50, borderWidth: 1, borderColor: c.line2, borderRadius: 12, backgroundColor: c.raised, opacity: disabled ? 0.5 : 1 }}>
        <TextInput
          value={text}
          onChangeText={change}
          editable={!disabled}
          multiline
          maxLength={most}
          placeholder={words}
          placeholderTextColor={c.text3}
          // iOS reads the placeholder too while it is empty: with a label beside it the words would be said twice
          accessibilityLabel={text ? words : undefined}
          maxFontSizeMultiplier={1.25}
          keyboardAppearance="default"
          selectionColor={c.accent}
          style={{ flex: 1, maxHeight: 132, paddingLeft: 15, paddingRight: 8, paddingTop: 13, paddingBottom: 13, fontFamily: FACE.sans, fontSize: 17, lineHeight: 22, color: c.text }}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: !ready, busy }} disabled={!ready} onPress={() => void send()} hitSlop={6} style={({ pressed }) => ({ width: 36, height: 36, margin: 6, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: you.bg, opacity: pressed ? 0.6 : ready ? 1 : 0.45 })}>
          <Icon name="arrow.up" size={17} color={you.ink} />
        </Pressable>
      </View>
      <UnderField over={over} />
    </View>
  );
}
