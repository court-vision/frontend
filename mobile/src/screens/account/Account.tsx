import { useState } from "react";
import { Alert, Image, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router, type Href } from "expo-router";
import Constants from "expo-constants";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@cv/core/platform/toast";
import { ACCOUNT, deskHref } from "@cv/core/desks/desk/routes";
import { useTable, type AccountSource } from "@cv/core/desks/account/useTable";
import { earlyLine, featuresLine } from "@cv/core/desks/account/table";
import { focusToSearch } from "@cv/core/lib/account";
import { setDemo } from "~/demo";
import { useLook } from "~/look";
import { signOut, useMayMove } from "~/session";
import { openOnSite } from "~/site";
import { T } from "~/ui/bits";
import { Note, Say } from "~/ui/page";
import { useGrounds, useTheme } from "~/ui/theme";
import { MODES } from "./Appearance";
import { LevelTray } from "./LevelTray";
import { Table, type Cell } from "./Table";
import { Foot } from "./parts";

const mark = require("../../../assets/mark.png") as number;

const page = (name: "early" | "dime" | "appearance" | "devices") => () => router.push(`${ACCOUNT.href}/${name}` as Href);

/** What runs by itself on each team and how you hear of it, in one table, and the account under it. */
export function AccountScreen({ source }: { source: AccountSource }) {
  const { c } = useTheme();
  const { page: ground } = useGrounds();
  const { width } = useWindowDimensions();
  const { demo } = source;
  const table = useTable(source);
  const { columns, base, features, dime } = table;
  const mayMove = useMayMove() || demo;
  const mode = useLook((s) => s.mode);
  const [phones, terminals] = [source.usePhones(), source.useTerminals()];
  const devices = phones.data && terminals.data ? phones.data.length + terminals.data.length : null;
  const [cell, setCell] = useState<Cell | null>(null);
  const [open, setOpen] = useState(false);
  const pick = (at: Cell) => {
    setCell(at);
    setOpen(true);
  };
  /** The website's Account: adding a team and an ESPN sign-in are still there. */
  const onSite = (search: string) => openOnSite(deskHref(`${ACCOUNT.href}${search ? `?${search}` : ""}`, demo));
  const settings = columns.filter((col) => !col.quiet).map((col) => col.settings);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ height: 58, paddingTop: 8, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14 }}>
        <Image source={mark} alt="" accessibilityIgnoresInvertColors style={{ width: 30, height: 30 }} />
        <View accessible accessibilityRole="header" style={{ flex: 1 }}><T size={15} face="medium" ink="text2" lines={1} grows={1.2}>Account</T></View>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={({ pressed }) => ({ height: 44, justifyContent: "center", paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}>
          <T size={16} face="semi" lines={1} grows={1.2}>Done</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {demo ? <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}><Note say="These are sample teams." door="Sign in" onPress={() => setDemo(false)} /></View> : null}

        {table.status === "error" ? (
          <Say title="Your settings could not be read" say={table.message} door="Try again" onPress={table.retry} />
        ) : table.status === "loading" ? (
          <Waiting />
        ) : columns.length ? (
          <Table table={table} width={width} onPick={pick} onAdd={() => onSite("add")} onSignIn={(col) => onSite(col.out ? focusToSearch({ kind: "connection", id: col.out.id }) : "")} />
        ) : (
          <Say title="No teams yet" say="Add an ESPN team on the website. What runs by itself on it, and how you hear of it, is set here." door="Add a team" onPress={() => onSite("add")} />
        )}

        <View style={{ borderTopWidth: columns.length ? 0 : 1, borderColor: ground.line }}>
          {base && settings.length ? <Foot title="How early" value={earlyLine(settings, base)} site={false} onPress={page("early")} /> : null}
          {features ? <Foot title="Dime" value={featuresLine(features)} site={false} onPress={page("dime")} /> : null}
          <Foot title="Appearance" value={MODES.find(([m]) => m === mode)![1]} site={false} onPress={page("appearance")} />
          <Foot title="Signed-in devices" value={devices == null ? null : String(devices)} site={false} onPress={page("devices")} />
          {demo ? null : <Foot title={source.me.data?.email ?? "Your account"} site onPress={() => onSite(focusToSearch({ kind: "account" }))} />}
          {demo ? null : <SignOut />}
        </View>
        <T size={12} ink="text3" style={{ textAlign: "center", paddingTop: 20 }}>Court Vision {Constants.expoConfig?.version}</T>
      </ScrollView>
      <LevelTray key={dime ? "dime" : "plain"} table={table} cell={cell} open={open} onClose={() => setOpen(false)} email={source.me.data?.email ?? null} mayMove={mayMove} />
    </View>
  );
}

/** Where the table will stand, while its reads are out. */
function Waiting() {
  const { c } = useTheme();
  const { page: ground } = useGrounds();
  return (
    <View accessible accessibilityLabel="Reading your settings" style={{ paddingTop: 64 }}>
      <View style={{ height: 48, backgroundColor: c.surface2 }} />
      {[92, 104, 98, 110, 84].map((wide) => (
        <View key={wide} style={{ height: 60, justifyContent: "center", paddingLeft: 14, borderBottomWidth: 1, borderColor: ground.line }}>
          <View style={{ width: wide, height: 13, borderRadius: 4, backgroundColor: c.surface2 }} />
        </View>
      ))}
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
  return <Foot title="Sign out" busy={busy} onPress={ask} />;
}
