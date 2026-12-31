import { useState } from "react";
import { useMayMove } from "~/session";
import { T } from "~/ui/bits";
import { SignInAgain } from "~/ui/sign-in-again";
import { Tray } from "~/ui/tray";

/** A setting is changed only with a key that may: `ask` does it, or asks to sign in again first, on the tray it answers with. */
export function useGate(demo: boolean) {
  const may = useMayMove() || demo;
  const [waits, setWaits] = useState<(() => void) | null>(null);
  const [open, setOpen] = useState(false);
  const ask = (go: () => void) => {
    if (may) return go();
    setWaits(() => go);
    setOpen(true);
  };
  const close = () => setOpen(false);
  const door = (
    <Tray
      open={open}
      onClose={close}
      onClosed={() => setWaits(null)}
      label="Change your settings"
      head={<T size={20} face="display" lines={1} grows={1.15}>Change your settings</T>}
      foot={waits ? <SignInAgain open={open} then={() => { close(); waits(); }} /> : undefined}
    >
      {null}
    </Tray>
  );
  return { may, ask, door };
}
