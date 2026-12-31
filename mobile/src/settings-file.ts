const attempt = <T>(what: () => T, otherwise: T): T => {
  try {
    return what();
  } catch {
    return otherwise;
  }
};

/**
 * The file behind the app's `localStorage`, which throws where it is damaged or the phone is full. What a screen
 * remembers is never worth stopping it for: a file that can't be read holds nothing, and one that can't be written keeps nothing.
 */
export const forgiving = (file: Storage): Storage => ({
  get length() {
    return attempt(() => file.length, 0);
  },
  key: (n) => attempt(() => file.key(n), null),
  getItem: (key) => attempt(() => file.getItem(key), null),
  setItem: (key, value) => attempt(() => file.setItem(key, value), undefined),
  removeItem: (key) => attempt(() => file.removeItem(key), undefined),
  clear: () => attempt(() => file.clear(), undefined),
});
