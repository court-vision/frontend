"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { useAnswerCvLogin, useCvLoginQuery } from "@/hooks/useCv";
import { ApiError, userMessage } from "@/lib/api-error";
import { cvCode, cvPagePath } from "@/lib/cv";
import type { CvLogin } from "@/types/cv";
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
  else if (gone(answer.error) || gone(login.error)) view = { kind: "gone" };
  else if (login.error && !shown) view = { kind: "failed", message: userMessage(login.error, "The login could not be read.") };
  else if (!shown) view = { kind: "loading" };
  else view = { kind: "pending", login: shown };

  return (
    <AuthFrame>
      <CvApprove
        view={view}
        email={user?.primaryEmailAddress?.emailAddress ?? null}
        busy={answer.isPending ? (answer.variables.approve ? "approve" : "deny") : null}
        error={answer.error && !gone(answer.error) ? userMessage(answer.error, "That didn't go through.") : null}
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

/** The code expired, was used already, or somebody else answered it: this one won't come back. */
function gone(error: unknown): boolean {
  return error instanceof ApiError && error.code === "CV_LOGIN_NOT_FOUND";
}
