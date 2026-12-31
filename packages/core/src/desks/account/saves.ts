/** Saves made one after another, since a later one may build on an earlier. */
export interface Save {
  /** What it is about. Null: every team, so whatever waits behind it builds on it. */
  teamId: number | null;
  save: () => Promise<void>;
}

interface Told<S> {
  /** Whether whoever asked is still signed in. */
  still: () => Promise<boolean>;
  /** This one is over, saved or not. */
  over: (save: S) => void;
  refused: (save: S, error: unknown) => void;
}

/**
 * One that is refused takes along those that were waiting and built on it. Once whoever asked has signed out, nothing more is
 * sent and nothing is said: the next person on this phone has nothing to do with it.
 */
export function saveQueue<S extends Save>() {
  let asked = 0;
  let tail = Promise.resolve();
  /** Up to which save each team's (null: every team's) were dropped. */
  const dropped = new Map<number | null, number>();
  return (saves: readonly S[], { still, over, refused }: Told<S>): void => {
    for (const save of saves) {
      const turn = ++asked;
      tail = tail.then(async () => {
        const stale = Math.max(dropped.get(save.teamId) ?? 0, dropped.get(null) ?? 0) >= turn;
        try {
          if (!stale && (await still())) await save.save();
        } catch (error) {
          dropped.set(save.teamId, asked);
          if (await still().catch(() => false)) refused(save, error);
        }
        over(save);
      });
    }
  };
}
