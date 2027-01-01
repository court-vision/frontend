import { useLayoutEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { userMessage } from "@cv/core/lib/api-error";
import { currentSession } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import { canSignInToMove, signInAgain } from "~/session";
import { T } from "./bits";
import { MainButton } from "./main-button";

const CANT = "This phone can only look at your team. Make this move on courtvision.dev.";
const ANOTHER = "You signed in to another account, so that move wasn't made.";

interface SignInAgainProps {
  /** The tray it is in is up. Closed at any moment of the sign-in, the phone is signed in and nothing more is done. */
  open: boolean;
  /** What was asked for. */
  then: () => void;
}

/** This phone's key only reads: signing in again gives it one that may change the team, and what was asked for goes on (`then`). */
export function SignInAgain({ open, then }: SignInAgainProps) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // The sign-in that is still waited for: one whose tray was closed isn't, not even with the tray open again
  const asked = useRef<object | null>(null);
  useLayoutEffect(() => () => {
    asked.current = null;
  }, [open]);
  const start = async () => {
    // Its tray is on the way down: what was asked for is done already
    if (!open) return;
    // One that was closed got the key after all
    if (currentSession().mayMove) return then();
    const ask = (asked.current = {});
    setBusy(true);
    setFailed(null);
    const { userId } = currentSession();
    try {
      if (await signInAgain(queryClient)) {
        const now = currentSession();
        // What was asked for was about a team of the account before, whose week is gone from the screen and this tray with it
        if (now.userId !== userId) toast.warning(ANOTHER);
        else if (!now.mayMove) setFailed(CANT);
        else if (asked.current === ask) then();
      }
    } catch (error) {
      setFailed(userMessage(error, "That didn't go through. Try again."));
    }
    setBusy(false);
  };
  // An iOS from before 17.4 has no way back that is ours alone, so signing in again would change nothing
  if (!canSignInToMove()) return <T size={15} ink="text2" style={{ lineHeight: 21 }}>{CANT}</T>;
  return (
    <View style={{ gap: 12 }}>
      <T size={15} ink="text2" style={{ lineHeight: 21 }}>This phone can see your team but not change it yet. Sign in again and it can.</T>
      {failed ? <T size={14} ink="down">{failed}</T> : null}
      <MainButton wide busy={busy} onPress={() => void start()}>Sign in again</MainButton>
    </View>
  );
}
