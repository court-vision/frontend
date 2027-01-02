import { useEffect, useMemo, useState } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { useSport } from "@cv/core/desks/desk/useSport";
import { offerOf } from "@cv/core/desks/dime/offer";
import { stagedOffers } from "@cv/core/desks/dime/staged";
import { startLine, startNote } from "@cv/core/desks/week/tray";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { startOf } from "@cv/core/lib/ai-proposals";
import { openOnSite } from "~/site";
import { Btn, Bust, Icon, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { MovesTray } from "~/ui/moves-tray";
import { SlideToSend, useSlide } from "~/ui/slide-to-send";
import { useTheme } from "~/ui/theme";
import { Tray } from "~/ui/tray";
import { TrayBox } from "../week/Staged";
import { useLeave } from "./Sign";
import type { DimeModel } from "./model";

/** Dime's moves that the user put in the tray, over the slide that sends them. A touch opens the list of them, each with its own way out. */
export function Moves({ model, onHeight }: { model: DimeModel; onHeight: (high: number) => void }) {
  const { c } = useTheme();
  const { slotName } = useSport();
  const { tray, today, mayMove, sign } = model;
  const { staged, days, blocked, busy } = tray;
  const [open, setOpen] = useState(false);
  const { leave, onClosed } = useLeave(() => setOpen(false));
  const inList = useSlide();
  const { stops, title, brings, ready, checking } = useMemo(() => stagedOffers(staged, days, today, slotName), [staged, days, today, slotName]);
  const any = staged.length > 0;
  // It comes up where the keyboard is
  useEffect(() => {
    if (any) Keyboard.dismiss();
  }, [any]);

  const waits = busy || checking || tray.waiting != null;
  const go = useLatestCallback(() => {
    if (!waits) void tray.sendDays(ready);
  });
  /** Changes what is staged, from the list. On its way down after a slide in it, the list changes nothing any more. */
  const change = (how: () => void) => () => {
    if (!busy) how();
  };
  /** The next thing in the way of sending, or the send itself. */
  const send = useLatestCallback((): boolean => {
    if (waits || blocked || !ready.length) return false;
    if (!mayMove) {
      if (open) leave(() => sign(go));
      else sign(go);
      return false;
    }
    setOpen(false);
    go();
    return true;
  });
  const no = blocked ? (
    <View style={{ gap: 12, paddingVertical: 4 }}>
      <T size={15} ink="text2" style={{ lineHeight: 21 }}><T size={15} face="semi">{blocked.title}.</T> {blocked.why}</T>
      {blocked.door ? <MainButton wide onPress={() => openOnSite(blocked.door!.href)}>{blocked.door.label}</MainButton> : null}
    </View>
  ) : null;
  return (
    <>
      <MovesTray
        stops={stops}
        sending={busy}
        waits={waits}
        title={title}
        brings={brings}
        instead={no ?? (any && !checking && !ready.length ? <Btn large onPress={() => setOpen(true)}>See what is in the tray</Btn> : null)}
        onSend={send}
        onOpen={() => setOpen(true)}
        onBack={() => staged.length && tray.unstage(staged[staged.length - 1]!.chip.proposal_id)}
        onHeight={onHeight}
      />
      <Tray
        open={open && any && !busy}
        onClose={() => setOpen(false)}
        onClosed={onClosed}
        label="Ready to send"
        head={
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <View accessible accessibilityRole="header" style={{ flexShrink: 1 }}><T size={20} face="semi" lines={2} grows={1.2}>Ready to send</T></View>
            <Pressable accessibilityRole="button" onPress={change(() => { setOpen(false); tray.discardAll(); })} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 10, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
              <T size={15} face="semi" ink="text2" lines={1} grows={1.15}>Undo all</T>
            </Pressable>
          </View>
        }
        foot={no ?? (ready.length ? <SlideToSend slide={inList} state={waits ? "waits" : "ready"} label={title} words={ready.length < days.length ? "Slide to send the rest" : undefined} say={brings} onSend={send} /> : null)}
      >
        {staged.map((x) => {
          const offer = offerOf(x.chip, model.now());
          const wrong = x.error ?? x.problems[0] ?? null;
          const start = startOf(x);
          return (
            <View key={x.chip.proposal_id} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 54, paddingLeft: 12, paddingRight: 6 }}>
                {offer.face ? <View style={{ alignSelf: "flex-end" }}><Bust id={offer.face.nbaId} name={offer.face.name} width={41} height={44} /></View> : null}
                <View accessible accessibilityLabel={[offer.title, offer.gain, offer.when].filter(Boolean).join(", ")} style={{ flex: 1, gap: 1 }}>
                  <T size={15.5} face="semi" lines={2} grows={1.2}>{offer.title}</T>
                  <T size={12.5} ink="text2" lines={1} grows={1.2}>
                    {offer.gain ? <T size={13.5} face="monoSemi" ink={offer.tone === "flat" ? "text2" : offer.tone} grows={1.2} style={{ letterSpacing: -0.6 }}>{offer.gain} </T> : null}
                    {offer.when}
                  </T>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Take out ${offer.title}`} onPress={change(() => tray.unstage(x.chip.proposal_id))} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
                  <Icon name="xmark" size={15} />
                </Pressable>
              </View>
              {start ? <TrayBox on={!start.bench} line={startLine(start)} note={startNote(start)} onChange={(on) => change(() => tray.setStart(x.chip.day, on))()} /> : null}
              {wrong ? <T size={14} ink="down" style={{ paddingHorizontal: 16, paddingBottom: 10, lineHeight: 20 }}>{wrong}</T> : null}
            </View>
          );
        })}
      </Tray>
    </>
  );
}
