import { useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import { ACCOUNT } from "@cv/core/desks/desk/routes";
import { DESK_THEMES, themePair } from "@cv/core/desks/desk/themes";
import { appKeys } from "@cv/core/hooks/useAppSignIn";
import { whoIsSignedIn } from "@cv/core/lib/generated/calls";
import { setDemo } from "~/demo";
import { useLook, type LookMode } from "~/look";
import { signOut } from "~/session";
import { openOnSite } from "~/site";
import { Btn, Card, Icon, Label, Rule, Segments, T } from "~/ui/bits";
import { useTheme } from "~/ui/theme";
import { THEMES } from "~/ui/themes.generated";

const MODES: readonly (readonly [LookMode, string])[] = [["system", "Automatic"], ["light", "Light"], ["dark", "Dark"]];
const PAIRS = DESK_THEMES.filter((t) => t.scheme === "light");

/** Who is signed in, how the app looks, and the way out. */
export function AccountScreen() {
  const { c } = useTheme();
  const { isSignedIn, getToken, userId } = useAuth();
  const { mode, light } = useLook();
  const me = useQuery({ queryKey: [...appKeys.all, "me", userId], queryFn: ({ signal }) => whoIsSignedIn({ getToken, signal }), enabled: isSignedIn, meta: { toast: false } });
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 24 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 6 }}>
        <T size={26} face="display">Account</T>
        <Btn onPress={() => router.back()}>Done</Btn>
      </View>

      {isSignedIn ? (
        <Block title="Signed in">
          <Card>
            <View accessible style={{ padding: 14, gap: 3 }}>
              <T size={15.5} face="medium">{me.data?.email ?? (me.isError ? "Your account" : "…")}</T>
              {me.data ? <T size={13} ink="text2">This phone is {me.data.name} on your account</T> : null}
            </View>
            <Rule />
            <Line onPress={() => openOnSite(ACCOUNT.href)}>Teams, alerts and signed-in devices</Line>
          </Card>
        </Block>
      ) : null}

      <Block title="Appearance">
        <Segments value={mode} onChange={(to) => useLook.setState({ mode: to })} of={MODES} />
        <Card>
          {PAIRS.map((t, i) => {
            const picked = t.id === light;
            return (
              <View key={t.id}>
                {i ? <Rule /> : null}
                <Pressable accessibilityRole="radio" accessibilityState={{ checked: picked }} onPress={() => useLook.setState({ light: t.id })} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ flexDirection: "row" }}>
                    <Swatch id={t.id} />
                    <Swatch id={themePair(t.id)} over />
                  </View>
                  <T size={15} face={picked ? "medium" : "sans"} style={{ flex: 1 }}>{t.id === "neutral-light" ? "Neutral" : `${t.label} and ${DESK_THEMES.find((d) => d.id === t.pair)!.label}`}</T>
                  {picked ? <Icon name="checkmark" size={15} ink="text" /> : null}
                </Pressable>
              </View>
            );
          })}
        </Card>
      </Block>

      {isSignedIn ? <SignOut /> : <Btn primary large onPress={() => setDemo(false)}>Sign in</Btn>}
      <T size={12} ink="text3" style={{ textAlign: "center" }}>Court Vision {Constants.expoConfig?.version}</T>
    </ScrollView>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 9 }}>
      <View accessible accessibilityRole="header" style={{ paddingHorizontal: 2 }}><Label>{title}</Label></View>
      {children}
    </View>
  );
}

function Line({ children, onPress }: { children: ReactNode; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", minHeight: 48, paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}>
      <T size={15} style={{ flex: 1 }}>{children}</T>
      <Icon name="arrow.up.right" size={13} ink="text3" />
    </Pressable>
  );
}

/** A theme as a drop of its own colours: its ground, ringed, with its accent inside. */
function Swatch({ id, over }: { id: keyof typeof THEMES; over?: boolean }) {
  const { c } = useTheme();
  const of = THEMES[id];
  return (
    <View style={{ width: 26, height: 26, borderRadius: 13, marginLeft: over ? -8 : 0, alignItems: "center", justifyContent: "center", backgroundColor: of.bg, borderWidth: 1, borderColor: c.line2 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: of.accent }} />
    </View>
  );
}

function SignOut() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const leave = async () => {
    setBusy(true);
    if (!(await signOut(client))) toast.warning("Signed out here", { description: "The server couldn't be told. Sign this phone out on the website's Account page too." });
  };
  const ask = () =>
    Alert.alert("Sign out of this iPhone?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void leave() },
    ]);
  return <Btn large busy={busy} onPress={ask}>Sign out</Btn>;
}
