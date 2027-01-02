import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useGameTime, useSport } from "@cv/core/desks/desk/useSport";
import { SAID, SIGN } from "@cv/core/desks/home/say";
import { gainText } from "@cv/core/desks/week/categories";
import { shortName } from "@cv/core/desks/week/format";
import { withComing } from "@cv/core/desks/week/coming";
import { spotSay, worthSay, yourSpots } from "@cv/core/desks/week/spots";
import { trayStops } from "@cv/core/desks/week/stops";
import { CLAIM_LINE, claimNote, sendableDays, stagedBlock, startLine, startNote, trayTitle, type TrayDay } from "@cv/core/desks/week/tray";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import type { DeskView, MoveRole, WeekAct, WeekGrid } from "@cv/core/types/week-desk";
import { openOnSite } from "~/site";
import { Btn, Icon, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { MovesTray } from "~/ui/moves-tray";
import { SignInAgain } from "~/ui/sign-in-again";
import { SlideToSend, useSlide } from "~/ui/slide-to-send";
import { useTheme } from "~/ui/theme";
import { Tray } from "~/ui/tray";
import { Gain } from "./Options";
import { useDayWord } from "./Top";
import type { WeekModel } from "./model";

const TONE = { start: "in", bench: "out", shift: "slot" } as const satisfies Record<MoveRole, string>;
const TONE_INK = { in: "up", out: "down", slot: "text3" } as const;

/** What is over the tray: the list of what is staged, or the way to a key that may send. */
type Shows = "list" | "sign";

/** What is staged on the week, in the tray at the bottom: the slide sends it, and a touch opens the list of it, each thing with its own way back. */
export function Staged({ model, desk: { source }, grid, coming, onHeight }: { model: WeekModel; desk: DeskView; grid: WeekGrid; coming: readonly WeekAct[]; onHeight: (height: number) => void }) {
  const { slotName, box } = useSport();
  const byStats = source.format === "categories";
  const gameTime = useGameTime();
  const dayWord = useDayWord();
  const { tray, desk, team, mayMove } = model;
  const { days, sendingDays } = tray;
  const sending = sendingDays.length > 0;
  const [view, setView] = useState<Shows | null>(null);
  // What was in it stays while it goes down
  const [last, setLast] = useState<Shows>("list");
  if (view && view !== last) setLast(view);
  const inList = useSlide();

  const ready = sendableDays(days);
  const blocked = model.readOnly ?? stagedBlock(desk.data, team?.id ?? null);
  // With a change still on its way, what is shown isn't what would be staged: nothing is sent until it is
  const busy = sending || desk.pressing;
  /** The next thing in the way of sending, or the send itself. It is called again once a sign-in is through. */
  const send = useLatestCallback((signedIn = false): boolean => {
    if (busy || blocked || !ready.length) return false;
    if (!mayMove && !signedIn) {
      setView("sign");
      return false;
    }
    setView(null);
    void tray.send(ready);
    return true;
  });

  const { agents } = desk;
  // The tray is up with a press, not with its answer
  const shown = useMemo(() => withComing(days, coming, desk.data, agents), [days, coming, desk.data, agents]);
  const stops = useMemo(() => {
    const onDay = new Map(shown.days.map((d) => [d.day, new Map(yourSpots(grid, d.day).map((s) => [s.player?.id, s]))]));
    return trayStops(shown.days, {
      slotName,
      unit: byStats ? "value" : undefined,
      when: ({ day, dow }) => (source.days[day] ? dayWord(source.days[day], source.todayIndex) : dow),
      about: (id, day) => {
        const spot = onDay.get(day)?.get(id);
        const nbaId = spot?.player?.nbaId ?? source.mine.find((p) => p.id === id)?.nbaId ?? agents.get(id)?.nba_player_id ?? null;
        const { opp, at } = spot ? spotSay(spot, gameTime) : { opp: "", at: "" };
        return { nbaId, say: [opp, at].filter(Boolean).join(" ") || null, worth: spot ? worthSay(spot, box, byStats) : null };
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the words are made again with each draw
  }, [shown, grid, source, agents]);

  // An add that is staged is still a preview to the server: what it brings is told apart from the lineup moves
  const { staged = 0, preview = null } = desk.data?.desk.gains ?? {};
  const title = trayTitle(shown.days);
  const brings = shown.gain == null ? null : `${gainText(staged + (preview ?? 0) + shown.gain, byStats)} to your week`;
  const no = blocked ? (
    <View style={{ gap: 12, paddingVertical: 4 }}>
      <T size={15} ink="text2" style={{ lineHeight: 21 }}><T size={15} face="semi">{blocked.title}.</T> {blocked.why}</T>
      {blocked.door ? <MainButton wide onPress={() => openOnSite(blocked.door!.href)}>{blocked.door.label}</MainButton> : null}
    </View>
  ) : null;
  const words = ready.length < days.length ? "Slide to send the rest" : undefined;
  return (
    <>
      <MovesTray
        stops={stops}
        sending={sending}
        // A finger can have the slide while a press is out. At its end `send` holds it back until the answer is in
        waits={busy && !coming.length}
        title={title}
        brings={brings}
        instead={no ?? (days.length && !ready.length ? <Btn large onPress={() => setView("list")}>See what is staged</Btn> : null)}
        onSend={send}
        onOpen={() => days.length && setView("list")}
        onBack={() => void tray.back()}
        onHeight={onHeight}
      />
      <Tray
        open={view != null && !sending && days.length > 0}
        onClose={() => setView(null)}
        label={last === "sign" ? "Sign in again to send" : "Ready to send"}
        head={
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <View accessible accessibilityRole="header" style={{ flexShrink: 1 }}><T size={20} face="semi" lines={2} grows={1.2}>{last === "sign" ? "Sign in again to send" : "Ready to send"}</T></View>
            {last === "list" ? (
              <Pressable accessibilityRole="button" onPress={() => { tray.clearAll(); setView(null); }} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 10, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
                <T size={15} face="semi" ink="text2" lines={1} grows={1.15}>Undo all</T>
              </Pressable>
            ) : null}
          </View>
        }
        foot={last === "sign" ? <SignInAgain open={view === "sign"} then={() => void send(true)} /> : (no ?? (ready.length ? <SlideToSend slide={inList} state={sending ? "sending" : busy ? "waits" : "ready"} label={title} words={words} say={brings} onSend={send} /> : null))}
      >
        {last === "list" ? days.map((d, i) => <Day key={d.day} of={d} model={model} first={i === 0} />) : null}
      </Tray>
    </>
  );
}

/** One day of what is staged: each thing in it, with its own way back. */
function Day({ of: d, model, first }: { of: TrayDay; model: WeekModel; first: boolean }) {
  const { c } = useTheme();
  const { slotName } = useSport();
  const { tray } = model;
  const { swap } = d;
  const byStats = model.desk.data?.desk.source.format === "categories";
  const wrong = d.error ?? d.problems[0] ?? null;
  const note = swap?.timing ?? d.dropsTiming ?? (d.drops.length || swap?.drop ? "A dropped player goes to waivers on ESPN." : null);
  return (
    <View style={{ paddingBottom: 12, borderTopWidth: first ? 0 : 1, borderColor: c.line }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 16, paddingRight: 6, minHeight: 48 }}>
        <T size={15} face="semi" style={{ flex: 1 }}>{d.dow} <T size={14} ink="text2">{d.date}</T></T>
        {d.delta == null ? null : <Gain of={d.delta} size={16} byStats={byStats} />}
        <Pressable accessibilityRole="button" accessibilityLabel={`Undo ${d.dow}'s changes`} onPress={() => tray.clearDay(d.day)} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 10, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <T size={14.5} face="medium" ink="text2">Undo</T>
        </Pressable>
      </View>
      {d.moves.map((m) => (
        <Line key={m.playerId} tone={TONE[m.role]} name={m.name} end={`${slotName(m.from)} to ${slotName(m.to)}`} back={`Undo ${m.name}'s move`} onBack={() => void tray.press({ do: "unmove", day: d.day, player: m.playerId })} />
      ))}
      {swap ? <Line tone="in" name={swap.add.name} end="add" back={`Don't add ${swap.add.name}`} onBack={() => void tray.pick(null)} /> : null}
      {swap?.drop ? <Line tone="out" name={swap.drop.name} end="drop" back={`Keep ${swap.drop.name}`} onBack={swap.drop.staged ? () => void tray.undrop(swap.drop!.id) : undefined} /> : null}
      {swap?.claim ? <TrayBox on={swap.claim.on} line={CLAIM_LINE} note={claimNote(swap.claim)} onChange={tray.claimScheduled} /> : null}
      {swap?.start ? <TrayBox on={!swap.start.bench} line={startLine(swap.start)} note={startNote(swap.start)} onChange={tray.startScheduled} /> : null}
      {d.drops.map((x) => <Line key={`drop-${x.id}`} tone="out" name={x.name} end="drop" back={`Keep ${x.name}`} onBack={() => void tray.undrop(x.id)} />)}
      {swap && swap.timings.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel="When to make it" contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 6, gap: 8 }}>
          {swap.timings.map((t) => {
            const on = t.day === swap.from;
            return (
              <Pressable key={t.day ?? "now"} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => tray.retime(t.day)} style={{ minHeight: 44, paddingHorizontal: 13, alignItems: "center", justifyContent: "center", borderRadius: 9 * c.round, borderWidth: on ? 2 : 1, borderColor: on ? c.text : c.line2 }}>
                <T size={14} face="semi" ink={on ? "text" : "text2"} grows={1.15}>{t.label}</T>
                <Gain of={t.delta} size={12.5} byStats={byStats} />
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {wrong || note ? <T size={14} ink={wrong ? "down" : "text2"} style={{ paddingHorizontal: 16, paddingTop: 4, lineHeight: 20 }}>{wrong ?? note}</T> : null}
    </View>
  );
}

/** A choice on a staged pickup, and what it means. */
export function TrayBox({ on, line, note, onChange }: { on: boolean; line: string; note: string | null; onChange: (on: boolean) => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={[line, note].filter(Boolean).join(". ")} onPress={() => onChange(!on)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 16, paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 22, height: 22, alignItems: "center", justifyContent: "center", borderRadius: 6 * c.round, borderWidth: on ? 0 : 1.5, borderColor: c.line2, backgroundColor: on ? c.primaryBg : "transparent" }}>
        {on ? <Icon name="checkmark" size={13} ink="primaryInk" /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15}>{line}</T>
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
