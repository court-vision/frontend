"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { PlayerLink } from "@/components/desk/PlayerLink";
import { TeamLogo } from "@/components/desk/TeamLogo";
import { useGamePlaysQuery } from "@cv/core/hooks/useGamePlays";
import { userMessage } from "@cv/core/lib/api-error";
import { firstLines, heldBack, keeps, lineCount, periodTitle, playsByPeriod, type PeriodPlays, type PlaysFilter, type PlaysWho, type SubsLine, type Swing } from "@cv/core/lib/game-plays";
import { finds, marked, searchWords } from "@cv/core/lib/play-search";
import { clockText, type Focus } from "@cv/core/lib/scout";
import type { GamePlay } from "@cv/core/types/games";
import { Block, Skeleton } from "./blocks";
import { PlayFilters } from "./PlayFilters";
import { useScoutStore } from "./useScoutStore";
import dk from "@/components/desk/desk.module.css";
import s from "./scout.module.css";
import p from "./plays.module.css";

/** How many of the newest lines show before the whole game is asked for. */
const LATEST = 8;

const NONE: GamePlay[] = [];

interface PlaysProps {
  date: string;
  gameId: string;
  away: string;
  home: string;
  /** Its box score's lines: a play has a player's name short, and he is searched for by the whole of it. */
  people: readonly { player_id: number; player_name: string }[];
  /** One of tonight's games that has tipped: its plays keep coming. */
  tonight: boolean;
  open: (focus: Focus) => void;
}

/**
 * A game's play-by-play, newest first: the latest few lines, or the whole game
 * by period, of every play or of the kinds and the players picked and the words
 * searched for. The kinds stay picked from game to game; whose plays, and the
 * search, are this game's own. While plays come in, the lines stand still for
 * a reader who has scrolled past the top of them, and a count of the new ones
 * leads back up.
 */
export function Plays({ date, gameId, away, home, people, tonight, open }: PlaysProps) {
  const query = useGamePlaysQuery(date, gameId, { enabled: true, tonight });
  const plays = query.data?.plays ?? NONE;
  const kinds = useScoutStore((st) => st.playKinds);
  const setKinds = useScoutStore((st) => st.setPlayKinds);
  const [who, setWho] = useState<PlaysWho>(null);
  const filter = useMemo<PlaysFilter>(() => ({ kinds, who }), [kinds, who]);
  const [typed, setTyped] = useState("");
  const words = useMemo(() => searchWords(typed), [typed]);
  const names = useMemo(() => new Map(people.map((q) => [q.player_id, q.player_name])), [people]);
  const filtered = kinds.length > 0 || who != null || words.length > 0;
  const [whole, setWhole] = useState(false);
  const newest = plays.length > 0 ? plays[plays.length - 1].position : null;

  // The lines that came with the last change light up for a moment; what a first read brings does not.
  const [came, setCame] = useState({ newest, after: newest });
  if (newest !== came.newest) setCame({ newest, after: came.newest ?? newest });

  const { block, top, heldAt } = useHold(newest, tonight && plays.length > 0);

  const found = useMemo(() => (words.length > 0 ? plays.filter((q) => finds(q, words, names)) : plays), [plays, words, names]);
  const kept = useMemo(() => new Set(found.filter((q) => keeps(q, filter))), [found, filter]);
  const periods = useMemo(() => playsByPeriod(plays, (q) => kept.has(q)), [plays, kept]);
  const { shown, newer } = useMemo(() => heldBack(periods, heldAt), [periods, heldAt]);
  const total = lineCount(shown);
  // A line or two more than the latest few is not worth a button.
  const cut = !whole && total > LATEST + 2;
  const listed = useMemo(() => (cut ? firstLines(shown, LATEST) : shown), [cut, shown]);

  // Every sheet render hands down a new `open`: the rows keep one that calls the latest.
  const opener = useRef(open);
  useEffect(() => {
    opener.current = open;
  });
  const openPlayer = useCallback((id: number) => opener.current({ kind: "player", id }), []);

  const toTop = () => block.current?.scrollIntoView({ block: "start" });

  if (plays.length === 0) {
    if (query.error) {
      return (
        <Block title="Plays">
          <div className={dk.error}>{userMessage(query.error, "Couldn't load this game's plays")}</div>
        </Block>
      );
    }
    // Most games before this season have none on record: nothing to say on those.
    if (!tonight) return null;
    return <Block title="Plays">{query.isLoading ? <Skeleton rows={5} className={s.ledgerSkel} /> : <div className={s.blockEmpty}>None yet. They come in as the league posts them.</div>}</Block>;
  }

  return (
    <div ref={block}>
      <Block
        title="Plays"
        note={filtered ? `${kept.size} of ${plays.length} plays${swings(periods)}` : "newest first"}
        right={
          filtered ? (
            <button
              type="button"
              className={p.clear}
              title="Every play again"
              onClick={() => {
                setKinds([]);
                setWho(null);
                setTyped("");
              }}
            >
              Clear
            </button>
          ) : null
        }
      >
        <PlayFilters
          plays={plays}
          found={found}
          sides={[away, home]}
          filter={filter}
          typed={typed}
          onType={setTyped}
          onChange={(patch) => {
            if (patch.kinds) setKinds([...patch.kinds]);
            if (patch.who !== undefined) setWho(patch.who);
          }}
        />
        <div ref={top} className={p.top} aria-hidden />
        {kept.size === 0 ? <div className={`${s.blockEmpty} ${p.none}`}>{query.data?.final ? "Nothing like that in this game." : "Nothing like that yet."}</div> : null}
        {listed.map((g) => (
          <section key={g.period} className={p.period}>
            <div className={p.periodHead}>
              <span className={p.periodName}>{periodTitle(g.period)}</span>
              <span className={p.periodScore}>
                {away} <b>{g.away}</b> · {home} <b>{g.home}</b>
              </span>
              {newer > 0 ? (
                <button type="button" className={p.newer} onClick={toTop}>
                  <ArrowUp size={11} aria-hidden />
                  {newer} new
                </button>
              ) : null}
            </div>
            <ol className={p.lines}>
              {g.lines.map((l) =>
                l.kind === "subs" ? (
                  <SubsRow key={`s${l.id}`} line={l} words={words} openPlayer={openPlayer} />
                ) : (
                  <PlayRow key={l.play.play_id} play={l.play} swing={l.swing} words={words} came={came.after != null && l.position > came.after} away={away} home={home} openPlayer={openPlayer} />
                )
              )}
            </ol>
          </section>
        ))}
        {total > LATEST + 2 ? (
          <button
            type="button"
            className={p.more}
            aria-expanded={whole}
            onClick={() => {
              setWhole(!whole);
              if (whole) toTop();
            }}
          >
            {whole ? "Only the latest" : `All ${kept.size} plays`}
          </button>
        ) : null}
      </Block>
    </div>
  );
}

/**
 * Where the list was when its reader scrolled past the top of it: the newest
 * play's place then, or null while the top is in view (or still below). Only
 * for a list that is growing (`on`).
 */
function useHold(newest: number | null, on: boolean) {
  const block = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const latest = useRef(newest);
  const [heldAt, setHeldAt] = useState<number | null>(null);
  useEffect(() => {
    latest.current = newest;
  });
  useEffect(() => {
    const el = top.current;
    if (!on || !el) return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        const above = !entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0);
        setHeldAt((held) => (above ? (held ?? latest.current) : null));
      },
      { root: el.closest(`.${s.sheet}`) }
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, [on]);
  return { block, top, heldAt: on ? heldAt : null };
}

/** " · 8 lead changes · 5 ties": what the baskets shown did to the game, when they are all baskets. */
function swings(periods: PeriodPlays[]): string {
  const n = { lead: 0, tie: 0 };
  for (const g of periods) {
    for (const l of g.lines) {
      if (l.kind === "subs" || l.play.points === 0) return "";
      if (l.swing) n[l.swing]++;
    }
  }
  const said = (count: number, one: string) => (count > 0 ? ` · ${count} ${one}${count === 1 ? "" : "s"}` : "");
  return said(n.lead, "lead change") + said(n.tie, "tie");
}

const PlayRow = memo(function PlayRow({
  play,
  swing,
  words,
  came,
  away,
  home,
  openPlayer,
}: {
  play: GamePlay;
  swing: Swing | null;
  /** The words searched for: marked where the line has them. */
  words: readonly string[];
  came: boolean;
  away: string;
  home: string;
  openPlayer: (id: number) => void;
}) {
  const id = play.player_id;
  const door = id != null ? () => openPlayer(id) : undefined;
  return (
    <li className={`${p.row} ${door ? p.door : ""}`} data-scored={play.points > 0 || undefined} data-came={came || undefined} onClick={door}>
      <span className={p.clock}>{clockText(play.clock)}</span>
      <Side team={play.team} />
      <span className={p.what}>
        {play.player ? (
          <>
            <PlayerLink nbaId={id} onOpen={door} className={p.who}>
              <Said text={play.player} words={words} />
            </PlayerLink>{" "}
          </>
        ) : null}
        <span className={p.words}>
          <Said text={play.words} words={words} />
        </span>
        {play.note ? (
          <>
            {" "}
            <span className={p.note}>
              <Said text={play.note} words={words} />
            </span>
          </>
        ) : null}
      </span>
      {play.points > 0 ? (
        <span className={p.score}>
          {swing ? <span className={p.swing}>{swing === "tie" ? "tied" : `${play.away_score > play.home_score ? away : home} leads`}</span> : null}
          <span className={p.sides}>
            <b data-by={play.team === away || undefined}>{play.away_score}</b>–<b data-by={play.team === home || undefined}>{play.home_score}</b>
          </span>
        </span>
      ) : null}
    </li>
  );
});

function SubsRow({ line, words, openPlayer }: { line: SubsLine; words: readonly string[]; openPlayer: (id: number) => void }) {
  const names = (list: GamePlay[]) =>
    list.map((q, i) => (
      <span key={q.play_id}>
        {i > 0 ? ", " : ""}
        <PlayerLink nbaId={q.player_id} onOpen={q.player_id != null ? () => openPlayer(q.player_id!) : undefined} className={p.who}>
          <Said text={q.player ?? "a player"} words={words} />
        </PlayerLink>
      </span>
    ));
  return (
    <li className={p.row}>
      <span className={p.clock}>{clockText(line.clock)}</span>
      <Side team={line.team} />
      <span className={p.what}>
        {line.on.length > 0 ? <span className={p.subs}>in {names(line.on)}</span> : null}{" "}
        {line.off.length > 0 ? <span className={p.subs}>out {names(line.off)}</span> : null}
      </span>
    </li>
  );
}

/** What a line says, the words searched for marked in it. */
function Said({ text, words }: { text: string; words: readonly string[] }) {
  if (words.length === 0) return text;
  return marked(text, words).map((m, i) =>
    m.hit ? (
      <mark key={i} className={p.hit}>
        {m.text}
      </mark>
    ) : (
      m.text
    )
  );
}

/** Whose play it is, by the logo; read out as the abbreviation. */
function Side({ team }: { team: string | null }) {
  return (
    <span className={p.team}>
      {team ? (
        <>
          <TeamLogo abbrev={team} size={16} />
          <span className={s.srOnly}>{team}</span>
        </>
      ) : null}
    </span>
  );
}
