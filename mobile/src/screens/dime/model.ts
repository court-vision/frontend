import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { leftOf } from "@cv/core/desks/dime/day";
import { proposalKeys, useProposals } from "@cv/core/desks/dime/useProposals";
import { aiMessage, useAiCheckinsQuery, useAiConversationQuery, useAiConversationsQuery, useAiTimelineQuery, useAiTurn, useCreateAiConversation, useShownTurn } from "@cv/core/hooks/useAi";
import { useChipTray, type ChipTray } from "@cv/core/hooks/useAiProposals";
import { useLatestCallback } from "@cv/core/hooks/useLatestCallback";
import { useSelectedTeam } from "@cv/core/hooks/useSelectedTeam";
import { teamName, teamTag } from "@cv/core/lib/account";
import { AI_DEMO_CONVERSATION, AI_DEMO_DATE, AI_DEMO_TEAM, AI_DEMO_TEAMS } from "@cv/core/lib/ai-demo";
import type { LiveTurn } from "@cv/core/lib/ai-live";
import { chipState, patchChip } from "@cv/core/lib/ai-proposals";
import { draftKey } from "@cv/core/lib/ai-drafts";
import { showsTimeline } from "@cv/core/lib/ai-timeline";
import { toApiError } from "@cv/core/lib/api-error";
import { DEMO_REFUSAL, useDeskAuth } from "@cv/core/lib/demo-auth";
import { etInstant } from "@cv/core/lib/local-time";
import { getTodayDate } from "@cv/core/lib/nba-date";
import { notYet, sportOf } from "@cv/core/lib/sports";
import { useMayMove } from "@cv/core/platform/auth";
import { toast } from "@cv/core/platform/toast";
import { turnToReopen, useAiLive } from "@cv/core/stores/useAiLive";
import { useDimeAsk } from "@cv/core/stores/useDimeAsk";
import { useUIStore } from "@cv/core/stores/useUIStore";
import type { AiAutopilotTeam, AiCheckins, AiConversation, AiConversationSummary, AiProposalChip, AiTimeline, AiTurn } from "@cv/core/types/ai";
import { KEPT, type Taken } from "./Field";
import { useSign, type Sign } from "./Sign";

export interface DeskTeam {
  id: number;
  name: string;
  tag: string;
}

/** What is open beside the sidebar: the chat, or one of the pages of what Dime knows and did. */
export type Page = "chat" | "day" | "memory" | "went";

/** What an answer in a chat needs of it, and nothing that changes with each word that comes in. */
export interface ChatActs {
  demo: boolean;
  now: () => number;
  openChat: (id: number | null) => void;
  sign: Sign;
  tray: Pick<ChipTray, "patches" | "stagedIds" | "busy" | "stage" | "unstage" | "applying" | "apply" | "dismiss">;
}

export interface DimeModel {
  demo: boolean;
  /** The tab is in front. */
  seen: boolean;
  /** Now; in the sample, its own evening. */
  now: () => number;
  /** The day the games are counted under. */
  today: string;
  teams: DeskTeam[];
  team: DeskTeam | null;
  selectTeam: (id: number) => void;
  teamsLoading: boolean;
  /** Dime doesn't do this team's sport: why. */
  refusal: string | null;
  /** This phone may ask Dime and change the team, not only read. */
  mayMove: boolean;

  page: Page;
  open: (page: Page) => void;
  /** The chat that is open; null for a new one. */
  chat: number | null;
  /** Opens a chat, or a new one. */
  openChat: (id: number | null) => void;
  conversation: AiConversation | undefined;
  /** Whose team it is about: the chat's own, or the desk's. */
  about: DeskTeam | null;
  reading: boolean;
  error: string | null;
  again: () => void;
  turns: AiTurn[];
  live: LiveTurn | null;
  running: boolean;
  draft: string | null;
  /** Asks Dime here, or in a new chat. */
  ask: (message: string, fresh?: boolean) => Promise<Taken>;

  chats: AiConversationSummary[];
  chatsLoading: boolean;
  checkins: AiCheckins | undefined;
  /** What Dime does on this team by itself; undefined where it does nothing. */
  runs: AiAutopilotTeam | undefined;
  /** It looks at this team by itself, so it has a day. */
  looks: boolean;
  day: AiTimeline | undefined;
  /** Today's moves of Dime's, as they stand, by their number. */
  chips: ReadonlyMap<number, AiProposalChip>;
  /** Those of them that wait for the user. */
  waits: AiProposalChip[];
  tray: ChipTray;
  /** Does what changes something, or asks to sign in first where this phone's key only reads: `sheet` is where it asks. */
  sign: Sign;
  sheet: ReactNode;
  acts: ChatActs;
}

/** The sample's evening, a little after its last chat. */
const DEMO_NOW = etInstant(AI_DEMO_DATE, "19:40")!;
const NO_TURNS: AiTurn[] = [];
const NO_CHATS: AiConversationSummary[] = [];

export function useDime(seen: boolean, demo: boolean): DimeModel {
  const { userId } = useDeskAuth();
  const mayMove = useMayMove() || demo;
  const now = useCallback(() => (demo ? DEMO_NOW : Date.now()), [demo]);
  const today = demo ? AI_DEMO_DATE : getTodayDate();

  const selected = useSelectedTeam();
  const pickTeam = useUIStore((s) => s.setSelectedTeam);
  const [demoTeam, setDemoTeam] = useState(AI_DEMO_TEAM);
  const mine = useMemo<DeskTeam[]>(() => selected.teams.map((t) => ({ id: t.team_id, name: teamName(t), tag: teamTag(t) })), [selected.teams]);
  const teams = demo ? AI_DEMO_TEAMS : mine;
  const wanted = demo ? demoTeam : selected.teamId;
  const team = teams.find((t) => t.id === wanted) ?? teams[0] ?? null;
  const teamId = team?.id ?? null;
  const sport = sportOf(demo ? null : selected.teams.find((t) => t.team_id === teamId)?.league_info?.sport);
  const refusal = sport.does.dime ? null : notYet("Dime", sport);

  const [page, setPage] = useState<Page>("chat");
  // An answer still being written when the app was last here is opened again
  const [chat, setChat] = useState<number | null>(() => (demo ? AI_DEMO_CONVERSATION : turnToReopen(useAiLive.getState(), userId)));
  const shows = useRef(chat);
  const openChat = useCallback((id: number | null) => {
    shows.current = id;
    setChat(id);
    setPage("chat");
  }, []);

  const list = useAiConversationsQuery(seen);
  const { live, send } = useAiTurn(chat, "ai");
  const detail = useAiConversationQuery(chat, true, live);
  const conversation = chat != null && detail.data?.id === chat ? detail.data : undefined;
  const { turn, running } = useShownTurn(live, conversation);
  const create = useCreateAiConversation();

  // One that is gone, or somebody else's, leaves a new one in its place
  const missing = detail.isError && toApiError(detail.error).status === 404;
  useEffect(() => {
    if (!missing) return;
    shows.current = null;
    setChat(null);
  }, [missing]);

  const chats = list.data ?? NO_CHATS;
  // A chat is about its own team, a page about the one that is picked
  const about = (page === "chat" ? teams.find((t) => t.id === (conversation ?? chats.find((x) => x.id === chat))?.team_id) : null) ?? team;
  // One tray for the team on the screen, whichever chat a move of its was offered in
  const owner = about?.id ?? null;
  const [held, setHeld] = useState(owner);
  const tray = useChipTray(chat, held);
  const { staged, patches, stagedIds, busy, stage, unstage, applying, apply, dismiss } = tray;
  // What is being sent keeps its tray until the answer is in, also where a chat about another team was opened meanwhile.
  // That tray goes then, and with it the place where a refusal stands, so it is said here
  const sending = useRef(false);
  useEffect(() => {
    if (busy || owner === held) {
      sending.current = busy;
      return;
    }
    const refused = sending.current ? staged.find((x) => x.error) : null;
    sending.current = false;
    if (refused) toast.error(`Not sent: ${refused.chip.summary}`, { description: refused.error });
    setHeld(owner);
  }, [busy, owner, held, staged]);
  const { sign, tray: sheet } = useSign(mayMove);
  const acts = useMemo<ChatActs>(
    () => ({ demo, now, openChat, sign, tray: { patches, stagedIds, busy, stage, unstage, applying, apply, dismiss } }),
    [demo, now, openChat, sign, patches, stagedIds, busy, stage, unstage, applying, apply, dismiss]
  );

  const checkins = useAiCheckinsQuery(seen);
  const runs = checkins.data?.teams.find((t) => t.team_id === teamId);
  const looks = refusal == null && showsTimeline(runs);
  const day = useAiTimelineQuery(teamId, null, seen && looks);
  const chips = useProposals(useMemo(() => leftOf(day.data), [day.data]), seen);
  const waits = useMemo(() => [...chips.values()].filter((c) => chipState(patchChip(c, patches), now()) === "proposed"), [chips, patches, now]);
  // One that was sent or let go of here is read again: Dime's day says so too
  const queryClient = useQueryClient();
  useEffect(() => {
    for (const id of patches.keys()) void queryClient.invalidateQueries({ queryKey: [...proposalKeys(userId), id] });
  }, [patches, queryClient, userId]);

  const ask = useLatestCallback(async (message: string, fresh = false): Promise<Taken> => {
    if (demo) {
      toast.info(DEMO_REFUSAL);
      return KEPT;
    }
    if (create.isPending) return KEPT;
    let id = fresh ? null : chat;
    if (fresh) openChat(null);
    if (id == null) {
      try {
        id = (await create.mutateAsync(teamId)).id;
      } catch (err) {
        toast.error(aiMessage(err, "Dime didn't get that. Try again."));
        return { draft: draftKey(userId, null) };
      }
      // Another chat opened meanwhile stays: this one is found in the list
      if (shows.current == null) {
        shows.current = id;
        setChat(id);
      }
    }
    return (await send(id, message)) || { draft: draftKey(userId, id) };
  });

  // A question typed on another desk for this team
  useEffect(() => {
    if (!seen || demo || !mayMove || teamId == null || refusal) return;
    const asked = useDimeAsk.getState().take(teamId);
    if (asked) void ask(asked, true);
  }, [seen, demo, mayMove, teamId, refusal, ask]);

  return {
    demo,
    seen,
    now,
    today,
    teams,
    team,
    selectTeam: (id) => {
      if (demo) setDemoTeam(id);
      else pickTeam(id);
      // A chat is about one team
      if (page === "chat" && about?.id !== id) openChat(null);
    },
    teamsLoading: !demo && selected.isLoading,
    refusal,
    mayMove,
    page,
    open: setPage,
    chat,
    openChat,
    conversation,
    about,
    reading: chat != null && !conversation && !turn && !detail.isError,
    error: detail.isError && !conversation && !missing ? aiMessage(detail.error, "This chat couldn't be read.") : null,
    again: () => void detail.refetch(),
    turns: conversation?.history ?? NO_TURNS,
    live: turn,
    running: running || create.isPending,
    draft: draftKey(userId, chat),
    ask,
    chats,
    chatsLoading: list.isLoading,
    checkins: checkins.data,
    runs,
    looks,
    day: day.data,
    chips,
    waits,
    tray,
    sign,
    sheet,
    acts,
  };
}
