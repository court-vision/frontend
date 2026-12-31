# The iPhone app

React Native with Expo. It is a second front of the website, not a copy: what a screen knows and says comes from
`packages/core`, which the website's desks use too, and only the drawing is here.

- `src/app/` the screens' addresses, which are the website's (`/home`, `/week`, `/scout`, `/ai`, `/account`)
- `src/screens/` the screens. Home, a team's page and Week draw the website's own models (`@cv/core/desks/home`
  and `week`). Week shows and does not send: a move is made on the website. Scout is the website's page inside the
  app (`Site.tsx`), and Dime opens in the browser until the app has it
- `src/ui/` the pieces they are drawn with. The themes are written from the website's stylesheet: `bun run themes`
- `src/session.ts` signing in: the website's `/app/sign-in` in the system's sheet, a code, and a key of the app's
  own in the Keychain. The key opens only the reads the backend lists (`core/app_keys.py`): a new screen that reads
  something else adds it there first
- `.env` what the app talks to. Nothing in it is secret, and nothing in an app can be

A shared file that needs the browser has a twin for the app beside it: `packages/core/src/platform/x.ts` and
`x.native.ts`. Bundling the app is part of every pull request's checks, so shared code that only a browser can run
fails there.

## Running it

```bash
bun install                                   # in the repo's root
cd mobile && bun run typecheck && bun test src && bun run export:ios
npx expo run:ios                              # on a Mac with Xcode
```

`.github/workflows/ios.yml` builds it on a Mac and goes through it on a simulated iPhone (`e2e/`), against a
stand-in server with the website's sample teams (and the real API's sample week). Its pictures are kept with the run.

## Sending it to TestFlight

Run `.github/workflows/testflight.yml` by hand, on `main`: it builds the app against production, and TestFlight has it
about half an hour later. What it needs, once:

1. The app's record in [App Store Connect](https://appstoreconnect.apple.com/apps), with the bundle id
   `dev.jlkendrick.vision` ([registered first](https://developer.apple.com/account/resources/identifiers/list)). Its
   name there has to be one that no other app has; the name under the icon is `app.json`'s.
2. A key with the Admin role, from
   [Users and Access, Integrations](https://appstoreconnect.apple.com/access/integrations/api). Apple shows its file once.
3. In this repo's settings an environment named `testflight`, for `main` alone, with the file's text as the secret
   `APP_STORE_CONNECT_KEY` and the variables `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID` and `APPLE_TEAM_ID`.
