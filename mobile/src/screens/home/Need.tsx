import { Pressable, View } from "react-native";
import type { Need as NeedSay } from "@cv/core/desks/home/bands";
import { Bust, T } from "~/ui/bits";
import { useGrounds, useTheme } from "~/ui/theme";
import { Slot } from "../week/Table";

const ROW = 47;
const actSay = ({ act }: NeedSay) => [act.say, act.who?.name].filter(Boolean).join(" ");

/** One thing to do on a team: the spot, who is in it and why he shouldn't be, and the button that fixes it on Week. */
export function Need({ need, onPress }: { need: NeedSay; onPress: () => void }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const now = need.item.standing === "needs_you";
  return (
    <Row need={need}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={need.ready ? need.words : `${need.words}. See it in Week`}
        accessibilityHint={need.ready ? "Opens Week with the move ready to send" : undefined}
        onPress={onPress}
        hitSlop={{ top: 7, bottom: 7, left: 7, right: 12 }}
        style={({ pressed }) => ({ height: 32, maxWidth: "52%", paddingHorizontal: 12, justifyContent: "center", borderRadius: 7 * c.round, backgroundColor: now ? you.bg : c.surface2, opacity: pressed ? 0.7 : 1 })}
      >
        <T size={14} face="semi" lines={1} grows={1.05} fits={0.8} style={{ letterSpacing: -0.2, color: now ? you.ink : c.text }}>{need.ready ? actSay(need) : "See in Week"}</T>
      </Pressable>
    </Row>
  );
}

/** One that is set to be made without you: by what, in place of the button. */
export function CoveredNeed({ need, onPress }: { need: NeedSay; onPress: () => void }) {
  return (
    <Pressable accessible accessibilityRole="button" accessibilityLabel={`${need.words}. ${need.by} is set to do it`} accessibilityHint="Opens the team" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Row need={need}>
        <View style={{ maxWidth: "52%", alignItems: "flex-end", gap: 1 }}>
          <T size={14} face="medium" lines={1} grows={1.05} fits={0.8}>{actSay(need)}</T>
          <T size={12} ink="up" lines={1} grows={1.05}>{need.by}</T>
        </View>
      </Row>
    </Pressable>
  );
}

function Row({ need, children }: { need: NeedSay; children: React.ReactNode }) {
  const { page } = useGrounds();
  const { slot, soft, who, flag, rest } = need;
  return (
    <View style={{ height: ROW, flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 8, paddingRight: 12, borderBottomWidth: 1, borderColor: page.line }}>
      <Slot soft={soft}>{slot}</Slot>
      {who ? <Bust id={who.nbaId} name={who.name} width={40} height={ROW - 3} /> : <View style={{ width: 6 }} />}
      <View style={{ flex: 1, gap: 1, paddingRight: 6 }}>
        <T size={15} face="semi" lines={1} grows={1.05} fits={0.85} style={{ letterSpacing: -0.3, color: who ? page.ink : page.ink2 }}>{who?.name ?? "Empty spot"}</T>
        <T size={12} lines={1} grows={1.05} fits={0.85} style={{ color: page.ink2 }}>
          {flag ? <T size={12} face="semi" grows={1.05} ink={flag.bad ? "down" : "warn"}>{flag.say}{rest ? " " : ""}</T> : null}
          {rest}
        </T>
      </View>
      {children}
    </View>
  );
}
