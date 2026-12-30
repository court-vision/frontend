import type { Metadata } from "next";
import { AccountPage } from "@/components/account/AccountPage";
import { focusFromSearch, yahooReturn } from "@cv/core/lib/account";
import { demoSport } from "@cv/core/lib/demo-team";

export const metadata: Metadata = {
  title: "Account",
  description: "Your teams, the ESPN and Yahoo accounts they read through, notifications, and AI and automation.",
  robots: { index: false, follow: false },
};

const READ = ["t", "c", "v", "team", "yahoo_connected", "yahoo_connection", "yahoo_error"] as const;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const p = new URLSearchParams();
  for (const key of READ) {
    const v = params[key];
    if (typeof v === "string") p.set(key, v);
  }
  return <AccountPage demo={demoSport(params.demo)} initial={{ focus: focusFromSearch(p), yahoo: yahooReturn(p), add: "add" in params }} />;
}
