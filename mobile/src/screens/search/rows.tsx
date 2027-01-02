import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import type { FoundPlayer } from "@cv/core/desks/search/find";
import { hurtOf } from "@cv/core/desks/scout/people";
import type { NBATeamInfo } from "@cv/core/lib/nbaTeams";
import { You } from "~/screens/scout/parts";
import { Bust, Icon, T } from "~/ui/bits";
import { Logo } from "~/ui/logo";
import { useGrounds, useTheme } from "~/ui/theme";
import type { Command } from "./commands";

export const LINE = 52;
const LEAD = 44;

interface LineProps {
  lead: ReactNode;
  title: string;
  /** A fantasy team's name is printed as it is on its band. */
  team?: boolean;
  under?: ReactNode;
  says: string;
  /** What the keyboard's own key opens. */
  first?: boolean;
  on?: boolean;
  onPress: () => void;
}

/** One thing that can be opened: what it is as a picture, its name, and a few words under it. */
function Line({ lead, title, team, under, says, first, on, onPress }: LineProps) {
  const { c } = useTheme();
  const { page } = useGrounds();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={says}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => ({ height: LINE, flexDirection: "row", alignItems: "center", paddingLeft: 10, paddingRight: 16, gap: 10, borderBottomWidth: 1, borderColor: page.line, backgroundColor: first ? c.surface2 : undefined, opacity: pressed ? 0.55 : 1 })}
    >
      <View style={{ width: LEAD, height: LINE - 1, alignItems: "center", justifyContent: "center" }}>{lead}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={team ? 14.5 : 15.5} face={team ? "display" : "semi"} lines={1} grows={1.1} fits={0.85}>{title}</T>
        {under ? <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>{under}</View> : null}
      </View>
      {on ? <Icon name="checkmark" size={15} ink="text" /> : first ? <Icon name="return" size={14} ink="text3" /> : null}
    </Pressable>
  );
}

const Say = ({ children }: { children: string }) => <T size={12.5} ink="text2" lines={1} grows={1.1} style={{ flexShrink: 1 }}>{children}</T>;

interface PlayerProps {
  player: FoundPlayer;
  yours: boolean;
  first?: boolean;
  onPress: () => void;
}
export function PlayerLine({ player, yours, first, onPress }: PlayerProps) {
  const hurt = hurtOf(player.season?.injury_status);
  const from = [player.team ?? "Free agent", player.position].filter(Boolean).join(" · ");
  return (
    <Line
      lead={<View style={{ flex: 1, justifyContent: "flex-end" }}><Bust id={player.id} name={player.name} width={LEAD} height={LINE - 6} faded={hurt?.out} /></View>}
      title={player.name}
      under={
        <>
          {yours ? <You /> : null}
          {hurt ? <T size={12.5} face="semi" ink={hurt.out ? "down" : "warn"} lines={1} grows={1.1}>{hurt.word}</T> : null}
          <Say>{from}</Say>
        </>
      }
      says={[player.name, yours && "yours", hurt?.word, player.team, player.position].filter(Boolean).join(", ")}
      first={first}
      onPress={onPress}
    />
  );
}

export const NbaTeamLine = ({ team, first, onPress }: { team: NBATeamInfo; first?: boolean; onPress: () => void }) => (
  <Line lead={<Logo team={team.abbrev} size={36} />} title={team.name} under={<Say>{team.conference === "East" ? "Eastern Conference" : "Western Conference"}</Say>} says={`${team.name}, NBA team`} first={first} onPress={onPress} />
);

export function CommandLine({ command: { label, note, icon, on, group }, first, onPress }: { command: Command; first?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Line
      lead={<View style={{ width: 34, height: 34, borderRadius: 10 * c.round, alignItems: "center", justifyContent: "center", backgroundColor: first ? c.bg : c.surface2 }}><Icon name={icon} size={17} /></View>}
      title={label}
      team={group === "Your teams"}
      under={note ? <Say>{note}</Say> : null}
      says={[label, note].filter(Boolean).join(", ")}
      first={first}
      on={on}
      onPress={onPress}
    />
  );
}
