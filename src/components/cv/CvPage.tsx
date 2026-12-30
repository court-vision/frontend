"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { useAnswerCvLogin, useCvLoginQuery } from "@cv/core/hooks/useCv";
import { userMessage } from "@cv/core/lib/api-error";
import { cvCode, cvLoginGone, cvPagePath } from "@cv/core/lib/cv";
import type { CvLogin } from "@cv/core/types/cv";
import { CvApprove, type CvView } from "./CvApprove";

/**
 * Where `cv login` sends its person: the terminal shows a code, and they approve it here, signed in.
 * The code comes in the page's address, or typed when the terminal couldn't open a browser.
 */
export function CvPage({ code: linked }: { code: string | null }) {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const code = cvCode(linked);
  const [answered, setAnswered] = useState<CvLogin | null>(null);
  const login = useCvLoginQuery(code, answered === null);
  const answer = useAnswerCvLogin();

  const shown = answered?.code === code ? answered : (login.data ?? null);

  let view: CvView;
  if (!isLoaded) view = { kind: "loading" };
  else if (!code) view = { kind: "type-code", wrong: Boolean(linked) };
  else if (!isSignedIn) view = { kind: "signed-out", code };
  else if (shown && shown.state !== "pending") view = { kind: shown.state, login: shown };
  else if (cvLoginGone(answer.error) || cvLoginGone(login.error)) view = { kind: "gone" };
  else if (login.error && !shown) view = { kind: "failed", message: userMessage(login.error, "The login could not be read.") };
  else if (!shown) view = { kind: "loading" };
  else view = { kind: "pending", login: shown };

  return (
    <AuthFrame>
      <CvApprove
        view={view}
        email={user?.primaryEmailAddress?.emailAddress ?? null}
        busy={answer.isPending ? (answer.variables.approve ? "approve" : "deny") : null}
        error={answer.error && !cvLoginGone(answer.error) ? userMessage(answer.error, "That didn't go through.") : null}
        onAnswer={(approve) => {
          if (code) answer.mutate({ code, approve }, { onSuccess: setAnswered });
        }}
        onCode={(typed) => {
          answer.reset();
          router.replace(cvPagePath(typed));
        }}
        onRetry={() => void login.refetch()}
      />
    </AuthFrame>
  );
}
