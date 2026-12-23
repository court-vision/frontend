"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { ThemePicker } from "@/components/desk/ThemePicker";
import { useDeskScheme } from "@/components/desk/useDeskTheme";
import { CourtField } from "@/components/landing/CourtField";
import { STAT_WALL } from "@/components/landing/stat-wall";
import s from "./auth.module.css";

/** The page around a sign-in: the landing's world, quieter, with one card where its headline sits. */
export function AuthFrame({ children, ref }: { children: React.ReactNode; ref?: React.Ref<HTMLDivElement> }) {
  const scheme = useDeskScheme();
  return (
    <div ref={ref} className={s.page} data-scheme={scheme}>
      <pre className={s.wall} aria-hidden>
        {STAT_WALL}
      </pre>
      <CourtField className={s.field} cycle={false} across={0.72} />
      <header className={s.top}>
        <Link href="/" className={s.mark} aria-label="Court Vision">
          <Logo mark={34} word={19} neutral />
        </Link>
        <ThemePicker />
      </header>
      <main className={s.main}>{children}</main>
    </div>
  );
}
