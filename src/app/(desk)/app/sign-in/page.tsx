import type { Metadata } from "next";
import { AppSignInPage } from "@/components/app-sign-in/AppSignInPage";
import { appSignInAsked } from "@cv/core/lib/app-sign-in";

export const metadata: Metadata = {
  title: "Sign in to the app",
  description: "Sign the Court Vision iPhone app in to your account.",
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <AppSignInPage asked={appSignInAsked(await searchParams)} />;
}
