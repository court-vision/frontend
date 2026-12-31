"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useNow } from "@cv/core/hooks/useNow";
import { userMessage } from "@cv/core/lib/api-error";
import { deviceSub } from "@cv/core/lib/cv";
import type { SignedInDevice } from "@cv/core/types/cv";
import type { Loaded } from "@cv/core/desks/account/model";
import { Block } from "./blocks";
import dk from "@/components/desk/desk.module.css";
import s from "./account.module.css";

interface Props {
  title: string;
  note: string;
  /** One of them, in words: "terminal". */
  one: string;
  devices: Loaded<SignedInDevice[]>;
  onSignOut: (id: number) => Promise<unknown>;
}

/**
 * The terminals signed in with `cv login`, or the phones signed in to the app, each with a way to sign it out
 * from here (a lost laptop). Nothing shows until there is one.
 */
export function SignedInDevices({ title, note, one, devices, onSignOut }: Props) {
  const now = useNow(30_000);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const list = devices.data ?? [];
  // A read that failed says so: there may be a device here to sign out
  if (!list.length && !devices.error) return null;

  const signOut = async (id: number) => {
    setBusy(id);
    setError(null);
    try {
      await onSignOut(id);
    } catch (e) {
      setError(userMessage(e, `The ${one} was not signed out`));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Block title={title} note={note}>
      {error ? (
        <div className={s.formError} style={{ marginBottom: 6 }}>
          {error}
        </div>
      ) : null}
      {devices.error ? (
        <div className={s.row2} style={{ marginBottom: 6 }}>
          <span className={s.formError}>{devices.error}</span>
          <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={devices.refetch}>
            Try again
          </button>
        </div>
      ) : null}
      <div className={s.list}>
        {list.map((d) => (
          <div key={d.id} className={s.item}>
            <span className={s.itemBody}>
              <span className={s.itemName}>
                <span>{d.name}</span>
              </span>
              <span className={s.itemSub}>{deviceSub(d, now)}</span>
            </span>
            <span className={s.itemRight}>
              <button
                type="button"
                className={`${dk.btn} ${dk.btnSmall}`}
                aria-label={`Sign out ${d.name}`}
                disabled={busy != null}
                onClick={() => void signOut(d.id)}
              >
                {busy === d.id ? <Loader2 size={12} className={dk.spin} /> : null} Sign out
              </button>
            </span>
          </div>
        ))}
      </div>
    </Block>
  );
}
