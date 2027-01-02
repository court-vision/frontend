import { useEffect, useRef } from "react";
import { Stack, router, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import { ChakraPetch_600SemiBold } from "@expo-google-fonts/chakra-petch/600SemiBold";
import { Geist_400Regular } from "@expo-google-fonts/geist/400Regular";
import { Geist_500Medium } from "@expo-google-fonts/geist/500Medium";
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold";
import { GeistMono_400Regular } from "@expo-google-fonts/geist-mono/400Regular";
import { GeistMono_500Medium } from "@expo-google-fonts/geist-mono/500Medium";
import { GeistMono_600SemiBold } from "@expo-google-fonts/geist-mono/600SemiBold";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useAuth } from "@cv/core/platform/auth";
import { setPath } from "@cv/core/platform/page.native";
import { HOME_DESK } from "@cv/core/desks/desk/routes";
import { useDemo } from "~/demo";
import { useLookTheme } from "~/look";
import { Providers } from "~/providers";
import { openSession } from "~/session";
import { ThemeProvider, useTheme } from "~/ui/theme";
import { Toaster } from "~/ui/toast";
import { useNewerVersion } from "~/version";

void SplashScreen.preventAutoHideAsync();
void openSession();

export default function Root() {
  const [fonts, failed] = useFonts({ ChakraPetch_600SemiBold, Geist_400Regular, Geist_500Medium, Geist_600SemiBold, GeistMono_400Regular, GeistMono_500Medium, GeistMono_600SemiBold });
  const { isLoaded } = useAuth();
  const theme = useLookTheme();
  useNewerVersion();
  // Fonts that didn't load leave the phone's own: no reason to keep the app closed
  const ready = isLoaded && (fonts || failed != null);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider id={theme}>
        <Providers>
          <Screens />
          <Toaster />
        </Providers>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function Screens() {
  const { c, dark } = useTheme();
  const { isSignedIn } = useAuth();
  const demo = useDemo((s) => s.on);
  const inside = isSignedIn || demo;
  const path = usePathname();
  useEffect(() => setPath(path), [path]);
  // Signing in or out closes the screens of the other side. The way in (index) is asked too early to open the new ones
  const was = useRef(inside);
  useEffect(() => {
    if (was.current !== inside) router.replace(inside ? HOME_DESK : "/sign-in");
    was.current = inside;
  }, [inside]);
  return (
    <Stack screenOptions={{ headerShown: false, statusBarStyle: dark ? "light" : "dark", contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Protected guard={inside}>
        <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
        <Stack.Screen name="account" options={{ presentation: "modal" }} />
        {/* A draft covers the tabs. Its two sheets are pulled sideways, so the way back starts at the screen's edge only */}
        <Stack.Screen name="draft/new" options={{ fullScreenGestureEnabled: false }} />
        <Stack.Screen name="draft/[id]/index" options={{ fullScreenGestureEnabled: false }} />
        <Stack.Screen name="draft/[id]/recap" options={{ fullScreenGestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!inside}>
        <Stack.Screen name="sign-in" options={{ animation: "fade" }} />
      </Stack.Protected>
      <Stack.Screen name="index" options={{ animation: "none" }} />
    </Stack>
  );
}
