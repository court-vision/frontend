import { useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import type { AccountSource } from "@cv/core/desks/account/useTable";
import type { Loaded } from "@cv/core/desks/account/model";
import { useNow } from "@cv/core/hooks/useNow";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { userMessage } from "@cv/core/lib/api-error";
import { deviceSub } from "@cv/core/lib/cv";
import { toast } from "@cv/core/platform/toast";
import type { SignedInDevice } from "@cv/core/types/cv";
import { Btn, T } from "~/ui/bits";
import { useGrounds, useTheme } from "~/ui/theme";
import { Heading } from "./Appearance";
import { useGate } from "./gate";

/** The phones and terminals signed in to the account, each to be signed out from here. */
export function DevicesScreen({ source }: { source: AccountSource }) {
  const { c } = useTheme();
  const { ask, door } = useGate(source.demo);
  const me = source.me.data;
  const [phones, terminals] = [source.usePhones(), source.useTerminals()];
  const here = phones.data?.find((p) => me && p.name === me.name && Date.parse(p.signed_in_at) === Date.parse(me.signedInAt))?.id ?? null;
  return (
    <>
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}>
        <Group title="Phones" none="No phone is signed in." devices={phones} here={here} ask={ask} onSignOut={source.revokePhone} />
        <Group title="Terminals" none="No terminal is signed in." devices={terminals} here={null} ask={ask} onSignOut={source.revokeTerminal} />
      </ScrollView>
      {door}
    </>
  );
}

interface GroupProps {
  title: string;
  none: string;
  devices: Loaded<SignedInDevice[]>;
  /** This phone, which signs out on Account itself. */
  here: number | null;
  ask: (go: () => void) => void;
  onSignOut: (id: number) => Promise<unknown>;
}

function Group({ title, none, devices, here, ask, onSignOut }: GroupProps) {
  const { page } = useGrounds();
  const now = useNow(30_000);
  const tz = useViewerZone();
  const [busy, setBusy] = useState<number | null>(null);
  const leave = async (d: SignedInDevice) => {
    setBusy(d.id);
    await onSignOut(d.id).catch((error: unknown) => toast.error(`${d.name} is still signed in`, { description: userMessage(error, "Try again in a moment.") }));
    setBusy(null);
  };
  const sure = (d: SignedInDevice) =>
    ask(() =>
      Alert.alert(`Sign out ${d.name}?`, undefined, [
        { text: "Cancel", style: "cancel" },
        { text: "Sign out", style: "destructive", onPress: () => void leave(d) },
      ])
    );
  return (
    <>
      <Heading>{title}</Heading>
      {devices.data?.length ? (
        devices.data.map((d) => (
          <View key={d.id} style={{ flexDirection: "row", alignItems: "center", minHeight: 62, paddingLeft: 16, borderBottomWidth: 1, borderColor: page.line }}>
            <View accessible style={{ flex: 1, gap: 2 }}>
              <T size={16} face="semi" lines={1}>{d.name}</T>
              <T size={14} ink="text2" lines={2}>{d.id === here ? "This phone" : deviceSub(d, now, tz)}</T>
            </View>
            {d.id === here ? null : (
              <Pressable accessibilityRole="button" accessibilityLabel={`Sign out ${d.name}`} disabled={busy != null} onPress={() => sure(d)} style={({ pressed }) => ({ height: 62, justifyContent: "center", paddingHorizontal: 16, opacity: pressed || busy === d.id ? 0.5 : 1 })}>
                <T size={15} face="semi" ink="down" grows={1.2}>{busy === d.id ? "Signing out…" : "Sign out"}</T>
              </Pressable>
            )}
          </View>
        ))
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 62, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: page.line }}>
          <T size={15} ink="text2" style={{ flex: 1 }}>{devices.loading ? "Reading…" : (devices.error ?? none)}</T>
          {devices.error ? <Btn onPress={devices.refetch}>Try again</Btn> : null}
        </View>
      )}
    </>
  );
}
