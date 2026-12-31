/**
 * One tab of this browser at a time holds `name`: `held` is called once it is this one, at once or when
 * the tab that has it closes or lets go. Returns how to let go. A browser without locks always says yes.
 */
export function holdInOneTab(name: string, held: () => void): () => void {
  if (typeof navigator === "undefined" || !navigator.locks) {
    held();
    return () => undefined;
  }
  const waiting = new AbortController();
  let done = false;
  let release: () => void = () => undefined;
  navigator.locks
    .request(name, { signal: waiting.signal }, () => {
      if (done) return;
      return new Promise<void>((resolve) => {
        release = resolve;
        held();
      });
    })
    .catch(() => undefined); // let go of before it was this tab's turn
  return () => {
    done = true;
    waiting.abort();
    release();
  };
}
