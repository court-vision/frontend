import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_DARK, themeScheme, type DeskThemeId } from "@cv/core/desks/desk/themes";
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

export const FACE = { sans: "Geist_400Regular", medium: "Geist_500Medium", semi: "Geist_600SemiBold", mono: "GeistMono_400Regular", monoMed: "GeistMono_500Medium", display: "ChakraPetch_600SemiBold" } as const;

/** Two colours mixed: `edgeColor` in the core answers with CSS's color-mix, which only a browser knows. */
export function mix(a: string, b: string, part: number): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v * part + y[i]! * (1 - part))).join(",")})`;
}
export const alpha = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;
