import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_DARK, themePair, themeScheme, type DeskThemeId } from "@cv/core/desks/desk/themes";
import { THEMES } from "./themes.generated";

export type Tokens = { [K in keyof (typeof THEMES)["paper"]]: K extends "round" ? number : string };
export interface Theme {
  id: DeskThemeId;
  dark: boolean;
  c: Tokens;
}
const themeOf = (id: DeskThemeId): Theme => ({ id, dark: themeScheme(id) === "dark", c: THEMES[id] });
const Ctx = createContext<Theme>(themeOf(DEFAULT_DARK));
export function ThemeProvider({ id, children }: { id: DeskThemeId; children: ReactNode }) {
  return <Ctx value={themeOf(id)}>{children}</Ctx>;
}
export const useTheme = () => useContext(Ctx);

export const FACE = { sans: "Geist_400Regular", medium: "Geist_500Medium", semi: "Geist_600SemiBold", mono: "GeistMono_400Regular", monoMed: "GeistMono_500Medium", monoSemi: "GeistMono_600SemiBold", display: "ChakraPetch_600SemiBold" } as const;

/** Two colours mixed: `edgeColor` in the core answers with CSS's color-mix, which only a browser knows. */
export function mix(a: string, b: string, part: number): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v * part + y[i]! * (1 - part))).join(",")})`;
}
export const alpha = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

/** What is drawn on, and the inks that read on it. */
export interface Ground {
  bg: string;
  line: string;
  ink: string;
  ink2: string;
  live: string;
  out: string;
}
export interface Grounds {
  /** Your side of a matchup: the theme's own button color, so it stands against the page in every theme. */
  you: Ground;
  /** Yours too, and only expected. */
  soon: Ground;
  /** The page, which is theirs. */
  page: Ground;
  /** The other side by itself: what stands against yours in the band over the table and in a total. */
  them: Ground;
  /** Their lineup, told from yours by its ground. */
  theirs: Ground;
}

const made = new Map<DeskThemeId, Grounds>();
function groundsOf({ id, c }: Theme): Grounds {
  const kept = made.get(id);
  if (kept) return kept;
  const pair = THEMES[themePair(id)];
  const [bg, ink] = [c.primaryBg, c.primaryInk];
  // The other side's green and red, made for a ground like this one; the ink itself where the ground is a color of its own
  const on = (tone: string) => (contrast(tone, bg) >= 3.6 ? tone : ink);
  const you = { bg, line: mix(ink, bg, 0.13), ink, ink2: mix(ink, bg, 0.74), live: on(pair.live), out: on(pair.down) };
  const soon = { bg: mix(bg, c.bg, 0.7), line: mix(ink, bg, 0.24), ink, ink2: ink, live: ink, out: ink };
  const page = { bg: c.bg, line: mix(c.line2, c.bg, 0.4), ink: c.text, ink2: c.text2, live: c.live, out: c.down };
  const [far, near] = [c.primaryInk, contrast(c.text, c.primaryInk) >= 4.5 ? c.text : c.primaryBg];
  const them = { bg: far, line: mix(near, far, 0.24), ink: near, ink2: mix(near, far, 0.76), live: contrast(c.live, far) >= 3.6 ? c.live : near, out: contrast(c.down, far) >= 3.6 ? c.down : near };
  const all = { you, soon, page, them, theirs: { ...page, bg: mix(c.text3, c.bg, 0.12), line: mix(c.line2, c.bg, 0.5) } };
  made.set(id, all);
  return all;
}
export const useGrounds = (): Grounds => groundsOf(useTheme());
