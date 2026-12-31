"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { useAllowApp } from "@cv/core/hooks/useAppSignIn";
import { useSignOut } from "@/hooks/useSignOut";
import { userMessage } from "@cv/core/lib/api-error";
import { appSignInPath, type AppSignInAsked } from "@cv/core/lib/app-sign-in";
import { AppSignInCard, type AppSignInView } from "./AppSignInCard";

/**
 * What the iPhone app opens to sign in, in the system's sign-in sheet. Its person says yes here, signed in, and
 * the page goes to an address of the app's own, which closes the sheet.
 */
export function AppSignInPage({ asked }: { asked: AppSignInAsked | null }) {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const signOut = useSignOut();
  const { user } = useUser();
  const allow = useAllowApp();

  const here = asked ? appSignInPath(asked) : null;
  const signInFirst = isLoaded && !isSignedIn && here !== null;
  useEffect(() => {
    if (signInFirst) router.replace(`/sign-in?redirect_url=${encodeURIComponent(here)}`);
  }, [signInFirst, here, router]);

  let view: AppSignInView;
  if (!asked) view = { kind: "by-hand" };
  else if (!isLoaded || !isSignedIn) view = { kind: "loading" };
  else if (allow.data) view = { kind: "allowed", returnTo: allow.data.return_to };
  else view = { kind: "ask", name: asked.name, moves: asked.door === "link", email: user?.primaryEmailAddress?.emailAddress ?? null };

  return (
    <AuthFrame>
      <AppSignInCard
        view={view}
        busy={allow.isPending}
        error={allow.error ? userMessage(allow.error, "That didn't go through.") : null}
        onAllow={() => {
          if (asked) allow.mutate(asked, { onSuccess: ({ return_to }) => window.location.assign(return_to) });
        }}
        onOtherAccount={() => {
          if (here) signOut(`/sign-in?redirect_url=${encodeURIComponent(here)}`);
        }}
      />
    </AuthFrame>
  );
}
