import { useState } from "react";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { userMessage } from "@cv/core/lib/api-error";
import { currentSession } from "@cv/core/platform/auth";
import { canSignInToMove, signInAgain } from "~/session";
import { T } from "./bits";
import { MainButton } from "./main-button";

const CANT = "This phone can only look at your team. Make this move on courtvision.dev.";
const ANOTHER = "You signed in to another account, so that move wasn't made.";

/** This phone's key only reads: signing in again gives it one that may change the team, and what was asked for goes on (`then`). */
export function SignInAgain({ then }: { then: () => void }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setFailed(null);
    const { userId } = currentSession();
    try {
      if (await signInAgain(queryClient)) {
        const now = currentSession();
        // What was asked for was about a team of the account before
        if (now.userId !== userId) setFailed(ANOTHER);
        else if (now.mayMove) then();
        else setFailed(CANT);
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
