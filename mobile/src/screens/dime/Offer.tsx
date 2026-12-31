import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { OFFER_STATE, offerOf, steerOf } from "@cv/core/desks/dime/offer";
import { patchChip } from "@cv/core/lib/ai-proposals";
import type { AiProposalChip } from "@cv/core/types/ai";
import { openPlayer } from "~/player";
import { Btn, Bust, Icon, SlotChip, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { mix, useGrounds, useTheme } from "~/ui/theme";
import { Tray } from "~/ui/tray";
import { Name } from "~/ui/name";
import type { ChatActs } from "./model";
import { useLeave } from "./Sign";

/** With more letters than this the names go without their initials: a button stands beside them. */
const ROOM = 24;

/** A move of Dime's on one bar: white while it waits for the user, part of the page once it is in the tray or settled. */
export function OfferBar({ chip: raw, acts }: { chip: AiProposalChip; acts: ChatActs }) {
  const { c } = useTheme();
  const { you, theirs } = useGrounds();
  const [open, setOpen] = useState(false);
  const { tray } = acts;
  const chip = patchChip(raw, tray.patches);
  const offer = offerOf(chip, acts.now());
  const staged = tray.stagedIds.has(chip.proposal_id);
  const waits = offer.state === "proposed" && !staged;
  const ground = waits ? you : theirs;
  const tone = offer.tone === "up" ? ground.live : offer.tone === "down" ? ground.out : ground.ink2;
  const stands = offer.state !== "proposed" ? OFFER_STATE[offer.state] : staged ? "In the tray" : null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", minHeight: 50, paddingRight: 10, gap: 8, backgroundColor: ground.bg }}>
      <Pressable accessibilityRole="button" accessibilityLabel={[offer.title, offer.gain, offer.when, stands].filter(Boolean).join(", ")} accessibilityHint="Shows the whole move" onPress={() => setOpen(true)} style={({ pressed }) => ({ flex: 1, minHeight: 50, flexDirection: "row", alignItems: "center", paddingLeft: 12, gap: 6, opacity: pressed ? 0.7 : 1 })}>
        {offer.face ? <View style={{ alignSelf: "flex-end" }}><Bust id={offer.face.nbaId} name={offer.face.name} width={39} height={42} faded={!waits && !staged} /></View> : null}
        <View style={{ flex: 1, gap: 1 }}>
          <T size={15} face="semi" lines={1} grows={1.15} fits={0.8} style={{ color: ground.ink }}>{offer.title.length > ROOM ? offer.brief : offer.title}</T>
          <T size={12} lines={1} grows={1.15} style={{ color: ground.ink2 }}>
            {offer.gain ? <T size={13.5} face="monoSemi" grows={1.15} style={{ color: tone, letterSpacing: -0.6 }}>{offer.gain} </T> : null}
            {offer.when}
          </T>
        </View>
        {stands ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingRight: 4 }}>
            {offer.state === "sent" ? <Icon name="checkmark" size={12} ink="up" /> : null}
            <T size={13} face="medium" ink="text2" grows={1.15}>{stands}</T>
          </View>
        ) : null}
      </Pressable>
      {waits ? (
        <Pressable accessibilityRole="button" accessibilityLabel={offer.door} accessibilityHint="Puts it in the tray" disabled={tray.busy} hitSlop={6} onPress={() => tray.stage(chip)} style={({ pressed }) => ({ height: 36, maxWidth: 168, justifyContent: "center", paddingHorizontal: 13, borderRadius: 8 * c.round, backgroundColor: you.ink, opacity: pressed || tray.busy ? 0.6 : 1 })}>
          <T size={14} face="semi" lines={1} grows={1.15} fits={0.8} style={{ color: you.bg }}>{offer.door}</T>
        </Pressable>
      ) : null}
      <OfferTray chip={chip} acts={acts} open={open} onClose={() => setOpen(false)} />
    </View>
  );
}

/** The whole of a move: everybody in it, what it is worth and Dime's reason. */
export function OfferTray({ chip, acts, open, onClose }: { chip: AiProposalChip; acts: ChatActs; open: boolean; onClose: () => void }) {
  const { c } = useTheme();
  const { leave, onClosed } = useLeave(onClose);
  const { tray, sign } = acts;
  const offer = offerOf(chip, acts.now());
  const staged = tray.stagedIds.has(chip.proposal_id);
  return (
    <Tray
      open={open}
      onClose={onClose}
      onClosed={onClosed}
      label="Dime's move"
      head={
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <T size={17} face="semi" lines={1}>{offer.when[0]!.toUpperCase() + offer.when.slice(1)}</T>
          {offer.gain ? <T size={17} face="monoSemi" ink={offer.tone === "flat" ? "text2" : offer.tone} style={{ letterSpacing: -0.8 }}>{offer.gain}</T> : null}
        </View>
      }
      foot={
        offer.state !== "proposed" || tray.busy ? undefined : staged ? (
          <Btn large onPress={() => { onClose(); tray.unstage(chip.proposal_id); }}>Take it out of the tray</Btn>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Btn large onPress={() => leave(() => sign(() => tray.dismiss(chip)))}>No thanks</Btn>
            <View style={{ flex: 1 }}><MainButton wide onPress={() => { onClose(); tray.stage(chip); }}>{offer.door}</MainButton></View>
          </View>
        )
      }
    >
      {offer.lines.map((l) => (
        <Pressable
          key={`${l.espnId}-${l.to}`}
          disabled={l.nbaId == null}
          accessibilityRole={l.nbaId != null ? "button" : undefined}
          accessibilityLabel={`${l.name}, ${l.to}${l.say ? `, ${l.say}` : ""}`}
          onPress={() => leave(() => openPlayer(l.nbaId!))}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52, paddingLeft: 14, paddingRight: 16, borderBottomWidth: 1, borderColor: mix(c.line, c.raised, 0.6), opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ alignSelf: "flex-end" }}><Bust id={l.nbaId} name={l.name} width={41} height={44} faded={l.tone === "out"} /></View>
          <View style={{ flex: 1, gap: 1 }}>
            <Name of={l.name} size={15.5} face="semi" ink={l.tone === "out" ? "text2" : "text"} />
            {l.say ? <T size={12.5} ink="text2" lines={2}>{l.say}</T> : null}
          </View>
          <SlotChip width={48} ink={l.tone === "in" ? "up" : l.tone === "out" ? "down" : "slotInk"}>{l.to}</SlotChip>
        </Pressable>
      ))}
      <T size={14.5} ink="text2" style={{ lineHeight: 21, padding: 16 }}>{chip.reason}</T>
    </Tray>
  );
}

/** A change to what the automations do. It goes to nobody but Court Vision, so its button makes it at once. */
export function SteerBar({ chip: raw, acts }: { chip: AiProposalChip; acts: ChatActs }) {
  const { c } = useTheme();
  const { theirs } = useGrounds();
  const { tray, demo, sign } = acts;
  const chip = patchChip(raw, tray.patches);
  const steer = steerOf(chip, acts.now());
  if (!steer) return null;
  const busy = tray.applying === chip.proposal_id;
  return (
    <View style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: theirs.bg }}>
      {steer.lines.map((l) => <T key={l} size={15} face="semi" grows={1.2}>{l}</T>)}
      {chip.reason ? <T size={13} ink="text2" style={{ lineHeight: 18 }}>{chip.reason}</T> : null}
      {steer.state !== "proposed" ? (
        <T size={13} face="medium" ink="text2">{steer.done}</T>
      ) : (
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <Btn primary busy={busy || demo} onPress={() => sign(() => tray.apply(chip))}>{steer.door}</Btn>
          {busy ? <ActivityIndicator color={c.text2} /> : demo ? null : <Btn onPress={() => sign(() => tray.dismiss(chip))}>No thanks</Btn>}
        </View>
      )}
    </View>
  );
}
