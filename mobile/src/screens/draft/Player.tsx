import { useRef, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import type { SymbolViewProps } from "expo-symbols";
import { useSport } from "@cv/core/desks/desk/useSport";
import { positionsAt } from "@cv/core/lib/draft-board";
import type { Sport } from "@cv/core/lib/sports";
import { catSay, gamesOf, valueSay, worthOf, type CatColumn, type RosterMan } from "@cv/core/desks/draft/tables";
import type { WallCell } from "@cv/core/desks/draft/wall";
import type { DraftBoardRow, DraftRosterEntry, RecapPick } from "@cv/core/types/draft";
import { openPlayer } from "~/player";
import { Bust, Icon, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { Tray } from "~/ui/tray";
import { useTheme } from "~/ui/theme";
import { CHIP, Slot } from "../week/Table";

/** A player as his tray has him, whichever table or cell he was pressed on. */
export interface Seen {
  id: number | null;
  name: string;
  position: string | null;
  /** Beside his position: his team, and where he went or whether he will still be there. */
  about: string;
  stats: ReadonlyArray<readonly [string, string]>;
  line: DraftRosterEntry["categories"];
  /** He can still be drafted. */
  row: DraftBoardRow | null;
}

const num = (n: number | null | undefined) => (n == null ? "-" : String(n));

export function ofRow(row: DraftBoardRow, about: string | null, cats: boolean, sport: Sport): Seen {
  const { player_id: id, name, team } = row;
  const position = positionsAt(row, sport).join("/") || null;
  const stats = [
    !cats && (["FPTS", valueSay(worthOf(row), sport)] as const),
    ["CV", num(row.cv_rank)] as const,
    ["ESPN", num(row.market_rank)] as const,
    ["GP", num(gamesOf(row))] as const,
    row.playoff_games != null && (["PLAYOFF GP", String(row.playoff_games)] as const),
  ].filter((s) => s !== false);
  return { id, name, position, about: [team, about].filter(Boolean).join(", "), stats, line: row.categories, row };
}

/** One who was drafted. `read` is what the recap has of his pick. */
export function ofPick({ player, overall, seat, mine }: Pick<WallCell, "player" | "overall" | "seat" | "mine">, man: RosterMan | null, read: RecapPick | null, gain: string | null, cats: boolean, sport: Sport): Seen {
  const value = man?.value ?? read?.value;
  // Of a pick that isn't yours there is only what the recap says of him, and that is over the last starter at his position
  const unit = man?.value == null && sport.draft.bySeason ? "VOR" : "FPTS";
  const stats = [
    !cats && value != null && ([unit, valueSay(value, sport)] as const),
    ["PICK", `#${overall}`] as const,
    read?.cv_rank != null && (["CV", num(read.cv_rank)] as const),
    read?.market_rank != null && (["ESPN", num(read.market_rank)] as const),
    man?.games != null && (["GP", num(man.games)] as const),
    gain != null && (["±", gain] as const),
  ].filter((s) => s !== false);
  const team = man?.team ?? read?.team;
  return { id: player?.id ?? null, name: player?.name ?? "", position: player?.position ?? null, about: [team, mine ? "yours" : `drafted by seat ${seat}`].filter(Boolean).join(", "), stats, line: man?.categories ?? null, row: null };
}

interface PlayerTrayProps {
  seen: Seen | null;
  open: boolean;
  onClose: () => void;
  onClosed?: () => void;
  cats: readonly CatColumn[];
  /** What to press, or why there is nothing to. */
  act: { say: string; press: (() => void) | null; busy?: boolean } | null;
  onTry: (() => void) | null;
  /** In place of what to press, when this phone has to sign in again first. */
  foot?: ReactNode;
}

/** One player: what he is worth, the button to draft him, and the ways on. */
export function PlayerTray({ seen, open, onClose, onClosed, cats, act, onTry, foot }: PlayerTrayProps) {
  const { c } = useTheme();
  const { does } = useSport();
  // Where it goes on to, once the tray is gone
  const next = useRef<(() => void) | null>(null);
  if (!seen) return null;
  const line = cats.length > 0 && seen.line ? seen.line : null;
  const stat = (label: string, value: string, size: number) => (
    <View key={label} accessible accessibilityLabel={`${label} ${value}`} style={{ flexGrow: 1, alignItems: "center", gap: 4 }}>
      <T size={9.5} face="semi" ink="text2" lines={1} grows={1.1}>{label}</T>
      <T size={size} face="monoSemi" lines={1} grows={1.1} style={{ letterSpacing: size * -0.04 }}>{value}</T>
    </View>
  );
  return (
    <Tray
      open={open}
      onClose={onClose}
      onClosed={() => {
        next.current?.();
        next.current = null;
        onClosed?.();
      }}
      foot={foot}
      label={seen.name}
      head={
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, marginLeft: -4 }}>
          <Bust id={seen.id} name={seen.name} width={74} height={80} />
          <View style={{ flex: 1, alignSelf: "center", gap: 6 }}>
            <T size={22} face="display" lines={2} grows={1.1} fits={0.8} style={{ lineHeight: 25 }}>{seen.name}</T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
              {seen.position ? <Slot width={Math.max(CHIP, 10 + 5 * seen.position.length)}>{seen.position}</Slot> : null}
              <T size={13} face="medium" ink="text2" lines={2} grows={1.15} style={{ flex: 1 }}>{seen.about}</T>
            </View>
          </View>
        </View>
      }
    >
      <View style={{ flexDirection: "row", paddingHorizontal: 10, paddingVertical: 14 }}>{seen.stats.map(([label, value]) => stat(label, value, 16))}</View>
      {line ? <View style={{ flexDirection: "row", paddingHorizontal: 8, paddingBottom: 14 }}>{cats.map((col) => stat(col.label, catSay(line, col) || "-", cats.length > 9 ? 11 : 12.5))}</View> : null}
      {act && !foot ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
          {act.press ? (
            <MainButton wide busy={act.busy} onPress={act.press}>{act.say}</MainButton>
          ) : (
            <View accessible style={{ minHeight: 46, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", borderRadius: 10 * c.round, borderWidth: 1, borderColor: c.line2 }}>
              <T size={14.5} face="medium" ink="text2" style={{ textAlign: "center" }}>{act.say}</T>
            </View>
          )}
        </View>
      ) : null}
      {onTry ? <Way icon="person.crop.rectangle.stack" onPress={onTry}>See your roster with him</Way> : null}
      {seen.id != null && does.scout ? (
        <Way
          icon="magnifyingglass"
          onPress={() => {
            // Scout is one of the tabs, which a draft covers: this one is left, and Home has it where it was
            next.current = () => {
              router.dismissTo("/home/draft");
              openPlayer(seen.id!);
            };
            onClose();
          }}
        >
          Open him in Scout
        </Way>
      ) : null}
    </Tray>
  );
}

export function Way({ icon, onPress, children }: { icon: SymbolViewProps["name"]; onPress: () => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 50, paddingHorizontal: 16, borderTopWidth: 1, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={19} />
      <T size={15.5} face="medium" style={{ flex: 1 }}>{children}</T>
    </Pressable>
  );
}
