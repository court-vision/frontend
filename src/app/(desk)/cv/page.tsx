import type { Metadata } from "next";
import { CvPage } from "@/components/cv/CvPage";

export const metadata: Metadata = {
  title: "Sign in a terminal",
  description: "Approve the code cv login shows, to sign that terminal in to your account.",
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await searchParams;
  return <CvPage code={typeof code === "string" ? code : null} />;
}
