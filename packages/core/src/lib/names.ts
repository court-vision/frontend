/** A player's name as the app prints it. Pure. */
import { lastNames, shortNames } from "@cv/core/lib/scout";

export interface PrintedName {
  /** "D. White": how he goes by everywhere. */
  short: string;
  /** "White": where there is no room for more. */
  last: string;
}

/** One list's names, each as `short` as tells him from the others: "J. Williams" is whole beside another J. Williams. */
export function listNames(names: readonly string[]): PrintedName[] {
  const all = [...new Set(names)];
  const [short, last] = [shortNames(all), lastNames(all)];
  const of = new Map(all.map((name, i) => [name, { short: short[i]!, last: last[i]! }]));
  return names.map((name) => of.get(name)!);
}

export const printedName = (name: string): PrintedName => listNames([name])[0]!;

/** What goes in front of the surname while there is room: "D." of "D. White", nothing where he needs all of it. */
export const initialOf = ({ short, last }: PrintedName): string | null => (short !== last && short.endsWith(` ${last}`) ? short.slice(0, -last.length - 1) : null);
