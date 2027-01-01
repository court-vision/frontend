import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Image, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "@cv/core/lib/api-error";
import { setDemo } from "~/demo";
import { signIn, useKeyEnded } from "~/session";
import { Btn, T } from "~/ui/bits";
import { useTheme } from "~/ui/theme";

const mark = require("../../assets/mark.png") as number;

/** The first screen, signed out: sign in on the website's page, or look around on sample teams. */
export function SignInScreen() {
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const ended = useKeyEnded((s) => s.ended);
  const [failed, setFailed] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await signIn(queryClient);
    } catch (error) {
      setFailed(userMessage(error, "That didn't go through. Try again."));
    }
    setBusy(false);
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top, paddingBottom: inset.bottom + 20, paddingHorizontal: 24 }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 14 }}>
        <Image source={mark} alt="" accessibilityIgnoresInvertColors style={{ width: 104, height: 104 }} />
        <T size={30} face="display">COURTVISION</T>
        <T size={16} ink="text2" style={{ textAlign: "center", lineHeight: 23, maxWidth: 300 }}>Every fantasy team you manage, what needs you tonight, and the scores as they change.</T>
      </View>
      <View style={{ gap: 10 }}>
        {failed ? <T size={14} ink="down" style={{ textAlign: "center" }}>{failed}</T> : null}
        {ended && !failed ? <T size={14} ink="text2" style={{ textAlign: "center" }}>This iPhone was signed out. Sign in to see your teams.</T> : null}
        <Btn primary large busy={busy} onPress={() => void start()}>Sign in</Btn>
        <Btn large onPress={() => setDemo(true)}>Look around with sample teams</Btn>
      </View>
    </View>
  );
}
