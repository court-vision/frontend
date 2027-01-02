# The iPhone app

React Native with Expo. It is a second front of the website, not a copy: what a screen knows and says comes from
`packages/core`, which the website's desks use too, and only the drawing is here.

- `src/app/` the screens' addresses, which are the website's (`/home`, `/week`, `/team`, `/scout`, `/ai`, `/account`), and
  `/search`, which has Scout's pages under it so that Back from them is what was found
- `src/screens/` the screens. Home, a team's page and Week draw the website's own models (`@cv/core/desks/home`
  and `week`), and Week sends to ESPN by the website's own steps (`useTray`). Account is one table of every team, whose rules
  and saves are `@cv/core/desks/account` (`table.ts`, `useTable.ts`), and adding a team is there too
  (`account/add/`): ESPN's own sign-in page in a web view, of which the app reads the two cookies that the website's bookmark
  reads, and nothing that is typed (`espn-page.ts`). Team is the website's
  model too (`@cv/core/desks/team`), as one table over the season (`season.ts`), and it lies on Week's table and its two sides. It opens over
  Week, from the list of weeks: iOS has room for five in its bar, the search included, and hides the rest under "More".
  Scout (`scout/`) is laid out for the phone, on reads and words of its own (`@cv/core/desks/scout`). Dime (`dime/`, its rules and
  words in `@cv/core/desks/dime`) is one chat with a sidebar: what it did today, what it keeps, how its moves went, then the past
  chats. A move it offers goes into the tray at the bottom, by the website's own `useChipTray`. Search (`search/`, the round button
  beside the tabs) is the website's ⌘K: what it finds and in which order is `@cv/core/desks/search/find`, what it can open besides
  players and NBA teams is its `commands.ts`, and a page that is added to the app gets a line there
- `src/ui/` the pieces they are drawn with. The themes are written from the website's stylesheet: `bun run themes`
- `src/session.ts` signing in: the website's `/app/sign-in` in the system's sheet, a code, and a key of the app's
  own in the Keychain. The key opens only what the backend lists (`core/app_keys.py`): a new screen that reads
  or changes something else adds it there first. Moves are open only to a key whose code came back by the link (below), so a screen
  asks `useMayMove()` before it offers one, and `signInAgain()` gets such a key without leaving the screen
- `.env` what the app talks to. Nothing in it is secret, and nothing in an app can be

A shared file that needs the browser has a twin for the app beside it: `packages/core/src/platform/x.ts` and
`x.native.ts`. Bundling the app is part of every pull request's checks, so shared code that only a browser can run
fails there.

## Running it

```bash
bun install                                   # in the repo's root
cd mobile && bun run typecheck && bun test src && bun run export:ios
npx expo run:ios                              # on a Mac with Xcode, and a certificate in it (the link takes one)
```

`.github/workflows/ios.yml` goes through it on a simulated iPhone (`e2e/`), against a stand-in server with the website's sample
teams (and, from the real API, its sample week and what is known of the NBA's players and teams). The server stands in for Expo
too: the app takes a newer version, opens a pull request's and goes back. The pictures are kept with the run, a set for each half
of the test.

## What is compiled

Compiling the app takes a Mac a quarter of an hour, and almost every change is JavaScript only. So both workflows keep the app
they compiled, and put the JavaScript of the next change into that (`scripts/put-js-in.sh`): the same file that Xcode would have
made, in under a minute.

`scripts/compiled-hash.sh` says whether they can: one hash of the libraries, `app.json` and the icon. A new library, another
version of one, or a change to `app.json` gives another hash, and the app is compiled again by itself. What is kept goes after a
week in which nobody asked for it. To have a TestFlight build compiled all the same, tick "Compile the app" as you start it.

## Versions

An app on a phone takes new JavaScript without a new build, by way of [Expo](https://expo.dev) (`src/version.ts`): it looks as it is
opened and as it comes back to the front, says when a newer version is there, and starts it at a touch or the next time it is
opened. So most changes need no TestFlight build, which takes longer and has to be installed.

- **What is merged** goes out when `.github/workflows/app-version.yml` is run by hand on `main`. Like builds, not after every merge.
- **A pull request's** is made at every push, and can be opened from Account, Version, and left again there. It is the real app, on
  the real API, with the account that is signed in.

Only a phone whose build was compiled from the same things takes a version (`scripts/compiled-hash.sh`). The workflow stops when the
last TestFlight build wouldn't, and then a new build is the way. A pull request with such a change is on the list, and the app says
that it can't open it. A version that closes the app the first time it opens is given up: the next start is the one before it, or
the one that came with the build. One that opened well before and closes the app now is not: send a good one, which the app looks
for as it closes, or install the app again. Apple wants new features in a build of their own once the app is in its store
([2.5.2](https://developer.apple.com/app-store/review/guidelines/#software-requirements)): the page Version, which opens pull
requests, has to go from that one.

`app-version.yml` makes a version and has no secret, because it runs a pull request's own code. `app-version-send.yml` sends it, as
that file is on `main`, and never for a fork. It runs nothing of what was made: `scripts/clean-version.mjs` takes only the data
out. It needs, once: the project at Expo, whose id is in `app.json`, and a token of that account with the role Developer, as the
secret `EXPO_TOKEN` in the environment `testflight` (below).

## The link

Any app can claim the scheme `visionapp://`, so a sign-in that comes back that way gets a key that only reads. The other
way back is `https://www.courtvision.dev/app/signed-in`, which iOS (17.4 and later) hands to our app alone:

- the app says which website it is of: `associatedDomains` in `app.json`
- the website says which app is its own: `/.well-known/apple-app-site-association`, with the team id and the bundle id

iOS asks Apple for the website's list as it installs or updates the app, and Apple reads it from the website and keeps it a
while. So the website has it before a build goes out. What Apple has:
`https://app-site-association.cdn-apple.com/a/v1/www.courtvision.dev`. A phone that got no answer signs in by the scheme,
until the app's next update. So does the simulated iPhone, whose website is a server on the same machine.

## Sending it to TestFlight

Run `.github/workflows/testflight.yml` by hand, on `main`: it builds the app against production, and TestFlight has it
once Apple is done with it. Apple gets it after about five minutes, or after twenty when the app had to be compiled. What it
needs, once:

1. The app's record in [App Store Connect](https://appstoreconnect.apple.com/apps), with the bundle id
   `dev.jlkendrick.vision` ([registered first](https://developer.apple.com/account/resources/identifiers/list)). Its
   name there has to be one that no other app has; the name under the icon is `app.json`'s.
2. A key with the Admin role, from
   [Users and Access, Integrations](https://appstoreconnect.apple.com/access/integrations/api). Apple shows its file once.
3. In this repo's settings an environment named `testflight`, for `main` alone, with the file's text as the secret
   `APP_STORE_CONNECT_KEY` and the variables `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID` and `APPLE_TEAM_ID`.
