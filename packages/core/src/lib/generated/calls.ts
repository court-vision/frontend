// Generated from backend-api's contract by typestry (python -m gen types). Do not edit.

import { caller } from "@cv/core/lib/api";

export const root = /* @__PURE__ */ caller("GET /");

export const health = /* @__PURE__ */ caller("GET /health");

export const ping = /* @__PURE__ */ caller("GET /ping");

/**
 * Returns players likely to see increased minutes due to a prominent teammate being injured or
 * suspended. Updated daily. Requires API key with 'analytics' scope.
 */
export const getBreakoutAnalytics = /* @__PURE__ */ caller("GET /v1/analytics/breakout-streamers");

/** The app's key, once. The code is spent by this call whatever the answer. */
export const tradeAppCode = /* @__PURE__ */ caller("POST /v1/app/key");

/** A code to show the person, the page where they approve it, and the terminal's own secret. */
export const startLogin = /* @__PURE__ */ caller("POST /v1/cv/login");

/** How the login stands. Once approved it answers with the token, once, and the login is gone. */
export const claimLogin = /* @__PURE__ */ caller("POST /v1/cv/login/token");

/** Returns all NBA games scheduled for or played on a specific date. */
export const getGamesOnDate = /* @__PURE__ */ caller("GET /v1/games/{game_date}");

/**
 * One game of a night: its score, the score by period, the score through the game, and every player's
 * line. A finished game comes back as it stood at the final buzzer: the lines are the settled game log
 * once the post-game run has written it, the live box score's last read before.
 */
export const getGame = /* @__PURE__ */ caller("GET /v1/games/{game_date}/{game_id}");

/**
 * Every play of one game, in order: shots, free throws, rebounds, turnovers, fouls and the rest, each
 * with the score after it. A game in play has them up to a few seconds ago. The league corrects plays
 * as it goes, so one can change, move or disappear between two reads.
 */
export const getGamePlays = /* @__PURE__ */ caller("GET /v1/games/{game_date}/{game_id}/plays");

/** The team, readable on Home, Week and Team with the key this answers with. */
export const startGuest = /* @__PURE__ */ caller("POST /v1/guest");

/**
 * The league's name and its teams, for a visitor to say which is theirs. Nothing is stored. 403
 * GUEST_LEAGUE_PRIVATE: ESPN shows the league to its members only. 404 GUEST_LEAGUE_NOT_FOUND: ESPN
 * has no such league this season.
 */
export const lookAtLeague = /* @__PURE__ */ caller("GET /v1/guest/leagues/{league_id}");

/**
 * The team's asks (saved by Dime's schedule_ask in a chat): the ones still to run, soonest first, and
 * the others due in the last day, latest first. Each runs at its time as a check-in of kind ask, one
 * Dime turn on the check-ins budget; its state is then that check-in's (running, done, failed).
 */
export const listAsks = /* @__PURE__ */ caller("GET /v1/internal/ai/asks");

export const cancelAsk = /* @__PURE__ */ caller("DELETE /v1/internal/ai/asks/{ask_id}");

/**
 * While the ask waits. Once approved, Dime sends that very move itself when the ask runs and what the
 * user asked holds, whatever the team's automations say. Any other move, and this one unapproved,
 * waits as a chip.
 */
export const approveAsk = /* @__PURE__ */ caller("PUT /v1/internal/ai/asks/{ask_id}/approval");

/**
 * One of: `checkins` (or step 3's `on`) starts (or resumes) the team's check-ins and false pauses them
 * (a check-in whose window closed while they were off is not counted as missed; resuming also lifts a
 * pause Dime made itself). `autopilot` true puts every automation that offers AI at AI, turns
 * check-ins and the account's AI features on and the team's lineup email and auto-lineup on; false
 * puts back the lineup preferences and check-ins it changed, and the automations the user set at AI
 * count again. `levels` sets automations (lineup, daily_actions, lanes, late_scratch, checkins) to
 * off, notify, act or ai, each to a level it offers (GET /checkins gives every level's availability
 * and why not); lineup's off, notify and act are the team's lineup email and auto-lineup. Changing a
 * level while autopilot is on turns it off and keeps the other automations at AI. `autopilot` and
 * `levels` can't be sent together. Setting up a team that was never switched on leaves its check-ins
 * off unless something turns them on.
 */
export const setAutopilot = /* @__PURE__ */ caller("PUT /v1/internal/ai/autopilot/{team_id}");

/**
 * The caller's teams on the check-ins' allowlist with each one's switch and next scheduled check-in,
 * then the check-ins themselves, newest first (with `team_id`, that team's only), each with its
 * decisions' tallies and the user's verdicts. A check-in's conversation opens like any other.
 */
export const listCheckins = /* @__PURE__ */ caller("GET /v1/internal/ai/checkins");

/**
 * Starts a check-in on the team now, off the schedule, and returns it `running`; it runs on after the
 * response (poll GET /checkins, then open its conversation). Without `kind` the clock picks: morning
 * (weekly on a matchup's first day), pre_lock in the hours before the first tip, night (yesterday's
 * follow-up) after it. In shadow: nothing is sent to ESPN.
 */
export const runCheckin = /* @__PURE__ */ caller("POST /v1/internal/ai/checkins");

export const listConversations = /* @__PURE__ */ caller("GET /v1/internal/ai/conversations");

export const createConversation = /* @__PURE__ */ caller("POST /v1/internal/ai/conversations");

/** Its stored turns, and the user's turn running now as `pending` (null when none runs). */
export const getConversation = /* @__PURE__ */ caller("GET /v1/internal/ai/conversations/{conversation_id}");

export const deleteConversation = /* @__PURE__ */ caller("DELETE /v1/internal/ai/conversations/{conversation_id}");

/**
 * A `text/event-stream` of the turn as it happens: - `status`: what the agent is doing; - `text`: the
 * answer's prose, as it is written; - `block`: a table, chart, proposed move, place in the app, ask
 * saved for later or, in a check-in, logged call, which the server built from the agent's lookups; -
 * `error`: the turn failed; - `done`: always last. Text and blocks arrive in the order the user should
 * see them. Lines starting with `:` are keepalives. Errors before the stream starts are ordinary JSON
 * errors. The turn runs to the end and is written whether or not anyone still reads the stream. Until
 * it is written, the conversation (`GET /ai/conversations/{id}`) shows it as `pending`, as the stream
 * had it about a second ago: what a page that lost the stream shows in its place.
 */
export const sendTurn = /* @__PURE__ */ caller("POST /v1/internal/ai/conversations/{conversation_id}/turns");

/**
 * The caller's verdict on one decision a check-in logged; null clears it. The measure for whether Dime
 * is ready to act: you agree with most of what it would have done.
 */
export const decisionVerdict = /* @__PURE__ */ caller("PUT /v1/internal/ai/decisions/{decision_id}/verdict");

/**
 * The notes the agent keeps between conversations, newest first: with `team_id`, that team's and the
 * ones about the caller; without, every one. `include_retired` adds the revised and forgotten ones.
 */
export const listNotes = /* @__PURE__ */ caller("GET /v1/internal/ai/notes");

/** A note of the caller's own (author `user`): the agent reads it and may not change or retire it. */
export const addNote = /* @__PURE__ */ caller("POST /v1/internal/ai/notes");

/** The note stops reaching the agent. It is kept as retired by the caller, not erased. */
export const deleteNote = /* @__PURE__ */ caller("DELETE /v1/internal/ai/notes/{note_id}");

/**
 * Any live note, the agent's or the caller's: it is retired and replaced by the caller's version,
 * which the agent may no longer change.
 */
export const editNote = /* @__PURE__ */ caller("PATCH /v1/internal/ai/notes/{note_id}");

/**
 * The chip as it stands and a fresh check against the board and the player pool: what the desk reads
 * before it stages the chip into the tray. `problems` says why it can't be staged.
 */
export const getProposal = /* @__PURE__ */ caller("GET /v1/internal/ai/proposals/{proposal_id}");

/**
 * The chip leaves the tray for good; a move that was already sent can't be dismissed (409
 * AI_PROPOSAL_SENT). Sending a chip is the Week desk's roster transaction / scheduled pickup with
 * `proposal_id` on the request, never a route here.
 */
export const dismissProposal = /* @__PURE__ */ caller("POST /v1/internal/ai/proposals/{proposal_id}/dismiss");

/**
 * memory (Dime keeps notes and reads them back) and draft_rooms (Dime's side of the Draft desk), for
 * the whole account; both on until the user turns one off.
 */
export const getAiSettings = /* @__PURE__ */ caller("GET /v1/internal/ai/settings");

/**
 * Any of memory and draft_rooms; what is left out stays as it is. With memory off, Dime's memory tools
 * answer that it is off and its notes stay as they are (What Dime knows still lists and edits them).
 */
export const setAiSettings = /* @__PURE__ */ caller("PUT /v1/internal/ai/settings");

/**
 * A fantasy day of one team (ESPN's day, turning at 3 AM ET; today's without `date`), read-only: the
 * check-ins that ran in it, oldest first, each with its calls, what Dime did about each on its own,
 * how each move it sent went (the move ledger's row for its proposal) and the notes its own turn
 * wrote; the day's scheduled check-ins still to come while the team's check-ins are on; the day's
 * first tip; the notes set to recheck that day; and the user's asks due that day that haven't run (one
 * that ran is its check-in, kind ask, with `ask` set).
 */
export const getTimeline = /* @__PURE__ */ caller("GET /v1/internal/ai/timeline");

/** Free text beside the 👍 / 👎, read back when answers are reviewed; null or blank clears it. */
export const turnComment = /* @__PURE__ */ caller("POST /v1/internal/ai/turns/{turn_id}/comment");

/** Thumbs up or down on one of the caller's own turns; null clears it. */
export const turnFeedback = /* @__PURE__ */ caller("POST /v1/internal/ai/turns/{turn_id}/feedback");

/** Open to any signed-in user, so the desk can say whether the agent is available to them. */
export const agentUsage = /* @__PURE__ */ caller("GET /v1/internal/ai/usage");

/** List all active API keys for the authenticated user. */
export const listApiKeys = /* @__PURE__ */ caller("GET /v1/internal/api-keys/");

/** Create a new API key. The raw key is returned only once in this response. */
export const createApiKey = /* @__PURE__ */ caller("POST /v1/internal/api-keys/");

/** Soft-delete an API key (set is_active=False). */
export const revokeApiKey = /* @__PURE__ */ caller("DELETE /v1/internal/api-keys/{key_id}");

/** Store the map the App Map workflow crawled for one commit. */
export const uploadAppMap = /* @__PURE__ */ caller("PUT /v1/internal/app-map/maps/{build}");

/** A one-time sign-in as the app map's account, for the crawl's browser. */
export const createAppMapSignInToken = /* @__PURE__ */ caller("POST /v1/internal/app-map/sign-in-token");

/** The account this phone is signed in to. */
export const whoIsSignedIn = /* @__PURE__ */ caller("GET /v1/internal/app/me");

/** Sign this phone out. */
export const signOutApp = /* @__PURE__ */ caller("DELETE /v1/internal/app/me");

/** The phones signed in to the caller's account, the newest first. */
export const listPhones = /* @__PURE__ */ caller("GET /v1/internal/app/phones");

/** Sign a phone out. Its next call is refused. */
export const revokePhone = /* @__PURE__ */ caller("DELETE /v1/internal/app/phones/{phone_id}");

/** Let the app that made this challenge in to the caller's account. */
export const allowApp = /* @__PURE__ */ caller("POST /v1/internal/app/sign-ins");

export const listConnections = /* @__PURE__ */ caller("GET /v1/internal/connections/");

/**
 * Connect an ESPN account, or refresh the cookies of one already connected. ESPN checks the pair
 * first, by reading one of the account's private leagues with it: 403 PROVIDER_AUTH_EXPIRED when it
 * refuses them, 400 ESPN_ACCOUNT_NOT_FOUND for a SWID it does not know, and nothing is saved. An
 * account with only public leagues cannot confirm a pair; it is saved with status "unknown".
 */
export const connectEspn = /* @__PURE__ */ caller("POST /v1/internal/connections/espn");

/** Remove a connection. Its teams are unlinked, not deleted. */
export const deleteConnection = /* @__PURE__ */ caller("DELETE /v1/internal/connections/{connection_id}");

/**
 * The fantasy teams on a connected ESPN account, as ESPN lists them, each marked with the Court Vision
 * team already tracking it.
 */
export const espnAccountTeams = /* @__PURE__ */ caller("GET /v1/internal/connections/{connection_id}/espn/teams");

/**
 * Re-check a stored ESPN connection's cookies. A refusal is a 200 whose connection reads "expired"; an
 * ESPN outage, or an account with no private league to check against, records nothing.
 */
export const verifyConnection = /* @__PURE__ */ caller("POST /v1/internal/connections/{connection_id}/verify");

/** The terminal that shows this code, for its person to check before they approve it. */
export const getLogin = /* @__PURE__ */ caller("GET /v1/internal/cv/logins/{code}");

/** Sign that terminal in to the caller's account. */
export const approveLogin = /* @__PURE__ */ caller("POST /v1/internal/cv/logins/{code}/approve");

/** Turn that terminal away. */
export const denyLogin = /* @__PURE__ */ caller("POST /v1/internal/cv/logins/{code}/deny");

/** `cv whoami`: the account this terminal is signed in to. */
export const whoami = /* @__PURE__ */ caller("GET /v1/internal/cv/me");

/** `cv logout`: sign this terminal out. */
export const logOut = /* @__PURE__ */ caller("DELETE /v1/internal/cv/me");

/** The terminals signed in to the caller's account, the newest first. */
export const listTerminals = /* @__PURE__ */ caller("GET /v1/internal/cv/terminals");

/** Sign a terminal out. Its next call is refused. */
export const revokeTerminal = /* @__PURE__ */ caller("DELETE /v1/internal/cv/terminals/{terminal_id}");

/**
 * Newest first, each with its pick count and whose turn is next. Picks themselves are on the detail
 * route.
 */
export const listDraftSessions = /* @__PURE__ */ caller("GET /v1/internal/drafts");

/**
 * Creates a draft room. With a `team_id`, everything the provider already told us is prefilled from
 * that team's synced league: draft type, pick order, rounds (the league's draftable roster spots,
 * starters plus bench) and the keeper allowance. Omit `team_id` for generic settings: a snake of the
 * sport's standard league, 13 rounds in basketball. A `live` room without a `team_id` is
 * `league_pending`: for a league joined minutes before its draft. It opens on the generic settings
 * and, when the Draft Tap connects, links to that ESPN draft, syncs the league and adds your team
 * there (`sync/init`). `kind` says where the picks come from. `live` follows the team's own ESPN draft
 * and is linked to it at once — one active live room per league, so a second is refused with the
 * first's id. `mock` follows an ESPN mock lobby and links to the first one it reconciles with.
 * `manual` follows nothing. `my_slot` is never prefilled. A room that follows an ESPN draft can go
 * without it: ESPN says which seat is yours when the Draft Tap connects. In any other room only the
 * caller knows.
 */
export const createDraftSession = /* @__PURE__ */ caller("POST /v1/internal/drafts");

export const getDraftSession = /* @__PURE__ */ caller("GET /v1/internal/drafts/{session_id}");

/**
 * Removes the room and every pick recorded in it. There is no undo: a finished draft is better closed
 * (`status: completed`) than deleted.
 */
export const deleteDraftSession = /* @__PURE__ */ caller("DELETE /v1/internal/drafts/{session_id}");

/**
 * Partial update — only the fields present in the body are written. Used for confirming or correcting
 * `my_slot`, editing pre-designated `keepers`, setting the `punts` this room is drafting around, and
 * closing the room (`status: completed`, which stamps `completed_at` the first time). `punts` must be
 * categories this league actually scores; a points-scored room has none, and an empty list clears the
 * build. Changing `draft_type` or `pick_order` re-derives the round and slot of every recorded pick. A
 * change that would leave the session inconsistent — a slot outside the new pick order, or a draft
 * resized shorter than the picks already recorded — is refused. `name` renames the room.
 * `espn_league_id` links it to one ESPN draft (a real league's id, or a mock lobby's): exclusive — one
 * active room per draft, refused with the other room's id otherwise — and an explicit null unlinks.
 */
export const updateDraftSession = /* @__PURE__ */ caller("PATCH /v1/internal/drafts/{session_id}");

/**
 * The room's board: every draftable player valued for this league, with pick state taken from the
 * session, and with recommendations for the caller's next pick — every component of the score visible
 * (`season_value`, `vorp`, `punts`, `injury`, `congestion`), all in season-value points. Every row the
 * caller can still draft carries the same number as `room_score`, and its place by it as `room_rank`;
 * `board=my_team` returns the rows in that order. Players the league's hard position caps have made
 * undraftable for the caller are flagged `cap_blocked` (shown greyed, never hidden) and are excluded
 * from the recommendations. `roster` lists the caller's drafted players with primary position,
 * eligible slots and NBA team — what the roster zone needs to fill lineup slots, count caps and flag
 * stacking. Category leagues additionally carry `fit_value`/`fit_rank` — the board re-scored for this
 * roster's needs, with the session's `punts` at zero weight — and `meta.category_need`, which says how
 * far the roster trails an average team in each category. The punts are part of the score (`punts`);
 * the needs are shown on every recommendation as `category_fit` and deliberately left out of it. Rows
 * with market data carry `availability` (`likely`/`tossup`/`gone`) for the caller's next pick — the
 * pick after that while the caller is on the clock. In a draft held in season it goes by ESPN's rank
 * that morning, not by the preseason's ADP. Rows come back in the order `meta.rank_basis` names:
 * ESPN's published rank for the league's format in an ESPN room (a league ESPN runs, a room with no
 * league, or one following an ESPN draft), with `board_rank` as each row's place and players ESPN does
 * not rank trailing in CV order; Court Vision's rank for a league elsewhere, or while no market
 * snapshot exists; `room_rank` when `board=my_team` asked for it. `meta.rank_basis_reason` says which.
 * `rank_source` chooses what orders the recommendations: Court Vision's room-aware pick (the default),
 * or the best remaining on ESPN's board. Every component is computed either way, so switching views
 * never changes the numbers on a card — only which of the two opinions put it at the top.
 */
export const getDraftSessionBoard = /* @__PURE__ */ caller("GET /v1/internal/drafts/{session_id}/board");

/**
 * What Dime has written in the room, newest first (its pick for each of the user's picks, with the
 * player in `pick`; a recap; older rooms' plans; each with the board's numbers the server read for it
 * in `facts`), whether a note is being written now, how near the user's pick is when the room asks for
 * Dime's pick (`lead`), the room's Dime chat (`chat_id`, once started), and whether Dime holds the
 * user's seat. Never refuses for a switched-off server or a user off the AI desk's list: `available`
 * says whether the room shows Dime at all, and `switched_off` that the account turned Dime in draft
 * rooms off (Account, AI and automation).
 */
export const getDime = /* @__PURE__ */ caller("GET /v1/internal/drafts/{session_id}/dime");

/**
 * With `notes` on, the room asks Dime for a note whenever the user's pick is `lead` picks away or
 * nearer, one per pick. Each note is a turn on the AI desk's budget.
 */
export const setDime = /* @__PURE__ */ caller("PUT /v1/internal/drafts/{session_id}/dime");

/**
 * One conversation per room (kind `room`): the AI desk's agent and tools, with the room's state (the
 * user's next pick, their picks, the punts, Dime's pick on the board, the seat) given on every
 * message. Returns the conversation with its turns; send messages to `/ai/conversations/{id}/turns`,
 * each a turn on the AI desk's budget, as a chat there is. The AI desk does not list it among the
 * chats. `fresh` starts a new one in its place (a full chat starts over).
 */
export const openChat = /* @__PURE__ */ caller("POST /v1/internal/drafts/{session_id}/dime/chat");

/**
 * Starts the note and returns it `running`; it is written after the response (poll the GET, or open
 * its conversation). With `wait` the answer comes once it is written, so a room in a tab the browser
 * holds back hears of it at once; a note another call is having written still comes back `running`.
 * `plan` sets the plan the draft is played to: its concessions become the room's punts, and in a real
 * draft on a team the plan is saved to the team's notes (the Draft lab no longer asks for one). `pick`
 * is Dime's pick for the user's next pick, the one on the clock included, read off the room's board:
 * one player and one line on why (`pick`). One per pick, so asking again returns the one already
 * chosen, unless another seat drafted that player first (then Dime picks again, twice at most) or the
 * note was written before Dime chose players (then Dime chooses now). `recap` reads the room's recap
 * and, in a real draft, saves what the season starts from and league-mates' habits to Dime's notes.
 */
export const askDime = /* @__PURE__ */ caller("POST /v1/internal/drafts/{session_id}/dime/notes");

/**
 * `on`: Dime drafts the user's seat to the end. In a mock the autopicker runs the other seats to the
 * user's turn, Dime makes the pick (recorded `dime`, with its reason as a note), and so on. In a room
 * that follows an ESPN draft nothing is sent from here: while Dime holds the seat, the room in the
 * user's browser sends the player Dime chose to ESPN when the user is on the clock, through the Draft
 * Tap and only with drafting switched on there. `off`: the seat is the user's again, in a mock after
 * the pick Dime is making. Each pick is a turn on the AI desk's budget.
 */
export const setSeat = /* @__PURE__ */ caller("POST /v1/internal/drafts/{session_id}/dime/seat");

/**
 * Records a completed ESPN draft into this session, so a draft run without the room still gets a
 * recap. Only after the fact: ESPN writes the picks into `mDraftDetail` when the draft completes,
 * atomically with its `drafted` flag, and shows every slot empty until then — an unfinished draft
 * answers 409 `DRAFT_NOT_COMPLETE` rather than importing a skeleton. While a draft is running, the tap
 * (`/sync/init` plus live picks) is what tracks it. An empty session takes its pick order, slot,
 * length and type from the draft; one that already holds picks keeps its own and reports the
 * disagreements as `warnings`. Picks are recorded `source: import` (ESPN's keepers as `keeper`), and
 * `by_me` is the team whose name matches the session team's. Idempotent: re-importing skips every pick
 * already held and reports any that disagree instead of overwriting them. The session is marked
 * completed either way.
 */
export const importDraft = /* @__PURE__ */ caller("POST /v1/internal/drafts/{session_id}/import");

/**
 * Plays the draft forward from where it stands. `until: my_turn` runs the other seats up to — not
 * including — your next pick, so the room lands on the clock at your pick; with no turn of yours left
 * it runs to the end, which is how a mock finishes on that button alone. `until: end` runs every
 * remaining pick, yours included, and completes the session. Each seat takes the best available by ADP
 * (ESPN's editorial rank where there is no ADP), or in season by ESPN's rank that morning
 * (`drafted_by`), with a small preference for reaching a few names down the board, and never past a
 * hard position cap — if every remaining player would break the caps of the seat on the clock, the run
 * stops and says so rather than breaching one. There is no roster-need modelling: the other seats are
 * a clock, not opponents, and neither is your own seat under `end`. Stop at your turn and read the
 * board if you want the pick made well. Deterministic: every pick is seeded from `(session_id,
 * overall_pick)`, so advancing a room turn by turn produces exactly the draft advancing it in one call
 * would, and a mock replays identically. A different room drafts differently, on purpose. Mock rooms
 * only, and only ones following nothing. A manual or live room is tracking a real draft, and a mock
 * room already linked to an ESPN lobby takes its picks from there — simulating over either would be
 * fiction. Picks are recorded `source: mock` and undo one by one like any other. Before ESPN publishes
 * a market snapshot for the season the seats fall back to CV value and the response says so
 * (`fallback`). The seats' picks are decided by the features service. When it can't answer, nothing is
 * simulated and the room is as it was (503). The board for the pick the room lands on is its own read,
 * with its own 503: the picks an advance recorded stay recorded.
 */
export const advanceMockDraft = /* @__PURE__ */ caller("POST /v1/internal/drafts/{session_id}/mock/advance");

/**
 * Appends a pick. `overall_pick` defaults to the session's lowest unused number, so the normal path is
 * to post the player alone; passing it explicitly is how a correction lands in a hole an undo left.
 * The player is resolved our id → ESPN id → normalized name, and a pick whose player our tables don't
 * have yet is still recorded with the provider identity. A player already in the session cannot be
 * recorded a second time — undo the earlier pick to correct it. `source: keeper` records a keeper at
 * the pick its round costs (the session's `keepers` carry that number as `overall_pick`). A keeper
 * pick leaves the board like any other but never counts as the draft front: whose-turn arithmetic
 * steps over it, so it is checked against the session's designated keepers rather than taken on trust.
 * `source: mock` is rejected here — it claims the autopicker made the pick, which only the server may
 * say.
 */
export const addDraftPick = /* @__PURE__ */ caller("POST /v1/internal/drafts/{session_id}/picks");

/**
 * Removes one pick by its overall number. The number becomes the next default, so a mis-entered pick
 * is re-recorded in place. A room that follows an ESPN draft may only undo what Court Vision recorded
 * itself — a hand-entered pick or the autopicker's. A pick ESPN reported is ESPN's record: removing it
 * here would change nothing on their side and the next sync would restore it, so it is refused with
 * `DRAFT_PICK_NOT_UNDOABLE`. The room that hears ESPN say a pick was undone names the player in
 * `undone_on_espn`, and then ESPN's pick goes too, while it is still his. `and_later` takes the draft
 * back to where the pick was made: every later pick goes with it, all or none, keepers left out.
 */
export const removeDraftPick = /* @__PURE__ */ caller("DELETE /v1/internal/drafts/{session_id}/picks/{overall_pick}");

/**
 * The session's own picks, priced against the board they were drafted from — however they were
 * recorded (by hand, from a live ESPN room, from an import, or by the autopicker). Each pick carries
 * `value_over_slot`: what the player was worth against the player CV ranked at that pick number.
 * `surplus_cv` and `surplus_market` say the same in rank terms, against our board and against ESPN's
 * ADP. ESPN's ranks and prices are those of the day the room was drafted when that was in season
 * (`meta.espn_ranks_as_of`), so the grade goes by the list the room drafted from; ADP is always the
 * preseason's. Seats are graded A–F on the sum of their picks' `value_over_slot`, **ranked against the
 * other seats in this room only** — a grade says who drafted best here, not how the room compares to
 * any other league. An auction has no value ladder to price a pick number against, so those rooms
 * grade on total value instead (`meta.graded_by`). Category leagues also project the standings: each
 * seat's per-category z-sum ranked into roto points, plus the categories it would win against every
 * other seat. That is an approximation from the draft, not a season simulation
 * (`meta.standings_basis`). Points leagues get projected season value per seat. A pick whose player
 * never resolved, or who has no line to value, is listed with a null `value` and left out of its
 * seat's sums — never dropped, and never charged to the seat. Available before a draft finishes as
 * well: `meta.complete` and `picks_made` say how far it got.
 */
export const getDraftRecap = /* @__PURE__ */ caller("GET /v1/internal/drafts/{session_id}/recap");

/**
 * Decodes the ESPN draft room's INIT snapshot and folds it into this session. On a session with no
 * picks yet it sets the pick order, slot, rounds and draft type from the room; on one that has picks
 * it fills in an empty slot, if its pick order is the same, and only reports the rest. Then it records
 * every pick the room has made, at that pick's ESPN number, skipping the ones already recorded and
 * reporting (never overwriting) any that disagree. Idempotent by design: the room's tab posts this on
 * every connect, so a reconnect re-posts the whole snapshot and only the newly-made picks are
 * inserted. A `league_pending` room (a live room started without a team) links to the ESPN draft this
 * INIT came from and then adopts its league: the league's settings are synced and your team in it is
 * added to your account, as the add-team flow would, and the room takes the league's scoring and
 * roster. `league_adopted` reports it; when ESPN cannot be read `league_adoption_error` says why and
 * the next connect tries again.
 */
export const syncDraftInit = /* @__PURE__ */ caller("POST /v1/internal/drafts/{session_id}/sync/init");

/**
 * Delete the guest whose key this is, with their team and all that was kept for it. An account answers
 * 404 GUEST_NOT_FOUND: nothing of it is touched.
 */
export const forgetGuest = /* @__PURE__ */ caller("DELETE /v1/internal/guest");

/**
 * The bill check, for the data platform's AI spend page: what Anthropic bills the organization, last
 * month and this one by UTC day and by API key, beside the ledger. Read with ANTHROPIC_ADMIN_KEY and
 * kept 5 minutes; `state` says why when it couldn't be read (no key, a refused key). No model call: it
 * spends nothing.
 */
export const aiBill = /* @__PURE__ */ caller("GET /v1/internal/jobs/ai/bill");

/**
 * Set a line's monthly cap, the whole app's (`line` app), or one user's cap on the desk or autopilot
 * line, from the next reservation on. `monthly_usd` null clears it: the environment's number applies
 * again (and a user's desk cap is an equal part of the desk's).
 */
export const aiCap = /* @__PURE__ */ caller("PUT /v1/internal/jobs/ai/caps");

/**
 * What AI has spent, for the data platform's AI spend page: this month against each line's cap (the
 * desk, Dime's check-ins, the analyst) and against the whole app's, the ledger over the window split
 * by day, feature, user and team, what each call's record says it used (model and tokens), and every
 * user with spend or a cap, with their caps.
 */
export const aiSpend = /* @__PURE__ */ caller("GET /v1/internal/jobs/ai/spend");

/**
 * One read of one player by the live rankings' analyst (the Live rankings plan, step 4). Called by
 * data-platform's analyst pipeline for each player its morning screen picks, with what the live
 * projection assumes about him and the stored items about him. The answer is a proposal in the
 * projection's own inputs (a return date, minutes, a share of the offense, an end, the items it rests
 * on), or that nothing should be written. Nothing is written here: the data platform checks the
 * proposal against its stored items and bounds and owns the tables. `data.outcome` carries every
 * business result (`read`, `declined`, `malformed`, `budget`, `off`); only a provider failure is an
 * error, and the pipeline reads the player again on its next run.
 */
export const analystRead = /* @__PURE__ */ caller("POST /v1/internal/jobs/analyst/read");

/**
 * What the analyst's reads have spent this month and what they may, for the data platform's morning
 * digest.
 */
export const analystSpend = /* @__PURE__ */ caller("GET /v1/internal/jobs/analyst/spend");

/**
 * Make one team's daily actions at Act: the Week desk's IR moves and a free agent for each open roster
 * spot, never a drop. Called by data-platform's daily_actions pipeline until its look before the first
 * tip is gone, as `evaluate_lineup` is. The outcome is reported in `data.outcome`, never raised:
 * applied (with the IR moves and pickups made, and `held` when something was left), noop, skipped
 * (why), rejected or failed (nothing went). @deprecated It is going away.
 */
export const runDailyActions = /* @__PURE__ */ caller("POST /v1/internal/jobs/daily-actions/run");

/**
 * Plan today's fill-only moves for one team; apply them when `apply` is set. Called by data-platform's
 * lineup-alerts pipeline until its look before the first tip is gone: a team's own look here does the
 * same, and only one of the two has the team at a time. Business outcomes are reported in
 * `data.outcome`, never raised. @deprecated It is going away.
 */
export const evaluateLineup = /* @__PURE__ */ caller("POST /v1/internal/jobs/lineup/evaluate");

/**
 * Get matchup for a saved team using the team's stored league info. This endpoint is convenient when
 * you have a saved team and don't want to pass all the league credentials again.
 */
export const getMatchupByTeam = /* @__PURE__ */ caller("GET /v1/internal/matchups/current/{team_id}");

/**
 * Get daily score history for a team's matchup period. Returns historical daily snapshots of both
 * teams' scores for charting the score progression over time.
 */
export const getMatchupScoreHistory = /* @__PURE__ */ caller("GET /v1/internal/matchups/history/{team_id}");

/**
 * Get the current matchup with live in-game stats per player. Combines ESPN/Yahoo live scores (correct
 * for custom league scoring) with per-player box score stats from the live pipeline (written every 15
 * s while games are on; `live_age_ms` says how old the newest is). Players with no game today have
 * live=null. Includes all roster slots (active and bench) so the frontend can render the full matchup
 * layout.
 */
export const getLiveMatchup = /* @__PURE__ */ caller("GET /v1/internal/matchups/live/{team_id}");

/**
 * Every finished week of the team's season (ESPN teams), oldest first: its dates, opponent and final,
 * from the stored lineups. The Week desk's week picker. No provider read.
 */
export const getPastWeeks = /* @__PURE__ */ caller("GET /v1/internal/matchups/past-weeks/{team_id}");

/**
 * Get the full-season W/L record, total points, and per-week results for a team. Aggregates
 * DailyMatchupScore snapshots across all matchup periods. The last snapshot per period is used as the
 * final score for that week.
 */
export const getSeasonSummary = /* @__PURE__ */ caller("GET /v1/internal/matchups/season-summary/{team_id}");

/**
 * Every week of the team's season after the one under way (ESPN teams), soonest first: its dates and
 * opponent, from the league's schedule. The Week desk's week picker. A playoff round has no opponent
 * until ESPN seeds it.
 */
export const getUpcomingWeeks = /* @__PURE__ */ caller("GET /v1/internal/matchups/upcoming-weeks/{team_id}");

/**
 * Get all days in a matchup period in a single request. The current week (no `matchup_period`): one
 * ESPN/Yahoo API call returns per-day player data for every day in the matchup period. Today is ESPN's
 * own current day (the team's lineup board's), so the day ESPN rolled past at 3 AM ET is past at once.
 * Past days carry both sides' lineups as they stood (stored nightly; ESPN's history read live for last
 * night when it isn't stored yet), and their totals count the active slots. A finished week
 * (`matchup_period`, ESPN teams): built from the stored lineups and box scores with no provider read,
 * every day past, plus `final`. 404 WEEK_NOT_STORED when none of its lineups are stored, 400
 * WEEK_NOT_FINISHED for a week not over yet.
 */
export const getWeeklyMatchup = /* @__PURE__ */ caller("GET /v1/internal/matchups/week/{team_id}");

/** Get the current user's notification preferences (or defaults). */
export const getPreferences = /* @__PURE__ */ caller("GET /v1/internal/notifications/preferences");

/** Create or update notification preferences for the current user. */
export const updatePreferences = /* @__PURE__ */ caller("PUT /v1/internal/notifications/preferences");

/**
 * The account's push: whether the server can send it, the key a browser subscribes with, how its
 * alerts go out (Email, Push or Both) and the devices that turned push on.
 */
export const getPush = /* @__PURE__ */ caller("GET /v1/internal/notifications/push");

/**
 * Turn push on in this browser: store its subscription. The endpoint is the device, so the same
 * browser subscribing again replaces its row (another account's included: the browser is now this
 * one's, and starts afresh). The first device of an account that never picked a delivery sets Both, so
 * nothing it got by email stops; the account keeps this device and its newest others, up to
 * MAX_PUSH_DEVICES.
 */
export const addPushDevice = /* @__PURE__ */ caller("POST /v1/internal/notifications/push/devices");

/**
 * Turn push off for one of the account's devices (the browser unsubscribes itself). The delivery stays
 * as chosen: Push with no device left emails.
 */
export const removePushDevice = /* @__PURE__ */ caller("POST /v1/internal/notifications/push/devices/remove");

/**
 * Send a test notification to one device (its endpoint) or every device of the account. A device its
 * push service reports gone is dropped, as an alert's would be.
 */
export const testPush = /* @__PURE__ */ caller("POST /v1/internal/notifications/push/test");

/** List all team-level notification preference overrides for the current user. */
export const getTeamPreferences = /* @__PURE__ */ caller("GET /v1/internal/notifications/team-preferences");

/** Create or update a team-level notification preference override. */
export const upsertTeamPreference = /* @__PURE__ */ caller("PUT /v1/internal/notifications/team-preferences/{team_id}");

/** Delete a team-level override, reverting that team to global defaults. */
export const deleteTeamPreference = /* @__PURE__ */ caller("DELETE /v1/internal/notifications/team-preferences/{team_id}");

/**
 * Ranks every NBA player by the scoring settings of the league this team belongs to: the league's
 * point weights, or its categories for a head-to-head category league. `meta.scoring` reports which
 * was used, whether the league's settings were successfully read from the provider, and any scoring
 * keys that could not be honored. The format is the league's — use the public `/v1/rankings/` endpoint
 * to rank by an arbitrary format or category set.
 */
export const getLeagueRankings = /* @__PURE__ */ caller("GET /v1/internal/rankings/{team_id}");

export const deleteTable = /* @__PURE__ */ caller("POST /v1/internal/sqlmate/users/delete_table");

export const getTableData = /* @__PURE__ */ caller("GET /v1/internal/sqlmate/users/get_table_data");

export const getTables = /* @__PURE__ */ caller("GET /v1/internal/sqlmate/users/get_tables");

export const saveTable = /* @__PURE__ */ caller("POST /v1/internal/sqlmate/users/save_table");

/** Return breakout streamer candidates for logged-in Court Vision users, and for guests. */
export const getBreakoutStreamers = /* @__PURE__ */ caller("GET /v1/internal/streamers/breakout");

export const getTeams = /* @__PURE__ */ caller("GET /v1/internal/teams/");

export const addTeam = /* @__PURE__ */ caller("POST /v1/internal/teams/add");

/**
 * Every team of the account at a glance: each one's state (needs you, your call, set, autopilot, can't
 * read) with the day's actions behind it, tonight's lineup, the matchup and its week, the season line,
 * and what is scheduled next. One team that can't be read never fails the others. Never writes.
 */
export const getTeamsOverview = /* @__PURE__ */ caller("GET /v1/internal/teams/overview");

export const removeTeam = /* @__PURE__ */ caller("DELETE /v1/internal/teams/remove");

export const updateTeam = /* @__PURE__ */ caller("PUT /v1/internal/teams/update");

/** Today's recommended roster actions (start / IR / pickup), each ready to stage. Never writes. */
export const getDailyActions = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/actions");

/**
 * The team's log, newest first: each entry says what did it (`by`), what it is (`kind`) and carries
 * that row: a roster write with its moves, a settled pickup, a lane's event, one of Dime's check-ins,
 * a lineup alert email or, with `espn`, a move made on ESPN itself.
 */
export const teamActivity = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/activity");

/**
 * Our verdict on each player for each game date in the range (out, doubtful, questionable, day_to_day,
 * probable, available), the source that decided it and when it changed. A player with no verdict that
 * day has no row: ESPN's own status stands for him. Never reads ESPN.
 */
export const getTeamAvailability = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/availability");

/**
 * The Week desk after a press. The browser sends what the user has chosen (`choices`), the press
 * (`act`) and what is on screen (`look`); the answer (`desk`) is the choices the press leaves and
 * everything to draw: the week's grid and totals, every move still open and what it does, the tray,
 * the stream lanes, the race. Nothing is sent to ESPN. `read` says how much of the week to read again:
 * `kept` works on the week last read (a press), `live` reads tonight's box scores, `lineup` today's
 * board too, `all` everything. A week not read in the last quarter hour, or before a move was sent, is
 * read whole whatever `read` says. `period` is another week: a finished one, read-only, or a later
 * one, whose lineups can be set. An ask that names a day the week doesn't have is a 400 WEEK_BAD_ASK;
 * a team with no matchup now answers with no data.
 */
export const postWeekDesk = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/desk");

/**
 * The free agents weighed against the week as the user has it staged: everyone by what he adds to the
 * week or to a day (`ask`: `week`, `day`), one free agent against everyone he could replace (`drops`),
 * or everyone who could take a roster player's place (`replace`). The search behind the list is kept
 * for five minutes, or until a move is sent.
 */
export const postWeekDeskMarket = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/desk/market");

/**
 * The team's live holds (today's or later, not cleared), by first day, each with what it does and
 * Dime's reason.
 */
export const listHolds = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/holds");

/**
 * Apply a `steer` chip from the AI desk: its holds are set (each with the chip's reason) and the holds
 * it clears are cleared, in one transaction, and the chip is marked sent. Returns the team's live
 * holds then. 404 AI_PROPOSAL_NOT_FOUND (not the caller's, or not this team's); 409
 * AI_PROPOSAL_NOT_PENDING (already applied, dismissed, expired, or a check-in's shadow); 422
 * AI_PROPOSAL_MISMATCH (not a steer chip).
 */
export const applyHolds = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/holds");

/**
 * Clear one of the team's holds: from now on nothing reads it. Clearing one already cleared or past
 * its last day changes nothing. 404 HOLD_NOT_FOUND when it isn't this team's.
 */
export const clearHold = /* @__PURE__ */ caller("DELETE /v1/internal/teams/{team_id}/holds/{hold_id}");

/** Provider-detected league settings for an owned team (None until synced). */
export const getTeamLeague = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/league");

/**
 * A trade, an add or a drop tested against the league: both teams' projected week and rank, playoff
 * weeks, projected wins, playoff and title odds before and after, with your matchups to come (ESPN
 * points leagues). Never sends the move.
 */
export const testTeamLeagueMove = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/league/moves/test");

/**
 * Every roster in the team's league projected under the league's scoring, the league's projections as
 * the team's benchmark, and playoff odds (ESPN points leagues).
 */
export const getTeamLeagueProjections = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/league/projections");

/**
 * Each of the team's players against the streaming line: what the last stream lane worth running adds
 * to the lineup with the league's adds, matchup by matchup over a window of up to four matchups (ESPN
 * points leagues).
 */
export const getTeamStreamingLine = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/league/streaming-line");

/**
 * Re-fetch the league's scoring settings from the provider and store them. Deliberately not wrapped in
 * `respond`: an ERROR envelope *with data* here is a soft warning ("provider settings unavailable;
 * using default points scoring") that the client renders, so it stays a 200.
 */
export const syncTeamLeague = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/league/sync");

/**
 * The 1-for-1 and 2-for-1 trades with every other roster that both teams gain from over a window, best
 * for you first; your protected players are never offered (ESPN points leagues). Never sends a trade.
 */
export const getTeamLeagueTrades = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/league/trades");

/**
 * Every rostered player in the team's league and its best free agents priced over a window of matchups
 * under the league's scoring: expected games and points, what each adds to his roster's lineup, ranks
 * for the window and the rest of the season, and each roster's tiers against the league's (ESPN points
 * leagues).
 */
export const getTeamLeagueValues = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/league/values");

/** Slots, eligibility, locks and game times for the team's current ESPN day, or a later one. */
export const getLineup = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/lineup");

/** The team's stored lineups over a range of finished days, with the days that have none. */
export const listLineupSnapshots = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/lineup-snapshots");

/**
 * One team's roster and lineup slots as they stood on that day. The stored snapshot when there is one;
 * otherwise ESPN's own history of the day, read live (`source: provider_history`). 404
 * LINEUP_SNAPSHOT_NOT_FOUND when neither has it; 400 DATE_NOT_PAST for today or a later day.
 */
export const getLineupSnapshot = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/lineup-snapshots/{date}");

/**
 * Send slot moves to ESPN as one transaction for the board's day (`expected_scoring_period_id`, today
 * or later), then return the re-read board. @deprecated It is going away.
 */
export const applyLineupMoves = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/lineup/moves");

/** The fill-only moves Court Vision would make today. Never writes. */
export const getLineupPlan = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/lineup/plan");

/**
 * Send one or several days' lineups to ESPN, soonest first, each worked out on the board ESPN has by
 * then. The answer says how each day went: a refused day ends the send, and the days before it stay
 * made. When it is the first, it is an error, as for a single day.
 */
export const sendLineups = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/lineups");

/**
 * The moves, newest first, each with its day, matchup and two-week results, and a summary per source
 * (the desk, scheduled pickups, stream lanes, Dime, outside).
 */
export const listMoveOutcomes = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/move-outcomes");

/** Pending pickups (soonest day first) and those settled in the last week (newest first). */
export const listPickups = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/pickups");

/**
 * Schedule a pickup for a later ESPN day. The add/drop is made automatically at the earliest moment it
 * counts for that day — the previous day's first tip-off, or the rollover into the day when the player
 * to drop plays the day before — and is a no-op if the player is gone by then. The request is checked
 * against today's board and ESPN's pool before it is stored: 403 ROSTER_WRITE_DISABLED, 409
 * ROSTER_WRITE_BLOCKED, 400 SCORING_PERIOD_OUT_OF_RANGE (a day past the season), 422
 * SCHEDULED_PICKUP_INVALID with `data.reason` (not_future, add_not_available, drop_not_on_roster,
 * ...), 409 SCHEDULED_PICKUP_DUPLICATE when that player is already scheduled.
 */
export const schedulePickup = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/pickups");

/**
 * Cancel a pending pickup. 404 when it is not this team's; 409 SCHEDULED_PICKUP_NOT_PENDING when it
 * already ran (or was cancelled); 409 SCHEDULED_PICKUP_IN_PROGRESS while an attempt is making it — its
 * outcome follows in a few minutes, and a deferred pickup can be cancelled again. `proposal_id`:
 * Dime's cancel_pickup chip for this pickup (the Dime autopilot plan, step 4), checked first (409
 * AI_PROPOSAL_NOT_PENDING, 422 AI_PROPOSAL_MISMATCH) and marked sent once the pickup is cancelled.
 */
export const cancelPickup = /* @__PURE__ */ caller("DELETE /v1/internal/teams/{team_id}/pickups/{pickup_id}");

/**
 * These players' averages a game over the season or their last N games, with fantasy points under the
 * team's league (null in a category league): the stats the Week desk's market shows beside its free
 * agents. A window counts games, not days. A player with no game this season has no line; before the
 * season's first game every line is last season's (`season`). Never reads ESPN.
 */
export const getPlayerLines = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/player-lines");

/** The team's protected players, by name. No ESPN call. */
export const listProtections = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/protections");

/**
 * Protect `player_id` (ESPN) on this team. He must be on the roster: today's on ESPN, or tomorrow's
 * once today's first game has tipped (a player added tonight). Protecting one already protected
 * changes nothing. What would drop him goes: the open stream lanes holding his spot are stopped and
 * the pending pickups dropping him are cancelled, each named in `cancelled`. One already being sent to
 * ESPN can't be cancelled and is named in `not_cancelled` (the check before ESPN still refuses it
 * unless it was out already), and so is one whose waiver claim ESPN couldn't take back. 422
 * PROTECTION_NOT_ON_ROSTER.
 */
export const protectPlayer = /* @__PURE__ */ caller("PUT /v1/internal/teams/{team_id}/protections/{player_id}");

/**
 * Unprotect `player_id`: from now on he can be dropped again. Nothing that protecting him cancelled
 * comes back. 404 PROTECTION_NOT_FOUND when he isn't protected.
 */
export const unprotectPlayer = /* @__PURE__ */ caller("DELETE /v1/internal/teams/{team_id}/protections/{player_id}");

/**
 * Pick up and/or release one player as a single ESPN transaction, then return the re-read board.
 * Failures keep the lineup editor's statuses — 403 ROSTER_WRITE_DISABLED, 409 ROSTER_WRITE_BLOCKED /
 * ROSTER_STALE (with the fresh board) / ROSTER_WRITE_REJECTED (ESPN's own sentence), 503
 * ROSTER_WRITE_UNAVAILABLE or ROSTER_WRITE_UNKNOWN (no answer, and ESPN can't be read to see) — plus
 * 422 ROSTER_TRANSACTION_INVALID with `data.reason` when the board or the player pool refuses the
 * request before ESPN is asked (a locked drop, a player on waivers, one already rostered, ...). Roster
 * limits are ESPN's call.
 */
export const applyRosterTransaction = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/roster/transactions");

/**
 * The open lanes (active or paused, oldest first) and lanes that ended in the last week, each with its
 * latest projection and its events (newest first).
 */
export const listStreamLanes = /* @__PURE__ */ caller("GET /v1/internal/teams/{team_id}/stream-lanes");

/**
 * Start streaming `player_id`'s spot through the matchup's last day. The first decision is made when a
 * pickup for the first open day can first be made (possibly at once). `notify: desk` keeps the lane
 * from emailing. Besides the plan route's errors: 403 ROSTER_WRITE_DISABLED, 422 STREAM_LANE_INVALID
 * `scheduled_out` (a pickup already scheduled drops that player).
 */
export const startStreamLane = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/stream-lanes");

/**
 * What a lane started now on `player_id`'s spot would do: who would hold the spot each remaining day
 * of the matchup, what each adds to that day's lineup, the gain over keeping the spot's player, and
 * the adds it would use. It is planned with the team's open lanes that decide its first day too (they
 * share the adds); `others` is their projections then. A projection only — the lanes re-plan before
 * each day with the players available then. Nothing is stored. 422 STREAM_LANE_INVALID with
 * `data.reason` (not_on_roster, on_ir, no_matchup_end, matchup_over); 409 STREAM_LANE_EXISTS (a lane
 * already streams that spot), STREAM_LANE_LIMIT (the team has four open lanes), ROSTER_WRITE_BLOCKED
 * for a league whose lineups can't be read from here day by day.
 */
export const planStreamLane = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/stream-lanes/plan");

/**
 * Stop a lane. A pickup it scheduled that hasn't run is cancelled with it; the player holding the spot
 * stays on the roster. 409 STREAM_LANE_BUSY while that pickup is being made (try again in a few
 * minutes); 404 STREAM_LANE_NOT_FOUND; 409 STREAM_LANE_ENDED. `proposal_id`: Dime's stop chip for this
 * lane, applied (see below).
 */
export const stopStreamLane = /* @__PURE__ */ caller("DELETE /v1/internal/teams/{team_id}/stream-lanes/{lane_id}");

/**
 * Pause (`status: paused`) or resume (`status: active`) a lane, or change `notify`. Pausing cancels a
 * pickup the lane scheduled that hasn't run, and that day is decided again on resume; 409
 * STREAM_LANE_BUSY while the pickup is being made. Resuming needs the spot's player still on the
 * roster (422 STREAM_LANE_INVALID `holder_gone`) and no pickup scheduled that drops them
 * (`scheduled_out`); a lane resumed after its matchup's last open day ends instead. 404
 * STREAM_LANE_NOT_FOUND; 409 STREAM_LANE_ENDED.
 */
export const updateStreamLane = /* @__PURE__ */ caller("PATCH /v1/internal/teams/{team_id}/stream-lanes/{lane_id}");

/**
 * Rank the free agents this team could pick up for the week it is (or will be) playing. Each candidate
 * says whether the pickup is immediate (`acquisition_status: free_agent`) or a waiver claim
 * (`waivers`, clearing on `waivers_until`). Before opening night the picks are for week 1 (`upcoming:
 * true`). A 200 with `data: null` means there is no matchup on the calendar.
 */
export const findTeamStreamers = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/streamers/find");

/**
 * The team's matchup week with the desk's what-ifs (staged moves and drops, a previewed add or lane
 * chain, the lineup mode, the day on view, days autoslot planned): the week's players and games
 * (`source`) and every day's lineup, cells and totals (`grid`). Reads the provider's matchup once (its
 * days and tonight's box scores), ESPN's board for each day it will answer for and our verdicts, and
 * has the features service work the week out. An empty body is the week as ESPN holds it. An ask that
 * names a day the week doesn't have is a 400 WEEK_BAD_ASK; a team with no matchup now answers with no
 * data.
 */
export const postTeamWeek = /* @__PURE__ */ caller("POST /v1/internal/teams/{team_id}/week");

/**
 * The free agents by what each adds to the projected week, with the cheapest player to lose given up
 * when the roster is full. With `day`, only those who play it, by what each adds to it.
 */
export const getTerminalFreeAgents = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/fa");

/**
 * A night's games, each with who of the team's matchup plays in it when the night is one of the
 * week's. A night it can't read is a 400 NIGHT_INVALID.
 */
export const getTerminalGames = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/games");

/**
 * The changes made to the roster and the lineups in the last two weeks, newest first: by you, by an
 * automation, by Dime, or on ESPN itself. `ok` is false for one ESPN refused or that never ran.
 */
export const getTerminalLog = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/log");

/**
 * Who one of the terminal's macros names on the team's week as ESPN holds it, each with a note: the
 * best free agents by what each adds to the week (`fa`, from `day` when a pickup can be scheduled for
 * it), the cheapest player who can be dropped now (`worst`), your players ruled out (`out`), starters
 * with no game (`idle`) and bench players with one (`bench`) on the day, and the opponent's roster
 * (`opp`). A macro that names nobody says why (`error`). Reads today's lineup from ESPN again; `fa`
 * reads the market's search, kept for five minutes. A day the week doesn't have is a 400 WEEK_BAD_ASK,
 * a time zone that isn't one a 400 TZ_INVALID.
 */
export const getTerminalMacro = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/macros/{name}");

/**
 * The score and the projected finish, a category league's categories and record, the chance to win,
 * and one day spot against spot (`day`; today without one).
 */
export const getTerminalMatchup = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/matchup");

/** One player's verdict and latest news items, or without one the latest on the roster. */
export const getTerminalNews = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/news");

/** The pickups scheduled for later days, what became of the last week's, and the adds left. */
export const getTerminalPickups = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/pickups");

/**
 * What one of the terminal's writes would do on the team's week as ESPN holds it, as the shell prints
 * it above `Send to ESPN? [y/N]`: `swap` two players' slots, `start` or `bench` one on the day, `drop`
 * one, `add` a free agent (for an open spot or in place of one of yours; on a later day the prompt is
 * in, a pickup scheduled for that day), `ir` an injured player to an IR spot, `auto` the best lineup
 * for the day or for every day left in the week, `cancel` a pickup still to be made. Nothing is sent:
 * the plan is kept for 15 minutes under its `id` for the send. Reads today's lineup from ESPN again;
 * `add` reads the market's search too. A write the week can't take is a 400 TERMINAL_PLAN_REFUSED with
 * the reason as the message; a day the week doesn't have a 400 WEEK_BAD_ASK, a time zone that isn't
 * one a 400 TZ_INVALID.
 */
export const postTerminalPlan = /* @__PURE__ */ caller("POST /v1/internal/terminal/{team_id}/plans");

/** Let go of a plan that won't be sent. The same answer whether it was kept or not. */
export const deleteTerminalPlan = /* @__PURE__ */ caller("DELETE /v1/internal/terminal/{team_id}/plans/{plan_id}");

/**
 * Send a plan to ESPN, once. Its write is planned again on the week read now and made only when it
 * comes out the same (a lineup that moved since sends nothing), through the Week desk's own write
 * paths. Whether it was made is `ok`, with the sentence the shell prints: a refusal, ESPN's or ours,
 * is `ok` false, never an error status. A plan that is gone (expired, sent, forgotten, or not yours)
 * is a 404 TERMINAL_PLAN_GONE.
 */
export const postTerminalSend = /* @__PURE__ */ caller("POST /v1/internal/terminal/{team_id}/plans/{plan_id}/send");

/**
 * A side's players in lineup order: each day's game, what each is worth a game, his health and what is
 * up with him (protected, streamed, leaving for a scheduled pickup).
 */
export const getTerminalRoster = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/roster");

/**
 * Today's moves, as the Week desk lists them (`GET /teams/{team_id}/actions`), each with the terminal
 * command that makes it.
 */
export const getTerminalToday = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/today");

/**
 * The terminal's layout of the team's week as ESPN holds it (`TeamWeek`): its days, both sides' totals
 * and each player's cells, what `ls` prints in the pane and in `cv`. With `market`, the free agents
 * the market lists for the week are among its players (`marketReady`), for an `add` to name; they are
 * the market's search, kept for five minutes. A time zone that isn't one is a 400 TZ_INVALID.
 */
export const getTerminalWeek = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/week");

/**
 * Who in the team's league has a player: the team, or nobody (free to add, or on waivers). ESPN
 * leagues only.
 */
export const getTerminalWhereis = /* @__PURE__ */ caller("GET /v1/internal/terminal/{team_id}/whereis");

/**
 * Initiate Yahoo OAuth flow. Returns the Yahoo authorization URL that the frontend should redirect to
 * (503 YAHOO_NOT_CONFIGURED when the client credentials are missing). The callback lands on
 * `return_to` with `?yahoo_connected=true&yahoo_connection=<id>` or `?yahoo_error=<code>` added.
 */
export const yahooAuthorize = /* @__PURE__ */ caller("GET /v1/internal/yahoo/authorize");

/**
 * Handle Yahoo OAuth callback. This endpoint is called by Yahoo after the user authorizes the app. It
 * exchanges the authorization code for tokens and redirects to the frontend. Anybody can call it, so
 * how it went is measured only with a state that we signed.
 */
export const yahooCallback = /* @__PURE__ */ caller("GET /v1/internal/yahoo/callback");

/**
 * Get all Yahoo fantasy basketball leagues for the authenticated user. Takes the connection id issued
 * by the callback rather than the access token itself, so no Yahoo credential ever appears in a URL. A
 * rejected token is a 403 PROVIDER_AUTH_EXPIRED; a Yahoo outage a 502/504.
 */
export const getUserLeagues = /* @__PURE__ */ caller("GET /v1/internal/yahoo/leagues");

/** Get all teams in a specific Yahoo league. Use this to let the user select which team they own. */
export const getLeagueTeams = /* @__PURE__ */ caller("GET /v1/internal/yahoo/teams");

/**
 * Get live stats for all players with games today. Returns current box score stats for every player in
 * an active or recently-completed game, ordered by fantasy points descending. Written every 15 seconds
 * by the live pipeline while games are on; `live_age_ms` says how old its newest write is
 * (core/live_age.py).
 */
export const getLivePlayersToday = /* @__PURE__ */ caller("GET /v1/live/players/today");

/**
 * Returns players with significant ownership changes over a specified period. Uses velocity-based
 * ranking by default, which measures relative change: - 5% → 15% = +200% velocity (breakout player) -
 * 60% → 65% = +8% velocity (established player with small uptick) This surfaces emerging players
 * better than absolute change alone.
 */
export const getOwnershipTrending = /* @__PURE__ */ caller("GET /v1/ownership/trending");

/** Count a page that was opened, and keep how fast the pages were. Who it was is never kept. */
export const savePagesSeen = /* @__PURE__ */ caller("POST /v1/pages/seen");

/** List NBA players with optional filters for team, position, games played, and name search. */
export const listPlayers = /* @__PURE__ */ caller("GET /v1/players/");

/**
 * Search the NBA player dimension rather than season statistics. Results include mapped rookies and
 * players without games, with NBA/ESPN identities and profile freshness timestamps.
 */
export const searchPlayers = /* @__PURE__ */ caller("GET /v1/players/search");

/**
 * Returns every NBA player with a game this season: his team, his averages a game and whether he is
 * hurt, in one answer. Before opening night it is last season's.
 */
export const getSeasonPlayers = /* @__PURE__ */ caller("GET /v1/players/season");

/**
 * Retrieve detailed statistics for a player by ID or name/team combination. Use the `window` parameter
 * to get averages over a specific game window.
 */
export const getPlayerStatsByQuery = /* @__PURE__ */ caller("GET /v1/players/stats");

/** Retrieve the recent game log for a player showing box scores for each game. */
export const getPlayerGames = /* @__PURE__ */ caller("GET /v1/players/{player_id}/games");

/**
 * The news items about a player, newest first, from ESPN's injury notes and player news, Rotowire and
 * RealGM: source, time, headline, blurb, attribution and link.
 */
export const getPlayerNews = /* @__PURE__ */ caller("GET /v1/players/{player_id}/news");

/**
 * Get the current fantasy ownership percentage for a player, its change over the last `days`, and
 * every day's reading of this season.
 */
export const getPlayerOwnership = /* @__PURE__ */ caller("GET /v1/players/{player_id}/ownership");

/** Get percentile ranks for a player's stats compared to all qualifying players. */
export const getPlayerPercentiles = /* @__PURE__ */ caller("GET /v1/players/{player_id}/percentiles");

/**
 * Return NBA/ESPN identity fields and the latest biographical profile snapshot. A known player whose
 * profile has not been ingested returns data with profile=null.
 */
export const getPlayerProfile = /* @__PURE__ */ caller("GET /v1/players/{player_id}/profile");

/**
 * Projected games and per-game statistics from the latest ESPN projection snapshot in the requested
 * season. Shooting rates are recomputed from makes/attempts on a 0–1 scale. Missing measurements
 * remain null. A known player without a projection returns success with data=null; an unknown NBA
 * player ID returns 404.
 */
export const getPlayerProjection = /* @__PURE__ */ caller("GET /v1/players/{player_id}/projection");

/**
 * Get a player's current injury status. Only reports from the last 7 days count; a player whose latest
 * report is older has no current status and `data` is null.
 */
export const getPlayerStatus = /* @__PURE__ */ caller("GET /v1/players/{player_id}/status");

/** Retrieve trend data for a player including performance over different periods and ownership changes. */
export const getPlayerTrends = /* @__PURE__ */ caller("GET /v1/players/{player_id}/trends");

/**
 * Returns all NBA players ranked by fantasy points (`format=points`, the default) or by summed
 * per-category z-scores for head-to-head category leagues (`format=categories`). Use `window=7`,
 * `window=14`, or `window=30` for rolling averages over the last N calendar days. Omit for full-season
 * rankings. Responses are cached briefly and carry an `ETag`; a conditional request with
 * `If-None-Match` is answered 304.
 */
export const getRankings = /* @__PURE__ */ caller("GET /v1/rankings/");

/**
 * ESPN editorial draft ranks, ADP, auction values, position eligibility, and injury status. These are
 * preseason market snapshots, separate from Court Vision performance rankings. Includes mapped players
 * without game stats. Missing values are null and sort last; ties sort by NBA player ID. `as_of`
 * selects the newest snapshot on or before that date. An unavailable snapshot returns an empty success
 * response; there is no cross-season fallback.
 */
export const getEspnRankings = /* @__PURE__ */ caller("GET /v1/rankings/espn");

/**
 * Compare the union of players in two independently resolved ESPN market snapshots. Each selector uses
 * the newest snapshot on or before its date. Positive rank and ADP changes mean an earlier, improved
 * position; positive auction changes mean an increase. Entrants, exits, and missing measurements
 * remain null instead of becoming zero. If the selectors cannot resolve two distinct snapshots, the
 * response is a successful empty collection.
 */
export const getEspnMarketMovement = /* @__PURE__ */ caller("GET /v1/rankings/espn/movement");

/**
 * Court Vision's two standard rest-of-season boards as stored this morning: ESPN default points
 * (`points`) and standard 9-cat (`categories`). Each player carries his rank and per-game value on
 * both, the places he gained since the previous stored board (`move_1d`) and since the board of a week
 * ago (`move_7d`), and ESPN's own draft rank that day. `compared` names the two earlier boards; a move
 * against a board that does not exist is null, never zero. The boards are rebuilt once a morning from
 * box scores and availability, and price each player from that day to the end of the season; `GET
 * /v1/rankings/` ranks what players have scored so far. Before the first board of a season is stored
 * the response is a successful empty one. Responses are cached briefly and carry an `ETag`; a
 * conditional request with `If-None-Match` is answered 304.
 */
export const getLiveRankings = /* @__PURE__ */ caller("GET /v1/rankings/live");

/**
 * One player's place on this morning's two boards with his moves over a day and a week, how long ESPN
 * has held its own rank for him, and his rank on every stored day of the season, oldest first.
 * `points` and `categories` are null when he is not on the newest board; his history still lists the
 * days he was. A player with no stored rank this season returns a successful response with an empty
 * history.
 */
export const getLivePlayerRanking = /* @__PURE__ */ caller("GET /v1/rankings/live/players/{player_id}");

/**
 * Returns every fantasy week of the active season with start/end dates, the current week number, and a
 * `season` block (key, dates, phase).
 */
export const getScheduleWeeks = /* @__PURE__ */ caller("GET /v1/schedule/weeks");

/** Every sport people can add a team of. It changes only with a release, so it may be kept a while. */
export const listSports = /* @__PURE__ */ caller("GET /v1/sports");

export const runQuery = /* @__PURE__ */ caller("POST /v1/sqlmate/query");

export const getSchema = /* @__PURE__ */ caller("GET /v1/sqlmate/schema");

/**
 * Returns the latest season-to-date statistics of all NBA teams in one answer, for records, standings
 * and league ranks.
 */
export const getNbaTeams = /* @__PURE__ */ caller("GET /v1/teams/");

/**
 * Returns each player's box score line in each of the team's games this season, for averages over any
 * days of it. A traded player has only the games he played for this team.
 */
export const getTeamLines = /* @__PURE__ */ caller("GET /v1/teams/{team_abbrev}/lines");

/** Returns the live, most recent, or next upcoming game for an NBA team. */
export const getTeamLiveGame = /* @__PURE__ */ caller("GET /v1/teams/{team_abbrev}/live-game");

/**
 * Returns players with last known season-stat team assignments, per-game averages, and injury status.
 * Each player's latest row is used, including inactive players. The response reports the season
 * served; before opening night this may be the previous season. This is not an authoritative current
 * roster feed.
 */
export const getTeamRoster = /* @__PURE__ */ caller("GET /v1/teams/{team_abbrev}/roster");

/** Returns the schedule for an NBA team including upcoming and past games. */
export const getTeamSchedule = /* @__PURE__ */ caller("GET /v1/teams/{team_abbrev}/schedule");

/** Returns the latest season-to-date statistics for an NBA team. */
export const getTeamStats = /* @__PURE__ */ caller("GET /v1/teams/{team_abbrev}/stats");

/** A night's games, tips in the reader's zone. A night it can't read is a 400 NIGHT_INVALID. */
export const getTerminalPublicGames = /* @__PURE__ */ caller("GET /v1/terminal/games");

/** One player's verdict and latest news items, or without one the league's latest. */
export const getTerminalPublicNews = /* @__PURE__ */ caller("GET /v1/terminal/news");

/** Keep the browser's timing of earlier requests. An entry that isn't one is dropped. */
export const saveBrowserTimings = /* @__PURE__ */ caller("POST /v1/timings/browser");

/** What never changes about the sample: its breakouts, each team's games and the finished weeks. */
export const getSampleWeek = /* @__PURE__ */ caller("GET /v1/week/sample");

/** The sample team's moves for today. */
export const postSampleActions = /* @__PURE__ */ caller("POST /v1/week/sample/actions");

/**
 * The sample desk after a press, as `POST /teams/{id}/desk` answers a real team's. `sent` is what was
 * sent in the demo so far, oldest first: the week is worked out after it, and the send that can't be
 * made is refused as a real one is.
 */
export const postSampleDesk = /* @__PURE__ */ caller("POST /v1/week/sample/desk");

/** The sample's free agents weighed against the week on the desk. */
export const postSampleMarket = /* @__PURE__ */ caller("POST /v1/week/sample/desk/market");

/** What a stream lane on a player's spot would do. */
export const postSampleLanePlan = /* @__PURE__ */ caller("POST /v1/week/sample/lane-plan");

/**
 * The sample's players' averages over the season or their last N games, as `GET
 * /teams/{id}/player-lines` gives a real team's: their own real games, on the standard scoring.
 */
export const getSamplePlayerLines = /* @__PURE__ */ caller("GET /v1/week/sample/player-lines");

/**
 * Who one of the terminal's macros names on the sample week, as `GET /terminal/{id}/macros/{name}`
 * answers a real team's.
 */
export const postSampleTerminalMacro = /* @__PURE__ */ caller("POST /v1/week/sample/terminal/macros/{name}");

/**
 * What one of the terminal's writes would do on the sample week, as `POST /terminal/{id}/plans`
 * answers a real team's, and the send that makes it (`sent`). Nothing is kept: a `y` adds `sent` to
 * what the demo has sent, and the next ask refuses it if the week can't take it.
 */
export const postSampleTerminalPlan = /* @__PURE__ */ caller("POST /v1/week/sample/terminal/plans");

/**
 * The terminal's layout of the sample week, as `GET /terminal/{id}/week` answers a real team's (team
 * id 1, the app's demo team).
 */
export const postSampleTerminalWeek = /* @__PURE__ */ caller("POST /v1/week/sample/terminal/week");

/**
 * What the terminal's `today`, `matchup`, `fa`, `roster`, `games` and `pickups` read of the sample
 * team, as `GET /terminal/{team_id}/{what}` answers a real team's.
 */
export const postSampleTerminalRead = /* @__PURE__ */ caller("POST /v1/week/sample/terminal/{what}");
