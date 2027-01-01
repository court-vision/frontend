import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from "react-native";
import { leagueRefused } from "@cv/core/desks/account/found";
import { espnSeasonId } from "@cv/core/lib/account";
import { userMessage } from "@cv/core/lib/api-error";
import { readEspnLink } from "@cv/core/lib/espn-link";
import { lookAtLeague } from "@cv/core/lib/generated/calls";
import { toast } from "@cv/core/platform/toast";
import type { GuestLeague } from "@cv/core/types/generated/api";
import { Btn, Icon, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { FACE, useGrounds, useTheme } from "~/ui/theme";
import { toAccount, toEspn } from "./go";
import { useOpen } from "./open";
import type { AddingPage } from "./with-adding";

/** A public league by its number, or by a link to it: ESPN shows its teams to anybody, and its person says which is theirs. */
export function LeagueScreen({ adding }: AddingPage) {
  const { c } = useTheme();
  const { you, page } = useGrounds();
  const [typed, setTyped] = useState("");
  const [league, setLeague] = useState<GuestLeague | null>(null);
  /** The team a pasted link was of: it stands first. */
  const [linked, setLinked] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | "look" | null>(null);
  const [refused, setRefused] = useState<{ say: string; signIn: boolean } | null>(null);
  const open = useOpen();

  const look = async () => {
    if (busy != null || !typed.trim()) return;
    const link = readEspnLink(typed);
    setLeague(null);
    // Its words for "that needs an account" are for somebody who has none
    if (!link.ok) return setRefused({ say: link.account ? "Only ESPN basketball leagues can be added for now." : link.why, signIn: false });
    setRefused(null);
    setBusy("look");
    try {
      const found = await lookAtLeague({ path: { league_id: link.leagueId } });
      setLinked(link.teamId);
      setLeague(found);
    } catch (error) {
      setRefused(leagueRefused(error));
    }
    setBusy(null);
  };
  const add = async (of: GuestLeague, team: GuestLeague["teams"][number]) => {
    setRefused(null);
    setBusy(team.espn_team_id);
    try {
      await adding.addTeam({ provider: "espn", sport: "nba", league_id: of.league_id, league_name: of.name, team_name: team.name, year: espnSeasonId(adding.seasonKey) });
      if (!open.current) return;
      toast.success(`${team.name} is here`);
      toAccount();
    } catch (error) {
      setRefused({ say: userMessage(error, "It wasn't added. Try again."), signIn: false });
    }
    setBusy(null);
  };
  const teams = league && [...league.teams].sort((a, b) => Number(b.espn_team_id === linked) - Number(a.espn_team_id === linked));
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: 12, paddingBottom: 40 }}>
      <View style={{ gap: 12, paddingHorizontal: 16, paddingBottom: 20 }}>
        <TextInput
          accessibilityLabel="The league's number, or a link to it"
          value={typed}
          onChangeText={setTyped}
          onSubmitEditing={() => void look()}
          placeholder="League number or link"
          placeholderTextColor={c.text3}
          autoFocus
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          returnKeyType="go"
          maxFontSizeMultiplier={1.35}
          style={{ height: 50, paddingHorizontal: 14, borderRadius: 10 * c.round, borderWidth: 1, borderColor: c.line2, backgroundColor: c.surface2, fontFamily: FACE.sans, fontSize: 17, color: c.text }}
        />
        <T size={13.5} ink="text2" style={{ lineHeight: 19 }}>The number after leagueId= in its address on ESPN. Without a sign-in Court Vision can read the team, and not make moves for it.</T>
        {refused ? <T size={14.5} ink="down" style={{ lineHeight: 20 }}>{refused.say}</T> : null}
        {refused?.signIn ? <View style={{ alignItems: "flex-start" }}><Btn onPress={() => toEspn()}>Sign in to ESPN</Btn></View> : null}
        {teams ? null : <MainButton wide busy={busy === "look"} onPress={() => void look()}>{busy === "look" ? "Asking ESPN…" : "Find the league"}</MainButton>}
      </View>
      {teams ? (
        <>
          <View accessible accessibilityRole="header" style={{ minHeight: 66, justifyContent: "center", gap: 3, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: you.bg }}>
            <T size={18} face="semi" lines={1} style={{ color: you.ink }}>Which team is yours?</T>
            <T size={13} lines={1} style={{ color: you.ink2 }}>{league!.name}</T>
          </View>
          {teams.map((t) => (
            <Pressable
              key={t.espn_team_id}
              accessibilityRole="button"
              accessibilityState={{ disabled: busy != null, busy: busy === t.espn_team_id }}
              disabled={busy != null}
              onPress={() => void add(league!, t)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 14, borderBottomWidth: 1, borderColor: page.line, backgroundColor: pressed ? c.surface2 : "transparent", opacity: busy != null && busy !== t.espn_team_id ? 0.5 : 1 })}
            >
              <T size={17} face="display" lines={1} grows={1.2} style={{ flex: 1 }}>{t.name}</T>
              {busy === t.espn_team_id ? <ActivityIndicator color={c.text3} /> : <Icon name="plus" size={15} ink="text2" />}
            </Pressable>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}
