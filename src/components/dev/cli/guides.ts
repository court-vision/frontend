import type { Example } from "./examples";

/**
 * The CLI docs' guides: what no one command's page can say. Text is the reference guides' little
 * markdown (renderGuide); tables and examples sit between the paragraphs. A `list` is read from the
 * terminal's own tables (reference.ts), so it is never copied here.
 */
export type GuidePart =
  | string
  | { rows: Array<[string, string]>; head?: [string, string] }
  | { example: Example }
  | { list: "places" | "called" | "macros" | "filters" };

export interface CliGuide {
  id: string;
  title: string;
  summary: string;
  parts: GuidePart[];
}

/** The one command that installs `cv`. */
export const INSTALL = `cargo install --locked --features cli \\
  --git https://github.com/court-vision/features cv-terminal`;

export const GUIDES: CliGuide[] = [
  {
    id: "start",
    title: "Start here",
    summary: "What the terminal is, and the first five lines to type.",
    parts: [
      `Court Vision has a command line. Your teams are folders, a day of the week is a folder inside one, and there is a command for each thing you do for a team during the season: read the matchup, find a pickup, set the lineup, ask Dime.

It runs in two places, and it is the same shell in both:

- **In the app.** Press \`\` \` \`\` (the backtick, under Esc) on any desk. Press it again to close. It opens under the desk, or down the right side if you dock it there.
- **On your computer**, as \`cv\`. It takes one line to install and a click to sign in.

Phones have no terminal, but everything here can be read on one.

## Type these first
\`ls ~\` lists your teams, and \`cd\` with a name goes into one. From there:`,
      { example: { line: "today", says: "What is worth doing now, with the command that does it." } },
      { example: { line: "fa 5", says: "The free agents who help this week the most." } },
      { example: { line: "stats wemby", says: "Any player in the league." } },
      `\`⇥\` finishes whatever you are typing: a command, a team, a day, a player from any letters of his name. \`help\` lists the commands, and \`help fa\` says what one takes.

No account yet? The [demo](/week?demo) has a sample team, and the terminal works on it. The output on these pages is from that team.`,
    ],
  },
  {
    id: "cv",
    title: "cv, on your computer",
    summary: "Install it, sign in, and use it in scripts.",
    parts: [
      `\`cv\` is the same terminal as a program of its own. It is built from source, so it needs [Rust](https://rustup.rs) 1.89 or later, on a Mac or Linux. The build takes a few minutes.

\`\`\`bash
# install it, or update it
${INSTALL}
# sign in, then open it
cv login
cv
\`\`\`

\`cv login\` shows a code and opens Court Vision in your browser: check that both show the same code, and approve it. To update \`cv\`, run the install line again.

## One line at a time
\`cv\` alone opens the shell, where you left it. With a command after it, \`cv\` runs that one and hands you back to your own shell. It starts in the folder the prompt was left in, so go into your team once and the rest follows.

\`\`\`bash
cv cd paint-beasts
cv today
cv fa thu --pos C
cv dime "who should I drop for a center?"
\`\`\`

Every command on these pages works after \`cv\`. A pipe there is your own shell's, so \`cv fa | grep C\` runs your \`grep\` on plain text. The terminal's own [filters](/developer?view=cli&g=pipes) work inside the shell that \`cv\` opens.

## In a script
Into a pipe or a file it prints plain text, without colors. There is nobody to ask there, so a move is sent only with \`-y\`; without it nothing is sent and \`cv\` exits with 1.

\`\`\`bash
cv cat . > lineup.txt
cv auto -y && echo "lineup set"
\`\`\``,
      {
        head: ["Exit code", "Means"],
        rows: [
          ["0", "it worked"],
          ["1", "it failed, or a move was not sent"],
          ["2", "a flag cv doesn't have"],
          ["127", "no such command"],
          ["130", "you stopped it with ⌃C"],
        ],
      },
      `## What it keeps
The sign-in, your history and the folder you were in are in \`~/.config/cv\` (or \`$XDG_CONFIG_HOME/cv\`), readable by you alone. \`cv logout\` ends the sign-in, and the [Account desk](/account) lists every terminal signed in and can sign out any of them.

Set \`NO_COLOR\` to turn the colors off.`,
    ],
  },
  {
    id: "places",
    title: "Places",
    summary: "Teams and days as folders, and what the folder you are in changes.",
    parts: [
      `The prompt is always somewhere, and its path reads like the app's own addresses.`,
      {
        head: ["Path", "What it is"],
        rows: [
          ["/", "the top"],
          ["/week", "your teams; ~ is short for it"],
          ["/week/paint-beasts", "a team: its week"],
          ["/week/paint-beasts/thu", "a day of that week"],
        ],
      },
      `The folder decides what a line means. In a team's folder \`auto\` sets today's lineup, and in \`thu\` it sets Thursday's. \`add\` in a later day's folder schedules the pickup for that day.

\`cd\` takes \`..\`, \`~\` and \`-\` as you would expect. \`cd ../sat\` goes from one day to another, and \`at thu\` before a command runs just that one on Thursday.`,
      { example: { line: "ls", team: true, says: "A team's folder: its week." } },
      `## What reads the folder
The commands marked "in a team's folder" need one, and so does an \`@\` word. These work anywhere, and are about your team inside one:`,
      {
        head: ["Command", "In a team's folder"],
        rows: [
          ["plays", "your matchup's plays; elsewhere, every game's scoring"],
          ["news", "your roster's; elsewhere, the league's"],
          ["games", "adds who plays for you and for your opponent"],
          ["view spurs", "both teams' players stand out"],
          ["dime", "Dime is told which team and day you are in"],
        ],
      },
      `In a day's folder these are about that day. Outside one, they are about today or the week:`,
      {
        head: ["Command", "In a day's folder"],
        rows: [
          ["auto, swap, start, bench, ir, mv", "change that day's lineup"],
          ["add", "schedules the pickup, if the day is still to come"],
          ["matchup", "that day, spot against spot; view matchup too"],
          ["fa", "who plays that day, by what they add to it"],
          ["games", "that night's games"],
          ["ls, cat .", "that day's lineup"],
          ["@bench, @out, @fa", "who fits on that day"],
        ],
      },
      `\`today\`, \`who\` and \`drop\` are about now, whichever day you are in.`,
      `## The prompt and the page
\`cd\` moves the prompt and leaves the page where it is, so you can work on a team while you look at something else. \`nav\` opens a place in the app, and \`nav\` alone opens the one the prompt is in.

The desks are folders beside \`/week\`, with nothing inside them: they are there for \`nav\`.`,
      { list: "places" },
    ],
  },
  {
    id: "players",
    title: "Naming players",
    summary: "Any letters of a name, nicknames, and the @words that pick players for you.",
    parts: [
      `Type any part of a name. \`stats wemb\`, \`stats bron\` and \`stats jokic\` all work, accents and capitals don't matter, and \`⇥\` fills in the rest. If the letters fit more than one player the terminal lists them and does nothing.

Commands that only look someone up take any player in the league. A move takes only players it could be about: yours, or the free agents after \`add\`.

Where a command takes two players it finds where one name ends: \`swap maxey white\`. If that could be read two ways, quote them, or put a comma between them for \`diff\` and \`plays\`.

## Nicknames
What everyone calls a player names him, and only him.`,
      { list: "called" },
      `## Words that pick for you
A word with an \`@\` stands for whoever fits it right now. In a day's folder it reads that day.`,
      { list: "macros" },
      { example: { line: "ls @worst", says: "Who a word means, and why, before you use it." } },
      `When a word names several players and the command needs one, \`⇥\` walks through them.`,
    ],
  },
  {
    id: "moves",
    title: "Changing your team",
    summary: "The plan, the question, and what is sent.",
    parts: [
      `Every command that changes your team does the same three things: it works the move out against your team as it stands, prints what it would do, and asks. Only \`y\` sends it. Enter on its own, or anything else, sends nothing.`,
      { example: { line: "add ausar thompson drop kessler", says: "The plan, the question, and the answer.", keys: ["y\r"] } },
      {
        head: ["Flag", "What it does"],
        rows: [
          ["--dry", "print the plan, ask nothing, send nothing"],
          ["-y", "send without asking (--yes, or -f on the Unix names)"],
        ],
      },
      `## Which day
A lineup move acts on the day whose folder you are in, or on today from the team's own folder. A lineup you set for today carries into the days after it, until a day that has a lineup of its own; the plan says which days those are.

A drop is always made now. A pickup is made now from today, and scheduled from a later day: \`pickups\` lists what is waiting and \`cancel\` calls one off.

## What it won't do
- A player you [protected](/developer?view=cli&c=protect) is never dropped.
- A move your league wouldn't take is refused with the reason, before anything is asked.
- Moves go to ESPN. A Yahoo team can be read here, and its moves are made in Yahoo.

Every move, wherever it was made, is in \`git log\`.`,
    ],
  },
  {
    id: "pipes",
    title: "Pipes",
    summary: "Sort, search and cut what a command prints.",
    parts: [
      `A \`|\` hands what one command prints to a filter. The filters work on a table's rows, so the headings stay and a player's name is still a link.`,
      { list: "filters" },
      { example: { line: "fa | sort -r fpts | head -5", says: "The best scorers who are free, whatever their schedule." } },
      { example: { line: 'fa | grep "SG|SF" | head -3', says: "Two positions at once." } },
      `- \`grep\` takes any words. Up to three capitals match only as a word of their own, so \`grep C\` is the centers and not every Coby. \`"C|PF"\` is either, and \`grep -v\` is everything but.
- \`sort\` takes a column by its heading or its number. \`-r\` puts the biggest first.
- After \`plays\`, \`grep\` searches the whole game and then each new play as it comes.
- A move can't go through a pipe, except with \`--dry\`.`,
      { example: { line: "auto week --dry | wc", says: "How many moves the best week takes." } },
    ],
  },
  {
    id: "keys",
    title: "Keys",
    summary: "What the keyboard does at the prompt, in a view and on the page.",
    parts: [
      {
        head: ["At the prompt", ""],
        rows: [
          ["⇥", "finish the word; again to walk the choices, ⇧⇥ to go back"],
          ["→ or ⌃E", "take the gray end of the line, from your history"],
          ["↑ ↓", "the lines you ran before (⌃P ⌃N)"],
          ["⌃A ⌃E", "the start and the end of the line"],
          ["⌃W ⌃U ⌃K", "cut the word before, everything before, everything after"],
          ["⌃Y", "paste what was cut"],
          ["⌃C", "drop the line, or stop what is running"],
          ["⌃L", "clear the screen"],
        ],
      },
      {
        head: ["In the app", ""],
        rows: [
          ["`", "open the terminal, and close it"],
          ["⌃⏎", "full height, when it is under the desk"],
          ["esc", "give the page its keys back; the terminal stays open"],
        ],
      },
      {
        head: ["In a view", ""],
        rows: [
          ["q", "back to the prompt"],
          ["⇥", "the next panel"],
          ["↑ ↓ ← →", "move in the panel you are in"],
          ["[ ]", "the night's other games, or the week's other days"],
          ["⏎", "the season of the player you are on"],
          ["f", "keep only some kinds of play"],
          ["/", "search the plays: a player, a team, a quarter, what happened"],
        ],
      },
      `A view's last line lists the keys that work in it. In \`cv\`, \`⌃D\` on an empty line leaves.`,
    ],
  },
];

/** The examples a guide shows, in order. */
export function guideExamples(g: CliGuide): Example[] {
  return g.parts.flatMap((p) => (typeof p === "object" && "example" in p ? [p.example] : []));
}
