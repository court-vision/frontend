import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { YAHOO_SOON, connectionTitle, usableConnections } from "@cv/core/lib/account";
import { Icon, T } from "~/ui/bits";
import { useGrounds, useTheme } from "~/ui/theme";
import { toEspn, toFound, toLeague } from "./go";
import type { AddingPage } from "./with-adding";

/** The ways to add a team: ESPN's sign-in, or the account that is signed in already, a public league, and Yahoo one day. */
export function AddScreen({ accounts }: AddingPage) {
  const { c } = useTheme();
  const { you } = useGrounds();
  const [first, ...rest] = usableConnections(accounts.data ?? [], "espn");
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}>
      <View style={{ minHeight: 196, backgroundColor: you.bg, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 24 }}>
        <View accessible accessibilityRole="header"><T size={26} face="display" style={{ color: you.ink }}>ESPN</T></View>
        {accounts.loading ? (
          <ActivityIndicator color={you.ink2} accessibilityLabel="Reading your accounts" style={{ flex: 1 }} />
        ) : (
          <>
            <T size={16} style={{ color: you.ink, lineHeight: 22, marginTop: 8, marginBottom: 20 }}>
              {first ? "You are signed in. Pick from the teams on your account." : accounts.data ? "Sign in once, on ESPN's own page. Every team on that account comes with it." : "Your accounts could not be read."}
            </T>
            <Main onPress={() => (first ? toFound(first.id) : accounts.data ? toEspn() : accounts.refetch())}>{first ? "Pick teams" : accounts.data ? "Sign in to ESPN" : "Try again"}</Main>
          </>
        )}
      </View>
      {rest.map((a) => <Way key={a.id} title={connectionTitle(a)} say={`signed in, ${a.teams.length} ${a.teams.length === 1 ? "team" : "teams"} here`} onPress={() => toFound(a.id)} />)}
      {first ? <Way title="Another ESPN account" say="sign in to it on ESPN's own page" onPress={() => toEspn()} /> : null}
      <Way title="A public league" say="by its number, no sign-in" onPress={toLeague} />
      <Way title="Yahoo" say="on its way" hint={YAHOO_SOON} aside={<Soon />} />
    </ScrollView>
  );
}

/** The thing to press on your ground, where the theme's own button would be the ground itself. */
function Main({ children, onPress }: { children: string; onPress: () => void }) {
  const { c } = useTheme();
  const { you } = useGrounds();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingRight: 3, paddingBottom: 3 }}>
      {({ pressed }) => (
        <>
          <View style={{ position: "absolute", left: 3, top: 3, right: 0, bottom: 0, borderRadius: 9 * c.round, backgroundColor: you.ink2, opacity: 0.5 }} />
          <View style={{ minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 9 * c.round, backgroundColor: you.ink, transform: pressed ? [{ translateX: 3 }, { translateY: 3 }] : [] }}>
            <T size={17} face="semi" lines={1} grows={1.2} style={{ color: you.bg }}>{children}</T>
          </View>
        </>
      )}
    </Pressable>
  );
}

function Way({ title, say, hint, aside, onPress }: { title: string; say: string; hint?: string; aside?: ReactNode; onPress?: () => void }) {
  const { page } = useGrounds();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${say}`}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 74, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: page.line, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flex: 1, gap: 3 }}>
        <T size={16} face="semi" ink={onPress ? "text" : "text2"} lines={1}>{title}</T>
        <T size={13.5} ink="text2" lines={2}>{say}</T>
      </View>
      {aside ?? <Icon name="chevron.right" size={13} ink="text3" />}
    </Pressable>
  );
}

function Soon() {
  const { c } = useTheme();
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 5 * c.round, borderWidth: 1, borderStyle: "dashed", borderColor: c.text3 }}>
      <T size={11} face="monoMed" ink="text2" grows={1.1}>SOON</T>
    </View>
  );
}
