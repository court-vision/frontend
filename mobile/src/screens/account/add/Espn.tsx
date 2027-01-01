import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { ACCOUNT_DESK } from "@cv/core/desks/desk/routes";
import { signInRefused } from "@cv/core/desks/account/found";
import { connectionForTeam, connectionTitle, focusToSearch } from "@cv/core/lib/account";
import type { EspnCookies } from "@cv/core/lib/espn-cookies";
import { toast } from "@cv/core/platform/toast";
import { openOnSite } from "~/site";
import { T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { Say } from "~/ui/page";
import { useGrounds, useTheme } from "~/ui/theme";
import { ESPN_SIGN_IN, WATCH_SIGN_IN, goesTo, signedIn } from "./espn-page";
import { toAccount, toFound } from "./go";
import type { AddingPage } from "./with-adding";

/** ESPN's page has left its sign-in: this long for what it left behind to come, and then it was closed. */
const LEFT_MS = 1500;

type At = { is: "page" } | { is: "asking" } | { is: "refused"; say: string; again: boolean } | { is: "unopened" };

/**
 * ESPN's own sign-in page. What ESPN gives back for it goes to our server, which asks ESPN about it and keeps it encrypted.
 * Nothing of it stays on the phone: the page keeps its cookies to itself (`incognito`) and they go with it.
 */
export function EspnScreen({ adding, accounts, team }: AddingPage & { team: number | null }) {
  const { c } = useTheme();
  const { them, page } = useGrounds();
  const under = useSafeAreaInsets().bottom;
  const ended = team != null && accounts.data ? connectionForTeam(accounts.data, team) : null;
  const [at, setAt] = useState<At>({ is: "page" });
  const [visit, setVisit] = useState(0);
  const [drawn, setDrawn] = useState(false);
  // ESPN's page is read once: a second word from it is about the same sign-in
  const taken = useRef<EspnCookies | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = useRef(true);
  const stay = () => {
    if (leaving.current) clearTimeout(leaving.current);
    leaving.current = null;
  };
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      stay();
    };
  }, []);

  const ask = async (found: EspnCookies) => {
    setAt({ is: "asking" });
    try {
      const { connection } = await adding.connectEspn({ espn_s2: found.s2, swid: found.swid });
      if (!open.current) return;
      if (!ended) return toFound(connection.id, true);
      if (connection.id === ended.id) toast.success("You are signed in to ESPN again");
      else toast.warning("That was another ESPN account", { description: `This team goes by the ${connectionTitle(ended)}.` });
      toAccount();
    } catch (error) {
      if (!open.current) return;
      const refused = signInRefused(error);
      if (refused.again) {
        // ESPN's page may have left its sign-in just before: that closes nothing any more
        stay();
        taken.current = null;
      }
      setAt({ is: "refused", ...refused });
    }
  };
  const take = (found: EspnCookies | null) => {
    if (!found || taken.current) return;
    taken.current = found;
    void ask(found);
  };
  const again = () => {
    if (taken.current) return void ask(taken.current);
    stay();
    setDrawn(false);
    setVisit((n) => n + 1);
    setAt({ is: "page" });
  };
  const goes = (url: string): boolean => {
    const to = goesTo(url);
    if (to === "out") void Linking.openURL(url).catch(() => {});
    if (to === "leaves") leaving.current ??= setTimeout(() => open.current && !taken.current && router.back(), LEFT_MS);
    return to === "stays";
  };

  // A team's sign-in is renewed where it was, so whose it is has to be known first
  if (team != null && !accounts.data) {
    return (
      <Page>
        {accounts.loading ? (
          <ActivityIndicator color={c.text3} accessibilityLabel="Reading your accounts" style={{ paddingVertical: 110 }} />
        ) : (
          <Say title="Your accounts could not be read" say={accounts.error} door="Try again" onPress={accounts.refetch} />
        )}
      </Page>
    );
  }
  if (ended?.provider === "yahoo") {
    return <Page><Say title="Yahoo signs in on the website" say="The app can't open Yahoo's sign-in yet." door="Open the website" onPress={() => openOnSite(`${ACCOUNT_DESK}?${focusToSearch({ kind: "connection", id: ended.id })}`)} /></Page>;
  }
  if (at.is === "asking") {
    return (
      <Page>
        <View accessible accessibilityLabel="Asking ESPN for your teams" style={{ alignItems: "center", gap: 16, paddingVertical: 110 }}>
          <ActivityIndicator color={c.text3} />
          <T size={16} ink="text2">Asking ESPN for your teams…</T>
        </View>
      </Page>
    );
  }
  if (at.is !== "page") return <Page><Say title={at.is === "unopened" ? "ESPN's page didn't open" : at.again ? "You aren't signed in to ESPN" : "That didn't go through"} say={at.is === "unopened" ? "Check the phone's connection." : at.say} door="Try again" onPress={again} /></Page>;
  if (adding.demo) {
    return (
      <Page>
        <View style={{ gap: 18, padding: 20, paddingTop: 72 }}>
          <T size={16} ink="text2" style={{ textAlign: "center", lineHeight: 23 }}>ESPN&apos;s own sign-in page opens here. The sample account needs none.</T>
          <MainButton wide onPress={() => take({ s2: "sample", swid: "{00000000-0000-0000-0000-00000000E5F6}" })}>Go on</MainButton>
        </View>
      </Page>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <WebView
          key={visit}
          testID="espn-page"
          source={{ uri: ESPN_SIGN_IN }}
          incognito
          originWhitelist={["*"]}
          injectedJavaScriptBeforeContentLoaded={WATCH_SIGN_IN}
          onMessage={({ nativeEvent }) => take(signedIn(nativeEvent))}
          // What a frame in the page opens is the page's business: its sign-in form is one
          onShouldStartLoadWithRequest={(r) => r.isTopFrame === false || goes(r.url)}
          onOpenWindow={({ nativeEvent }) => void goes(nativeEvent.targetUrl)}
          onLoadEnd={() => setDrawn(true)}
          onError={() => setAt({ is: "unopened" })}
          onContentProcessDidTerminate={again}
          allowsLinkPreview={false}
        />
        {drawn ? null : <ActivityIndicator color="#45474c" accessibilityLabel="Opening ESPN's page" style={{ position: "absolute", inset: 0 }} />}
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: under + 14, backgroundColor: them.bg, borderTopWidth: 1, borderColor: page.line }}>
        <T size={15} style={{ color: them.ink, lineHeight: 20 }}>This closes by itself when you&apos;re in. Your password goes to ESPN alone.</T>
      </View>
    </View>
  );
}

const Page = ({ children }: { children: React.ReactNode }) => <View style={{ flex: 1, backgroundColor: useTheme().c.bg }}>{children}</View>;
