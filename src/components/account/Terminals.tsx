"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useNow } from "@/hooks/useNow";
import { userMessage } from "@/lib/api-error";
import { terminalSub } from "@/lib/cv";
import type { AccountModel } from "./model";
import { Block } from "./blocks";
import dk from "@/components/desk/desk.module.css";
import s from "./account.module.css";

/**
 * The terminals signed in with `cv login`, each with a way to sign it out from here (a lost laptop).
 * Nothing shows until there is one.
 */
export function Terminals({ model }: { model: AccountModel }) {
  const terminals = model.useTerminals();
  const now = useNow(30_000);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const list = terminals.data ?? [];
  // A read that failed says so: there may be a terminal here to sign out
  if (!list.length && !terminals.error) return null;

  const signOut = async (id: number) => {
    setBusy(id);
    setError(null);
    try {
      await model.revokeTerminal(id);
    } catch (e) {
      setError(userMessage(e, "The terminal was not signed out"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Block title="Terminals" note="signed in with cv login">
      {error ? (
        <div className={s.formError} style={{ marginBottom: 6 }}>
          {error}
        </div>
      ) : null}
      {terminals.error ? (
        <div className={s.row2} style={{ marginBottom: 6 }}>
          <span className={s.formError}>{terminals.error}</span>
          <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={terminals.refetch}>
            Try again
          </button>
        </div>
      ) : null}
      <div className={s.list}>
        {list.map((t) => (
          <div key={t.id} className={s.item}>
            <span className={s.itemBody}>
              <span className={s.itemName}>
                <span>{t.name}</span>
              </span>
              <span className={s.itemSub}>{terminalSub(t, now)}</span>
            </span>
            <span className={s.itemRight}>
              <button
                type="button"
                className={`${dk.btn} ${dk.btnSmall}`}
                aria-label={`Sign out ${t.name}`}
                disabled={busy != null}
                onClick={() => void signOut(t.id)}
              >
                {busy === t.id ? <Loader2 size={12} className={dk.spin} /> : null} Sign out
              </button>
            </span>
          </div>
        ))}
      </div>
    </Block>
  );
}
