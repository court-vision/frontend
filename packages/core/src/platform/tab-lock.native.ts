/** An app has no tabs: it always holds. */
export function holdInOneTab(_name: string, held: () => void): () => void {
  held();
  return () => undefined;
}
