import type { Example } from "./examples";
import type { GuidePart } from "./guides";

/**
 * The pages of the terminal's folders, and of the files that no command is called after or that a
 * second folder has too (`~/paint-beasts/week/thu/fa`). A file with a command of its name has that
 * command's page (pages.ts). `tree.ts` says where each is.
 */
export interface PlacePage {
  /** Its path after `~/`; `~` is the top. */
  path: string;
  summary: string;
  parts: GuidePart[];
  /** Pages that go with it: a command, `guide:<id>` or `place:<path>`. */
  see?: string[];
}

export const PLACES: PlacePage[] = [
  {
    path: "~",
    summary: "The top: your teams, what is on tonight, and every command.",
    parts: [
      `The terminal is a few folders, and they are the ones listed here. A team is a folder. What a team has is a file in it, and a command is something you do.

\`ls\` lists what is in a folder. \`cat\` prints a file, and so does its name alone.`,
      { example: { line: "ls ~", says: "The demo's top. Yours has a folder for each of your teams." } },
      `The files up here are about the whole NBA. A team's folder has a \`news\` and a \`plays\` of its own, about your roster and your matchup.

## Getting around
\`~\` and \`/\` are both this folder. \`cd paint-beasts\` goes into a team, \`cd ..\` goes up, \`cd -\` goes back, and \`cd\` alone comes here. A path works from anywhere, so \`cat ~/paint-beasts/roster\` reads a team without going to it. \`⇥\` completes each step.

## The app's pages
\`cd\` moves the prompt and leaves the page behind it where it is, so you can work on a team while you look at something else. [nav](/developer?view=cli&c=nav) moves the page: on its own it opens where the prompt is. Each desk has a name at the top for it, with nothing inside.`,
      { list: "places" },
    ],
    see: ["ls", "cat", "cd", "nav"],
  },
  {
    path: "paint-beasts",
    summary: "A team: a file for each thing to know about it, and its week.",
    parts: [
      { example: { line: "ls", team: true, says: "What a team has." } },
      `\`cat roster\` prints one of them, and so does \`roster\`. From another folder it is \`cat ~/paint-beasts/roster\`.

\`paint-beasts\` is the demo's team, and the output on these pages is from it. Your teams are named the same way: The Big Fundamentals is \`the-big-fundamentals\`, and a few letters of it and \`⇥\` will do.

## What you do here is for this team
A command that reads or changes a team means the one whose folder you are in, today: \`auto\` sets today's lineup and \`add\` picks a player up now. For another day, name it or go into its folder.

These work from anywhere, and say more inside a team:`,
      {
        head: ["Command", "In a team's folder"],
        rows: [
          ["games", "adds who plays for you and for your opponent"],
          ["view spurs", "both teams' players stand out"],
          ["dime", "Dime is told which team and day you are in"],
        ],
      },
    ],
    see: ["today", "auto", "add", "guide:moves"],
  },
  {
    path: "paint-beasts/week",
    summary: "The days of the team's week, each a folder.",
    parts: [
      { example: { line: "ls week", team: true, says: "A day to a row: games left to play, your points and theirs." } },
      `\`cd thu\` goes into a day from here, and from the team's folder too. \`cat thu\` prints its lineup without going, and \`today\` is always the day it is.

In a longer week two days can share a name. They have their date then: \`tue-11-10\` and \`tue-11-17\`.`,
    ],
    see: ["cd", "ls", "matchup"],
  },
  {
    path: "paint-beasts/week/thu",
    summary: "One day of the week. What you do here is for that day.",
    parts: [
      { example: { line: "ls thu", team: true, says: "What a day has." } },
      `## In a day's folder`,
      {
        head: ["Command", "What it does here"],
        rows: [
          ["auto, swap, start, bench, ir, mv", "change that day's lineup"],
          ["add", "schedules the pickup, if the day is still to come"],
          ["matchup", "that day, spot against spot; view matchup too"],
          ["fa", "who plays that day, by what they add to it"],
          ["games", "that night's games"],
          ["@bench, @out, @fa", "who fits on that day"],
        ],
      },
      `\`today\`, \`who\` and \`drop\` are about now, whichever day you are in.

To run one line for a day without going there, put [at](/developer?view=cli&c=at) and the day before it: \`at thu auto\`.`,
    ],
    see: ["at", "add", "guide:moves"],
  },
  {
    path: "bin",
    summary: "Every command.",
    parts: [
      `What there is to read is a file, in the folder it is about. A command is something you do, so most of these are the moves you make. \`help\` lists the ones that work in the folder you are in, and \`help --all\` lists every one.

The Unix names do what they do on any Unix: \`rm hart\` drops him, \`mv\` moves a player to another spot, \`diff\` puts two side by side. Each is a second way to do something here, so you never need one.`,
      { list: "commands" },
    ],
    see: ["help", "guide:pipes", "guide:cv"],
  },

  // ---- A team's files
  {
    path: "paint-beasts/lineup",
    summary: "Today's lineup, spot by spot.",
    parts: [
      `Who is in each spot, his game, and his points so far, or projected before the tip. The bench comes last.`,
      { example: { line: "cat lineup", team: true } },
      `\`cat .\` prints the same. \`cat thu\` is another day's, and \`cat ~/paint-beasts\` another team's from wherever you are.`,
    ],
    see: ["auto", "swap", "matchup", "diff"],
  },
  {
    path: "paint-beasts/news",
    summary: "The latest on your roster.",
    parts: [
      `The same as \`news\` in a team's folder. With a name after it, \`news wemby\` is about one player, and works from anywhere.`,
      { example: { line: "cat news", team: true, out: false } },
    ],
    see: ["news", "roster"],
  },
  {
    path: "paint-beasts/plays",
    summary: "Your matchup's plays so far tonight.",
    parts: [
      `Every play with one of your players in it, or one of theirs, from every game on. \`cat\` prints the ones so far. \`plays\` goes on from there as they happen, until ⌃C.`,
      { example: { line: "cat plays", team: true, out: false } },
      { example: { line: "cat plays | grep block", team: true, says: "Only the blocks.", out: false } },
    ],
    see: ["plays", "tail", "view"],
  },
  {
    path: "paint-beasts/log",
    summary: "The moves made lately, and by what.",
    parts: [
      `Every move made on the team, when, and by what: you, your league's app, Dime, or a pickup you scheduled. It is \`git log\`, and takes what that takes.`,
      { example: { line: "cat log", team: true, out: false } },
      { example: { line: "git log -5", team: true, says: "The last five.", out: false } },
    ],
    see: ["git", "pickups"],
  },

  // ---- A day's files
  {
    path: "paint-beasts/week/thu/lineup",
    summary: "The day's lineup, spot by spot.",
    parts: [
      { example: { line: "cat thu/lineup", team: true, says: "From the team's folder." } },
      `\`cat thu\` prints it too. In the day's folder \`auto\` and \`swap\` change this lineup and leave today's alone.`,
    ],
    see: ["place:paint-beasts/lineup", "auto", "swap"],
  },
  {
    path: "paint-beasts/week/thu/matchup",
    summary: "The day, spot against spot.",
    parts: [
      { example: { line: "cat thu/matchup", team: true, says: "A day to come, by projection." } },
      `\`matchup thu\` is the same from the team's folder.`,
    ],
    see: ["matchup", "view"],
  },
  {
    path: "paint-beasts/week/thu/fa",
    summary: "The free agents who play that day, by what each adds to it.",
    parts: [
      { example: { line: "cat thu/fa", team: true } },
      `The \`add\` under the list schedules him for the day. \`fa thu\` is the same from the team's folder.`,
    ],
    see: ["fa", "add", "pickups"],
  },
  {
    path: "paint-beasts/week/thu/games",
    summary: "The night's NBA games, with who plays for you and for your opponent.",
    parts: [
      { example: { line: "cat thu/games", team: true } },
      `\`games thu\` is the same from the team's folder.`,
    ],
    see: ["games", "view"],
  },
];

/** The examples a place shows, in order. */
export function placeExamples(p: PlacePage): Example[] {
  return p.parts.flatMap((part) => (typeof part === "object" && "example" in part ? [part.example] : []));
}

export function placePage(path: string): PlacePage | null {
  return PLACES.find((p) => p.path === path) ?? null;
}
