import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { signed } from "@cv/core/desks/week/format";
import { gainSign } from "@cv/core/desks/week/market";
import type { StopLine, TrayStop } from "@cv/core/desks/week/stops";
import { Bust, Icon, T } from "./bits";
import { Name } from "./name";
import { SlideToSend, TRACK, useSlide, type Slide, type SlideState } from "./slide-to-send";
import { alpha, useTheme } from "./theme";

/** The moves at rest, the grip over them, and what is around the track. */
const [REST, GRIP, OVER, UNDER] = [50, 14, 7, 8];
/** How high it stands at rest, over the tab bar: what is under it scrolls clear of that much. */
export const MOVES_TRAY = GRIP + REST + OVER + TRACK + UNDER;
/** A move that is open is as wide as this where others stand beside it, and those are as wide as this at most. */
const [OPEN, SHUT] = [264, 72];
/** Between two cards and beside the outer ones, the edge the light runs in, and how long that is with the part behind it. */
const [GAP, SIDE, EDGE, LIGHT] = [6, 10, 2, 900];
/** From one move to the next, over this share of a move's part of the track. */
const SOFT = 0.17;
const [LINE, HEAD, FACE] = [44, 31, 40];
/** A face in a card at rest and in a shut one, the check of one that was passed, and what is between two faces without it and with it. */
const [TALL, CHECK, NEAR, APART] = [REST - 5, 20, 8, 38];
const RISE = { duration: 280, easing: Easing.out(Easing.cubic) };
const SINK = { duration: 220, easing: Easing.in(Easing.quad) };
/** How long "Sent" stands before it goes down. */
const SENT_MS = 750;
/** More players than this in one move, and it names them by what they do. */
const FEW = 3;

interface MovesTrayProps {
  /** What is staged, in the order it goes out. None: the tray goes down. */
  stops: readonly TrayStop[];
  /** It is on its way out. What is gone from `stops` meanwhile was made. */
  sending: boolean;
  /** A change to it is on its way: nothing is sent until that is in. */
  waits?: boolean;
  /** What all of it is, and what it brings: "D. White in, T. Maxey out", "+4.8 to your week". */
  title: string;
  brings?: string | null;
  /** In place of the track: why nothing can be sent. */
  instead?: ReactNode;
  /** The slide is through. False where nothing is on its way after all. */
  onSend: () => boolean;
  /** Everything in it, one under the other. */
  onOpen?: () => void;
  /** The last change taken back. */
  onBack?: () => void;
  /** How high it stands over the tab bar, 0 while there is none. */
  onHeight?: (height: number) => void;
}

/**
 * What is staged and not sent, at the bottom of a screen: each move a small card, over the slide that sends them. As
 * the thumb passes under a card it opens and says all of the move, the ones beside it make room, and a light in the
 * theme's color runs through their edges.
 */
export function MovesTray(props: MovesTrayProps) {
  const { stops, sending, onHeight } = props;
  const up = stops.length > 0 || sending;
  // What was in it stays while it is sent, and while it goes down
  const [kept, setKept] = useState(stops);
  const [flying, setFlying] = useState(sending);
  const [phase, setPhase] = useState<Phase | null>(up ? "in" : null);
  if (up) {
    if (!sending && stops !== kept) setKept(stops);
    if (sending !== flying) setFlying(sending);
    if (phase !== "in") setPhase("in");
  } else if (phase === "in") setPhase(flying ? "sent" : "out");
  useEffect(() => {
    if (!up) onHeight?.(0);
  }, [up, onHeight]);
  useEffect(() => {
    if (phase !== "sent") return;
    const t = setTimeout(() => setPhase("out"), SENT_MS);
    return () => clearTimeout(t);
  }, [phase]);
  const gone = useCallback(() => setPhase((now) => (now === "out" ? null : now)), []);
  return phase ? <Standing {...props} kept={kept} phase={phase} flown={flying && phase !== "in"} onGone={gone} /> : null;
}

/** Up, up with all of it sent, or on its way down. */
type Phase = "in" | "sent" | "out";

function Standing({ stops, sending, waits, title, brings, instead, onSend, onOpen, onBack, onHeight, kept, phase, flown, onGone }: MovesTrayProps & { kept: readonly TrayStop[]; phase: Phase; flown: boolean; onGone: () => void }) {
  const { c, dark } = useTheme();
  const under = useSafeAreaInsets().bottom;
  const { width } = useWindowDimensions();
  const slide = useSlide();
  const rise = useSharedValue(0);
  // As high as it is most of the time, until it was measured: from further down, it would rise out of sight first
  const high = useSharedValue(MOVES_TRAY + under);
  useEffect(() => {
    rise.value = phase === "out" ? withTiming(0, SINK, (through) => {
      if (through) scheduleOnRN(onGone);
    }) : withTiming(1, RISE);
  }, [phase, rise, onGone]);
  const [foot, setFoot] = useState(TRACK);
  useEffect(() => {
    if (phase === "in") onHeight?.(GRIP + REST + OVER + foot + UNDER);
  }, [phase, foot, onHeight]);

  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - rise.value) * high.value }] }));
  const pull = usePanGesture({
    enabled: onOpen != null && phase === "in" && !sending,
    activeOffsetY: -10,
    failOffsetX: [-16, 16],
    onActivate: () => {
      if (onOpen) scheduleOnRN(onOpen);
    },
  });

  const left = new Set(stops.flatMap((s) => s.lines.map((l) => `${s.day}:${l.player}`)));
  const made = (s: TrayStop) => (sending || flown) && !s.lines.some((l) => left.has(`${s.day}:${l.player}`));
  const wrong = phase === "in" && !sending ? kept.find((s) => s.wrong)?.wrong : null;
  const state: SlideState = flown ? "sent" : sending ? "sending" : waits || phase !== "in" ? "waits" : "ready";
  return (
    <Animated.View
      onLayout={(e) => {
        high.value = e.nativeEvent.layout.height;
      }}
      style={[{ position: "absolute", left: 0, right: 0, bottom: 0, paddingBottom: under + UNDER, backgroundColor: c.raised, borderTopLeftRadius: 16 * c.round, borderTopRightRadius: 16 * c.round, borderTopWidth: 1, borderColor: c.line2, boxShadow: `0px -4px 0px ${dark ? "#0b0c0e" : c.text}` }, moved]}
    >
      <GestureDetector gesture={pull}>
        <View collapsable={false}>
          <View style={{ height: GRIP, alignItems: "center", justifyContent: "center" }}>{onOpen ? <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: c.line2 }} /> : null}</View>
          <Moves stops={kept} made={made} slide={slide} width={width} />
          <Pressable
            accessibilityRole={onOpen ? "button" : undefined}
            accessibilityLabel={[title, brings].filter(Boolean).join(", ")}
            accessibilityHint={onOpen ? "Shows everything staged" : undefined}
            disabled={!onOpen || sending || phase !== "in"}
            onPress={onOpen}
            style={({ pressed }) => ({ position: "absolute", left: 0, right: 0, top: 0, height: GRIP + REST, backgroundColor: pressed ? c.text : "transparent", opacity: pressed ? 0.06 : 1 })}
          />
        </View>
      </GestureDetector>
      <View onLayout={(e) => setFoot(Math.round(e.nativeEvent.layout.height))} style={{ marginTop: OVER, paddingHorizontal: 12, gap: 8 }}>
        {wrong ? <T size={13.5} face="medium" ink="down" lines={3} grows={1.2}>{wrong}</T> : null}
        {instead && phase === "in" ? instead : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ flex: 1 }}>
              <SlideToSend slide={slide} state={state} label={title} words={wrong ? "Slide to send the rest" : undefined} say={brings} stops={kept.length} onSend={onSend} />
            </View>
            {onBack ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Undo the last change" disabled={state !== "ready"} onPress={onBack} style={({ pressed }) => ({ width: 46, height: TRACK, marginRight: -6, alignItems: "center", justifyContent: "center", opacity: pressed || state !== "ready" ? 0.4 : 1 })}>
                <Icon name="arrow.uturn.backward" size={19} />
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
    </Animated.View>
  );
}

/** 1 while the thumb is under this one of `n`, and part of that while it is on its way to the next. */
function near(i: number, n: number, over: number): number {
  "worklet";
  const ramp = (d: number) => {
    const x = Math.min(1, Math.max(0, (d + SOFT) / (2 * SOFT)));
    return x * x * (3 - 2 * x);
  };
  const p = over * n;
  return (i === 0 ? 1 : ramp(p - i)) - (i === n - 1 ? 0 : ramp(p - i - 1));
}

/** The cards side by side, always as wide as the screen together. Which of them has the room goes by the slide, and so does the light that runs through their edges. */
function Moves({ stops, made, slide, width }: { stops: readonly TrayStop[]; made: (stop: TrayStop) => boolean; slide: Slide; width: number }) {
  const n = stops.length;
  const room = width - 2 * SIDE - GAP * (n - 1);
  const shut = n > 1 ? Math.max(0, Math.min(SHUT, (room - OPEN) / (n - 1))) : 0;
  // How high each card's full face is, by its stop: one that only stands in another place now is not measured again
  const highs = useSharedValue<Record<string, number>>({});
  const keys = useMemo(() => stops.map((s) => s.key), [stops]);
  const { held, over } = slide;
  const high = useDerivedValue(() => {
    let open = 0;
    for (let i = 0; i < n; i++) open += near(i, n, over.value) * Math.max(REST, highs.value[keys[i]!] ?? REST);
    return REST + held.value * (open - REST);
  });
  const tall = useAnimatedStyle(() => ({ height: high.value }));
  // Where each card is, and in the last place how far the light has come: all of a card while the thumb goes by its part of the track
  const places = useDerivedValue(() => {
    const out: number[] = [];
    let left = 0;
    let head = 0;
    for (let i = 0; i < n; i++) {
      const wide = room / n + held.value * (shut + near(i, n, over.value) * (room - shut * n) - room / n);
      const through = Math.min(1, Math.max(0, over.value * n - i));
      if (through > 0) head = left + through * wide;
      out.push(left, wide);
      left += wide + GAP;
    }
    out.push(head);
    return out;
  });
  return (
    <Animated.View accessibilityElementsHidden pointerEvents="none" style={[{ marginHorizontal: SIDE }, tall]}>
      {stops.map((stop, i) => (
        <Move key={stop.key} stop={stop} made={made(stop)} i={i} n={n} slide={slide} places={places} high={high} rest={room / n - 2 * EDGE} open={room - shut * (n - 1) - 2 * EDGE} shut={shut - 2 * EDGE} dated={stops.some((s) => s.when !== stops[0]!.when)} highs={highs} />
      ))}
    </Animated.View>
  );
}

interface MoveProps {
  stop: TrayStop;
  made: boolean;
  /** Which of how many. */
  i: number;
  n: number;
  slide: Slide;
  /** Left and width of each card, and how far the light is. */
  places: SharedValue<number[]>;
  /** How high they all are now. */
  high: SharedValue<number>;
  /** How wide it is inside its edge: at rest, with the thumb under it, and beside one that has. */
  rest: number;
  open: number;
  shut: number;
  /** They are of different days, so each says its own. */
  dated: boolean;
  highs: SharedValue<Record<string, number>>;
}

function Move({ stop, made, i, n, slide: { at, held, over }, places, high, rest, open, shut, dated, highs }: MoveProps) {
  const { c } = useTheme();
  const box = useAnimatedStyle(() => ({ left: places.value[2 * i] ?? 0, width: places.value[2 * i + 1] ?? 0 }));
  // One light runs through all of them: in each card it stands where it is in the row. Sent, they all stay lit
  const light = useAnimatedStyle(() => ({
    opacity: Math.max(held.value, interpolate(at.value, [0.92, 1], [0, 1], "clamp")),
    transform: [{ translateX: (places.value[2 * n] ?? 0) - (places.value[2 * i] ?? 0) - LIGHT }],
  }));
  const full = useAnimatedStyle(() => ({ opacity: Math.max(0, held.value * near(i, n, over.value) * 1.5 - 0.5) }));
  const words = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - held.value * 2) }));
  const { key, whole, lines, when, gain } = stop;
  const [lead] = lines;
  const day = when.split(" ")[0]!;
  const out = lines.find((l) => l.tone === "out" && l !== lead);
  const stays = n === 1 || shut >= FACE;
  // Shut, it holds who comes in over who goes out, or the one there is in the middle, and once it was passed its check
  const pair = out != null;
  const middle = (shut - FACE) / 2;
  const left = n > 1 ? Math.min(7, Math.max(0, middle)) : 7;
  const spread = useDerivedValue(() => {
    const room = high.value - 2 * EDGE;
    const passed = Math.min(1, Math.max(0, (over.value * n - i - 1) / SOFT));
    const apart = Math.min(NEAR + passed * (APART - NEAR), Math.max(0, room - 2 * TALL));
    const top = pair ? (room - 2 * TALL - apart) / 2 : (room - TALL - passed * (CHECK + 8)) / 2;
    return { passed, top, check: whole || !stays ? (room - CHECK) / 2 : top + TALL + (pair ? (apart - CHECK) / 2 : 8), second: top + TALL + apart };
  });
  const face = useAnimatedStyle(() => ({
    opacity: 1 - held.value * near(i, n, over.value),
    transform: [{ translateX: n > 1 ? held.value * (middle - left) : 0 }, { translateY: n > 1 ? held.value * Math.max(0, spread.value.top) : 0 }],
  }));
  const second = useAnimatedStyle(() => ({ opacity: Math.max(0, held.value * (1 - near(i, n, over.value)) * 1.6 - 0.6), transform: [{ translateY: spread.value.second }] }));
  const passed = useAnimatedStyle(() => ({ opacity: held.value * spread.value.passed, transform: [{ translateY: spread.value.check }] }));
  const [round, inside] = [12 * c.round, 12 * c.round - EDGE];
  return (
    <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, overflow: "hidden", borderRadius: round, backgroundColor: c.line2 }, box]}>
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: LIGHT + 24, backgroundImage: `linear-gradient(90deg, ${alpha(c.accent, 0.45)} 0px, ${alpha(c.accent, 0.45)} ${LIGHT - 230}px, ${c.accent} ${LIGHT - 6}px, ${alpha(c.accent, 0)} ${LIGHT + 24}px)` }, light]} />
      <View style={{ position: "absolute", left: EDGE, right: EDGE, top: EDGE, bottom: EDGE, overflow: "hidden", borderRadius: inside, backgroundColor: c.surface2 }}>
        {whole || !lead ? (
          <Animated.View style={[{ position: "absolute", left: 0, width: rest, height: REST - 2 * EDGE, alignItems: "center", justifyContent: "center", gap: 2 }, words]}>
            <T size={n > 4 ? 13.5 : 15} face="semi" lines={1} grows={1.1} fits={0.8}>{n > 1 ? day : when}</T>
            {made ? <Check /> : n > 1 && gain != null ? <Adds of={gain} size={rest < 60 ? 11.5 : 13} /> : <T size={12.5} ink="text2" lines={1} grows={1.1}>{countOf(lines)}</T>}
          </Animated.View>
        ) : (
          <>
            <Animated.View style={[{ position: "absolute", left, top: 0 }, stays ? face : words]}>
              <View style={{ height: REST - 2 * EDGE, justifyContent: "flex-end" }}><Bust id={lead.nbaId} name={lead.name} width={FACE} height={TALL} faded={lead.tone === "out"} /></View>
            </Animated.View>
            {n > 1 && stays && out ? <Animated.View style={[{ position: "absolute", left: middle, top: 0 }, second]}><Bust id={out.nbaId} name={out.name} width={FACE} height={TALL} faded /></Animated.View> : null}
            <Animated.View style={[{ position: "absolute", left: FACE + (n > 2 ? 6 : 13), width: rest - FACE - (n > 2 ? 10 : 23), height: REST - 2 * EDGE, flexDirection: "row", alignItems: "center", gap: 6 }, words]}>
              <View style={{ flex: 1, gap: 1 }}>
                <Name of={lead} size={15} face="semi" grows={1.1} />
                {out ? <Name of={out} lead={lead.to === "Add" ? "add, drop" : "for"} size={12.5} ink="text2" grows={1.1} /> : <T size={12.5} ink={lead.tone === "out" ? "down" : "text2"} lines={1} grows={1.1}>{lead.to === "Add" || lead.to === "Drop" ? lead.to.toLowerCase() : `to ${lead.to}`}</T>}
              </View>
              {made ? <Check /> : rest >= 150 && (n === 1 || dated) ? (
                <View style={{ alignItems: "flex-end", gap: 1 }}>
                  {n > 1 && gain != null ? <Adds of={gain} size={14.5} /> : null}
                  <T size={12.5} ink="text2" lines={1} grows={1.1}>{n > 1 ? day : when}</T>
                </View>
              ) : null}
            </Animated.View>
          </>
        )}
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: open, backgroundColor: c.surface2 }, full]}>
          <View
            onLayout={(e) => {
              const face = e.nativeEvent.layout.height + 2 * EDGE;
              // Put in on the UI thread: the cards are measured all at once, and what is read here doesn't have the others' yet
              highs.modify((all) => {
                "worklet";
                all[key] = face;
                return all;
              });
            }}
            style={{ position: "absolute", left: 0, top: 0, width: open }}
          >
            <Full stop={stop} />
          </View>
        </Animated.View>
        {shut >= 20 ? (
          <Animated.View style={[{ position: "absolute", left: 0, width: shut, top: 0, alignItems: "center" }, passed]}><Check /></Animated.View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const count = (lines: readonly StopLine[], tone: StopLine["tone"]) => lines.filter((l) => l.tone === tone).length;
const countOf = (lines: readonly StopLine[]) => [`${count(lines, "in")} in`, `${count(lines, "out")} out`].join(", ");

function Check() {
  const { c } = useTheme();
  return (
    <View style={{ width: CHECK, height: CHECK, alignItems: "center", justifyContent: "center", borderRadius: 6 * c.round, backgroundColor: c.up }}>
      <Icon name="checkmark" size={11} color={c.raised} />
    </View>
  );
}

/** `unit`: what it is counted in, said where there is room for it. */
function Adds({ of, size, unit }: { of: number; size: number; unit?: string | null }) {
  const sign = gainSign(of);
  return <T size={size} face="monoSemi" ink={sign === "up" || sign === "down" ? sign : "text2"} lines={1} grows={1.1} style={{ letterSpacing: -size * 0.045 }}>{signed(of)}{unit ? <T size={size - 3} face="medium" ink="text2" grows={1.1} style={{ letterSpacing: 0 }}> {unit}</T> : null}</T>;
}

/** All of a move: its day and what it brings, each player with his game and where he ends up, and what to know before it goes. */
function Full({ stop: { when, gain, unit, lines, notes, wrong } }: { stop: TrayStop }) {
  const { c } = useTheme();
  const groups = [["in", "In"], ["out", "Out"], ["slot", "Moves"]] as const;
  return (
    <View style={{ paddingBottom: 6 }}>
      <View style={{ minHeight: HEAD, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: c.line }}>
        <T size={14.5} face="semi" lines={1} grows={1.1}>{when}</T>
        {gain != null ? <Adds of={gain} size={16} unit={unit} /> : null}
      </View>
      {lines.length > FEW ? groups.map(([tone, word]) => count(lines, tone) ? (
        <View key={tone} style={{ flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingTop: 7 }}>
          <T size={14} face="semi" ink={tone === "in" ? "up" : tone === "out" ? "down" : "text2"} grows={1.1} style={{ width: 48, lineHeight: 20 }}>{word}</T>
          <T size={14.5} lines={3} grows={1.1} style={{ flex: 1, lineHeight: 20 }}>{lines.filter((l) => l.tone === tone).map((l) => (l.to === "Add" || l.to === "Drop" ? `${l.short} (${l.to.toLowerCase()})` : l.short)).join(", ")}</T>
        </View>
      ) : null) : lines.map((l) => (
        <View key={l.player} style={{ height: LINE, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 8, paddingRight: 12 }}>
          <Bust id={l.nbaId} name={l.name} width={FACE} height={LINE - 2} faded={l.tone === "out"} />
          <View style={{ flex: 1, gap: 1 }}>
            <Name of={l} size={15.5} face="semi" ink={l.tone === "out" ? "text2" : "text"} grows={1.1} />
            {l.say ? <T size={12.5} ink="text2" lines={1} grows={1.1}>{l.say}</T> : null}
          </View>
          {l.worth != null ? <T size={17} face="monoSemi" ink={l.tone === "out" ? "text3" : "text"} lines={1} grows={1.1} style={{ letterSpacing: -0.8 }}>{l.worth}</T> : null}
          <View style={{ minWidth: 48, alignItems: "center", paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6 * c.round, borderWidth: 1, borderColor: c.slotLine, backgroundColor: c.slotBg }}>
            <T size={12} face="monoSemi" ink="slotInk" caps lines={1} grows={1}>{l.to}</T>
          </View>
        </View>
      ))}
      {wrong ? <T size={13.5} face="medium" ink="down" grows={1.15} style={{ paddingHorizontal: 12, paddingTop: 5, lineHeight: 18 }}>{wrong}</T> : null}
      {notes.map((note) => <T key={note} size={13.5} ink="text2" grows={1.15} style={{ paddingHorizontal: 12, paddingTop: 5, lineHeight: 18 }}>{note}</T>)}
    </View>
  );
}
