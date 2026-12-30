import type { Metadata } from "next";
import { demoSport } from "@cv/core/lib/demo-team";
import { WeekPage } from "@/components/week/WeekPage";

export const metadata: Metadata = {
  title: "Week",
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const view = params.view === "players" || params.view === "matchup" || params.view === "daily" ? params.view : undefined;
  const market = "market" in params ? (params.market === "day" || params.market === "breakouts" ? params.market : "week") : undefined;
  return <WeekPage demo={demoSport(params.demo)} view={view} market={market} />;
}
