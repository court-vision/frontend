import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { foundSay, foundTeams, type FoundTeam } from "@cv/core/desks/account/found";
import { accountTeamRequest } from "@cv/core/lib/account";
import { userMessage } from "@cv/core/lib/api-error";
import { toast } from "@cv/core/platform/toast";
import { Icon, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { Say } from "~/ui/page";
import { useGrounds, useTheme } from "~/ui/theme";
import { Format } from "./Format";
import { toAccount, toEspn, toLeague } from "./go";
import type { AddingPage } from "./with-adding";

const OFF = 3;

/** The teams ESPN lists on a connected account. Those of this season are ticked; what is here already says so. */
export function FoundScreen({ adding, connection }: AddingPage & { connection: number | null }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const under = useSafeAreaInsets().bottom;
  const list = adding.useAccountTeams(connection);
  const listed = useMemo(() => foundTeams(list.data ?? [], adding.seasonKey), [list.data, adding.seasonKey]);
  // Kept as it stood once teams are being added: each one that goes in would move the rows under the finger
  const [kept, setKept] = useState<FoundTeam[] | null>(null);
  const rows = kept ?? listed;
  const [picks, setPicks] = useState<Readonly<Record<string, boolean>>>({});
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState<Readonly<Record<string, string>>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const isHere = (r: FoundTeam) => r.here || added.has(r.key);
  const isOn = (r: FoundTeam) => !isHere(r) && (picks[r.key] ?? r.wanted);
  const on = rows.filter(isOn);
  const add = async () => {
    if (connection == null) return;
    setKept(rows);
    setFailed({});
    let missed = 0;
    // One after another: each asks ESPN for a league
    for (const { key, team } of on) {
      setBusy(key);
      try {
        await adding.addTeam(accountTeamRequest(team, connection));
        setAdded((was) => new Set(was).add(key));
      } catch (error) {
        missed++;
        setFailed((was) => ({ ...was, [key]: userMessage(error, "It wasn't added. Try again.") }));
      }
      if (!open.current) return;
    }
    setBusy(null);
    if (missed) return;
    toast.success(on.length === 1 ? `${on[0].team.team_name} is here` : `${on.length} teams added`);
    toAccount();
  };

  if (connection == null) return <Blank><Say title="No account is picked" say={null} door="Sign in to ESPN" onPress={() => toEspn()} /></Blank>;
  if (!rows.length) {
    return (
      <Blank>
        {list.loading ? (
          <ActivityIndicator color={c.text3} accessibilityLabel="Reading your teams" style={{ paddingVertical: 110 }} />
        ) : list.error ? (
          <Say title="Your teams could not be read" say={list.error} door="Try again" onPress={list.refetch} />
        ) : (
          <Say title="No basketball team on this account" say="ESPN lists none. A league it doesn't list can be added by its number." door="Add it by its number" onPress={toLeague} />
        )}
      </Blank>
    );
  }
  const say = foundSay(rows.map((r) => ({ ...r, here: isHere(r) })));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}>
        <View accessible accessibilityRole="header" style={{ minHeight: 66, justifyContent: "center", gap: 3, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: you.bg }}>
          <T size={18} face="semi" lines={1} style={{ color: you.ink }}>{say.title}</T>
          <T size={13} lines={1} style={{ color: you.ink2 }}>{say.sub}</T>
        </View>
        {rows.map((r) => <Row key={r.key} row={r} here={isHere(r)} on={isOn(r)} busy={busy === r.key} shut={busy != null} failed={failed[r.key]} onPress={() => setPicks((was) => ({ ...was, [r.key]: !isOn(r) }))} />)}
      </ScrollView>
      <View style={{ paddingLeft: 16, paddingRight: 16 - OFF, paddingTop: 10, paddingBottom: under + 14 }}>
        {on.length || busy ? (
          <MainButton wide busy={busy != null} onPress={() => void add()}>{busy ? "Adding…" : `Add ${on.length} ${on.length === 1 ? "team" : "teams"}`}</MainButton>
        ) : (
          <MainButton wide onPress={toAccount}>Done</MainButton>
        )}
      </View>
    </View>
  );
}

const Blank = ({ children }: { children: React.ReactNode }) => <View style={{ flex: 1, backgroundColor: useTheme().c.bg }}>{children}</View>;

interface RowProps {
  row: FoundTeam;
  here: boolean;
  on: boolean;
  /** It is being added. */
  busy: boolean;
  /** Teams are being added: nothing is ticked now. */
  shut: boolean;
  failed?: string;
  onPress: () => void;
}

function Row({ row, here, on, busy, shut, failed, onPress }: RowProps) {
  const { c } = useTheme();
  const { you, page } = useGrounds();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={[row.team.team_name, row.sub, failed].filter(Boolean).join(", ")}
      accessibilityValue={here ? { text: "here already" } : undefined}
      accessibilityState={{ checked: here || on, disabled: here || shut, busy }}
      disabled={here || shut}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "stretch", minHeight: 64, borderBottomWidth: 1, borderColor: page.line }}
    >
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 11, paddingLeft: 10, paddingRight: 8, paddingVertical: 9 }}>
        <Format soft={here}>{row.format}</Format>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={17} face="display" ink={here ? "text2" : "text"} lines={1} grows={1.2}>{row.team.team_name}</T>
          <T size={12.5} ink={failed ? "down" : "text2"} lines={failed ? 3 : 1} grows={1.2}>{failed ?? row.sub}</T>
        </View>
      </View>
      <View style={{ width: 76, alignItems: "center", justifyContent: "center", backgroundColor: on ? you.bg : here ? "transparent" : c.surface2 }}>
        {busy ? <ActivityIndicator color={on ? you.ink : c.text3} /> : here ? <T size={13} ink="text2" grows={1.1}>Added</T> : <Icon name={on ? "checkmark" : "plus"} size={on ? 19 : 15} color={on ? you.ink : c.text2} />}
      </View>
    </Pressable>
  );
}
