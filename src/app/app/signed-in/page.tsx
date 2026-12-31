import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth/AuthFrame";
import dk from "@/components/desk/desk.module.css";
import s from "@/components/cv/cv.module.css";
import { APP_SIGNED_IN_PAGE } from "@cv/core/lib/app-sign-in";
import { HOME_DESK } from "@cv/core/desks/desk/routes";

export const metadata: Metadata = {
  title: "Back to the app",
  description: "The Court Vision iPhone app finishes its sign-in here.",
  robots: { index: false, follow: false },
};

/**
 * Where a sign-in to the iPhone app ends. The sheet the app opened closes as it is sent here, so whoever sees this page
 * is in a browser, with a code in the address that only the app can use. It is taken out before anything is drawn: no
 * script of ours, and nobody who looks at the screen, gets to read it. No Clerk here either, so this is outside (desk).
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (Object.keys(await searchParams).length > 0) redirect(APP_SIGNED_IN_PAGE);
  return (
    <AuthFrame>
      <section className={s.card}>
        <h1 className={s.title}>Go back to the app</h1>
        <p className={s.text}>Signing in ends in the Court Vision app, not in the browser. If the app still asks you to sign in, tap Sign in there again.</p>
        <div className={s.actions}>
          <Link className={`${dk.btn} ${s.btn}`} href={HOME_DESK}>
            Go to Court Vision
          </Link>
        </div>
      </section>
    </AuthFrame>
  );
}
