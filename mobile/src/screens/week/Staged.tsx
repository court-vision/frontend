import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSport } from "@cv/core/desks/desk/useSport";
import { SAID, SIGN } from "@cv/core/desks/home/say";
import { shortName, signed } from "@cv/core/desks/week/format";
import { askFirst, sendableDays, stagedBlock, startLine, startNote, trayTitle, type PickupStart, type TrayDay } from "@cv/core/desks/week/tray";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import type { MoveRole } from "@cv/core/types/week-desk";
import { openOnSite } from "~/site";
import { Btn, Icon, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { SignInAgain } from "~/ui/sign-in-again";
import { useTheme } from "~/ui/theme";
import { Tray } from "~/ui/tray";
import { Gain } from "./Options";
import type { WeekModel } from "./model";

const TONE = { start: "in", bench: "out", shift: "slot" } as const satisfies Record<MoveRole, string>;
const TONE_INK = { in: "up", out: "down", slot: "text3" } as const;

/** How high the bar stands over the tab bar: what is under it scrolls clear of that much. */
export const STAGED_BAR = 76;

/** Something is staged or on its way out, so the bar is up. */
export const isStaged = ({ tray }: WeekModel): boolean => tray.days.length > 0 || tray.sendingDay != null;

/** What the tray shows: the list of what is staged, the question before what can't be undone, or the way to a key that may send. */
type Shows = "list" | "ask" | "sign";

/** Over the tab bar while something is staged: what it changes, a step back, and sending it. A touch opens the list of it. */
export function Staged({ model }: { model: WeekModel }) {
  const { c } = useTheme();
  const under = useSafeAreaInsets().bottom;
  const { tray, desk, team, mayMove } = model;
  const { days, sendingDay } = tray;
  const sending = sendingDay != null;
  const [view, setView] = useState<Shows | null>(null);
  // What was in it stays while it goes down
  const [last, setLast] = useState<Shows>("list");
  if (view && view !== last) setLast(view);

  const ready = sendableDays(days);
  const going = days.filter((d) => ready.includes(d.day));
  const ask = askFirst(going);
  // The question is the last thing read before a pickup goes, so its box is there too: the list may never have been open
  const start = going.find((d) => d.swap?.start)?.swap?.start;
  const blocked = model.readOnly ?? stagedBlock(desk.data, team?.id ?? null);
  const wrong = days.find((d) => d.error || d.problems.length);
  const close = () => setView(null);
  // With a change still on its way, what is shown isn't what would be staged: nothing is sent until it is
  const busy = sending || desk.pressing;
  const go = () => {
    if (busy) return;
    close();
    void tray.send(ready);
  };
  /** The next thing in the way of sending, or the send itself. It is called again once a sign-in is through. */
  const send = useLatestCallback((signedIn = false) => {
    if (busy) return;
    // What can't go says why first: the rest of it is sent from the list
    if (blocked || !ready.length || (ready.length < days.length && !view)) return setView("list");
    if (!mayMove && !signedIn) return setView("sign");
    if (ask) return setView("ask");
    go();
  });

  if (!isStaged(model)) return null;
  // An add that is staged is still a preview to the server: what it brings is told apart from the lineup moves
  const { staged = 0, preview = null } = desk.data?.desk.gains ?? {};
  const gain = staged + (preview ?? 0);
  const title = days.length ? trayTitle(days) : "Sending";
  return (
    <>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingBottom: under, backgroundColor: c.raised, borderTopWidth: 1, borderColor: c.line2 }}>
        <View style={{ minHeight: STAGED_BAR, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 13, gap: 4 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${signed(gain)} to your week`} accessibilityHint="Shows everything staged" onPress={() => setView("list")} style={({ pressed }) => ({ flex: 1, minHeight: 56, justifyContent: "center", gap: 3, opacity: pressed ? 0.6 : 1 })}>
            <T size={16} face="semi" lines={2} grows={1.15}>{title}</T>
            {wrong && !sending ? (
              <T size={13.5} face="medium" ink="down" lines={2} grows={1.15}>{wrong.error ?? wrong.problems[0]}</T>
            ) : (
              <T size={13.5} ink="text2" lines={1} grows={1.15}><Gain of={gain} size={14.5} /> to your week</T>
            )}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Undo the last change" disabled={sending} onPress={() => void tray.back()} style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: 11, justifyContent: "center", opacity: pressed || sending ? 0.5 : 1 })}>
            <T size={16} face="semi" ink="text2" lines={1} grows={1.15}>Undo</T>
          </Pressable>
          <MainButton busy={busy} onPress={() => send()}>{sending ? "Sending…" : "Send"}</MainButton>
        </View>
      </View>
      <Tray
        open={view != null && !sending && days.length > 0}
        onClose={close}
        label={last === "ask" ? (ask?.title ?? "") : "Ready to send"}
        head={<View accessible accessibilityRole="header"><T size={20} face="semi" lines={2} grows={1.2}>{last === "ask" ? ask?.title : last === "sign" ? "Sign in again to send" : "Ready to send"}</T></View>}
        foot={
          last === "sign" ? (
            <SignInAgain open={view === "sign"} then={() => send(true)} />
          ) : last === "ask" ? (
            <Two left={<Btn large onPress={close}>Not now</Btn>} right={<MainButton wide busy={busy} danger={ask?.leaves} onPress={go}>{ask?.yes ?? ""}</MainButton>} />
          ) : blocked ? (
            <View style={{ gap: 12 }}>
              <T size={15} ink="text2" style={{ lineHeight: 21 }}><T size={15} face="semi">{blocked.title}.</T> {blocked.why}</T>
              {blocked.door ? <MainButton wide onPress={() => openOnSite(blocked.door!.href)}>{blocked.door.label}</MainButton> : null}
            </View>
          ) : (
            <Two left={<Btn large onPress={() => { tray.clearAll(); close(); }}>Undo all</Btn>} right={ready.length ? <MainButton wide busy={busy} onPress={() => send()}>{ready.length < days.length ? "Send the rest" : "Send to ESPN"}</MainButton> : null} />
          )
        }
      >
        {last === "list" ? days.map((d, i) => <Day key={d.day} of={d} model={model} first={i === 0} />) : last === "ask" ? (
          <View style={{ paddingVertical: 12, gap: 6 }}>
            <T size={16} ink="text2" style={{ paddingHorizontal: 16, paddingVertical: 4, lineHeight: 23 }}>{ask?.say}</T>
            {start ? <StartBox of={start} onChange={tray.startScheduled} /> : null}
          </View>
        ) : null}
      </Tray>
    </>
  );
}

const Two = ({ left, right }: { left: ReactNode; right: ReactNode }) => <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>{left}<View style={{ flex: 1 }}>{right}</View></View>;

/** One day of what is staged: each thing in it, with its own way back. */
function Day({ of: d, model, first }: { of: TrayDay; model: WeekModel; first: boolean }) {
  const { c } = useTheme();
  const { slotName } = useSport();
  const { tray } = model;
  const { swap } = d;
  const wrong = d.error ?? d.problems[0] ?? null;
  const note = swap?.timing ?? d.dropsTiming ?? (d.drops.length || swap?.drop ? "A dropped player goes to waivers on ESPN." : null);
  return (
    <View style={{ paddingBottom: 12, borderTopWidth: first ? 0 : 1, borderColor: c.line }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 16, paddingRight: 6, minHeight: 48 }}>
        <T size={15} face="semi" style={{ flex: 1 }}>{d.dow} <T size={14} ink="text2">{d.date}</T></T>
        {d.delta == null ? null : <Gain of={d.delta} size={16} />}
        <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${d.dow}'s changes`} onPress={() => tray.clearDay(d.day)} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 10, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <T size={14.5} face="medium" ink="text2">Undo</T>
        </Pressable>
      </View>
      {d.moves.map((m) => (
        <Line key={m.playerId} tone={TONE[m.role]} name={m.name} end={`${slotName(m.from)} to ${slotName(m.to)}`} back={`Undo ${m.name}'s move`} onBack={() => void tray.press({ do: "unmove", day: d.day, player: m.playerId })} />
      ))}
      {swap ? <Line tone="in" name={swap.add.name} end="add" back={`Don't add ${swap.add.name}`} onBack={() => void tray.pick(null)} /> : null}
      {swap?.drop ? <Line tone="out" name={swap.drop.name} end="drop" back={`Keep ${swap.drop.name}`} onBack={swap.drop.staged ? () => void tray.undrop(swap.drop!.id) : undefined} /> : null}
      {swap?.start ? <StartBox of={swap.start} onChange={tray.startScheduled} /> : null}
      {d.drops.map((x) => <Line key={`drop-${x.id}`} tone="out" name={x.name} end="drop" back={`Keep ${x.name}`} onBack={() => void tray.undrop(x.id)} />)}
      {swap && swap.timings.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel="When to make it" contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 6, gap: 8 }}>
          {swap.timings.map((t) => {
            const on = t.day === swap.from;
            return (
              <Pressable key={t.day ?? "now"} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => tray.retime(t.day)} style={{ minHeight: 44, paddingHorizontal: 13, alignItems: "center", justifyContent: "center", borderRadius: 9 * c.round, borderWidth: on ? 2 : 1, borderColor: on ? c.text : c.line2 }}>
                <T size={14} face="semi" ink={on ? "text" : "text2"} grows={1.15}>{t.label}</T>
                <Gain of={t.delta} size={12.5} />
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {wrong || note ? <T size={14} ink={wrong ? "down" : "text2"} style={{ paddingHorizontal: 16, paddingTop: 4, lineHeight: 20 }}>{wrong ?? note}</T> : null}
    </View>
  );
}

/** On a full lineup, whether the pickup of that day starts over a starter with no game, and what that means after it. */
export function StartBox({ of, onChange }: { of: PickupStart; onChange: (start: boolean) => void }) {
  const { c } = useTheme();
  const on = !of.bench;
  const note = startNote(of);
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={[startLine(of), note].filter(Boolean).join(". ")} onPress={() => onChange(!on)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 16, paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 22, height: 22, alignItems: "center", justifyContent: "center", borderRadius: 6 * c.round, borderWidth: on ? 0 : 1.5, borderColor: c.line2, backgroundColor: on ? c.primaryBg : "transparent" }}>
        {on ? <Icon name="checkmark" size={13} ink="primaryInk" /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15}>{startLine(of)}</T>
        {note ? <T size={13.5} ink="text2">{note}</T> : null}
      </View>
    </Pressable>
  );
}

function Line({ tone, name, end, back, onBack }: { tone: keyof typeof TONE_INK; name: string; end: string; back: string; onBack?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 9, minHeight: 44, paddingLeft: 16, paddingRight: 6 }}>
      <View accessible accessibilityLabel={`${SAID[tone]}: ${name}, ${end}`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 9 }}>
        <T size={17} face="monoSemi" ink={TONE_INK[tone]} style={{ width: 12, textAlign: "center" }}>{SIGN[tone]}</T>
        <T size={16} face="medium" lines={1} style={{ flex: 1 }}>{shortName(name)}</T>
        <T size={14} face="mono" ink="text2">{end}</T>
      </View>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel={back} onPress={onBack} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <Icon name="xmark" size={15} />
        </Pressable>
      ) : <View style={{ width: 44 }} />}
    </View>
  );
}
