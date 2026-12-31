import dk from "@/components/desk/desk.module.css";

/**
 * He is on the court, as of the last read of his game: a dot on the corner of his portrait (`Headshot`'s `onCourt`),
 * or in a line that says what it means. It is still, where the `liveDot` of a game that is on pulses.
 */
export function CourtDot({ corner = false }: { corner?: boolean }) {
  return <span className={dk.courtDot} data-corner={corner || undefined} role="img" aria-label="On the court" title="On the court" />;
}
