import type { Example } from "./examples";

/**
 * What the CLI docs say about each command beyond its line in the terminal's own table
 * (reference.ts): how it is used, examples, and what goes with it. A command added to the terminal
 * needs a page here: `cli-docs.test.ts` fails until it has one. After a change to an example,
 * `bun scripts/cli-examples.ts <command>` records what it prints.
 */
export interface CommandPage {
  /** The command's name. */
  id: string;
  /** The guides' little markdown (renderGuide). */
  body?: string;
  /** What can follow it, where the table's usage line doesn't say enough. */
  takes?: Array<[string, string]>;
  examples?: Example[];
  /** Pages that go with it: a command, `guide:<id>` or `place:<path>`. */
  see?: string[];
  /** It reads or changes the team the prompt is in: it needs a team's folder. */
  team?: true;
}

export const PAGES: CommandPage[] = [
  // ---- Look around
  {
    id: "cd",
    body: `Moves the prompt from folder to folder and leaves the page behind it alone; \`nav\` is the one that moves the page.

A command is about the folder you are in. In a team's folder it means that team, today. In a day's folder it means that day, and so do the moves you make there.`,
    takes: [
      ["cd paint-beasts", "a team, from the top"],
      ["cd thu", "a day of its week, from the team's folder"],
      ["cd ../sat", "from one day to another"],
      ["cd ~/paint-beasts/week/thu", "any folder, from anywhere"],
      ["cd ..", "up one"],
      ["cd", "the top, the same as cd ~"],
      ["cd -", "where you were before"],
    ],
    examples: [{ line: "cd thu", team: true, says: "Work on Thursday: what you add now is scheduled for it.", out: false }],
    see: ["ls", "nav", "place:~"],
  },
  {
    id: "ls",
    body: `What is in the folder you are in: its files, a line on each, and the folders inside it. A path lists another one without going there. A team's \`week\` is a table, a day to a row.

It lists the players a macro names too, before you use one in a move.`,
    examples: [
      { line: "ls", team: true, says: "A team's folder." },
      { line: "ls week", team: true, says: "Its week." },
      { line: "ls ~", says: "The top." },
      { line: "ls @fa:5", says: "The five free agents worth the most to your week." },
    ],
    see: ["cat", "cd", "macros", "place:~"],
  },
  {
    id: "cat",
    body: `Prints a file. Its name alone does the same, so \`cat\` is mostly for reading another folder's from where you are. What comes after the name goes to the command that prints it: \`cat fa C 5\` is \`fa C 5\`.

Given a folder it prints the lineup: \`cat thu\` a day's, \`cat ~/paint-beasts\` a team's, and \`cat .\` that of wherever you are.`,
    takes: [
      ["cat roster", "a file here"],
      ["cat thu/fa", "one of a day's"],
      ["cat ~/paint-beasts/matchup", "one of a team's, from anywhere"],
      ["cat thu", "a day's lineup"],
      ["cat /bin/swap", "what a command takes, as help swap"],
    ],
    examples: [
      { line: "cat thu", team: true, says: "Thursday's lineup, from the team's folder." },
      { line: "cat roster | head -5", team: true, says: "It goes through a pipe as anything else does." },
    ],
    see: ["ls", "place:paint-beasts/lineup", "guide:pipes"],
  },
  {
    id: "pwd",
    examples: [{ line: "pwd" }],
    see: ["cd"],
  },
  {
    id: "nav",
    body: `\`cd\` moves the prompt, \`nav\` moves the page. On its own it opens where the prompt is: a team's day opens the Week desk on that day, and the top opens Home. In \`cv\` it opens your browser and prints the address; over SSH it only prints it.

From inside a team's folder a desk needs its slash (\`nav /scout\`), as any path from the top does.`,
    examples: [
      { line: "nav", team: true, says: "Open this team's week.", out: false },
      { line: "nav /scout", says: "Open the Scout desk.", out: false },
    ],
    see: ["cd", "open"],
  },

  // ---- Your team
  {
    id: "today",
    team: true,
    body: `Starts from what is wrong with today: a starter who is out, one with no game while someone on your bench has one, a pickup worth more than your last man. Under each is the command that makes the move, so \`today\` and then a line or two is most of a day's work.`,
    examples: [{ line: "today" }],
    see: ["auto", "add", "guide:moves"],
  },
  {
    id: "matchup",
    team: true,
    body: `The score, the projected finish and the games left, then a day of it spot against spot. The arrow points at whoever is ahead in that spot. In a category league it shows the categories.

\`--watch\` keeps today's on the screen and redraws it as the box scores are pushed. ⌃C stops it. For the whole screen, with the plays, there is \`view matchup\`.`,
    examples: [
      { line: "matchup", says: "Today." },
      { line: "matchup thu", says: "A day to come, by projection." },
      { line: "matchup --watch", says: "Kept up to date while games are on.", out: false },
    ],
    see: ["view", "top", "who"],
  },
  {
    id: "roster",
    team: true,
    body: `Your players by spot: the days they play this week, the games they have left, what they score a game, and who is hurt. Pipe it to sort or search it.`,
    takes: [["roster them", "your opponent's"]],
    examples: [
      { line: "roster" },
      { line: "roster | sort -r fpts | head -5", says: "Your best five this week." },
      { line: "roster | grep out", says: "Who is ruled out." },
    ],
    see: ["cat", "fa", "guide:pipes"],
  },
  {
    id: "fa",
    team: true,
    body: `Free agents in the order of what each adds to your week, once the player he would replace is gone. That is not who averages the most: a free agent with three games left can be worth more than a better one with a single game. The last line is the \`add\` that would take the first of them.

With a day it lists only those who play that day, by what they add to it. The words go in any order, and a position or a number needs no flag: \`fa thu C 5\` is \`fa thu --pos C --n 5\`. It lists 15 unless you say, and 50 at most.`,
    examples: [
      { line: "fa C 5", says: "The five best centers for your week." },
      { line: "fa thu", says: "Who helps on Thursday." },
      { line: "fa --waivers", says: "Those on waivers." },
    ],
    see: ["add", "macros", "pickups"],
  },
  {
    id: "pickups",
    team: true,
    body: `The pickups you scheduled for later days, how the last ones went, and the adds your league leaves you this week. \`cancel\` calls one off.`,
    examples: [{ line: "pickups", out: false }],
    see: ["add", "at", "cancel", "df"],
  },

  // ---- Players and games
  {
    id: "stats",
    body: `Tonight's line if he is playing, his season, his last five games and a bar for every game of the season. It works from anywhere, for any player in the league.`,
    examples: [{ line: "stats wemby" }],
    see: ["view", "diff", "news", "guide:players"],
  },
  {
    id: "news",
    body: `With a name: his status, who says so, and the latest on him. Alone in a team's folder: the latest on your roster.`,
    takes: [["news --league", "the latest across the league"]],
    examples: [
      { line: "news wemby", out: false },
      { line: "news --league", out: false },
    ],
    see: ["stats", "roster"],
  },
  {
    id: "open",
    body: `Opens him in the app: in the Week desk's stats pane when the page behind the terminal has him, and on the Scout desk otherwise. A click on any player's name in the terminal does the same.`,
    examples: [{ line: "open wemby", out: false }],
    see: ["view", "stats", "nav"],
  },
  {
    id: "view",
    body: `The one command that takes the whole screen. It shows a player's season, a game or your matchup, and what is live stays live. \`q\` closes it and you are back at the prompt.

The keys that work are along its last line. \`⇥\` moves between panels and the arrows move inside one. In a game or a matchup \`⏎\` opens a player's season over it, \`p\` keeps only his plays and \`/\` searches them all (\`/spurs q4\`, \`/step-back three\`); in a matchup \`o\` opens his game.`,
    takes: [
      ["view wemby", "his season, stat by stat"],
      ["view spurs", "their game: tonight's, else the latest"],
      ["view sas@dal", "a game by its two teams"],
      ["view spurs 12/20", "a night by its date, or yesterday, tue"],
      ["view game", "tonight's games one at a time, [ and ] between them"],
      ["view game wemby", "the game he plays in"],
      ["view matchup", "your matchup: both lineups, the plays, the week"],
      ["view matchup thu", "a day of it"],
      ["view player washington", "a player whose name is a team's too"],
    ],
    examples: [
      { line: "view wemby", says: "A player's season.", view: true, cols: 88 },
      { line: "view spurs", says: "A game: the box scores and the plays.", view: true, cols: 88 },
      { line: "view matchup", team: true, says: "Your matchup.", view: true, cols: 88 },
    ],
    see: ["stats", "matchup", "plays"],
  },
  {
    id: "games",
    body: `A night's games with the score or the tip-off, in your own time zone. In a team's folder it says under them who plays for you and for your opponent.`,
    takes: [
      ["games thu", "a day of this week"],
      ["games yesterday", "or tomorrow"],
      ["games 12/25", "any date"],
    ],
    examples: [
      { line: "games" },
      { line: "games | grep SAS", says: "One team's." },
    ],
    see: ["plays", "view", "who"],
  },
  {
    id: "plays",
    body: `Prints a game's plays and goes on as they happen, until the game ends or ⌃C. In a team's folder, on its own, it follows your matchup: every play with one of your players or theirs, from every game on. Anywhere else it is every game's scoring plays.

A pipe searches the whole game: \`plays spurs | grep dunk\` prints every dunk so far, then each new one.`,
    takes: [
      ["plays spurs", "one game, tonight's or the latest; sas@dal names both"],
      ["plays wemby", "one player's; wemby, castle two players'"],
      ["plays spurs rebounds", "only some kinds, from the list below"],
    ],
    examples: [
      { line: "plays spurs --scoring --once -n 6", says: "The last six scoring plays, without following." },
      { line: "plays spurs --once | grep dunk", says: "Every dunk of the game." },
      { line: "plays wemby threes blocks", says: "A player's threes and blocks as they happen.", out: false },
    ],
    see: ["tail", "view", "games"],
  },

  // ---- Change your team
  {
    id: "auto",
    team: true,
    body: `Works out the best lineup for today, or for the day you are in, and shows what it would move. \`auto week\` does every day left, each with its own lineup.`,
    examples: [
      { line: "auto" },
      { line: "auto week --dry", says: "Every day left, only to look at." },
    ],
    see: ["today", "swap", "guide:moves"],
  },
  {
    id: "swap",
    team: true,
    body: `Two of your players trade spots. Both have to be able to play the other's. Quote a name when two run together: \`swap "jalen williams" white\`.`,
    examples: [{ line: "swap maxey white" }],
    see: ["start", "bench", "mv"],
  },
  {
    id: "start",
    team: true,
    body: `Puts a bench player in a spot he can play: an open one, or one held by a starter who isn't playing.`,
    examples: [
      { line: "start white" },
      { line: "start @bench", says: "Whoever on your bench has a game.", out: false },
    ],
    see: ["bench", "swap", "auto"],
  },
  {
    id: "bench",
    team: true,
    examples: [{ line: "bench @out", says: "Whoever is ruled out today." }],
    see: ["start", "ir"],
  },
  {
    id: "ir",
    team: true,
    body: `Moves an injured player to an open IR spot, which frees his place on the roster. \`start\` or \`bench\` brings him back.`,
    examples: [{ line: "ir maxey" }],
    see: ["bench", "add"],
  },
  {
    id: "add",
    team: true,
    body: `Picks up a free agent, with the drop that makes room for him when your roster is full. The plan says when he counts from, what he adds to your week and how many adds you have left.

In a later day's folder, or with \`at thu\`, the pickup is scheduled: Thursday's is first tried at Wednesday's first tip-off. An add counts for Thursday from then on, and the player you drop still plays out Wednesday. With no games on Wednesday, it is tried as Wednesday begins. \`pickups\` lists what is waiting.

Nobody on waivers can be added, only claimed. \`--claim\` schedules a pickup for the day his waivers end: the claim goes in the evening before, and ESPN runs the league's claims early that day. If you win him your team goes to the back of the waiver order, and \`cancel\` takes the claim back until ESPN has run it. A pickup without it waits for him to clear, and a team that claims him gets him first. Leagues that bid for players on waivers aren't covered.`,
    takes: [
      ["add ausar thompson", "with a roster spot open"],
      ["add ausar thompson drop kessler", "and who goes"],
      ["add @fa:1 drop @worst", "the best free agent for your week, for the drop the engine would make"],
    ],
    examples: [
      { line: "add ausar thompson drop kessler" },
      { line: "at thu add ausar thompson drop kessler", says: "The same on Thursday, scheduled." },
      { line: "add bub carrington drop kessler --claim", says: "He is on waivers, so he is claimed." },
    ],
    see: ["fa", "drop", "pickups", "cancel", "at"],
  },
  {
    id: "drop",
    team: true,
    body: `Lets him go now, whichever day's folder you are in. If his game has started he plays the day out and leaves from the next one. A player you protected is refused.`,
    examples: [{ line: "drop hart" }],
    see: ["add", "protect", "macros"],
  },
  {
    id: "cancel",
    team: true,
    body: `Calls off a scheduled pickup, by the player you were picking up. On its own it lists the ones waiting.`,
    examples: [{ line: "cancel ausar thompson", out: false }],
    see: ["pickups", "add"],
  },
  {
    id: "protect",
    team: true,
    body: `The lock on the Week desk, from the prompt. Nothing drops him while it is on: not you, not Dime, not a pickup you scheduled earlier.`,
    examples: [{ line: "protect jokic" }],
    see: ["unprotect", "drop"],
  },
  {
    id: "unprotect",
    team: true,
    examples: [{ line: "unprotect jokic", before: ["protect jokic -y"] }],
    see: ["protect"],
  },

  // ---- Dime
  {
    id: "dime",
    body: `Asks Dime, who reads the place the prompt is in and the page behind it, and answers here as it writes. The question needs quotes only if it has a \`|\` in it; after \`cv\`, quote it, or your own shell reads the \`?\`. ⌃C stops reading; Dime still finishes the answer, and every chat is on the AI desk.

When Dime proposes a move, the terminal prints its plan after the answer and asks y or N, one at a time, as for a move of your own.`,
    takes: [['dime -c "and thursday?"', "follow up on the last question asked from here (--continue)"]],
    examples: [{ line: 'dime "who sits tonight?"', says: "On the demo team the answer is a sample." }],
    see: ["today", "guide:moves"],
  },

  // ---- As on any Unix
  {
    id: "top",
    team: true,
    body: `Your matchup, kept on the screen and redrawn as the box scores are pushed. ⌃C stops it.`,
    examples: [{ line: "top" }],
    see: ["watch", "view"],
  },
  {
    id: "watch",
    body: `Runs a command again each time the scores change, and prints it in place until ⌃C. It takes the ones the scores change: \`matchup\`, \`games\`, \`who\`, \`roster\`, \`lineup\`, \`cat\`, \`ls\` and \`today\`. Quote the command when it has a pipe in it.`,
    examples: [
      { line: 'watch "roster | sort -r fpts | head -3"', team: true, says: "Your three best, kept current." },
      { line: "watch games", out: false },
    ],
    see: ["top", "tail"],
  },
  {
    id: "tail",
    body: `The last ten plays of a game. \`-f\` stays and prints the ones to come. What \`plays\` takes works here, and after a pipe \`tail\` is a filter: the last rows of whatever came before it.`,
    examples: [
      { line: "tail spurs" },
      { line: "tail -f spurs", says: "Follow it.", out: false },
    ],
    see: ["plays", "guide:pipes"],
  },
  {
    id: "who",
    team: true,
    examples: [{ line: "who" }],
    see: ["matchup", "games"],
  },
  {
    id: "mv",
    team: true,
    body: `Moves a player to a spot by its name, to the bench, to IR, or into another player's place.`,
    takes: [
      ["mv white ut", "a spot"],
      ["mv garland bench", "as bench garland"],
      ["mv maxey ir", "as ir maxey"],
      ["mv white hart", "the spot another holds, as swap white hart"],
    ],
    examples: [{ line: "mv white hart" }],
    see: ["swap", "bench", "ir"],
  },
  {
    id: "rm",
    team: true,
    body: `\`-f\` sends without asking, as \`-y\` does.`,
    examples: [{ line: "rm hart" }],
    see: ["drop", "chmod"],
  },
  {
    id: "chmod",
    team: true,
    body: `A player is a file and dropping him is a write, so taking write permission away protects him.`,
    takes: [
      ["chmod -w jokic", "nothing drops him, as protect"],
      ["chmod +w jokic", "he can be dropped again, as unprotect"],
    ],
    examples: [{ line: "chmod -w jokic" }],
    see: ["protect", "unprotect"],
  },
  {
    id: "at",
    team: true,
    body: `Runs one command as if you were in that day's folder, without moving there. With \`add\` that schedules a pickup.`,
    examples: [
      { line: "at thu add ausar thompson drop kessler", says: "A pickup for Thursday." },
      { line: "at thu auto", says: "Thursday's best lineup." },
    ],
    see: ["add", "pickups", "cd"],
  },
  { id: "atq", team: true, see: ["pickups", "at"] },
  { id: "atrm", team: true, examples: [{ line: "atrm ausar thompson", out: false }], see: ["cancel", "at"] },
  {
    id: "diff",
    body: `Two players side by side, the better number of each pair in green. With two days it is what changes between their lineups, which needs a team's folder.

A comma or quotes keep a long name whole: \`diff wemby, "shai gilgeous-alexander"\`.`,
    examples: [
      { line: "diff wemby jokic" },
      { line: "diff tue wed", team: true, says: "Two days of your week.", out: false },
    ],
    see: ["stats", "cat"],
  },
  {
    id: "df",
    team: true,
    examples: [{ line: "df" }],
    see: ["pickups", "roster"],
  },
  {
    id: "git",
    team: true,
    body: `\`git log\` is the team's \`log\`: every move made on it, when, and by what (you, your league's app, Dime, a scheduled pickup). \`git log -5\` is the last five. \`git status\` is \`today\`.`,
    examples: [
      { line: "git log -5", out: false },
      { line: "git status", out: false },
    ],
    see: ["place:paint-beasts/log", "today", "pickups"],
  },
  {
    id: "whereis",
    team: true,
    body: `Whose team he is on in your league, or that he is free, or on waivers and until when. ESPN leagues only.`,
    examples: [{ line: "whereis wemby", out: false }],
    see: ["fa", "add"],
  },
  { id: "less", examples: [{ line: "less wemby", out: false }], see: ["view"] },
  { id: "man", examples: [{ line: "man fa" }], see: ["help"] },

  // ---- The shell
  {
    id: "help",
    body: `On its own it is about the folder you are in: the files there and the commands that work on them. \`help --all\` is every command with its line, the Unix names among them, and \`help fa\` is one, with what it takes.`,
    examples: [
      { line: "help", team: true, says: "In a team's folder." },
      { line: "help matchup" },
    ],
    see: ["ls", "macros", "guide:keys", "place:bin"],
  },
  {
    id: "macros",
    body: `Lists the words that name players for you. \`ls @worst\` says who one is right now, and why.`,
    examples: [{ line: "macros", cols: 100 }],
    see: ["guide:players", "ls"],
  },
  {
    id: "history",
    body: `The lines you ran, kept between visits. ↑ and ↓ walk them, and the gray words after the cursor are the end of one that starts as you have: → takes it.`,
    see: ["guide:keys"],
  },
  { id: "clear", body: `⌃L does the same.`, see: ["guide:keys"] },
  { id: "exit", body: `In the app it closes the pane, and so does the backtick. What was on the screen is there when you open it again. In \`cv\` it is ⌃D's twin.`, see: ["guide:start"] },

  // ---- Only in cv
  {
    id: "login",
    body: `Shows a code and opens Court Vision in your browser. Check that the page shows the same code and approve it. No password is typed here and no key is pasted: this terminal gets a token of its own, which reaches only what the terminal uses.

The terminal is listed on the Account desk by your computer's name, and can be signed out from there. A sign-in ends by itself after 90 days without use.

\`\`\`bash
cv login
\`\`\``,
    see: ["logout", "whoami", "guide:cv"],
  },
  { id: "logout", body: `Ends this terminal's token. The Account desk does the same for any terminal, from anywhere.`, see: ["login"] },
  { id: "whoami", body: `Also says what this terminal is called on the Account desk.`, see: ["login"] },
];
