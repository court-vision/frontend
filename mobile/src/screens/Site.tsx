import { useRef, useState } from "react";
import { Linking, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { HOME_DESK, SCOUT_DESK, deskOf } from "@cv/core/desks/desk/routes";
import { SITE, openOnSite } from "~/site";
import { Btn, T } from "~/ui/bits";
import { useTheme } from "~/ui/theme";

/** The desks the app has a screen of its own for: a link to one opens that, not the page. */
const OURS = new Set(["home", "week", "ai", "account"]);

/**
 * A page of the website inside the app, in the app's theme and without the page's own tabs (its styles leave
 * them out under `data-in-app`, src/components/desk/desk.module.css). It is read signed out: only for a desk that needs no account.
 */
export function Site({ path }: { path: string }) {
  const { id, c } = useTheme();
  const top = useSafeAreaInsets().top;
  const view = useRef<WebView<object>>(null);
  const [failed, setFailed] = useState(false);
  const kept = JSON.stringify(JSON.stringify({ state: { theme: id }, version: 1 }));
  /** Where a link goes. True when the page itself opens it. */
  const stays = (url: string): boolean => {
    if (!url.startsWith(`${SITE}/`)) {
      if (/^https?:/.test(url)) void Linking.openURL(url);
      return url === "about:blank";
    }
    const to = url.slice(SITE.length);
    const desk = deskOf(to.split(/[?#]/)[0]);
    if (desk === "scout") return true;
    if (to === "/" || (desk && OURS.has(desk))) router.navigate((to === "/" ? HOME_DESK : to) as Href);
    else openOnSite(to);
    return false;
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: top }}>
      <WebView
        // A theme is read as the page loads, so another one loads it again
        key={id}
        ref={view}
        source={{ uri: `${SITE}${path}` }}
        style={{ flex: 1, backgroundColor: c.bg }}
        injectedJavaScriptBeforeContentLoaded={`try{localStorage.setItem("cv.desk.theme",${kept})}catch(e){}document.documentElement.dataset.inApp="";true;`}
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={(r) => r.isTopFrame === false || stays(r.url)}
        // The page moves between desks without loading: caught after, and put back
        onNavigationStateChange={(at) => {
          if (at.url.startsWith(`${SITE}/`) && !at.url.startsWith(`${SITE}${SCOUT_DESK}`) && !stays(at.url)) view.current?.goBack();
        }}
        onError={() => setFailed(true)}
        onLoad={() => setFailed(false)}
        allowsBackForwardNavigationGestures
      />
      {failed ? (
        <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", gap: 14, backgroundColor: c.bg }}>
          <T size={16} ink="text2">Scout couldn&apos;t be opened.</T>
          <Btn onPress={() => view.current?.reload()}>Try again</Btn>
        </View>
      ) : null}
    </View>
  );
}
