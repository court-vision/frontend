import { useState } from "react";
import { View } from "react-native";
import { selectionAsync } from "expo-haptics";
import type { AccountTable, Column } from "@cv/core/desks/account/useTable";
import { alertBand, alertBandSay, alertOf, autoBand, autoBandSay, autoRows, autoSay, bandSays, hearRows, levelOf, levelsFor, pushNo, quietWhy, reachOf, same, waySays } from "@cv/core/desks/account/table";
import { CHANNELS, CHANNEL_LABEL } from "@cv/core/lib/alert-channels";
import { LEVEL_LABEL } from "@cv/core/lib/ai-autonomy";
import { T } from "~/ui/bits";
import { SignInAgain } from "~/ui/sign-in-again";
import { Toggle } from "~/ui/toggle";
import { Tray } from "~/ui/tray";
import type { Cell } from "./Table";
import { Choice, Stairs } from "./parts";

interface Option {
  key: string;
  title: string;
  say: string | null;
  on: boolean;
  shut: boolean;
  /** For the team it was opened on, or for every one. */
  pick: (teamId: number | null) => void;
}

interface LevelTrayProps {
  table: AccountTable;
  /** The value that was touched, kept while the tray goes down. */
  cell: Cell | null;
  open: boolean;
  onClose: () => void;
  /** The address alerts go to where none was picked. */
  email: string | null;
  mayMove: boolean;
}

/** One value of the table, or a whole half of a team: what each level means, a touch to set it, and a switch that makes the touch count for every team. */
export function LevelTray({ table, cell, open, onClose, email, mayMove }: LevelTrayProps) {
  const [every, setEvery] = useState(false);
  const [waits, setWaits] = useState<(() => void) | null>(null);
  const teams = table.columns.filter((col) => !col.quiet);
  const column = teams.find((col) => col.teamId === cell?.teamId);
  if (!cell || !column) return null;
  const { say, options, note } = cell.half === "auto" ? autos(table, cell, every ? teams : [column]) : alerts(table, cell, every ? teams : [column], email);
  const pick = (option: Option) => {
    const go = () => {
      void selectionAsync();
      option.pick(every ? null : cell.teamId);
      onClose();
    };
    if (mayMove) go();
    else setWaits(() => go);
  };
  // A stair for each level above Off, whether the row has it or not
  const of: readonly string[] = cell.half === "auto" ? ["off", "act", "ai"] : CHANNELS;
  const title = every ? "Every team" : column.name;
  return (
    <Tray
      open={open}
      onClose={onClose}
      onClosed={() => {
        setEvery(false);
        setWaits(null);
      }}
      label={`${title}, ${say}`}
      head={
        <View accessible accessibilityRole="header" style={{ gap: 2, paddingVertical: 9 }}>
          <T size={20} face="display" lines={1} grows={1.15} fits={0.75}>{title}</T>
          <T size={14} ink="text2" lines={1} grows={1.2} fits={0.85}>{say}</T>
        </View>
      }
      foot={waits ? <SignInAgain open={open} then={waits} /> : undefined}
    >
      {note && !every ? <T size={14} ink="text2" style={{ lineHeight: 20, paddingHorizontal: 16, paddingVertical: 12 }}>{note}</T> : null}
      {options.map((option) => (
        <Choice key={option.key} title={option.title} say={option.say} on={option.on} shut={option.shut} lead={(on) => <Stairs step={of.indexOf(option.key)} of={of.length - 1} on={on} />} onPress={() => pick(option)} />
      ))}
      {teams.length > 1 ? <Toggle label="On every team" on={every} onChange={setEvery} /> : null}
    </Tray>
  );
}

function autos({ dime, setAuto }: AccountTable, cell: Cell & { half: "auto" }, teams: Column[]) {
  const first = teams[0]!.settings;
  const info = autoRows(dime).find((r) => r.row === cell.row);
  const value = same(teams.map(({ settings }) => (info ? levelOf(info.row, settings) : autoBand(settings))));
  const levels = info ? levelsFor(info, dime) : (["off", "act", ...(dime ? (["ai"] as const) : [])] as const);
  const says = info?.says ?? bandSays(dime);
  return {
    say: !info ? autoBandSay(dime, value) : teams.length > 1 ? info.label : autoSay(info, first),
    note: null,
    options: levels.map((level): Option => ({
      key: level,
      title: LEVEL_LABEL[level],
      say: info?.no?.[level] ?? says[level] ?? null,
      on: value === level,
      shut: info?.no?.[level] != null,
      pick: (teamId) => setAuto(teamId, cell.row, level),
    })),
  };
}

function alerts({ dime, push, setAlert }: AccountTable, cell: Cell & { half: "alert" }, teams: Column[], email: string | null) {
  const first = teams[0]!.settings;
  const info = hearRows(dime).find((r) => r.row === cell.row);
  const value = same(teams.map(({ settings }) => (info ? alertOf(info.row, settings).way : alertBand(settings))));
  const says = waySays(first, email, push.data);
  const no = pushNo(reachOf(push));
  return {
    say: !info ? alertBandSay(dime, value) : `${info.label}, ${teams.length > 1 ? info.sub : alertOf(info.row, first).of}`,
    note: info ? quietWhy(info.row, first) : null,
    options: CHANNELS.map((way): Option => {
      const shut = no != null && (way === "push" || way === "both");
      return { key: way, title: CHANNEL_LABEL[way], say: shut ? no : says[way], on: value === way, shut, pick: (teamId) => setAlert(teamId, cell.row, way) };
    }),
  };
}
