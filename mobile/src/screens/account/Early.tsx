import { useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { selectionAsync } from "expo-haptics";
import { useTable, type AccountSource } from "@cv/core/desks/account/useTable";
import { EARLY_MINUTES, alertMinutes, effectivePrefs } from "@cv/core/lib/account";
import { T } from "~/ui/bits";
import { Say } from "~/ui/page";
import { useTheme } from "~/ui/theme";
import { Tray } from "~/ui/tray";
import { Heading } from "./Appearance";
import { useGate } from "./gate";
import { Choice, Foot } from "./parts";

/** How long before the first game the lineup is set or its alert goes: for every team, and for one that has its own. */
export function EarlyScreen({ source }: { source: AccountSource }) {
  const { c } = useTheme();
  const { base, columns, setEarly, status, message, retry } = useTable(source);
  const { may, ask, door } = useGate(source.demo);
  const [teamId, setTeamId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  /** What waits for the tray to be gone: iOS shows one at a time, and signing in again has its own. */
  const next = useRef<(() => void) | null>(null);
  const teams = columns.filter((col) => !col.quiet);
  const own = (t: (typeof teams)[number]) => (t.settings.override?.has_override ? t.settings.override.alert_minutes_before : null);
  const team = teams.find((t) => t.teamId === teamId);
  const pick = (id: number | null, minutes: number | null) =>
    ask(() => {
      void selectionAsync();
      setEarly(id, minutes);
    });
  const choose = (id: number, minutes: number | null) => {
    if (may) pick(id, minutes);
    else next.current = () => pick(id, minutes);
    setOpen(false);
  };
  if (!base || status !== "ready") {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {status === "error" ? <Say title="Your settings could not be read" say={message} door="Try again" onPress={retry} /> : <T size={15} ink="text2" style={{ padding: 16 }}>Reading…</T>}
      </View>
    );
  }
  const all = alertMinutes(base);
  return (
    <>
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}>
        <T size={15} ink="text2" style={{ lineHeight: 21, paddingHorizontal: 16, paddingTop: 6 }}>Lineups are set, and lineup alerts go out, this long before the first game of the day.</T>
        <Heading>Every team</Heading>
        {EARLY_MINUTES.map((m) => <Choice key={m} title={`${m} min`} on={all === m} onPress={() => pick(null, m)} />)}
        {teams.length > 1 || teams.some((t) => own(t) != null) ? (
          <>
            <Heading>One team</Heading>
            {teams.map((t) => (
              <Foot
                key={t.teamId}
                title={t.name}
                value={own(t) != null ? `${alertMinutes(effectivePrefs(base, t.settings.override))} min` : "Like every team"}
                site={false}
                inset={16}
                onPress={() => {
                  setTeamId(t.teamId);
                  setOpen(true);
                }}
              />
            ))}
          </>
        ) : null}
      </ScrollView>
      {team ? (
        <Tray
          open={open}
          onClose={() => setOpen(false)}
          onClosed={() => {
            next.current?.();
            next.current = null;
          }}
          label={`${team.name}, how early`}
          head={
            <View accessible accessibilityRole="header" style={{ gap: 2, paddingVertical: 9 }}>
              <T size={20} face="display" lines={1} grows={1.15} fits={0.75}>{team.name}</T>
              <T size={14} ink="text2" lines={1} grows={1.2}>Before the first game</T>
            </View>
          }
        >
          {[null, ...EARLY_MINUTES].map((m) => (
            <Choice key={m ?? "all"} title={m == null ? `Like every team, ${all} min` : `${m} min`} on={own(team) === m} onPress={() => choose(team.teamId, m)} />
          ))}
        </Tray>
      ) : null}
      {door}
    </>
  );
}
