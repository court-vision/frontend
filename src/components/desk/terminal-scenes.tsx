"use client";

/*
 * MOCK: the terminal's scripted scenes, on the demo desks' own sample data (Paint Beasts v Splash
 * Dept., Tue 11/10). Every number is one the demo page shows, or made up to fit it.
 */

import { Acc, Answer, B, Cmd, D, Dn, F, Gap, L, Live, Lv, M, Menu, MenuCol, MenuHint, Mid, S, St, Tbl, Tool, Up, V, W, Wn } from "./terminal-pieces";

export interface Scene {
  cwd: string;
  context: string;
  height?: number;
  feed?: React.ReactNode;
  /** Phones: the command bar above the desk tabs. */
  phone?: { cwd: string; input: React.ReactNode; chips?: string[]; feed?: React.ReactNode };
}

const PB = "~/paint-beasts";
const TUE = "~/paint-beasts/tue";

const noGame = <D>no game</D>;

// ---------------------------------------------------------------------------
// 1. Reading: cd, ls, and Tab on a name
// ---------------------------------------------------------------------------

const read: Scene = {
  cwd: TUE,
  context: "Week · Paint Beasts · Tue 11/10",
  height: 404,
  feed: (
    <>
      <Cmd cwd={PB}>
        <V>cd</V> tue
      </Cmd>
      <Cmd cwd={TUE}>
        <V>ls</V>
      </Cmd>
      <Tbl
        cols="4ch 18ch 4ch 17ch 4ch 6ch 6ch auto"
        head={["SLOT", "PLAYER", "NBA", "GAME", ">MIN", ">FPTS", ">AVG", ""]}
        rows={[
          ["PG", <W key="w">Tyrese Maxey</W>, "PHI", <span key="g">@POR  <Wn>out</Wn></span>, <D key="m">·</D>, <D key="f">·</D>, "40.0", <Wn key="n">Left Knee · White can start</Wn>],
          ["SG", <W key="w">Jalen Williams</W>, "OKC", <span key="g">@SAS  <Lv>● Q2 7:48</Lv></span>, "12", "21.5", "42.0", ""],
          ["SF", <W key="w">Scottie Barnes</W>, "TOR", <span key="g">@MIA  <D>final</D></span>, "34", <Up key="f">44.0</Up>, "41.0", ""],
          ["PF", <W key="w">Jaren Jackson Jr.</W>, "MEM", noGame, <D key="m">·</D>, <D key="f">·</D>, "38.5", ""],
          ["C", <W key="w">Nikola Jokić</W>, "DEN", <span key="g">HOU   <Lv>● Q3 4:12</Lv></span>, "22", "41.5", "57.5", ""],
          ["G", <W key="w">Darius Garland</W>, "CLE", noGame, <D key="m">·</D>, <D key="f">·</D>, "35.5", ""],
          ["F", <W key="w">Jalen Johnson</W>, "ATL", noGame, <D key="m">·</D>, <D key="f">·</D>, "45.0", ""],
          ["UT", <W key="w">Alperen Şengün</W>, "HOU", <span key="g">@DEN  <Lv>● Q3 4:12</Lv></span>, "22", "33.0", "45.0", ""],
          ["UT", <W key="w">Trey Murphy III</W>, "NOP", noGame, <D key="m">·</D>, <D key="f">·</D>, "34.0", ""],
          ["UT", <W key="w">Josh Hart</W>, "NYK", noGame, <D key="m">·</D>, <D key="f">·</D>, "32.5", ""],
          [<D key="b">BE</D>, <W key="w">Derrick White</W>, "BOS", <span key="g">@LAL  10:30P</span>, <D key="m">·</D>, <D key="f">·</D>, "33.5", <Acc key="n">today&apos;s move: start him</Acc>],
          [<D key="b">BE</D>, <W key="w">Walker Kessler</W>, "UTA", noGame, <D key="m">·</D>, <D key="f">·</D>, "28.0", ""],
          [<D key="b">BE</D>, <W key="w">Keegan Murray</W>, "SAC", noGame, <D key="m">·</D>, <D key="f">·</D>, "26.0", ""],
        ]}
      />
      <L>
        <D>  4 playing · 6 idle · 1 out · 3 live now · you 202.6 v 344.9 projected tonight</D>
      </L>
      <Gap />
      <Live cwd={TUE}>
        <V>swap</V> Jalen Williams
      </Live>
      <Menu
        items={[
          ["Jalen Williams", "SG · OKC · Q2 7:48"],
          ["Jalen Johnson", "F · ATL · no game"],
          ["Jaren Jackson Jr.", "PF · MEM · no game"],
        ]}
      />
      <MenuHint>3 on Paint Beasts match &quot;ja&quot; · ⇥ next · ⇧⇥ back · ⏎ take</MenuHint>
    </>
  ),
};

// ---------------------------------------------------------------------------
// 2. Writing: a confirmation line, then y/N
// ---------------------------------------------------------------------------

const write: Scene = {
  cwd: TUE,
  context: "Week · Paint Beasts · Tue 11/10",
  height: 372,
  feed: (
    <>
      <Cmd cwd={TUE}>
        <V>stats</V> wemby
      </Cmd>
      <L>
        {"  "}
        <B>Victor Wembanyama</B>
        <D>  SAS · C · on Splash Dept. · v OKC </D>
        <Lv>● Q2 7:48</Lv>
      </L>
      <Tbl
        cols="8ch 4ch 5ch 5ch 4ch 4ch 4ch 4ch 9ch 8ch 4ch 6ch"
        head={["", ">MIN", ">PTS", ">REB", ">AST", ">STL", ">BLK", ">TO", ">FG", ">FT", ">3PM", ">FPTS"]}
        rows={[
          [<Mid key="r">tonight</Mid>, "15", "14", "5", "1", "0", "2", "1", "5/10", "2/4", "2", <B key="f">27.0</B>],
          [<Mid key="r">season</Mid>, "33", "25.4", "11.8", "3.6", "1.2", "3.4", "3.2", "9.4/19.6", "4.6/5.8", "1.6", <B key="f">56.0</B>],
        ]}
      />
      <Gap />
      <Cmd cwd={TUE}>
        <V>swap</V> maxey white
      </Cmd>
      <L>
        {"  "}
        <B>Paint Beasts</B>
        <D> · lineup · Tue 11/10</D>
      </L>
      <Tbl
        cols="1ch 15ch 9ch 13ch auto"
        rows={[
          [<St key="a">↑</St>, <W key="w">Derrick White</W>, <St key="m">BE → PG</St>, <D key="g">@LAL 10:30P</D>, <Up key="p">+33.5 proj</Up>],
          [<St key="a">↓</St>, <W key="w">Tyrese Maxey</W>, <St key="m">PG → BE</St>, <D key="g">@POR</D>, <Wn key="p">out · Left Knee</Wn>],
        ]}
      />
      <L>
        {"  Send to ESPN? "}
        <D>[y/N]</D> y
      </L>
      <L>
        {"  "}
        <Up>✓ sent</Up>
        <D> · ESPN has it · 0.8 s · the desk moved White to PG</D>
      </L>
      <Gap />
      <Cmd cwd={TUE}>
        <V>add</V> dyson daniels <V>drop</V> <M>@worst</M>
      </Cmd>
      <L>
        {"  "}
        <B>Paint Beasts</B>
        <D> · add and drop · counts from Wed 11/11, tonight&apos;s games have started</D>
      </L>
      <Tbl
        cols="1ch 18ch 12ch auto"
        rows={[
          [<Up key="a">+</Up>, <W key="w">Dyson Daniels</W>, <D key="p">PG/SG · ATL</D>, <Up key="n">+94.2 to your week</Up>],
          [<Dn key="a">−</Dn>, <W key="w">Walker Kessler</W>, <D key="p">C · UTA</D>, <D key="n">ROS 27.5 · the engine&apos;s drop (<M>@worst</M>)</D>],
        ]}
      />
      <L>
        <D>  uses 1 of the 5 adds left this matchup</D>
      </L>
      <Live cwd="" ghost="">
        {"  Send to ESPN? "}
        <D>[y/N]</D>{" "}
      </Live>
    </>
  ),
};

// ---------------------------------------------------------------------------
// 3. Macros: words that expand, and Tab walks what they expand to
// ---------------------------------------------------------------------------

const macros: Scene = {
  cwd: PB,
  context: "Week · Paint Beasts · this week",
  height: 340,
  feed: (
    <>
      <Cmd cwd={PB}>
        <V>macros</V>
      </Cmd>
      <Tbl
        cols="8ch 62ch auto"
        rows={[
          [<M key="m">@fa:N</M>, "the top N free agents, by what each adds to your week", <D key="e">add @fa:5</D>],
          [<M key="m">@worst</M>, "the engine's drop: lowest rest-of-season price, not protected", <D key="e">drop @worst</D>],
          [<M key="m">@out</M>, "your players ruled out for the day", <D key="e">bench @out</D>],
          [<M key="m">@idle</M>, "starters with no game that day", <D key="e">swap @idle @bench</D>],
          [<M key="m">@best</M>, "the engine's best lineup for the day", <D key="e">set @best</D>],
          [<M key="m">@opp</M>, "the other side's roster", <D key="e">stats @opp</D>],
        ]}
      />
      <Gap />
      <Cmd cwd={PB}>
        <V>drop</V> <M>@worst</M> <F>--dry</F>
      </Cmd>
      <L>
        {"  "}
        <M>@worst</M>
        <D>{" → "}</D>
        <W>Walker Kessler</W>
        <D>  C · UTA · ROS 27.5, lowest on Paint Beasts · not protected · nothing sent</D>
      </L>
      <Gap />
      <Live cwd={PB} after={<>{" "}<V>drop</V> <M>@worst</M></>}>
        <V>add</V> Keyonte George
      </Live>
      <MenuCol
        cols="2ch 18ch 6ch 4ch 9ch 6ch"
        right={[0, 4, 5]}
        on={1}
        items={[
          ["1", "Dyson Daniels", "PG/SG", "ATL", "31.4 exp", "+94.2"],
          ["2", "Keyonte George", "PG/SG", "UTA", "29.8 exp", "+89.4"],
          ["3", "Toumani Camara", "SF/PF", "POR", "28.9 exp", "+86.7"],
          ["4", "Scotty Pippen Jr.", "PG/SG", "MEM", "24.0 exp", "+72.0"],
          ["5", "Gradey Dick", "SG/SF", "TOR", "23.2 exp", "+69.6"],
        ]}
      />
      <MenuHint>
        <M>@fa:5</M> · what each adds to your week, v lineups as set · ⇥ next · ⇧⇥ back · ⏎ take · esc puts <M>@fa:5</M> back
      </MenuHint>
    </>
  ),
};

// ---------------------------------------------------------------------------
// 4. Dime: reads the page and the cwd, answers inline like an agent
// ---------------------------------------------------------------------------

const dime: Scene = {
  cwd: TUE,
  context: "Week · Paint Beasts · Tue 11/10",
  height: 316,
  feed: (
    <>
      <Cmd cwd={TUE}>
        <V>dime</V> <S>&quot;what is the page telling me&quot;</S>
      </Cmd>
      <L>
        <Acc>●</Acc> <B>Dime</B>
        <D> reads the Week desk · Paint Beasts · Tue 11/10</D>
      </L>
      <Tool name="matchup_now">449.5 – 477.5</Tool>
      <Tool name="projected_finish">1,538.1 – 1,493.9</Tool>
      <Tool name="day_edges">+8.5 · −142.3 · +95.0 · −37.0 · +58.5 · +38.0 · +23.5</Tool>
      <Tool name="todays_moves">Start White · Maxey ruled out</Tool>
      <Gap />
      <Answer>
        You&apos;re down 28.0 right now, but the week still leans your way: Paint Beasts are projected to finish 1,538.1 to 1,493.9, ahead by 44.2.
      </Answer>
      <Answer>
        Tonight is the hole. Splash Dept. projects 344.9 to your 202.6, which is the −142.3 under Tue. Thursday (−37.0) is the only other night they win.
      </Answer>
      <Answer>
        One thing on this page is yours to fix: Maxey is ruled out and Derrick White sits on your bench with a 10:30 PM game at LAL. <code>swap maxey white</code> makes that move
        <span style={{ display: "inline-block", width: "1ch", height: 15, marginLeft: 2, verticalAlign: -3, background: "var(--accent)" }} />
      </Answer>
      <Gap />
      <L>
        <D>  ⌃C stops · dime -c follows up · the chat is saved on the AI desk</D>
      </L>
    </>
  ),
};

// ---------------------------------------------------------------------------
// 5. Home: ~ is your teams, each team a directory; help
// ---------------------------------------------------------------------------

const home: Scene = {
  cwd: "~",
  context: "Home · 5 teams",
  height: 362,
  feed: (
    <>
      <Cmd cwd={PB}>
        <V>cd</V> ~
      </Cmd>
      <Cmd cwd="~">
        <V>ls</V>
      </Cmd>
      <Tbl
        cols="16ch 26ch 14ch 7ch auto"
        head={["TEAM", "LEAGUE", ">THIS WEEK", ">", "STATE"]}
        rows={[
          [<Acc key="t">paint-beasts/</Acc>, "The Sunday Run · 10 teams", "596.5 – 641.0", <Dn key="e">−44.5</Dn>, <Wn key="s">needs you · before 8:00 PM</Wn>],
          [<Acc key="t">nine-lives/</Acc>, "Office Cats League", "3 – 5 cats", "", <Wn key="s">your call</Wn>],
          [<Acc key="t">glass-cleaners/</Acc>, "Rec Center Run · 8 teams", "612.5 – 588.0", <Up key="e">+24.5</Up>, <D key="s">set</D>],
          [<Acc key="t">bank-shots/</Acc>, "Family League · 4 teams", "471.5 – 668.0", <Dn key="e">−196.5</Dn>, <D key="s">set</D>],
          [<Acc key="t">set-and-forget/</Acc>, "Beginner H2H · 10 teams", "655.0 – 512.5", <Up key="e">+142.5</Up>, <St key="s">autopilot · Dime is driving</St>],
        ]}
      />
      <L>
        <D>  desks </D>
        <Acc>scout/  draft/  team/  ai/  account/  dev/</Acc>
      </L>
      <Gap />
      <Cmd cwd="~">
        <V>help</V>
      </Cmd>
      <Tbl
        cols="7ch 58ch auto"
        rows={[
          [<D key="k">MOVE</D>, <span key="c"><V>cd</V> {"<team|day|desk>"}  <V>ls</V>  <V>pwd</V>  <V>open</V> {"<player>"}</span>, <D key="n">the desk follows cwd</D>],
          [<D key="k">READ</D>, <span key="c"><V>stats</V> {"<p>"}  <V>matchup</V>  <V>fa</V> <F>--pos C</F>  <V>news</V> {"<p>"}  <V>log</V></span>, ""],
          [<D key="k">WRITE</D>, <span key="c"><V>swap</V> {"<a> <b>"}  <V>start</V>  <V>bench</V>  <V>ir</V>  <V>add</V> {"<p>"}  <V>drop</V> {"<p>"}</span>, <D key="n">confirm line, then [y/N]</D>],
          [<D key="k">ASK</D>, <span key="c"><V>dime</V> <S>&quot;question&quot;</S>  <V>dime</V> <F>-c</F></span>, <D key="n">reads the page and cwd</D>],
          [<D key="k">MACROS</D>, <span key="c"><M>@fa:N  @worst  @out  @idle  @best  @opp</M></span>, <D key="n">macros explains each</D>],
          [<D key="k">LATER</D>, <span key="c"><V>fa</V> <F>--pos C</F> | <V>sort</V> ros | <V>head</V> 3</span>, <D key="n">pipes</D>],
        ]}
      />
      <Gap />
      <Live cwd="~" ghost="ne-lives/">
        <V>cd</V> ni
      </Live>
    </>
  ),
};

// ---------------------------------------------------------------------------
// 6. Phones: a command bar above the desk tabs; Tab is a row of chips
// ---------------------------------------------------------------------------

const phone: Scene = {
  cwd: TUE,
  context: "Week · Paint Beasts · Tue 11/10",
  phone: {
    cwd: "pb/tue",
    input: (
      <>
        <V>swap</V> maxey ja
      </>
    ),
    chips: ["Jalen Williams", "Jalen Johnson", "Jaren Jackson Jr."],
    feed: (
      <>
        <Cmd cwd="pb/tue">
          <V>ls</V> <M>@out</M>
        </Cmd>
        <L>
          {"  "}
          <W>Tyrese Maxey</W>
          <D> PG · PHI @POR · </D>
          <Wn>out</Wn>
        </L>
        <L>
          <D>  White (BE) can start: @LAL 10:30P</D>
        </L>
      </>
    ),
  },
};

export const SCENES: Record<string, Scene> = { read, write, macros, dime, home, phone };

/** The keys while the terminal has the keyboard (the status line shows these instead of the desk's). */
export const TERMINAL_KEYS: Array<[string, string]> = [
  ["⇥", "complete"],
  ["↑↓", "history"],
  ["⌃R", "search"],
  ["⌃L", "clear"],
  ["⌃⏎", "full height"],
  ["esc", "back to the desk"],
  ["`", "close"],
];

