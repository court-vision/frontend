import { Pressable, View } from "react-native";
import type { Need as NeedSay } from "@cv/core/desks/home/bands";
import { Bust, T } from "~/ui/bits";
import { Name } from "~/ui/name";
import { useGrounds, useTheme } from "~/ui/theme";
import { Slot } from "../week/Table";

export const ROW = 47;

/** "Start D. White", and "Start White" where that is too long for it. */
function Act({ act: { say, who }, face, color }: Pick<NeedSay, "act"> & { face: "semi" | "medium"; color: string }) {
  const type = { size: 14, face, grows: 1.05, fits: 0.8, style: { letterSpacing: -0.2, color } } as const;
  return who ? <Name {...type} of={who} lead={say} /> : <T {...type} lines={1}>{say}</T>;
}

/** One thing to do on a team: the spot, who is in it and why he shouldn't be, and the button that fixes it on Week. */
export function Need({ need, onPress, onDismiss }: { need: NeedSay; onPress: () => void; onDismiss: () => void }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const now = need.item.standing === "needs_you";
  return (
    <Row need={need}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={need.ready ? need.words : `${need.words}. See it in Week`}
        accessibilityHint={need.ready ? "Opens Week with the move ready to send" : undefined}
        // What a finger does by sliding the row
        accessibilityActions={[{ name: "dismiss", label: "Dismiss" }]}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === "dismiss" && onDismiss()}
        onPress={onPress}
        hitSlop={{ top: 7, bottom: 7, left: 7, right: 12 }}
        style={({ pressed }) => ({ height: 32, maxWidth: "52%", paddingHorizontal: 12, justifyContent: "center", borderRadius: 7 * c.round, backgroundColor: now ? you.bg : c.surface2, opacity: pressed ? 0.7 : 1 })}
      >
        <Act act={need.ready ? need.act : { say: "See in Week", who: null }} face="semi" color={now ? you.ink : c.text} />
      </Pressable>
    </Row>
  );
}

/** One that is set to be made without you: by what, in place of the button. */
export function CoveredNeed({ need, onPress }: { need: NeedSay; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessible accessibilityRole="button" accessibilityLabel={`${need.words}. ${need.by} is set to do it`} accessibilityHint="Opens the team" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Row need={need}>
        <View style={{ maxWidth: "52%", alignItems: "flex-end", gap: 1 }}>
          <Act act={need.act} face="medium" color={c.text} />
          <T size={12} ink="up" lines={1} grows={1.05}>{need.by}</T>
        </View>
      </Row>
    </Pressable>
  );
}

/** One that was put away: a press brings it back. */
export function DismissedNeed({ need, onBack }: { need: NeedSay; onBack: () => void }) {
  const { page } = useGrounds();
  return (
    <Pressable accessible accessibilityRole="button" accessibilityLabel={`${need.words}. Dismissed`} accessibilityHint="Brings it back" onPress={onBack} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Row need={need} faded>
        <View style={{ maxWidth: "52%", alignItems: "flex-end", gap: 1 }}>
          <Act act={need.act} face="medium" color={page.ink2} />
          <T size={12} face="semi" lines={1} grows={1.05}>Bring back</T>
        </View>
      </Row>
    </Pressable>
  );
}

function Row({ need, faded, children }: { need: NeedSay; faded?: boolean; children: React.ReactNode }) {
  const { page } = useGrounds();
  const { slot, soft, who, flag, rest } = need;
  return (
    <View style={{ height: ROW, flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 8, paddingRight: 12, borderBottomWidth: 1, borderColor: page.line }}>
      <Slot soft={soft}>{slot}</Slot>
      {who ? <Bust id={who.nbaId} name={who.short} width={40} height={ROW - 3} faded={faded} /> : <View style={{ width: 6 }} />}
      <View style={{ flex: 1, gap: 1, paddingRight: 6 }}>
        {who ? <Name of={who} face="semi" grows={1.05} style={{ letterSpacing: -0.3, color: faded ? page.ink2 : page.ink }} /> : <T size={15} face="semi" lines={1} grows={1.05} style={{ letterSpacing: -0.3, color: page.ink2 }}>Empty spot</T>}
        <T size={12} lines={1} grows={1.05} fits={0.85} style={{ color: page.ink2 }}>
          {flag ? <T size={12} face="semi" grows={1.05} ink={flag.bad ? "down" : "warn"}>{flag.say}{rest ? " " : ""}</T> : null}
          {rest}
        </T>
      </View>
      {children}
    </View>
  );
}
