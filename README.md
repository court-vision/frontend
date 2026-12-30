# Court Vision frontend

The web app at [www.courtvision.dev](https://www.courtvision.dev): a set of full-screen desks for running fantasy basketball teams on ESPN and Yahoo. Next.js 16 (App Router), React 19 and TypeScript, built with Bun, deployed by Vercel.

## Run it

You need [Bun](https://bun.sh) (CI uses 1.3.14) and a Clerk key pair.

```bash
bun install
cp .env.example .env.local   # then fill in the two Clerk keys
bun run dev                  # http://localhost:3000
```

`.env.example` explains every variable. With `NEXT_PUBLIC_API_BASE` unset, API calls go to production; set it to `http://127.0.0.1:8000` for a local backend.

Scout is public. Every other desk has a demo on sample data that opens signed out: add `?demo`, as in `/week?demo`.

## Checks

```bash
bun run lint
bun run typecheck
bun test src/lib       # the unit tests, in src/lib/__tests__
bun run build
```

`.github/workflows/frontend-tests.yml` runs all four on every pull request.

## The desks

| Route | What it is | Signed out |
|---|---|---|
| `/home` | Every team you have, at a glance | Asks you to sign in |
| `/week` | Your team's matchup week: lineup, market, moves | Asks you to sign in |
| `/team` | Your team against the league's other rosters | Asks you to sign in |
| `/draft` | Draft rooms, live and mock | Goes to `/sign-in` |
| `/scout` | One player, NBA team or night of games | Open |
| `/ai` | Dime, the agent | Asks you to sign in |
| `/developer` | The public API, API keys, the query builder, the CLI docs | Open, but for your keys |
| `/account` | Your teams, the accounts they read through, alerts and automation | Goes to `/sign-in` |

`/` is the landing page, or goes to `/home` when you are signed in. `/cv` is where `cv login` sends you to approve the code your terminal shows. `src/proxy.ts` decides which routes need a session and which ones search engines may index.

## Where things are

- `src/app/(desk)/`: a page per desk. `src/components/<desk>/` holds what it draws
- `src/components/desk/`: what the desks share: the frame, the bar, dialogs, the command palette, the terminal pane, and `desk.module.css` with the themes' tokens. Components are styled with CSS modules and those tokens; Tailwind is there only for its reset
- `packages/core/`: what any screen can use, the website's and the iPhone app's, imported as `@cv/core/...`. Nothing in it draws
  - `src/lib/generated/calls.ts`: a function for every route of the backend's API (`listHolds`, `getPlayerStatus`), which the hooks import and call. How a call is made is in `src/lib/api.ts`, and the base URLs in `src/endpoints.ts`
  - `src/hooks/`: TanStack Query hooks, one file per subject
  - `src/stores/`: Zustand stores: the selected team, the draft room's view, and other state that lives in the browser
  - `src/lib/`: the logic without React
  - `src/desks/`: what a desk knows and says, without its drawing
  - `src/platform/`: the few things only a browser can do (who is signed in, toasts, the live stream, push), one small file each
  - `src/types/generated/api.ts`: the backend's types. Never edit it or `calls.ts`: `bun run generate:api` writes both from the backend checkout beside this one
- `src/lib/`: the logic that needs a page, and the tests of all of it in `src/lib/__tests__/`

The app talks only to the backend (`https://api.courtvision.dev`) and, for live box scores and plays, to the live wire. A route under `/v1/internal/` needs the user's Clerk token, or on Home, Week and Team the key of a guest looking at a public league without an account (`packages/core/src/lib/viewer.ts`).

## CLI docs (`/developer?view=cli`)

The docs of the terminal pane and of `cv`, in `src/components/dev/cli/`. What a command is called, takes and does comes from the terminal itself: `src/lib/cv-terminal/reference.json`, which `features/terminal/build-web.sh` writes with the Wasm module. What is written here is the rest:

- `tree.ts`: where each page sits. The pages are laid out as the terminal's own folders are: the guides in `docs/`, and under `~` a team's folder with its files, its week and a day of it, then the commands in `bin/`. The folders and files come from `reference.json` too
- `places.ts`: a page for each folder, and for each file that no command is named after
- `pages.ts`: a page for each command
- `guides.ts`: the guides (install `cv`, naming players, pipes, keys)
- `examples.json`: what each example prints, recorded by running it in the real shell on the demo's team. After adding or changing an example, record it: `bun scripts/cli-examples.ts [page ids…]`

`src/lib/__tests__/cli-docs.test.ts` fails when a command, folder or file has no page, a page names a command or flag that is gone, a link leads nowhere, or an example has no recording.

## Player ids

Two kinds are in use, and a number alone doesn't say which:

- **ESPN id**: what rosters, free agents and matchups carry as `player_id`
- **NBA id**: what `/v1/players/{id}/...`, the rankings and Scout expect

To open a player in Scout from ESPN data, use the row's `nba_player_id`.
