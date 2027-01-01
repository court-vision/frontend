import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { T } from "~/ui/bits";
import { SignInAgain } from "~/ui/sign-in-again";
import { Tray } from "~/ui/tray";
import { View } from "react-native";

/** Does it, or first asks to sign in again where this phone's key only reads. `not`: that was closed without. */
export type Sign = (then: () => void, not?: () => void) => void;

export function useSign(mayMove: boolean): { sign: Sign; tray: ReactNode } {
  const [then, setThen] = useState<{ go: () => void; not?: () => void } | null>(null);
  const [open, setOpen] = useState(false);
  const sign = useCallback<Sign>(
    (go, not) => {
      if (mayMove) return go();
      setThen({ go, not });
      setOpen(true);
    },
    [mayMove]
  );
  const tray = useMemo(
    () => (
      <Tray
        open={open}
        onClose={() => {
          setOpen(false);
          then?.not?.();
        }}
        label="Sign in again"
        head={<T size={17} face="semi">Sign in again</T>}
      >
        <View style={{ padding: 16 }}>
          <SignInAgain
            open={open}
            then={() => {
              setOpen(false);
              then?.go();
            }}
          />
        </View>
      </Tray>
    ),
    [open, then]
  );
  return { sign, tray };
}

/** What a sheet hands on waits until it is off the screen: the system shows one at a time, and the sign-in and a player are one each. */
export function useLeave(close: () => void): { leave: (then: () => void) => void; onClosed: () => void } {
  const next = useRef<(() => void) | null>(null);
  return {
    leave: (then) => {
      next.current = then;
      close();
    },
    onClosed: () => {
      next.current?.();
      next.current = null;
    },
  };
}
