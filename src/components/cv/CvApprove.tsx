"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Loader2, Terminal, X } from "lucide-react";
import { ACCOUNT_DESK } from "@/components/desk/routes";
import { useNow } from "@/components/account/blocks";
import { cvCode, cvPagePath } from "@/lib/cv";
import { formatRelativeTime } from "@/lib/relative-time";
import type { CvLogin } from "@/types/cv";
import dk from "@/components/desk/desk.module.css";
import s from "./cv.module.css";

export type CvView =
  | { kind: "loading" }
  /** No code in the address, or (`wrong`) something that can't be one. */
  | { kind: "type-code"; wrong: boolean }
  | { kind: "signed-out"; code: string }
  | { kind: "pending" | "approved" | "denied"; login: CvLogin }
  | { kind: "gone" }
  | { kind: "failed"; message: string };

interface Props {
  view: CvView;
  /** The account the terminal would be signed in to. */
  email: string | null;
  busy: "approve" | "deny" | null;
  error: string | null;
  onAnswer: (approve: boolean) => void;
  onCode: (code: string) => void;
  onRetry: () => void;
}

/** The approve page's card, whatever the login's state. */
export function CvApprove({ view, email, busy, error, onAnswer, onCode, onRetry }: Props) {
  return (
    <section className={s.card} aria-live="polite" aria-busy={view.kind === "loading"}>
      <Body view={view} email={email} busy={busy} error={error} onAnswer={onAnswer} onCode={onCode} onRetry={onRetry} />
    </section>
  );
}

function Body({ view, email, busy, error, onAnswer, onCode, onRetry }: Props) {
  const now = useNow(5_000);

  switch (view.kind) {
    case "loading":
      return (
        <div className={s.loading}>
          <Loader2 size={18} className={dk.spin} />
          <span className={s.srOnly}>Loading</span>
        </div>
      );

    case "type-code":
      return (
        <>
          <h1 className={s.title}>Sign in a terminal</h1>
          <p className={s.text}>
            Run <code>cv login</code> in your terminal and type the code it shows.
          </p>
          <CodeForm wrong={view.wrong} onCode={onCode} />
        </>
      );

    case "signed-out":
      return (
        <>
          <h1 className={s.title}>Sign in a terminal</h1>
          <Code code={view.code} />
          <p className={s.text}>Sign in to Court Vision first, then approve this code.</p>
          <div className={s.actions}>
            <Link className={`${dk.btn} ${dk.btnPrimary} ${s.btn}`} href={`/sign-in?redirect_url=${encodeURIComponent(cvPagePath(view.code))}`}>
              Sign in
            </Link>
          </div>
        </>
      );

    case "pending":
      return (
        <>
          <h1 className={s.title}>Sign in this terminal?</h1>
          <Code code={view.login.code} />
          <dl className={s.facts}>
            <dt>Terminal</dt>
            <dd>{view.login.name}</dd>
            <dt>Asked</dt>
            <dd>{formatRelativeTime(Date.parse(view.login.asked_at), now)}</dd>
            {email ? (
              <>
                <dt>Account</dt>
                <dd>{email}</dd>
              </>
            ) : null}
          </dl>
          <p className={s.text}>
            Approve it only if you just ran <code>cv login</code> and your terminal shows this same code. It will be able to read your teams, make moves for them and
            talk to Dime.
          </p>
          {error ? <p className={s.error}>{error}</p> : null}
          <div className={s.actions}>
            <button type="button" className={`${dk.btn} ${dk.btnPrimary} ${s.btn}`} disabled={busy !== null} onClick={() => onAnswer(true)}>
              {busy === "approve" ? <Loader2 size={14} className={dk.spin} /> : <Check size={14} />} Approve
            </button>
            <button type="button" className={`${dk.btn} ${s.btn}`} disabled={busy !== null} onClick={() => onAnswer(false)}>
              {busy === "deny" ? <Loader2 size={14} className={dk.spin} /> : <X size={14} />} Deny
            </button>
          </div>
        </>
      );

    case "approved":
      return (
        <>
          <h1 className={s.title}>
            <Terminal size={20} aria-hidden /> You&apos;re signed in
          </h1>
          <p className={s.text}>
            Go back to your terminal: <b>{view.login.name}</b> is signed in to Court Vision, and you can close this page.
          </p>
          <p className={s.text}>
            Sign it out there with <code>cv logout</code>, or from here on your <Link href={`${ACCOUNT_DESK}?v=account`}>Account desk</Link>.
          </p>
        </>
      );

    case "denied":
      return (
        <>
          <h1 className={s.title}>Turned away</h1>
          <p className={s.text}>
            <b>{view.login.name}</b> was not signed in. If it wasn&apos;t you who ran <code>cv login</code>, there is nothing else to do.
          </p>
        </>
      );

    case "gone":
      return (
        <>
          <h1 className={s.title}>That code is no longer good</h1>
          <p className={s.text}>
            It expired after ten minutes, or it was used already. Run <code>cv login</code> again and type the new code.
          </p>
          <CodeForm wrong={false} onCode={onCode} />
        </>
      );

    case "failed":
      return (
        <>
          <h1 className={s.title}>The login could not be read</h1>
          <p className={s.text}>{view.message}</p>
          <div className={s.actions}>
            <button type="button" className={`${dk.btn} ${s.btn}`} onClick={onRetry}>
              Try again
            </button>
          </div>
        </>
      );
  }
}

function Code({ code }: { code: string }) {
  return (
    <div className={s.code} aria-label={`Code ${code.split("").join(" ")}`}>
      {code}
    </div>
  );
}

/** The code, typed by hand: from a terminal on another computer, or one that couldn't open a browser. */
function CodeForm({ wrong, onCode }: { wrong: boolean; onCode: (code: string) => void }) {
  const [typed, setTyped] = useState("");
  const [refused, setRefused] = useState(wrong);

  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        const code = cvCode(typed);
        setRefused(code === null);
        if (code) onCode(code);
      }}
    >
      <label className={s.label} htmlFor="cv-code">
        Code
      </label>
      <div className={s.formRow}>
        <input
          id="cv-code"
          className={`${dk.input} ${s.input}`}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setRefused(false);
          }}
          placeholder="WDJB-MJHT"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={refused}
          aria-describedby={refused ? "cv-code-error" : undefined}
        />
        <button type="submit" className={`${dk.btn} ${dk.btnPrimary} ${s.btn}`}>
          Continue
        </button>
      </div>
      {refused ? (
        <p id="cv-code-error" className={s.error}>
          That isn&apos;t a code. It is eight letters, like <span className={s.whole}>WDJB-MJHT</span>.
        </p>
      ) : null}
    </form>
  );
}
