"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { ACCOUNT_DESK, HOME_DESK } from "@cv/core/desks/desk/routes";
import dk from "@/components/desk/desk.module.css";
// The card is the approve page's of `cv login`: the same yes, for another kind of device
import s from "@/components/cv/cv.module.css";

export type AppSignInView =
  | { kind: "loading" }
  /** The address says nothing the app would have: somebody typed it. */
  | { kind: "by-hand" }
  /** `moves`: the app gets a key that changes teams, not only one that reads them. */
  | { kind: "ask"; name: string; moves: boolean; email: string | null }
  | { kind: "allowed"; returnTo: string };

interface Props {
  view: AppSignInView;
  busy: boolean;
  error: string | null;
  onAllow: () => void;
  onOtherAccount: () => void;
}

export function AppSignInCard({ view, busy, error, onAllow, onOtherAccount }: Props) {
  return (
    <section className={s.card} aria-live="polite" aria-busy={view.kind === "loading"}>
      <Body view={view} busy={busy} error={error} onAllow={onAllow} onOtherAccount={onOtherAccount} />
    </section>
  );
}

function Body({ view, busy, error, onAllow, onOtherAccount }: Props) {
  switch (view.kind) {
    case "loading":
      return (
        <div className={s.loading}>
          <Loader2 size={18} className={dk.spin} />
          <span className={s.srOnly}>Loading</span>
        </div>
      );

    case "by-hand":
      return (
        <>
          <h1 className={s.title}>Sign in from the app</h1>
          <p className={s.text}>The Court Vision app opens this page itself. Open the app on your iPhone and tap Sign in there.</p>
          <div className={s.actions}>
            <Link className={`${dk.btn} ${s.btn}`} href={HOME_DESK}>
              Go to Court Vision
            </Link>
          </div>
        </>
      );

    case "ask":
      return (
        <>
          <h1 className={s.title}>Sign in to the app?</h1>
          <dl className={s.facts}>
            <dt>Phone</dt>
            <dd>{view.name}</dd>
            {view.email ? (
              <>
                <dt>Account</dt>
                <dd>{view.email}</dd>
              </>
            ) : null}
          </dl>
          <p className={s.text}>Only continue if you just tapped &ldquo;Sign in&rdquo; in the Court Vision app.</p>
          <p className={s.text}>
            The app {view.moves ? "can make moves on your teams, and " : ""}stays signed in on this phone until you sign it out, there or on your <span className={s.whole}>Account desk</span>.
          </p>
          {error ? <p className={s.error}>{error}</p> : null}
          <div className={s.actions}>
            <button type="button" className={`${dk.btn} ${dk.btnPrimary} ${s.btn}`} disabled={busy} onClick={onAllow}>
              {busy ? <Loader2 size={14} className={dk.spin} /> : null} Continue
            </button>
            <button type="button" className={`${dk.btn} ${s.btn}`} disabled={busy} onClick={onOtherAccount}>
              Other account
            </button>
          </div>
        </>
      );

    case "allowed":
      return (
        <>
          <h1 className={s.title}>Back to the app</h1>
          <p className={s.text}>
            The app signs in now. Phones that are signed in are listed on your <Link href={`${ACCOUNT_DESK}?v=account`}>Account desk</Link>.
          </p>
          {/* For a browser that didn't follow the page there by itself */}
          <div className={s.actions}>
            <a className={`${dk.btn} ${dk.btnPrimary} ${s.btn}`} href={view.returnTo}>
              Open the app
            </a>
          </div>
        </>
      );
  }
}
