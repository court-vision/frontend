/**
 * Labels and formatting for a league's categories and scoring.
 *
 * Pure functions only — safe to import from server and client components.
 * Rates are 0–1 fractions everywhere.
 */

import type { CategoryDef, ValueKind } from "@/types/scoring";
import type { LeagueSummary } from "@/types/team";

export type Outcome = "win" | "loss" | "tie";

/** Standard 9-cat, in the order leagues conventionally list them. */
export const DEFAULT_9CAT: CategoryDef[] = [
  { key: "fg_pct", label: "FG%", higher_is_better: true, is_rate: true },
  { key: "ft_pct", label: "FT%", higher_is_better: true, is_rate: true },
  { key: "fg3m", label: "3PM", higher_is_better: true, is_rate: false },
  { key: "pts", label: "PTS", higher_is_better: true, is_rate: false },
  { key: "reb", label: "REB", higher_is_better: true, is_rate: false },
  { key: "ast", label: "AST", higher_is_better: true, is_rate: false },
  { key: "stl", label: "STL", higher_is_better: true, is_rate: false },
  { key: "blk", label: "BLK", higher_is_better: true, is_rate: false },
  { key: "tov", label: "TO", higher_is_better: false, is_rate: false },
];

/** Display labels for raw stat keys (point weights, raw totals). */
const STAT_LABELS: Record<string, string> = {
  pts: "PTS",
  reb: "REB",
  oreb: "OREB",
  dreb: "DREB",
  ast: "AST",
  stl: "STL",
  blk: "BLK",
  tov: "TO",
  fgm: "FGM",
  fga: "FGA",
  fg_pct: "FG%",
  ftm: "FTM",
  fta: "FTA",
  ft_pct: "FT%",
  fg3m: "3PM",
  fg3a: "3PA",
  fg3_pct: "3P%",
  min: "MIN",
  pf: "PF",
  dd: "DD",
  td: "TD",
  gp: "GP",
  ato: "A/TO",
  ejct: "EJ",
  tech: "TECH",
  flag: "FLAG",
};

export function statLabel(key: string): string {
  return STAT_LABELS[key] ?? key.toUpperCase();
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Format a category value for display: rates as `48.7%`, counting stats as
 * integers when whole, otherwise one decimal. Null/NaN renders as an em dash.
 */
export function formatCategoryValue(
  value: number | null | undefined,
  def: Pick<CategoryDef, "is_rate">,
  opts: { decimals?: number } = {}
): string {
  if (!isFiniteNumber(value)) return "—";
  if (def.is_rate) return `${(value * 100).toFixed(1)}%`;
  const decimals = opts.decimals ?? 1;
  return Number.isInteger(value) ? String(value) : value.toFixed(decimals);
}

export function recordOutcome(wins: number, losses: number): Outcome {
  if (wins > losses) return "win";
  if (wins < losses) return "loss";
  return "tie";
}

/** `↓` for lower-is-better categories (turnovers), empty otherwise. */
export function polarityGlyph(def: Pick<CategoryDef, "higher_is_better">): string {
  return def.higher_is_better ? "" : "↓";
}

/** Column label for an `avg_points` value: `fptsLabel`, or `catLabel` for category values. */
export function valueLabel(
  kind: ValueKind | null | undefined,
  fptsLabel: string,
  catLabel = "Cat val"
): string {
  return kind === "cat_value" ? catLabel : fptsLabel;
}

/** Human label for a team's detected league format, e.g. `H2H 9-Cat` / `H2H Points`. */
export function scoringLabel(league: LeagueSummary | null | undefined): string {
  if (!league) return "Not synced";
  if (!league.settings_synced) return "Points (default)";
  const suffix = league.scoring_preview ? " · preview" : "";
  switch (league.scoring_type) {
    case "categories": {
      const n = league.categories?.length ?? 0;
      return (n > 0 ? `H2H ${n}-Cat` : "H2H Categories") + suffix;
    }
    case "roto":
      return "Roto" + suffix;
    default:
      return "H2H Points" + suffix;
  }
}

export function winModeLabel(mode: LeagueSummary["category_win_mode"]): string | null {
  if (mode === "each_category") return "Each category counts";
  if (mode === "most_categories") return "Most categories wins";
  return null;
}
